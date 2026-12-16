/* Cap-Cer Net : démarrage sans réseau et notifications.
   - Page de l'appli : le réseau d'abord (donc les mises à jour arrivent comme avant) ;
     si le réseau manque ou met plus de 3,5 s, on ouvre la dernière copie gardée.
   - Tout le reste (base équipe, polices, carte, photos) est laissé au navigateur.
   - Notifications (Web Push) : le message arrive chiffré de la fonction « notify » ;
     on l'affiche, puis un appui sur la notification ouvre le bon écran de l'appli. */
'use strict';
const CACHE = 'ccn-shell-5', WAIT = 3500;
const ROOT = new URL('./', self.location).href, ROOT_PATH = new URL(ROOT).pathname, INDEX_PATH = new URL('index.html', ROOT).pathname;
const ICON = new URL('icon-192.png', ROOT).href;
const ASCENSION_ASSET = new URL('assets/alpine-launch.svg', ROOT).href;
const isAscension = req => req.method === 'GET' && req.url === ASCENSION_ASSET;

const isShell = req => {
  if (req.method !== 'GET') return false;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return false;
  if (u.searchParams.has('check')) return false; // vérifier la version en ligne, jamais dans le cache
  return u.pathname === ROOT_PATH || u.pathname === INDEX_PATH;
};

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async()=>{const c=await caches.open(CACHE);const r=await fetch(ROOT,{cache:'reload'});if(!r.ok||r.redirected||!((r.headers.get('content-type')||'').includes('text/html')))throw Error('Application indisponible');await c.put(ROOT,r);try{const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),2500);try{const a=await fetch(ASCENSION_ASSET,{signal:ctl.signal});if(a.ok&&!a.redirected&&(a.headers.get('content-type')||'').includes('image/svg+xml'))await c.put(ASCENSION_ASSET,a)}finally{clearTimeout(timer)}}catch(_){} })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    if(await (await caches.open(CACHE)).match(ROOT))for (const k of await caches.keys()) if (k.startsWith('ccn-shell-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => { if (isShell(e.request)) e.respondWith(shell(e)); else if(isAscension(e.request))e.respondWith(ascensionAsset(e.request)); });
async function ascensionAsset(req){
 const c=await caches.open(CACHE),hit=await c.match(ASCENSION_ASSET);
 if(hit)return hit;
 const r=await fetch(req);
 if(r.ok&&!r.redirected&&(r.headers.get('content-type')||'').includes('image/svg+xml'))try{await c.put(ASCENSION_ASSET,r.clone())}catch(_){}
 return r;
}

async function shell(e) {
  let bad = null;
  const net = fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(async r => {
    if (r.ok && r.type === 'basic' && !r.redirected && (r.headers.get('content-type')||'').includes('text/html')) { const c = await caches.open(CACHE); await c.put(ROOT, r.clone()); return r; }
    if (r.redirected || !r.ok || !(r.headers.get('content-type')||'').includes('text/html')) bad = r; // page absente ou serveur en panne : on préfère la copie gardée
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  let r = null;
  try { r = await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('lent')), WAIT))]); } catch (_) { r = null; }
  if (r && r !== bad) return r;
  const hit = await (await caches.open(CACHE)).match(ROOT, { ignoreVary: true });
  return hit || bad || r || net; // sans copie : réponse du réseau, ou erreur réseau normale
}

/* ---- Notifications ---- */
// Sur iPhone, chaque message reçu doit afficher une notification (sinon Safari retire l'abonnement) : on l'affiche toujours.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { try { d = { body: e.data.text() }; } catch (__) { d = {}; } }
  if (!d || typeof d !== 'object') d = {};
  const opt = { body: String(d.body || '').slice(0, 240), icon: ICON, data: { url: typeof d.url === 'string' ? d.url : './', cat: String(d.cat || '') } };
  if (d.tag) { opt.tag = String(d.tag).slice(0, 60); opt.renotify = true; }
  e.waitUntil(self.registration.showNotification(String(d.title || 'Cap-Cer Net').slice(0, 100), opt));
});

// Ouvre l'appli sur l'écran voulu : réutilise la fenêtre déjà ouverte, sinon en ouvre une.
async function openFrom(raw) {
  let url = ROOT;
  try { const u = new URL(raw || './', ROOT); if (u.origin === self.location.origin && u.pathname.startsWith(ROOT_PATH)) url = u.href; } catch (_) { /* adresse invalide : on ouvre l'accueil */ }
  const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const c of all) {
    if (c.url.startsWith(ROOT)) {
      try { await c.focus(); } catch (_) { /* iOS peut refuser : le message suffit */ }
      c.postMessage({ type: 'go', url });
      return 'focus';
    }
  }
  await self.clients.openWindow(url);
  return 'open';
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(openFrom(e.notification.data && e.notification.data.url));
});

// Si le système renouvelle l'abonnement, l'appli le réenregistre à sa prochaine ouverture (ou tout de suite si elle est ouverte).
self.addEventListener('pushsubscriptionchange', e => {
  e.waitUntil(self.clients.matchAll({ includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage({ type: 'resub' }))));
});
