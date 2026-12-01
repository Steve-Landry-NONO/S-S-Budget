# Revue indépendante — couverture historique et G1, 1 décembre 2026

Statut : audit statique partiel, aucune exécution nouvelle, aucune autorisation de migration ou fusion technique. Maturité officielle 53,81 %. Référence : CLOSURE_2026-11-27.md et D1–D7.

## Références inspectées
#6 c87f4ad6a14ea61b6fba22a3a20d5a7cf54782d0 ; #7 f3e71d3e6019e1db79e11077e786a04ca810a2ba ; #8 2e28a43cdcf5b93a3d15ccfe52b0e99598aa13eb ; #9 013c12216f4bdf87bc024524d48c277a3fa92ccd ; #11 22aee4a06eb6a8cbd48d1cf370930cc65a2cd367 ; #25 f086090bfa801765ce9cfff880d7a2b496b532a9 ; #26 64a0e0f4ff353c25b2f40ac6844eebb55094b313.
Arbres Git non tronqués. Source lue directement via GitHub. Les résultats JSON sont des preuves rapportées archivées, pas des tests rejoués.

## Couverture historique
| PR | Source / règle | Successeur / preuve | Reste |
|---|---|---|---|
| #6 | docs/architecture/CLOUD_MULTI_DUO_V3.md | main docs/legacy/CLOUD_MULTI_DUO_V3_ORIGINAL_2026-11-19.md, blob identique ea8f29703a580485d76811b3c50108127a6f2d0b | vérifier exigences et conserver SQL draft 45f76a3cea4c01171f2223e3bce8ec8fdaeec5fd |
| #8 | v3/database/SECURITY_GATE.md | main docs/legacy/SECURITY_GATE_ORIGINAL.md, blob identique ca82fdfd6460f9f87c7b8ca3cf43bafec1cb3bb5 | mapper schema.review.sql e94ce2e035b7d1b68022317f9c7e6f0cbcac4c46 et toutes portes |
| #7/#11 | 6 + 5 tests finance historiques | voir matrice ci-dessous | parseAmount, formatAmount, six devises, limites exactes, UX aperçu |
| #9 | LEDGER_README.md, 3 scripts SQL | lot1_post006_specs.json / variante F3, suites lot2/M2 | mapper fixture originale, concurrence et confidentialité intégrale |
| #12 | 13 fichiers, ancêtre #23 selon revue précédente | pile R3 | jamais fusionner seule ; clôture après #23 |
| #3/#14/#15 | ancêtres #28 selon revue précédente | candidat 8ef2abdb | recette native, couverture fonctionnelle |
| #4 | 7 chemins présents #28 dont 1 identique | 32 assertions Android CI | 6 fichiers évolués : comparaison sémantique |
| #22 | stratégie produit | A-12 | différée |

### Règles historiques #7/#11
Sources : v3/core/finance.test.js et finance.edge.test.js. Successeurs : #25 v3/database/tests/lot2_specs.json, qualification/006r1/variants/generated/lot2_variante_CF05_specs.json, qualification/funds/test_funds_final.py (préfixe v3/database).
| Règle | Correspondance | Limite |
|---|---|---|
| D-013 | lot2 R01, M2 FB-13 | preuve source, pas rejeu |
| D-014 | lot2 R02, M2 FB-09 | réserve budget distincte du non affecté réel |
| D-015 | lot2 R08/R09/S06, M2 FB-04 | conservation et refus insuffisance ; vérifier toutes bornes historiques |
| D-016 | M2 FB-07/08 | avertissement avant confirmation UI non démontré |
| D-017 | lot2 R03, M2 FB-13 | report négatif conservé |
| D-018 | lot2 R04/R11 | déficit supérieur à allocation |
| Précision | lot1 R07a-e/R16, domaine SQL minor_units, contrat chaînes | pas équivalence parseAmount/formatAmount |
| Six devises | historiques EUR USD GBP XAF XOF JPY, échelles 2/2/2/0/0/0 | couverture complète à démontrer ; ne pas assimiler fixtures EUR/USD/XAF aux six |
| Formats | historique refuse 1.001, 1e3, +1, 01, espaces, virgule, NaN, Infinity, vide, points incomplets, --1, 0x10, nombres JS ; accepte -0.00 et 0.1 | distinguer saisie majeure et transport mineur ; conserver tests, ne pas introduire nouvelles règles sans arbitrage |
| Grands montants | historique BigInt ±123456789012345678901234567890 | limites SQL 38 chiffres, vérifier round trip et dépassements |

#9 : lot1 L01–L07 équilibre, lignes, FK composite, immutabilité ; L08–L11 contre-passations ; S01–S10/S12–S13 RLS et refus directs ; R02–R04/R18 idempotence ; R05–R06/R11–R15 droits ; S11a/b retrait. L10b remplacé dans F3 par refus amont de compte autre devise. Attention R01–R04 anciens transferts cash→enveloppe nécessitent variantes réserve, R21 refus transition 006 ; pas équivalence littérale. Exceptions historiques conservées, dont S11c/M01/P01/T03 selon périmètre. M2 FB-04/07/08/09/13 couvrent séparation des livres, déficit et reports. JSON final_s3_funds_run1.json annonce 30 réussis, non rejoué.

