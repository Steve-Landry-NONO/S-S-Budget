# 006r1 — Addendum au dossier GO/NO GO, 1 décembre 2026

Décisions propriétaire du 01/12 : R4 sur branche indépendante et PR draft après tests complémentaires ; harnais HTTP autonome sur autre PR ; addenda et archive historique autorisés ; activation réelle de reconcileUncertain interdite ; NO GO DEV maintenu ; Quality Pass Figma autorisé. Score officiel 53,81 %.

Complète le dossier 006R1_GO_NOGO.md gelé dans #23 (16deec8435fa1334482c84d36d50773759f73e97), sans retirer d'exigence. Aucun accès DEV ni migration autorisé par ce texte.

## État des portes
| Porte | État |
|---|---|
| G1 | Ouverte : G1-SQL qualification HTTP locale autonome rapportée conforme ; G1-CONTRAT R3 non conforme, R4 candidat en attente de tests complémentaires, publication et revue |
| G2 | Remplie le 27/11, #24 06355edd et #25 f086090b, CI runs 46007770260, 46019415562, 46019419497, 46007772443 |
| G3/G4/G9 | Jour J, contrôles et fenêtre exclusive |
| G5/G6 | Remplies localement pour les arbres qualifiés |
| G7 | Partielle : PostgREST 12.2.3 local ; HTTP R3 75/75 (RPC M2), autonome 006r1 298/298 serveur, campagne globale 302/304, deux constats contrat 3.3 ; version DEV à relever |
| G8 | Partielle : 22/22 × 3 local ; export et restauration de l'état réel DEV non effectués |
| G10 | Autorisation écrite de migration absente |

Source Claude : duo-v3-r4-006r1-http-2026-12-01.zip, SHA256 db1f01c622cd549dda68a563a62b4fe6209606c563ffb5f34b661dde2ef04af4, manifeste vérifié. Résultats locaux rapportés, pas de rejeu indépendant PostgreSQL. 001–005 + 006r1 seulement, zéro objet lot3/M2, quatre RPC et six devises. M2 redéfinit post_contribution/post_expense ; 75/75 ne qualifiait pas leurs versions 006r1 ni post_transfer. R4 133/133 et tsc strict sources/tests rapportés. G1-ISO-01 : harnais corrigé, cinq tests négatifs sous python -O rapportés.

## G8 — protocole prioritaire
1. En lecture seule, après autorisation distincte, relever plan/sauvegardes H1, versions PostgreSQL/outils H2/H3, PostgREST G7. Aucun PITR payant supposé ; aucun coût autorisé.
2. Exporter rôles, schéma et données en trois fichiers via CLI figée vérifiée ; manifeste SHA-256 ; relever dev_state_check avant écriture (attendu f421a30206151d95999d5c6eb54196cd).
3. Restaurer effectivement dans une réplique locale jetable, comparer empreinte source et empreinte étendue incluant domaines, exécuter suites pertinentes. Export valide uniquement après restauration.
4. Arrêt G8-R4 si duo existant ou donnée métier : absence de période ouverte après migration (55000). Aucune migration d'un environnement peuplé.
5. Contrôle séparé CAT-01 : domaine minor_units, CHECK VALUE = trunc(VALUE), scale(VALUE)=0, abs(VALUE)<=99999999999999999999999999999999999999. Le catalogue et dev_state_check d'origine ignorent les domaines.
6. Fenêtre exclusive, vérification checksum jour J, export récent et contrôles pré/post, autorisation G10 distincte. Version cible 20261126120000_duo_v3_financial_model_r1.sql SHA256 836354d51c72168a91fb76311388ab12b81f8450cd317d102195e0c2a5b90b67. Procédure CLI à qualifier, aucune exécution distante à ce stade.

D1–D7, A-01–A-12, R-02/R-03, ERR-02 (R3), CAT-01, G8-R4 maintenues. R4-LIM-04 : bornes offsets exactInstant ; R4-LIM-05 : consultation indisponible interrompt les constats d'absence. R4-LIM-01–03 maintenues. Pas de réémission réelle automatique via reconcileUncertain avant preuve serveur de statut/idempotence durable et arbitrage. #28 inchangée. Aucun secret ou donnée réelle dans le dépôt public.
