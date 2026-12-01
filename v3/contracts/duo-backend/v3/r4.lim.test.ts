// R4 — tests ciblés avant publication : R4-LIM-04, R4-LIM-05, R4-INT-01 (décisions du propriétaire du 01/12/2026).
// Données fictives. node --test r4.lim.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EnvelopeCache, exactInstant } from './envelopeRead.contract.ts';
import type { EnvelopeListSnapshot } from './envelopeRead.contract.ts';
import { readFundsSnapshot } from './envelopeMapper.ts';
import { reconcileUncertain, RECONCILE_POLICY, RECONCILE_REAL_ENVIRONMENT, assertReconcileEnvironment, ReconcileForbiddenError } from './duoBackend.contract.ts';
import type { UncertainMutation, ReconcileObservation } from './duoBackend.contract.ts';

// ------------------------------------------------------------------------------------------------ R4-LIM-04
test('R4-LIM-04a · décalage horaire : heures 00–23 et minutes 00–59 acceptées aux bornes, valeurs exactes', () => {
  const base = exactInstant('2026-12-01T12:00:00Z')!;
  const H = 3_600_000_000_000n, MIN = 60_000_000_000n;
  assert.equal(exactInstant('2026-12-01T12:00:00+00:00'), base);
  assert.equal(exactInstant('2026-12-01T12:00:00-00:00'), base);                        // RFC 3339 : -00:00 = UTC
  assert.equal(exactInstant('2026-12-01T12:00:00+23:59'), base - 23n * H - 59n * MIN);
  assert.equal(exactInstant('2026-12-01T12:00:00-23:59'), base + 23n * H + 59n * MIN);
  assert.equal(exactInstant('2026-12-01T12:00:00+05:45'), base - 5n * H - 45n * MIN);  // décalage réel non horaire (Népal)
  assert.equal(exactInstant('2026-12-01T12:00:00.000001+14:00'), base - 14n * H + 1000n);
});
test('R4-LIM-04b · composantes du décalage hors bornes → null (jamais un instant fantaisiste)', () => {
  for (const bad of ['+24:00', '-24:00', '+99:00', '+01:60', '-00:60', '+12:99', '+99:99', '+1:00', '+01:0', '+0100', '+01', '+01:00:00'])
    assert.equal(exactInstant(`2026-12-01T12:00:00${bad}`), null, bad);
});
test('R4-LIM-04c · à version égale, un asOf au décalage invalide rend le départage ambigu : rien n’est écrasé', () => {
  const VIEWER = 'aaaaaaaa-0000-4000-8000-00000000000a';
  const raw = JSON.parse(readFileSync(new URL('./fixtures/sql_partial_funding.json', import.meta.url), 'utf8'));
  const s = readFundsSnapshot(raw, { viewerUserId: VIEWER, scope: 'common', expectedDuoId: raw.householdId, expectedPeriod: { periodId: raw.period.periodId } });
  const c = new EnvelopeCache(); c.openSession(VIEWER);
  assert.equal(c.commit(c.beginRead(s.duoId, 'common')!, s), 'stored');
  const odd: EnvelopeListSnapshot = structuredClone(s); odd.asOf = s.asOf.replace(/(Z|[+-]\d{2}:\d{2})$/, '+25:00');
  assert.equal(c.commit(c.beginRead(s.duoId, 'common')!, odd), 'ambiguous_same_version');
  const kept = c.get(s.duoId, 'common', s.periodId);
  assert.ok(kept); assert.equal(kept.asOf, s.asOf);                                       // l'existant demeure, marqué à revalider
  assert.equal(kept.syncStatus, 'stale');
});

