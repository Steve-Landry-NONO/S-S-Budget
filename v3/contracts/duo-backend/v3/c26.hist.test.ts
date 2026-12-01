// Mission 3 — préservation des règles financières historiques #7 / #11 (v3/core/finance.js, 22aee4a) face au contrat R3 #26.
// Distingue : SAISIE en unités majeures (parseAmount historique, aucun successeur R3), TRANSPORT en unités mineures (chaînes
// d'entiers du contrat), AGRÉGATION (BigInt, sumCapabilities). Données fictives. node --test c26.hist.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { MINOR_DIGITS, DuoError } from './duoBackend.contract.ts';
import { validateSqlFundsSnapshot } from './envelopeMapper.ts';
import { sumCapabilities, available } from './envelopeRead.contract.ts';

// Sources historiques : archive INERTE publiée sur main (3256e88) sous docs/legacy/finance-core-pr7-pr11/*.js.txt — octets
// d'origine, non exécutables en place, AUCUNE copie sur cette branche. Rejeu explicite seulement : copier finance.js.txt dans un
// répertoire jetable sous le nom finance.js, puis HIST_FINANCE=/chemin/jetable/finance.js node --test c26.hist.test.ts.
// Sans HIST_FINANCE, ces 6 tests sont SAUTÉS avec motif (jamais réputés réussis) ; le moteur historique n'est jamais chargé.
const HIST = process.env.HIST_FINANCE;
const HIST_SKIP = HIST ? false : 'HIST_FINANCE absent : archive historique inerte (docs/legacy sur main), rejeu manuel uniquement';
let finCache: any = null;
const finLazy = () => (finCache ??= createRequire(import.meta.url)(HIST!));
const fin: any = new Proxy({}, { get: (_t, k) => finLazy()[k] });
const raw = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/sql_${n}.json`, import.meta.url), 'utf8'));
const SIX = { EUR: 2, USD: 2, GBP: 2, XAF: 0, XOF: 0, JPY: 0 } as const;
const transportAccepts = (s: string) => { const r = raw('partial_funding'); r.household.budgetReserve = s;
  try { validateSqlFundsSnapshot(r); return true; } catch (e) { if (e instanceof DuoError && e.code === 'CONTRACT_VIOLATION') return false; throw e; } };

test('H-01 · échelles : historique (CURRENCY_SCALE) = contrat (MINOR_DIGITS) pour les six devises', { skip: HIST_SKIP }, () => {
  for (const [c, d] of Object.entries(SIX)) { assert.equal(fin.scaleFor(c), d, c); assert.equal((MINOR_DIGITS as any)[c], d, c); }
  assert.deepEqual(Object.keys(MINOR_DIGITS).sort(), Object.keys(SIX).sort());
});
test('H-02 · saisie majeure → mineure (historique) → transport contrat : aller-retour exact, six devises, ±10^29', { skip: HIST_SKIP }, () => {
  for (const c of Object.keys(SIX)) for (const m of [0n, 1n, -1n, 123456789012345678901234567890n, -123456789012345678901234567890n]) {
    const major = fin.formatAmount(m, c); const minor = fin.parseAmount(major, c);
    assert.equal(minor, m); assert.ok(transportAccepts(minor.toString()), `${c} ${minor}`);
  }
});
test('H-03 · formats refusés à la SAISIE (historique) ; au TRANSPORT seules les chaînes d’entiers canoniques passent', { skip: HIST_SKIP }, () => {
  for (const s of ['1.001', '1e3', '+1', '01', ' 1', '1 ', '1,20', 'NaN', 'Infinity', '', '.', '1.', '--1', '0x10']) {
    assert.throws(() => fin.parseAmount(s, 'EUR'), s); assert.equal(transportAccepts(s), false, `transport ${s}`);
  }
  assert.equal(fin.parseAmount('-0.00', 'EUR'), 0n); assert.equal(fin.parseAmount('0.1', 'EUR'), 10n);   // saisie : -0.00 → 0, 0.1 → 10
  assert.equal(transportAccepts('0.1'), false);                                                         // transport : décimal refusé
});
test('H-04 · zéro négatif au transport : la saisie historique le normalise en 0 ; le contrat 3.3 accepte « -0 » (C26-05)', { skip: HIST_SKIP }, () => {
  assert.equal(fin.parseAmount('-0', 'EUR'), 0n);
  // Observation, pas une règle : imprimée dans le rapport. true sur 64a0e0f, false sur la copie corrigée.
  console.log(`# H-04 transport « -0 » accepté = ${transportAccepts('-0')}`);
});
test('H-05 · agrégation : BigInt exact au-delà de 2^53 et de 38 chiffres (sumCapabilities)', { skip: HIST_SKIP }, () => {
  const big = '9'.repeat(38);
  assert.deepEqual(sumCapabilities([available(big), available(big), available('-1')]), available((2n * BigInt(big) - 1n).toString()));
});
test('H-06 · règles D-013…D-018 historiques toujours vraies au SHA #11 (rejouées ici, arithmétique pure)', { skip: HIST_SKIP }, () => {
  assert.deepEqual(fin.closeEnvelope({ balance: 8000n, carryPositive: false }), { nextPeriodCarry: 0n, toUnallocatedReserve: 8000n });
  assert.deepEqual(fin.closeEnvelope({ balance: -3000n, carryPositive: false }), { nextPeriodCarry: -3000n, toUnallocatedReserve: 0n });
  assert.equal(fin.nextBudgetAvailable({ allocation: 40000n, carry: -50000n }), -10000n);
  assert.deepEqual(fin.reallocateReserve({ reserve: 15000n, envelope: 20000n, amount: 6000n }), { reserve: 9000n, envelope: 26000n });
  assert.deepEqual(fin.previewExpense({ available: 100n, amount: 100n }), { remaining: 0n, overspend: false, warningAmount: 0n });
});
