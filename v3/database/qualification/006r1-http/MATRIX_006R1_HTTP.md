# Matrice HTTP autonome 006r1 (G1-HTTP-01) — résultats

Exécution `g1_http_006r1_r4_193117f`, 2026-12-01T15:12:12Z → 2026-12-01T15:12:20Z (UTC). Base jetable `g1h_e8536b185b77` : **détruite** ; bases restantes de ce nom : 0 ; autres bases `g1h_*` : 0.

- Contrat R4 évalué : commit `193117f8bf3336a17e48af495e7d695af4e9c29f` ; SHA-256 des sources : `duoBackend.contract.ts` `621d65ec3ca32758…`, `envelopeMapper.ts` `0beb1abbae7f5c4e…`, `envelopeRead.contract.ts` `310756f3dbf03f6c…`.
- Contrat de comparaison : #26 64a0e0f4ff353c25b2f40ac6844eebb55094b313 (3.3).
- PostgreSQL 170012, grappe `duo-v3-disposable`, socket : True, `listen_addresses` vide, `statement_timeout` effectif `0`, `application_name` `duo-v3-g1-http-006r1`.
- `python3 -O` (`optimize = 1`) ; variables héritées neutralisées : `DATABASE_URL`, `PGAPPNAME`, `PGOPTIONS`, `PGPASSFILE`, `PGRST_DB_URI`, `PGSERVICE`, `PGSSLMODE`, `SUPABASE_DB_URL`.
- PostgREST sha256 `870a77f49508479bc87c5504b6b0c3715c7220926932d916b0d73952b297c617` ; archive `finance.js` sha256 `a83389df7a0b06cb…`.
- Objets lot 3 / M2 : **0** ; catalogue 006r1 `4412d3d70bb9fcf9…` ; RPC `authenticated` : `duo_v3_get_envelope_snapshot(uuid)`, `duo_v3_post_contribution(uuid,numeric,date,text)`, `duo_v3_post_expense(uuid,uuid,numeric,date,text)`, `duo_v3_post_transfer(uuid,uuid,uuid,numeric,text,text)`.
- Domaine `minor_units` : `CHECK (((VALUE = trunc(VALUE)) AND (scale(VALUE) = 0) AND (abs(VALUE) <= '99999999999999999999999999999999999999'::numeric)))`.

| Migration | SHA-256 |
|---|---|
| `20261120092413_duo_v3_ledger_foundation.sql` | `2755fdd4de69d9e9207ad720a581dd0a1a447d4f77cab462b868b4f66bcda3b8` |
| `20261120092416_duo_v3_ledger_integrity.sql` | `438955ec549d01eeb1e5eb0b1f478708170205eada314a83a67515c4a2ada271` |
| `20261120092419_duo_v3_posting_rls.sql` | `5d3b1fc059492b2e01cd60322e5a1ed20c9eaed2dab72244a62f45a0115d3e63` |
| `20261120102820_duo_v3_transfer_hardening.sql` | `185cb02385461ce0cbbc79d707e999bdc8fa440cf0737f02cb57501a6d3f3e7a` |
| `20261121050030_duo_v3_privilege_hardening.sql` | `be7657f33b849d9a549f9bbfa181f381b34026dac1b0f9a2d69105eeb219485d` |
| `20261126120000_duo_v3_financial_model_r1.sql` | `836354d51c72168a91fb76311388ab12b81f8450cd317d102195e0c2a5b90b67` |

## Bilan

| Statut | Nombre |
|---|---|
| Réussi | 302 |
| Constat (R4-08 reproduit sur 3.3) | 1 |
| Constat (ERR-02 reproduit sur 3.3) | 1 |

## C — post_contribution (version 006r1) (114/114 réussis)

