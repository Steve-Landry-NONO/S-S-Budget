# Politique de compatibilité

- **Versionnement** : semver dans `ENVELOPE_CONTRACT_VERSION`. Le dossier `v3/` porte la version majeure.
- **Majeure** : retrait ou renommage d'un champ, ou changement de sens. Exemple : `actualBalance` → `realAvailable` en v3. Nouveau dossier, ancienne version maintenue jusqu'à la migration des écrans.
- **Mineure** : ajout d'un champ ou d'un état de `Capability`, ou nouveau code d'erreur. Les clients doivent traiter un état ou un code inconnu comme `not_available` ou `SERVER`.
- **Correctif** : correction de mapper sans changement de forme.
- Les **fixtures SQL** sont régénérées à chaque modification de migration. Toute différence de valeur fait échouer `sqlFixtures.test.ts`.
- La **3.1.0-candidate** ajoute à la 3.0.0 : `expectedContributionsState`, `expectedByMember`, `ProtectionState.lift_pending` et sept codes d'erreur à indice.
- La **3.2.0-candidate** (26/11, durcissement REV-01 à REV-07, G6, G7, G9) :
  - **rupture** `DuoSnapshot.forecast`, `upcomingContributions`, `plannedExpenses` : `Money` → `Capability<Money>` (REV-07) ;
  - **rupture** le mapper refuse les nombres JSON (`CONTRACT_VIOLATION`) : il exige les migrations corrigées (REV-01) ; les réponses publiées sont conservées dans `fixtures/legacy-published-df41563/` ;
  - **rupture** `envelopeCacheKey` inclut toujours l'utilisateur et la période (REV-04) ; `EnvelopeCache` purge à la déconnexion, à la révocation et au départ ;
  - **ajout** `Capability.partial`, `NotAvailableReason.integrity_incident`, `EnvelopeListSnapshot.integrity` et `viewerUserId`, codes `CONTRACT_VIOLATION` et `SPACE_NOT_INITIALIZED` ;
  - **ajout** commandes `reallocateBudget`, `moveRealFunds`, `setEnvelopeProtection`, `getContributionReleasePlan`, `mySpaces`, `createPersonalSpace`, `signOut` ; `transfer` déprécié (alias de `reallocateBudget`) ;
  - `fromSqlFundsSnapshot(raw, { viewerUserId, scope })` : l'ancienne forme `(raw, scope, owner)` reste acceptée ; l'espace annoncé par le serveur prime.
