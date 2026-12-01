# Qualification HTTP autonome 006r1 (G1-HTTP-01) — harnais isolé (G1-ISO-01)

**Statut.** Outillage de qualification **local**, en brouillon.
- G1 reste ouverte jusqu'à la revue indépendante finale.
- NO GO DEV maintenu.
- Aucune migration n'est ajoutée ni modifiée par ce répertoire.
- Ce répertoire ne fournit aucune commande vers Supabase DEV ni vers un autre serveur distant.

## Objet

Qualifier en HTTP réel (PostgREST 12.2.3) les **versions 006r1** des quatre RPC, sur les migrations 001–005 et 006r1 de cette branche **exclusivement**, sans lot 3 ni M2 :
- `duo_v3_post_contribution` ;
- `duo_v3_post_expense` ;
- `duo_v3_post_transfer` ;
- `duo_v3_get_envelope_snapshot`.

M2 redéfinit `post_contribution` et `post_expense` : la qualification R3 (75/75) couvrait leurs versions M2, et `post_transfer` n'avait jamais été appelé en HTTP.

**Couverture :**
- six devises (EUR, USD, GBP, XAF, XOF, JPY) ;
- limites numériques : 2^53+1 et 10^38−1 exacts, 10^38 refusé, `100.0`, `1.5`, `1e3`, `+7`, ` 42 `, 0, négatifs, `NaN`, `Infinity`, `null`, texte ;
- idempotence ;
- transferts via la réserve, dont D-015 ;
- devise ou duo étrangers ;
- authentification : anonyme, jeton expiré, signature invalide, non-membre, `is_anonymous` ;
- écritures directes et schéma privé ;
- instantanés exacts, sans aucun nombre JSON ;
- distinction entre la **saisie en unités majeures** (`parseAmount` historique, groupe M) et la **précision du transport en unités mineures** (le serveur refuse « 12.34 »).

## Dépendance au contrat (aucune copie ici)

L'évaluateur `eval_006r1.ts` charge le contrat **depuis une extraction fournie en argument**. Cette branche n'en contient aucune copie, divergente ou non.

| Rôle | Référence | Fichiers évalués (SHA-256) |
|---|---|---|
| Contrat qualifié (R4 3.4.0-candidate) | branche `feat/v3-contract-r4`, commit **`193117f8bf3336a17e48af495e7d695af4e9c29f`** (parent `64a0e0f`) | `duoBackend.contract.ts` `621d65ec3ca327581e6252b102dd7fc1838ee7ce45bc008cda6ee3bab32ade38`<br>`envelopeMapper.ts` `0beb1abbae7f5c4e4c95ce9c43300b3d9d5dd46e3b69450c8194f638528ee11a`<br>`envelopeRead.contract.ts` `310756f3dbf03f6c0a287e2b4ffccf86d247bc3986d524382fbe9b12a68d58fa` |
| Contrat de comparaison (3.3 publié) | #26 `64a0e0f4ff353c25b2f40ac6844eebb55094b313` | `682cda85…`, `2ac93bc6…`, `933200ea…` |

- Le harnais consigne le SHA du commit R4 (`--contract-r4-commit`, 40 caractères hexadécimaux exigés) et les empreintes des fichiers réellement évalués.
- Si R4 évolue, la qualification doit être rejouée et ce tableau mis à jour.

## Prérequis locaux

- PostgreSQL 17, en grappe **jetable** démarrée avec `-c cluster_name=duo-v3-disposable -c listen_addresses=` et un socket Unix.
- Une base gabarit `supa` qui fournit les rôles Supabase et un schéma `auth` minimal (`auth.users`).
- PostgREST 12.2.3.
- Node ≥ 22.18 : exécution directe des `.ts`.
- Python 3 avec `psycopg` 3.

L'archive historique de `parseAmount` est **inerte** sur `main` (`docs/legacy/finance-core-pr7-pr11/finance.js.txt`). Pour le groupe M, copiez-la dans un répertoire **jetable** sous le nom `finance.js`, avec `{"type":"commonjs"}`. Le harnais refuse tout fichier dont le SHA-256 diffère de `a83389df…`.

## Exécution nominale

```sh
export G1H_OUT=/chemin/jetable/sorties          # sorties hors du dépôt
python3 -O pgrst_006r1_qualify.py \
  --postgrest /chemin/postgrest-12.2.3 --sql-root <racine de cette branche> \
  --contract-orig <extraction 64a0e0f>/v3/contracts/duo-backend/v3 \
  --contract-r4  <extraction 193117f>/v3/contracts/duo-backend/v3 \
  --contract-r4-commit 193117f8bf3336a17e48af495e7d695af4e9c29f \
  --archive-finance /chemin/jetable/finance.js \
  --expect-data-dir <data_directory de la grappe jetable> \
  --label g1_http_006r1 [--socket-dir /tmp --port 54317]
python3 render_matrix.py "$G1H_OUT/g1_http_006r1.json" > MATRIX_006R1_HTTP.md
```

## Garanties d'isolation (G1-ISO-01)

