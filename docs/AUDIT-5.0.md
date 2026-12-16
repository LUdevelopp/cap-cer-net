# Audit de référence — Cap-Cer Net 4.0.2
16 décembre 2026 · Branche isolée `v5-foundations-audit` · aucune modification de production.

## Périmètre
Analyse statique de index.html et sw.js (blob index d60ab56ac96152253c1e70f5b5100b1db5035d4f), vérifications de syntaxe et tests ciblés de logique en environnement simulé. Pas de test physique, de mesure réseau, d'audit complet serveur ni d'accès aux données des employés.

## Mesures
- index.html : 662 095 caractères, 2 468 lignes, 2 scripts inline, 253 attributs d'événements inline et 52 affectations innerHTML.
- 179 conseils, 223 entrées produits, IDs uniques, aucune liaison ou clé de source manquante.
- Syntaxe JS et SW valide. EAN, rejet EAN erroné, GS1, QR javascript, correspondance stricte des notices : contrôles réussis.
- Clé Supabase cliente au format publishable : ne pas confondre avec une clé secrète. Les autorisations côté serveur restent à auditer.

## Priorités
| Niveau | Constat | Action |
|---|---|---|
| P0 avant publication | Les droits UI ne démontrent pas les droits backend | Auditer RLS, Edge Functions, sessions et accès croisés par rôles dans un environnement de test. |
| P1 | Données et logique concentrées dans un seul HTML | Extraire modules progressifs (scanner, catalogue, stock, navigation) sans changer les contrats. |
| P1 | Dépendances scanner et cartes externes, dont plusieurs CDN | Vérifier les versions et chemins, intégrer des dépendances verrouillées et prévoir un cache fiable. |
| P1 | Le cache SW couvre principalement la page ; le scanner distant dépend du réseau | Tester hors connexion et mises à jour, gérer les erreurs et cache des fiches sourcées. |
| P1 | Écriture stock calculée depuis l'état local | Tester concurrence entre deux employés ; privilégier ajustements atomiques côté serveur. |
| P1 | Catalogue local et 9 notices scanner ; pas de correspondance EAN fabricant garantie | Stocker sources, dates, références exactes, photos réelles et incertitude ; éviter extrapolation. |
| P2 | Rendu complet après écriture et mises à jour périodiques | Mesurer performances avant optimisation et préserver le focus. |
| P2 | HTML dynamique et événements inline | Revue des points d'injection et échappement, migration progressive vers événements délégués et CSP. |
| P2 | Tests sur appareils non réalisés | Ajouter Playwright Chromium, Firefox, WebKit ; vérifier caméra réelle sur iOS/Android et webcam PC. |
| P2 | Télémétrie non configurée | Définir événements techniques anonymisés, exclure données clients, adresses, codes et messages. |

## Baseline
`node --test tests/baseline.test.mjs` (Node 20+). Les vérifications statiques ne remplacent pas les tests de navigateur. Workflow CI ajouté sur cette branche ; statut à confirmer après exécution GitHub.