## G1 — revue partielle
- NUM-01 : #25 supabase/migrations/20261126120000_duo_v3_financial_model_r1.sql lignes 986–996 : domaine numeric sans typmod, trunc, scale=0, borne 38 chiffres, conversion des colonnes. Vérifier exhaustivement les interfaces RPC, casts avant validation, rollback et comparaison R2/R3. Ne pas déclarer G1 close.
- R2-02 : #26 v3/contracts/duo-backend/v3/envelopeRead.contract.ts, contrat 3.3.0-candidate : session unique, epoch purge, membershipEpoch, ticket avant lecture ; 11 tests cache.r2-02.test.ts dont révocation, reconnexion, départ, version ancienne, cible incohérente. Raccordement réel et cache persistant non prouvés.
- R2-03 : #25 v3/database/tools/dry_run_migration.py : socket Unix, paramètres fermés, environnement libpq neutralisé, contrôle de transaction, base aléatoire jetable ; ne jamais lancer sur DEV. Qualification adverse 45/45 rapportée, pas rejouée. Revue exhaustive du parseur et limites restante.
- G8-R4 : 006r1 lignes 586/1353 refus 55000 si absence période ouverte. Maintenir blocage D2. G8 opérationnelle non remplie.
- ERR-02/CAT-01 maintenues ; G1 ouverte, G2/G5/G6 remplies, G7/G8 partielles, G10 ouverte, G3/G4/G9 jour J.

## Suite
1. Cartographier chaque test historique et les équivalences sémantiques restantes ; archiver les sources exactes sans réintroduire de SQL exécutable dans migrations.
2. Comparer les diffs R2/R3 exacts et l'intégralité des corrections REV-01–08, preuves de qualification ; pas de nouvelle campagne sans motif.
3. Préparer recette interne #28 (N01–10 + REC-01–12) et G8 sur PC personnel ; Ubuntu disque 99% au dernier diagnostic. Pas d'installation sur PC professionnel sans autorisation.
4. S3 conception seulement #30. Aucune clôture historique avant couverture et autorisation. Aucun accès Supabase DEV, modification candidat, CI déclenchée, fusion technique ou changement de maturité.

## Complément G1 — comparaison exacte R2/R3, 01/12
Comparaisons API des véritables R2 publiées vers R3 : #23 691db7f→16deec8 +11/0, #24 647f35d→06355ed +15/0, #25 c507e84→f086090 +19/0, #26 9f221bb→64a0e0f +2/0. Dix chemins modifiés pour chacune des trois PR SQL, onze pour #26. Diff SQL 006r1 : seule modification fonctionnelle scale(value)=0 dans CHECK du domaine minor_units, avec deux lignes de commentaire. Lot3, M2 et rollback non modifiés par rapport à R2 dans leurs PR respectives. Blobs Git identiques sur les branches concernées : 006r1 900423dff71d57fc6868359edfa0511ec1e26a9e (#23–25), lot3 c57b4ad9f5c3f6542630d16fff1d71ac9a4af3d3 (#24–25), M2 b25d2c987c1ac908015a2247cbc69ddf2ad9532d (#25), rollback df8b2d00915628f0e9e18405af4df0172c838553 (#23–25). Harnais HTTP 40eab024ced7d7af4d393db070433efa8a8148f9, dryrun 81064e977751738116c06e8efe7bfb6adfc7d933 identiques #23–25. Ce sont des SHA Git de blobs, non des SHA256 de fichiers.
### Écarts documentaires et opérationnels à corriger avant G1/DEV
- G1-DOC-01 : 006R1_GO_NOGO.md dans #23 est daté prépublication : G2 non remplie, R3 local. Main et preuve CI ultérieure prévalent, ne pas modifier le candidat gelé. Préparer addendum de procédure.
- G1-HTTP-01 : pgrst_qualify.py charge tous les SQL 2026*.sql du répertoire, active les fonds et appelle duo_v3_move_funds/get_funds_snapshot. Les 75/75 rapportés concernent la pile complète #25, non une qualification HTTP autonome de #23. N13 vérifie une RPC d'enveloppes dans la pile complète. Définir une sous-suite 006r1 autonome si exigée par G7 ; pas de nouveau test avant justification.
- G1-HTTP-02 : protocole accepte côté serveur notation exponentielle, +7 et espaces normalisés ; distinction explicite avec saisie canonique côté client. Conserver parseAmount historique #7/#11 au S4 et vérifier six devises. ERR-02 maintenue (401/42501 ambigu).
- G1-OPS-01 : 006R1_PROCEDURE_DEV.md mentionne supabase db push ; risque d'appliquer plusieurs migrations si répertoire non isolé. Avant autorisation, choisir procédure versionnée qui démontre que seule 006r1 est en attente et appliquée, avec empreinte exacte et registre cohérent. Aucun db push aujourd'hui.
- G1-OPS-02 : GO/NO GO §6 et procédure historique à harmoniser avec G8 : export rôles, schéma, données, restauration effective locale, contrôles explicites des domaines CAT-01 et arrêt G8-R4 ; ne pas supposer point de restauration payant disponible.
- G1-ISO-01 : harnais HTTP exige chemin absolu existant mais ne reprend pas toutes les gardes socket du dryrun ; examiner neutralisation libpq, options URI, marqueur de grappe et destruction avant exécution sur machine personnelle. Utiliser uniquement une grappe dédiée jetable ; ne pas assimiler qualification locale à garantie générale.
Verdict : G1 reste ouverte ; comparaison et identité des blobs confirmées, revue intégrale des patches outils/contrat, résultats bruts et correctifs documentaires à terminer. G2/G5/G6 acquises selon dossier, G7/G8 partielles. Aucun changement de candidat, CI lancée, accès DEV ou migration. Maturité 53,81 %.

