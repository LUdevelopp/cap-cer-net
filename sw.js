/* Cap-Cer Net. Sur réseau lent, ouvrir la copie locale et actualiser la prochaine ouverture. */
'use strict';
const CACHE = 'ccn-shell-6', WAIT = 180;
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

function shell(e) {
  const cache = caches.open(CACHE).catch(() => null);
  const local = cache.then(c => c?.match(ROOT, {ignoreVary:true})).catch(() => null);
  const forced = new URL(e.request.url).searchParams.has('v');
  const valid = r => r && r.ok && r.type === 'basic' && !r.redirected &&
    (r.headers.get('content-type') || '').includes('text/html');
  const network = fetch(e.request.url, {cache:'no-cache', credentials:'same-origin'}).catch(() => null);
  // Cloner avant lecture, sans bloquer le premier affichage sur l'écriture disque.
  e.waitUntil(network.then(r => {
    if (!valid(r)) return;
    const copy = r.clone();
    return cache.then(c => c?.put(ROOT,copy));
  }).catch(() => {}));
  return (async () => {
    let timer;
    const first = await Promise.race([network,new Promise(resolve => {
      timer=setTimeout(()=>resolve(null),forced?3500:WAIT);
    })]);
    clearTimeout(timer);
    if(valid(first)) return first;
    return (await local) || first || (await network) || Response.error();
  })();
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