// ------------------------------------------------------------------------------------------------ R4-LIM-05
const M: UncertainMutation = { clientOperationId: 'k', duoId: 'd', authorUserId: 'u-camille', payloadFingerprint: 'h1', sentAtMs: 0, notFoundChecks: 0, resends: 0 };
const absent = (nowMs: number): ReconcileObservation => ({ kind: 'status', sessionUserId: 'u-camille', nowMs, lookup: { found: false } });
const down = (nowMs: number): ReconcileObservation => ({ kind: 'status_unavailable', sessionUserId: 'u-camille', nowMs });
const run = (m: UncertainMutation, obs: ReconcileObservation[]) => { let d: any; for (const o of obs) ({ decision: d, next: m } = reconcileUncertain(m, o)); return { d, m }; };
test('R4-LIM-05a · une consultation indisponible interrompt la série : absent, absent, INDISPONIBLE, absent → attente', () => {
  const { d, m } = run(M, [absent(10_000), absent(10_000), down(10_000), absent(10_000)]);
  assert.equal(d.action, 'wait'); assert.equal(m.notFoundChecks, 1); assert.equal(m.resends, 0);
});
test('R4-LIM-05b · indisponible au seuil : la série est remise à zéro, jamais de réémission', () => {
  const pre = run(M, [absent(10_000), absent(10_000)]).m;
  assert.equal(pre.notFoundChecks, RECONCILE_POLICY.minNotFoundChecks - 1);
  const r = reconcileUncertain(pre, down(10_000));
  assert.equal(r.decision.action, 'wait'); assert.equal(r.next.notFoundChecks, 0); assert.equal(r.next.resends, 0);
});
test('R4-LIM-05c · après interruption, réémission seulement après une NOUVELLE série complète de constats effectifs', () => {
  const obs = [absent(10_000), absent(10_000), down(10_000)];
  for (let i = 0; i < RECONCILE_POLICY.minNotFoundChecks - 1; i++) obs.push(absent(10_000));
  assert.equal(run(M, obs).d.action, 'wait');
  obs.push(absent(10_000));
  const { d, m } = run(M, obs); assert.deepEqual(d, { action: 'resend_same_key' }); assert.equal(m.resends, 1); assert.equal(m.clientOperationId, 'k');
});
test('R4-LIM-05d · des indisponibilités répétées ne produisent jamais de réémission', () => {
  const { d, m } = run(M, Array.from({ length: 50 }, (_, i) => (i % 2 ? down(10_000 + i) : absent(10_000 + i))));
  assert.equal(d.action, 'wait'); assert.equal(m.resends, 0); assert.ok(m.notFoundChecks < RECONCILE_POLICY.minNotFoundChecks);
});

// ------------------------------------------------------------------------------------------------ R4-INT-01
test('R4-INT-01a · interdiction d’activation réelle inscrite dans le contrat : non autorisée, prérequis serveur nommés', () => {
  assert.equal(RECONCILE_REAL_ENVIRONMENT.allowed, false);
  assert.deepEqual([...RECONCILE_REAL_ENVIRONMENT.prerequisites], ['server_operation_status_lookup', 'durable_idempotency']);
  assert.ok(Object.isFrozen(RECONCILE_REAL_ENVIRONMENT) && Object.isFrozen(RECONCILE_POLICY));
  assert.equal(RECONCILE_POLICY.environment, 'mock');
  assert.throws(() => { (RECONCILE_REAL_ENVIRONMENT as any).allowed = true; }, TypeError);
});
test('R4-INT-01b · environnement réel refusé par la garde et par reconcileUncertain ; mock inchangé', () => {
  assert.throws(() => assertReconcileEnvironment('real'), ReconcileForbiddenError);
  assert.doesNotThrow(() => assertReconcileEnvironment('mock'));
  assert.throws(() => assertReconcileEnvironment('prod' as any), TypeError);
  assert.throws(() => reconcileUncertain(M, absent(10_000), { ...RECONCILE_POLICY, environment: 'real' }), ReconcileForbiddenError);
  assert.equal(reconcileUncertain(M, absent(10_000)).decision.action, 'wait');
});
test('R4-INT-01c · documentation : interdiction explicite dans README, ERRORS et COMPATIBILITY', () => {
  for (const f of ['README.md', 'ERRORS.md', 'COMPATIBILITY.md']) {
    const t = readFileSync(new URL(`./${f}`, import.meta.url), 'utf8');
    assert.match(t, /R4-INT-01/, f); assert.match(t, /interdit/i, f);
  }
});