- La **3.3.0-candidate** (27/11, R2-02) :
  - **rupture** `EnvelopeCache` est lié à une session (`openSession` / `closeSession`) ; `put(snapshot)` est **supprimé** ;
    toute écriture passe par `beginRead(duoId, scope)` (avant l'appel réseau) puis `commit(ticket, snapshot)` (au retour) ;
  - une réponse arrivée après déconnexion, révocation, changement de compte, **reconnexion du même compte** ou perte d'appartenance
    est refusée avec un motif (`CacheRejection`) ; une version plus ancienne n'écrase jamais une plus récente ;
  - `get(duoId, scope, periodId)` ne lit que pour la session courante ; `onSyncEvent(e)` n'a plus de paramètre utilisateur ;
  - perte d'appartenance : purge et refus des lectures jusqu'à `membershipConfirmed(duoId)` (nouvel épisode confirmé par le serveur).
- **Clés de cache** : `envelopes:v3:<utilisateur>:<duo>:<espace>:<période>`, jamais partagées entre espaces, utilisateurs ni périodes.
- **3.4.0-candidate (R4, 01/12/2026, non publiée, sous revue indépendante)** — corrections C26 (principe recommandé par la revue du 01/12) et R4 :
  - **rupture** `sumCapabilities(xs, empty?)` : liste vide SANS élément neutre → `TypeError` (R4-01) ; plus de zéro implicite ;
  - **rupture** validations d'exécution : entier canonique (« -0 » refusé), dates calendaires réelles, `asOf` ISO 8601 complet,
    `ledgerVersion` ≥ 0 ; contrôle valeur à valeur des définitions SQL de `funds_snapshot_all` (trésorerie = non affectés + affectés si
    `invariantHolds`, Σ `realAvailable` = affectés du duo, `unfundedTarget`, `remainingBudget`, drapeaux) → `CONTRACT_VIOLATION` ;
  - **rupture** contexte de session explicite : `scope` serveur exigé ; forme historique `personal` sans propriétaire refusée ;
    source 006 limitée à l'espace commun ;
  - **ajout** chemin réel `readFundsSnapshot` / `readEnvelopeSnapshot` (`AuthenticatedReadContext` obligatoire : UUID de session,
    espace, `expectedDuoId`, `expectedPeriod` = `{ periodId }` ou `'server_current'`) ; `fromSql*` conservés pour fixtures/outils (R4-03) ;
  - **rupture** cache : `commit` renvoie `CommitResult` = `'stored' | 'stored_stale' | CacheRejection` ; nouveaux refus
    `ambiguous_same_version`, `superseded_by_incident` ; `commitForDisplay` (R4-02) ; départage exact à version égale par
    `exactInstant` (nanosecondes, fuseaux normalisés ; R4-04) ; incident → entrées du duo retirées, `get` → null,
    `integrityState(duoId)` (R4-07) ;
  - **ajout** `errorFromPostgrest(e, { httpStatus })`, `PGRST302`, `transportFailure(sent)`, `reconcileUncertain` /
    `RECONCILE_POLICY` (R4-05 : absence momentanée insuffisante, même clé uniquement, jamais un autre auteur) ;
  - **correction** R4-08 (constat de la qualification HTTP autonome 006r1, 01/12) : la réponse neutre réelle servie à un non-membre
    (`period`, `position` et `currency` à `null`) aboutit à `FORBIDDEN` et non plus à `CONTRACT_VIOLATION` ; aucun assouplissement
    pour un espace initialisé (devise nulle ou inconnue → `CONTRACT_VIOLATION`) ; fixture `fixtures/http_006r1_non_member_envelope.json` ;
  - **élargissement non cassant** `EnvelopeCache.onSyncEvent` accepte le champ `reason` de tout `SyncEvent` publié (le contrôle
    `tsc --strict` étendu aux tests le refusait) ;
  - **correction** R4-LIM-04 : `exactInstant` borne les composantes du décalage (heures 00–23, minutes 00–59, RFC 3339) ;
    hors bornes → `null`, donc départage refusé (`ambiguous_same_version`) ;
  - **correction** R4-LIM-05 : `status_unavailable` interrompt la série des constats d'absence (compteur remis à zéro) ;
  - **interdiction** R4-INT-01 : `reconcileUncertain` interdit en environnement réel (`RECONCILE_REAL_ENVIRONMENT`,
    `assertReconcileEnvironment`, `ReconcileForbiddenError`, `ReconcilePolicy.environment`) tant que le serveur ne garantit
    ni la consultation du statut ni l'idempotence durable ; `RECONCILE_POLICY` est désormais gelé (`Object.freeze`) ;
  - **archive historique** : non dupliquée ; sources inertes sur `main` (`docs/legacy/finance-core-pr7-pr11/*.js.txt`) ;
    `c26.hist.test.ts` n'est exécuté que sur rejeu explicite (`HIST_FINANCE`), sinon sauté avec motif ;
  - **consommateurs vérifiés (01/12)** : aucun import du contrat dans #28 `8ef2abdb` ni #30 `98f030a5` (documents seulement) ;
    seul consommateur de code : l'outil de qualification `v3/database/qualification/postgrest/eval_contract.ts` (#23/#25), qui
    n'utilise que `validateSqlFundsSnapshot`, `validateSqlEnvelopeSnapshot`, `errorFromPostgrest(e)` (forme à un argument
    conservée) et `PUBLIC_MESSAGES` — tous compatibles ;
  - **tests** : 133 acquis = 64 d'origine inchangés + 39 C26 (dont C26-01e renforcé par R4-07) + 6 historiques + 24 régressions
    R4 (R4-01 à R4-08) ; + 10 tests ciblés `r4.lim.test.ts` (R4-LIM-04, R4-LIM-05, R4-INT-01). Rejeu local complet (avec
    `HIST_FINANCE`) : 143/143. CI : 137 réussis + 6 historiques sautés avec motif (archive inerte, aucune copie sur la branche).