## Complément — revue contrat #26 v3.3, 01/12
Sources : docs/INDEPENDENT_REVIEW_23_26_2026-11-26.md sur main et #26 64a0e0f4ff353c25b2f40ac6844eebb55094b313, v3/contracts/duo-backend/v3/{hardening.test.ts,cache.r2-02.test.ts,envelopeMapper.ts,envelopeRead.contract.ts,duoBackend.contract.ts,COMPATIBILITY.md,ERRORS.md}. Inspection statique, pas de rejeu.
REV-01 : chaînes entières, refus nombres JSON, tests EUR/USD/XAF, six devises déclarées MINOR_DIGITS (GBP/XOF/JPY à tester), NUM-01 SQL confirmé. REV-02 : mock deux auteurs, replay et lookup propres, charge différente refusée. REV-03 : incident serveur masque fonds et refus cache ; limites ci-dessous. REV-04 : session/epoch/appartenance et clé période, onze tests dédiés ; limites ci-dessous. REV-05 : forecast contributions_only partiel explicite. REV-06 : lift_pending protégé, double accord testé dans mock. REV-07 : Capability pour forecast/upcomingContributions/plannedExpenses, pas de Money fictif. REV-08 : outil jetable inspecté précédemment, limites ISO-01. Aucun de ces constats ne valide raccordement réel.
### Nouveaux cas à reproduire sur copie isolée (hypothèses statiques, pas de nouvelle qualification)
- C26-01 P0 : envelopeMapper.ts:143-178 et envelopeRead.contract.ts:189,228-237. sumCapabilities([]) retourne available('0'), donc un groupe vide d'enveloppes protégées/hors protection, ou un duo vide, peut afficher zéro disponible lorsque fonds non activés ou incident ; vérifier agrégats vides, conserver zéro uniquement si capacité réellement disponible. Incident reçu ne purge pas entrée antérieure dans commit ; vérifier que l'UI ne réaffiche pas un ancien instantané comme actuel après incident.
- C26-02 P0 : envelopeRead.contract.ts:181-222. invalidateDuo marque seulement entrées présentes stale, sans invalider tickets en vol. Cas à tester : réponse lue avant snapshot.stale/period_closed, événement puis commit ; ancienne version peut être stockée sans entrée plus récente et get indique offline_cache plutôt que stale. Tickets ne fixent pas période, risque d'affichage à contrôler dans adaptateur. Ne pas confondre avec R2-02 logout/revocation corrigé.
- C26-03 P0 avant raccordement : envelopeMapper.ts:70,131-142,181. scope absent accepté, fallback unknown-viewer legacy, identité propriétaire dérivée du contexte local. Vérifier contexte authentifié obligatoire, scope/duo/période attendus et absence de fallback legacy dans adaptateur réel ; conserver fixtures legacy explicitement isolées. Pas une fuite serveur reproduite.
- C26-04 P0 : envelopeMapper.ts:143 se fie au booléen invariantHolds. Tester incohérence numérique alors que booléen true, en tenant compte des définitions SQL et cas de report ; checkEnvelopeIdentities est prévu pour tests, ne pas inventer une autre comptabilité. Définir rejet/incident approprié sans recalcul UI des soldes.
- C26-05 P1 : sumCapabilities conserve seulement missing du premier partiel ; tester union des composantes manquantes si deux valeurs partielles compatibles. Valider dates réelles et bornes/version non négative selon contrat exact ; distinguer agrégats potentiellement au-delà de 38 chiffres des montants d'écriture. Tests six devises et parseAmount historiques à préserver.
- ERR-02 : duoBackend.contract.ts:199-220 mappe 42501 via texte brut sans statut HTTP, contrairement au principe documentaire. Clarifier HTTP 401/403 et comportement session, messages publics stables ; aucun retry financier automatique après résultat inconnu (même clé + lookup statut et contexte session).
- COMPAT : COMPATIBILITY.md décrit plusieurs ruptures en versions mineures candidates 3.2/3.3 ; avant intégration réelle versionner explicitement et tester consommateurs. Pour S3, utiliser contrat 3.3 exact sur fixtures et ne pas modifier #28.
Verdict : GO conception/recette isolée sur fixtures avec restrictions ; NO GO connexion réelle et fusion #26. G1 reste ouverte. Proposer mission Claude ciblée de reproduction et recommandations, sans push ni changement candidats. Maturité 53,81 %.