| Cas | Libellé | Attendu | EUR | USD | GBP | XAF | XOF | JPY |
|---|---|---|---|---|---|---|---|---|
| C01 | post_contribution chaîne 2^53+1 puis instantané | 200 ; cash_minor '9007199254740993' exact ; 0 nombre JSON | ✅ post=200 snap=200 cash='9007199254740993' | ✅ post=200 snap=200 cash='9007199254740993' | ✅ post=200 snap=200 cash='9007199254740993' | ✅ post=200 snap=200 cash='9007199254740993' | ✅ post=200 snap=200 cash='9007199254740993' | ✅ post=200 snap=200 cash='9007199254740993' |
| C02 | post_contribution nombre JSON 2^53+1 puis instantané | 200 ; cash_minor '9007199254740993' exact ; 0 nombre JSON | ✅ post=200 snap=200 cash='9007199254740993' | ✅ post=200 snap=200 cash='9007199254740993' | ✅ post=200 snap=200 cash='9007199254740993' | ✅ post=200 snap=200 cash='9007199254740993' | ✅ post=200 snap=200 cash='9007199254740993' | ✅ post=200 snap=200 cash='9007199254740993' |
| C03 | post_contribution chaîne 10^38−1 puis instantané | 200 ; cash_minor '99999999999999999999999999999999999999' exact ; 0 nombre JSON | ✅ post=200 snap=200 cash='999999999999999999999999… | ✅ post=200 snap=200 cash='999999999999999999999999… | ✅ post=200 snap=200 cash='999999999999999999999999… | ✅ post=200 snap=200 cash='999999999999999999999999… | ✅ post=200 snap=200 cash='999999999999999999999999… | ✅ post=200 snap=200 cash='999999999999999999999999… |
| C04 | post_contribution 10^38 (hors domaine) | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| C05 | post_contribution « 100.0 » (NUM-01) | HTTP 400 / 23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 |
| C06 | post_contribution « 1.5 » (fraction d'unité mineure) | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| C07 | post_contribution « 1e3 » (normalisé par numeric, G1-HTTP-02) | HTTP 200 | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None |
| C08a | post_contribution « +7 » | HTTP 200 | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None |
| C08b | post_contribution « 42 » avec espaces | HTTP 200 | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None |
| C09a | post_contribution zéro | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| C09b | post_contribution négatif | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| C10a | post_contribution « abc » | HTTP 400 / 22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 |
| C10b | post_contribution chaîne vide | HTTP 400 / 22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 |
| C10c | post_contribution null | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| C11a | post_contribution « NaN » | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| C11b | post_contribution « Infinity » | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| C12 | Instantané après les saisies acceptées (1000 + 7 + 42) : exact, lisible | cash_minor '1049' ; 0 nombre JSON | ✅ snap=200 cash='1049' | ✅ snap=200 cash='1049' | ✅ snap=200 cash='1049' | ✅ snap=200 cash='1049' | ✅ snap=200 cash='1049' | ✅ snap=200 cash='1049' |
| C13 | Idempotence : même clé même montant → même id ; montant différent → 409/23505 | 200 = 200 ; 409 23505 | ✅ 200/200 même=True ; 409 23505 | ✅ 200/200 même=True ; 409 23505 | ✅ 200/200 même=True ; 409 23505 | ✅ 200/200 même=True ; 409 23505 | ✅ 200/200 même=True ; 409 23505 | ✅ 200/200 même=True ; 409 23505 |
| C14 | Contribution datée dans le futur | 400 / 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 |

## X — post_expense (version 006r1) (60/60 réussis)

| Cas | Libellé | Attendu | EUR | USD | GBP | XAF | XOF | JPY |
|---|---|---|---|---|---|---|---|---|
| X01 | post_expense dépense 1200 | HTTP 200 | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None |
| X02 | post_expense dépense 2^53+1 (déficit permis, D-016) | HTTP 200 | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None |
| X03 | post_expense « 100.0 » | HTTP 400 / 23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 |
| X04 | post_expense « 1.5 » | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| X05 | post_expense 10^38 | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| X06 | post_expense zéro | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| X07 | post_expense « abc » | HTTP 400 / 22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 | ✅ 400 code=22P02 |
| X08 | Dépense datée dans le futur | 400 / 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 |
| X09 | Enveloppe d'un autre duo | 409 / 23503 | ✅ 409 23503 | ✅ 409 23503 | ✅ 409 23503 | ✅ 409 23503 | ✅ 409 23503 | ✅ 409 23503 |
| X10 | Instantané après dépenses : dépenses, restant et caisse exacts | realizedExpenses '9007199254742193', remainingBudget '-9007199254692193', cash '-9007199254742193' | ✅ spent='9007199254742193' restant='-9007199254692… | ✅ spent='9007199254742193' restant='-9007199254692… | ✅ spent='9007199254742193' restant='-9007199254692… | ✅ spent='9007199254742193' restant='-9007199254692… | ✅ spent='9007199254742193' restant='-9007199254692… | ✅ spent='9007199254742193' restant='-9007199254692… |

## T — post_transfer via la réserve (78/78 réussis)

| Cas | Libellé | Attendu | EUR | USD | GBP | XAF | XOF | JPY |
|---|---|---|---|---|---|---|---|---|
| T01 | post_transfer enveloppe → réserve 10000 | HTTP 200 | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None |
| T02 | post_transfer réserve → enveloppe 4000 | HTTP 200 | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None | ✅ 200 code=None |
| T03 | post_transfer réserve insuffisante (D-015) | HTTP 400 / 23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 |
| T04 | post_transfer enveloppe insuffisante (pas de déficit par transfert) | HTTP 400 / 23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 |
| T05 | post_transfer même compte | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| T06 | post_transfer devise hors liste | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| T07 | post_transfer devise valide ≠ devise du duo | HTTP 409 / 23503 | ✅ 409 code=23503 | ✅ 409 code=23503 | ✅ 409 code=23503 | ✅ 409 code=23503 | ✅ 409 code=23503 | ✅ 409 code=23503 |
| T08 | post_transfer compte d'un autre duo | HTTP 409 / 23503 | ✅ 409 code=23503 | ✅ 409 code=23503 | ✅ 409 code=23503 | ✅ 409 code=23503 | ✅ 409 code=23503 | ✅ 409 code=23503 |
| T09 | post_transfer « 100.0 » | HTTP 400 / 23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 | ✅ 400 code=23514 |
| T10 | post_transfer « 1.5 » | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| T11 | post_transfer zéro | HTTP 400 / 22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 | ✅ 400 code=22023 |
| T12 | Transfert idempotent ; même clé autre montant → 409/23505 | 200 = 200 ; 409 | ✅ 200/200 même=True ; 409 23505 | ✅ 200/200 même=True ; 409 23505 | ✅ 200/200 même=True ; 409 23505 | ✅ 200/200 même=True ; 409 23505 | ✅ 200/200 même=True ; 409 23505 | ✅ 200/200 même=True ; 409 23505 |
| T13 | Instantané après transferts : réserve et enveloppe exactes, conservation | reserve '6100' ; budgetBalance '43900' ; cash '0' ; 0 nombre | ✅ reserve='6100' env='43900' interne='-6100' cash=… | ✅ reserve='6100' env='43900' interne='-6100' cash=… | ✅ reserve='6100' env='43900' interne='-6100' cash=… | ✅ reserve='6100' env='43900' interne='-6100' cash=… | ✅ reserve='6100' env='43900' interne='-6100' cash=… | ✅ reserve='6100' env='43900' interne='-6100' cash=… |

## M — Unités majeures (saisie) ≠ unités mineures (transport) (12/12 réussis)

| Cas | Libellé | Attendu | EUR | USD | GBP | XAF | XOF | JPY |
|---|---|---|---|---|---|---|---|---|
| M01 | Saisie majeure convertie par parseAmount (archive #7/#11) puis envoyée en mineures ; l'instantané relit la somme exacte | conversions conformes à l'échelle EUR ; cash '2484' | ✅ conversions={'12.34': '1234', '12': '1200', '0.5… | ✅ conversions={'12.34': '1234', '12': '1200', '0.5… | ✅ conversions={'12.34': '1234', '12': '1200', '0.5… | ✅ conversions={'12.34': 'REFUS:Too many decimal pl… | ✅ conversions={'12.34': 'REFUS:Too many decimal pl… | ✅ conversions={'12.34': 'REFUS:Too many decimal pl… |
| M02 | Le serveur ne connaît que les unités mineures : « 12.34 » envoyé tel quel est refusé quelle que soit l'échelle | 400 / 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 | ✅ 400 22023 |

## S — Instantané : devise (6/6 réussis)

| Cas | Libellé | Attendu | EUR | USD | GBP | XAF | XOF | JPY |
|---|---|---|---|---|---|---|---|---|
| S01 | Instantané : devise annoncée | EUR | ✅ EUR | ✅ USD | ✅ GBP | ✅ XAF | ✅ XOF | ✅ JPY |

## A — Authentification, autorisations, exposition (28/28 réussis)

| Cas | Libellé | Attendu | Observé | Statut |
|---|---|---|---|---|
| A01-post_contribution | post_contribution sans JWT (anon) | 401 / 42501 | 401 42501 | Réussi |
| A02-post_contribution | post_contribution JWT expiré | 401 / PGRST301 | 401 PGRST301 | Réussi |
| A03-post_contribution | post_contribution signature invalide | 401 / PGRST301 | 401 PGRST301 | Réussi |
| A04-post_contribution | post_contribution JWT d'un non-membre | 403 / 42501, aucune donnée du duo | 403 42501 {"code":"42501","details":null,"hint":null,"message":"Not authorized for this ho | Réussi |
| A05-post_contribution | post_contribution jeton d'utilisateur anonyme (is_anonymous) | 403 / 42501 | 403 42501 | Réussi |
| A01-post_expense | post_expense sans JWT (anon) | 401 / 42501 | 401 42501 | Réussi |
| A02-post_expense | post_expense JWT expiré | 401 / PGRST301 | 401 PGRST301 | Réussi |
| A03-post_expense | post_expense signature invalide | 401 / PGRST301 | 401 PGRST301 | Réussi |
| A04-post_expense | post_expense JWT d'un non-membre | 403 / 42501, aucune donnée du duo | 403 42501 {"code":"42501","details":null,"hint":null,"message":"Not authorized for this ho | Réussi |
| A05-post_expense | post_expense jeton d'utilisateur anonyme (is_anonymous) | 403 / 42501 | 403 42501 | Réussi |
| A01-post_transfer | post_transfer sans JWT (anon) | 401 / 42501 | 401 42501 | Réussi |
| A02-post_transfer | post_transfer JWT expiré | 401 / PGRST301 | 401 PGRST301 | Réussi |
| A03-post_transfer | post_transfer signature invalide | 401 / PGRST301 | 401 PGRST301 | Réussi |
| A04-post_transfer | post_transfer JWT d'un non-membre | 403 / 42501, aucune donnée du duo | 403 42501 {"code":"42501","details":null,"hint":null,"message":"Not authorized for this ho | Réussi |
| A05-post_transfer | post_transfer jeton d'utilisateur anonyme (is_anonymous) | 403 / 42501 | 403 42501 | Réussi |
| A01-get_envelope_snapshot | get_envelope_snapshot sans JWT (anon) | 401 / 42501 | 401 42501 | Réussi |
| A02-get_envelope_snapshot | get_envelope_snapshot JWT expiré | 401 / PGRST301 | 401 PGRST301 | Réussi |
| A03-get_envelope_snapshot | get_envelope_snapshot signature invalide | 401 / PGRST301 | 401 PGRST301 | Réussi |
| A04-get_envelope_snapshot | Instantané demandé par un non-membre | 200 neutre (period/position null, 0 enveloppe) → FORBIDDEN au contrat ; aucune donnée | 200 {"asOf": "2026-12-01T16:12:19.797932+01:00", "scope": "common", "period": null, "currency": null, "position": null, "envelopes": [], "householdId": "5e8efcd3-c2 | Réussi |
| A06 | Paramètre p_amount_minor absent | 404 PGRST202 | 404 PGRST202 | Réussi |
| A07 | Fonction privée via le schéma duo_v3_private | 406 (schéma non exposé) | 406 PGRST106 | Réussi |
| A08 | Fonction privée appelée dans public | 404 PGRST202 | 404 PGRST202 | Réussi |
| A09 | Écriture directe dans duo_v3_entries | 401/403/405 | 403 42501 | Réussi |
| A10 | Suppression directe de transactions | refus ou 0 ligne | 403 {"code":"42501","details":null,"hint":null,"message":"permis | Réussi |
| A11 | Lecture directe des transactions d'un autre duo | 200 [] | 200 [] | Réussi |
| A12 | Lecture anonyme des transactions | 401 / 42501 | 401 42501 | Réussi |
| A13 | Modification directe d'une période | refus ou 0 ligne | 403 {"code":"42501","details":null,"hint":null,"message":"permis | Réussi |
| A14 | RPC exposées (OpenAPI anonyme) | aucune RPC financière listée pour anon, ou seulement les 4 RPC publiques | 200 rpc=['/rpc/armor', '/rpc/dearmor', '/rpc/gen_random_uuid', '/rpc/gen_salt', '/rpc/pgp_armor_headers', '/rpc/pgp_key_id'] | Réussi |

## K — Évaluation par le contrat (3.3 d'origine / R4) (4/6 réussis)

| Cas | Libellé | Attendu | Observé | Statut |
|---|---|---|---|---|
| K01-orig | Instantanés 006r1 HTTP lus par le contrat orig (fromSqlEnvelopeSnapshot) | 100 % conformes à l'attendu (valides ; non-membre → FORBIDDEN) | 42/43 ; écarts=[('snap-stranger', 'CONTRACT_VIOLATION $.currency: valeur hors énumération (null)')] | Constat (R4-08 reproduit sur 3.3) |
| K02-orig | Erreurs HTTP traduites par errorFromPostgrest (orig) : message public, aucune fuite | 0 fuite | 200 erreurs ; codes=['FORBIDDEN', 'IDEMPOTENCY_MISMATCH', 'NOT_FOUND', 'SERVER', 'SESSION_EXPIRED', 'VALIDATION'] ; fuites=0 | Réussi |
| K03-orig | Erreurs d'authentification et d'autorisation : code attendu (orig) | UNAUTHENTICATED / SESSION_EXPIRED / FORBIDDEN conformes | 14/19 conformes ; écarts=[('err-222', 401, 'UNAUTHENTICATED', 'FORBIDDEN'), ('err-227', 401, 'UNAUTHENTICATED', 'FORBIDDEN'), ('err-232', 401, 'UNAUTHENTICATED', 'FORBIDDEN'), ('err-237', 401, 'UNAUTH… | Constat (ERR-02 reproduit sur 3.3) |
| K01-r4 | Instantanés 006r1 HTTP lus par le contrat r4 (readEnvelopeSnapshot, contexte complet) | 100 % conformes à l'attendu (valides ; non-membre → FORBIDDEN) | 43/43 ; écarts=[] | Réussi |
| K02-r4 | Erreurs HTTP traduites par errorFromPostgrest (r4) : message public, aucune fuite | 0 fuite | 200 erreurs ; codes=['FORBIDDEN', 'IDEMPOTENCY_MISMATCH', 'NOT_FOUND', 'SERVER', 'SESSION_EXPIRED', 'UNAUTHENTICATED', 'VALIDATION'] ; fuites=0 | Réussi |
| K03-r4 | Erreurs d'authentification et d'autorisation : code attendu (r4) | UNAUTHENTICATED / SESSION_EXPIRED / FORBIDDEN conformes | 19/19 conformes ; écarts=[] | Réussi |

## Traduction des erreurs HTTP par les deux contrats

**3.3 d'origine — `errorFromPostgrest(e)`** — instantanés conformes : 42/43 ; erreurs : 200 ; fuite de message brut : 0 ; hors catalogue public : 0.

| SQLSTATE / code PostgREST | HTTP | Code du contrat | Occurrences |
|---|---|---|---|
| `22023` | 400 | `VALIDATION` | 102 |
| `22P02` | 400 | `VALIDATION` | 18 |
| `23503` | 409 | `NOT_FOUND` | 18 |
| `23505` | 409 | `IDEMPOTENCY_MISMATCH` | 12 |
| `23514` | 400 | `VALIDATION` | 30 |
| `42501` | 401 | `FORBIDDEN` | 5 |
| `42501` | 403 | `FORBIDDEN` | 6 |
| `PGRST202` | 404 | `SERVER` | 1 |
| `PGRST301` | 401 | `SESSION_EXPIRED` | 8 |

**R4 — `errorFromPostgrest(e, { httpStatus })`** — instantanés conformes : 43/43 ; erreurs : 200 ; fuite de message brut : 0 ; hors catalogue public : 0.

| SQLSTATE / code PostgREST | HTTP | Code du contrat | Occurrences |
|---|---|---|---|
| `22023` | 400 | `VALIDATION` | 102 |
| `22P02` | 400 | `VALIDATION` | 18 |
| `23503` | 409 | `NOT_FOUND` | 18 |
| `23505` | 409 | `IDEMPOTENCY_MISMATCH` | 12 |
| `23514` | 400 | `VALIDATION` | 30 |
| `42501` | 401 | `UNAUTHENTICATED` | 5 |
| `42501` | 403 | `FORBIDDEN` | 6 |
| `PGRST202` | 404 | `SERVER` | 1 |
| `PGRST301` | 401 | `SESSION_EXPIRED` | 8 |