| Garantie | Mise en œuvre |
|---|---|
| Variables héritées neutralisées | Avant tout import libpq : `PG*`, `PGRST*`, `DATABASE_URL`, `SUPABASE_*`, `POSTGRES_*`, `LIBPQ*` et `PSQL*` sont retirées, et la liste retirée est consignée. `PGSYSCONFDIR` pointe vers un chemin inexistant. Les connexions utilisent `passfile=/dev/null`, `options=""` et `sslmode=disable` ; `psql` est lancé avec `-X`. Les sous-processus reçoivent un environnement **reconstruit** minimal, donc aucun `PGRST_*` ne parvient à PostgREST. |
| Socket Unix explicite | Le chemin doit être absolu, réel (pas un lien symbolique) et contenir `.s.PGSQL.<port>`. Aucune URL réseau n'est construite pour PostgreSQL. PostgREST n'écoute que sur 127.0.0.1. |
| Identité de la grappe, contrôle bloquant | `inet_server_addr() IS NULL`, `cluster_name`, `data_directory` attendu, `listen_addresses` vide, PostgreSQL 17, `application_name` non hérité. |
| Contrôles actifs sous `python -O` | Aucun `assert` : chaque contrôle lève `SystemExit`. |
| Destruction limitée à la base jetable | Nom aléatoire `g1h_<hex>` et commentaire propre à l'exécution. `DROP` seulement si ce commentaire correspond, dans `finally`. |
| Périmètre SQL | Liste exacte des 6 migrations et de leurs SHA-256 (sinon arrêt). Après construction : 0 objet lot 3 / M2. |
| Entrées | SHA complet du contrat R4 ; empreinte exacte de l'archive `finance.js`. |

Les **contrôles négatifs** se lancent avec `sh run_negative_controls.sh`, avec les mêmes variables : voir l'en-tête du script. Chacun doit afficher `ARRET_ATTENDU | bases g1h_=0`.

| Contrôle | Entrée invalide | Résultat obtenu |
|---|---|---|
| N1 | Nom de grappe | Arrêt avant toute base |
| N2 | `data_directory` | Arrêt avant toute base |
| N3 | Socket par lien symbolique | Arrêt avant toute base |
| N4 | Répertoire sans socket | Arrêt avant toute base |
| N5 | Migration lot 3 ajoutée | Arrêt avant toute base |
| N6 | SHA R4 abrégé | Arrêt avant toute base |
| N7 | Archive falsifiée | Arrêt avant toute base |

Bilan : **7/7**.

## Résultats de référence (01/12/2026)

Le détail figure dans `MATRIX_006R1_HTTP.md` et `evidence/`.

**Bilan : 304 cas.**
- **298 cas serveur réussis** : C 114, X 60, T 78, M 12, S 6, A 28.
- 6 contrôles d'évaluation par les contrats (K), dont 4 réussis.
- Les 2 « Constat » restants concernent le contrat **3.3 d'origine** : ERR-02 (401 + 42501 traduit `FORBIDDEN`) et R4-08 (réponse neutre réelle traduite `CONTRACT_VIOLATION`). Le contrat R4 `193117f` est conforme : 43/43 instantanés, 0 fuite, 19/19 codes d'authentification et d'autorisation.

**Base jetable :** détruite ; 0 base `g1h_*` résiduelle.

**Environnement d'exécution :** volontairement pollué (`PGOPTIONS`, `PGAPPNAME`, `PGSERVICE`, `PGPASSFILE`, `PGSSLMODE`, et `PGRST_DB_URI`, `DATABASE_URL`, `SUPABASE_DB_URL` pointant vers l'adresse de documentation `203.0.113.1`). Toutes ces variables ont été neutralisées.

**Constats côté serveur, maintenus en réserve :**
- **G1-HTTP-02** : formes non canoniques normalisées (`1e3`, `+7`, ` 42 `), sans écart de valeur ;
- **CAT-01** : relevés de catalogue sans les domaines ;
- **REPL-01** : fonctions `pgcrypto` visibles dans l'OpenAPI anonyme. C'est propre au gabarit local, pas à 006r1.

## Preuves (`evidence/`, expurgées)

Les chemins locaux sont remplacés par `<EXPECT_DATA_DIR>` et `<TMP>`. Les preuves ne contiennent ni jeton, ni secret (le secret JWT est aléatoire et propre au processus, jamais écrit), ni donnée réelle : UUID aléatoires et adresses `@example.invalid`.

| Fichier | Contenu |
|---|---|
| `g1_http_006r1_r4_193117f.json` | Résultat brut complet : identité de la grappe, empreintes, cas, évaluations |
| `run_r4_193117f.log.txt` | Journal de l'exécution nominale |
| `negative_controls.log.txt` | Journal des contrôles N1–N7 |
| `http_006r1_non_member_snapshot.json` | Corps HTTP réel renvoyé à un non-membre, à l'origine de R4-08 |

Les empreintes de tous les fichiers de ce répertoire figurent dans `SHA256SUMS`. Pour vérifier : `sha256sum -c SHA256SUMS`.
