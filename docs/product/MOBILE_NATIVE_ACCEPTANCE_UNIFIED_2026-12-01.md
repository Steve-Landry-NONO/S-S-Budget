# Recette mobile interne unifiée S1/S2 — 01/12/2026
Candidat immuable #28 8ef2abdb0725c7d449bd68931138a04e98401a91. Sources : docs/product/MOBILE_INTEGRATION_CLOSURE_2026-11-27.md au SHA exact, workflow technical-hardening.yml, package.json, server/package.json, server/.env.example et server/src/index.js ; restitution Gemini du 27/11 (CSV REC-01–12 inclus dans texte de génération, archive originale non disponible). Cette matrice proposée conserve tous les cas sources, regroupe les doublons, aucun test exécuté. D3 : données fictives uniquement, D4 : R-02/R-03 bloquants diffusion externe. Aucun Supabase, aucun frais, aucun contournement des règles du PC professionnel.
## Préparation
Ubuntu personnel : résoudre disque 99% avant installations, vérifier Node 22 comme CI, npm, Git, espace, réseau privé. Conserver ancien clone. Depuis clone propre, git fetch origin ; git cat-file -t 8ef2abdb0725c7d449bd68931138a04e98401a91 ; git worktree add --detach ../duo-qa-28 8ef2abdb0725c7d449bd68931138a04e98401a91 ; cd ../duo-qa-28 ; git rev-parse HEAD ; git status --short. Aucun reset --hard. Ne pas exécuter en cas d'écart ou dossier existant. Vérifier aucun .env ni DB réelle copiés. Ne pas utiliser l'ancienne URL serveur réelle.
Commandes exactes de qualification locale (après espace suffisant et autorisation d'installation) :
```bash
npm ci --no-fund
node --test scripts/navigation.test.cjs scripts/dashboard.test.cjs scripts/preview.test.cjs scripts/finance.test.cjs scripts/session-boundary.test.cjs
node scripts/check-glance.js
node scripts/check-android-preview.js
npx --yes expo-doctor@1.21.8
npm --prefix server ci --no-fund
npm --prefix server run check:native
npm --prefix server test
```
Pas de npm test à la racine ; les suites sont déjà vertes sur CI, ne les rejouer que pour vérifier environnement local ou changement justifié. Les tests SQLite ont 2 TODO historiques, ne pas annoncer 32 réussis.
Serveur : DB_PATH absolu dans répertoire jetable local distinct, PORT libre, APP_SECRET aléatoire >=32 caractères, comptes fictifs, vérifier absence de données réelles et chemin effectif avant démarrage. Ne pas mettre secret dans Git, logs ou captures ; serveur écoute 0.0.0.0 (source vérifiée), donc réseau privé de confiance et filtrage d'accès autorisé indispensables ; aucun réseau Michelin ni tunnel public. Préparer procédure exacte de seed après lecture initDb et modèle DB, non faite ici. Appareil sur réseau privé autorisé ; aucun bypass TLS. Expo Go avec SDK compatible permet essai physique JS exploratoire, pas validation binaire natif. Android Preview APK distincte uniquement après build autorisé sans frais ; iOS build signé requiert environnement/compte adéquat, Windows/Ubuntu seuls ne produisent pas localement un binaire iOS signé. Aucun build déclenché. 
## Matrice unifiée U01–U12
Toutes les lignes bloquantes pour recette interne complète, statut NON EXECUTE ; chaque sous-cas doit être documenté séparément, ne pas marquer groupe PASS si sous-cas absent.
| ID | Sources | Action et résultat attendu |
|---|---|---|
| U01 | N01, REC-10 | Démarrage froid sans session, cache v1, session expirée/valide, fermeture complète et relance : pas de données avant auth, ancienne session exige reconnexion, état cohérent. |
| U02 | N06, REC-01 | Glance, navigation 4 onglets, retour natif, rotation, actions V2, aucune capacité cloud simulée comme réelle. |
| U03 | N10, REC-02/03 | Dashboard compte fictif vide puis contribution 200 et dépense 35 EUR dans période identique : réel 165, captures et DB/journal concordants, ni NaN ni undefined. Tester versements, dépenses, prévus, historique et permissions. |
| U04 | N06/N10, REC-04/05 | Changer mois et revenir, vérifier isolation période ; dépense > solde dans fixture dédiée : signe négatif conservé, aucun crash. |
| U05 | N09, REC-06 | 100/135/200% ou tailles OS équivalentes documentées, montants longs/nuls/négatifs, petites largeurs, scrolling et clavier sans troncature ni chevauchement. |
| U06 | N08 | VoiceOver/TalkBack, focus, labels, alertes et montants, reduced motion, contraste et actions accessibles. |
| U07 | N07, REC-07 | Latence, coupure, Wi-Fi/mobile et avion ; dernier état confirmé marqué, reprise sans faux succès. |
| U08 | N03, REC-08/09 | Logout, retour arrière, reconnexion même compte puis autre compte ; GET/POST retardés et expiration en vol : aucune donnée/réponse ancienne, marqueur incertain conservé. |
| U09 | N04, REC-11 | Refus HTTP 400/403, 500, timeout, JSON invalide, coupure après commit : une requête, brouillon conservé en session, aucun faux succès ni retry auto, solde confirmé conservé tant que résultat inconnu. |
| U10 | N05, REC-10/11 | Double clic, mutations concurrentes, fermeture/reprise avec marqueur ; GET /api/state et journal + confirmation responsable serveur si ambigu, acquittement explicite seulement après résultat établi. Absence d'opération ne prouve pas refus. Pas d'exactement-une-fois inter-appareils revendiqué. |
| U11 | N02, REC-12 | Écran financier et modale, arrière-plan et app switcher puis reprise ; capture OS visible = échec, aucune donnée dans aperçu souhaitée. |
| U12 | N10, REC-03/11 | Contrôle indépendant base temporaire et compteurs après scénarios : aucun double débit dans périmètre, parité montants, opérations prévues non réalisées, droits et historiques ; vérifier nettoyage de données de test. |
## Exécution et preuves
Ordre proposé U01/U02/U03, U04–07, U08–11, U12. Pour perte de réponse : proxy local contrôlé transmet exactement une fois, supprime réponse après commit confirmé ; vérifier journal et DB, jamais injecter sur serveur réel. Chaque appareil : iPhone 13 Pro, 14 Pro, Android physique si disponible (non disponible = non testé, pas PASS). Chaque enregistrement : ID/sous-cas, SHA, build (Expo Go exploratoire vs binaire), appareil/OS, réglage texte, fixture, heure, attendu/observé, PASS/FAIL/BLOQUE/NON EXECUTE, capture expurgée et preuve DB/requête si applicable. Stop dès fuite, double débit, faux succès, cache inter-compte ou erreur de cible ; garder preuves sans secrets. 
GO conditionnel pour démarrer sur environnement isolé ; clôture S1/S2 et fusion #28 NO GO tant que recette et critères de sortie non démontrés, diffusion externe NO GO R-02/R-03 et sécurité native, cloud NO GO. Ne pas considérer les 40 cellules web, prebuild ou Expo Go comme validation de binaire. Pas de changement de score 53,81 %.
