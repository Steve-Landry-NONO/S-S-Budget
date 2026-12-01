// R4 — régressions complémentaires R4-01 à R4-08 (revue indépendante du 01/12/2026). Données fictives. node --test r4.regression.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EnvelopeCache, sumCapabilities, available, notAvailable, exactInstant, ENVELOPE_CONTRACT_VERSION } from './envelopeRead.contract.ts';
import type { EnvelopeListSnapshot } from './envelopeRead.contract.ts';
import { readFundsSnapshot, readEnvelopeSnapshot, fromSqlFundsSnapshot, fromSqlEnvelopeSnapshot } from './envelopeMapper.ts';
import { DuoError, reconcileUncertain, RECONCILE_POLICY } from './duoBackend.contract.ts';
import type { UncertainMutation } from './duoBackend.contract.ts';
import { buildSnapshot } from './envelopeFixtures.ts';
import { createMockBackend } from './mockBackend.ts';

const raw = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/sql_${n}.json`, import.meta.url), 'utf8'));
const VIEWER = 'aaaaaaaa-0000-4000-8000-00000000000a';
const violation = (e: unknown) => e instanceof DuoError && e.code === 'CONTRACT_VIOLATION';
const pf = raw('partial_funding');
const CTX = { viewerUserId: VIEWER, scope: 'common' as const, expectedDuoId: pf.householdId, expectedPeriod: { periodId: pf.period.periodId } };
const snap = () => readFundsSnapshot(raw('partial_funding'), CTX);
const ver = (s: EnvelopeListSnapshot, v: number, asOf?: string, f?: (x: EnvelopeListSnapshot) => void) => { const x = structuredClone(s); x.version = String(v); if (asOf) x.asOf = asOf; f?.(x); return x; };
const cacheFor = () => { const c = new EnvelopeCache(); c.openSession(VIEWER); return c; };

// ------------------------------------------------------------------------------------------------ R4-01
test('R4-01a · sumCapabilities([]) sans élément neutre : erreur, aucun zéro implicite', () => {
  assert.throws(() => sumCapabilities([]), TypeError);
  assert.deepEqual(sumCapabilities([], notAvailable('funds_not_activated')), notAvailable('funds_not_activated'));
  assert.deepEqual(sumCapabilities([available('5')]), available('5'));                          // liste non vide : neutre facultatif
});
test('R4-01b · fixtures de présentation : duo sans enveloppe, neutres explicites (réel 0 confirmé, prévisionnel non modélisé)', () => {
  const s = buildSnapshot({ scope: 'common', duoId: 'd', ownerUserId: null, currency: 'EUR', rows: [], unassigned: 0n, asOf: '2026-12-01T10:00:00Z', version: '1' });
  assert.deepEqual(s.totals.realAvailable, available('0'));
  assert.deepEqual(s.totals.forecastBalance, notAvailable('planned_expenses_not_modeled'));
  assert.deepEqual(s.household.protectedRealAvailable, available('0'));
});

// ------------------------------------------------------------------------------------------------ R4-02
for (const ev of [{ type: 'snapshot.stale', reason: 'operation' }, { type: 'operation.changed' }, { type: 'snapshot.stale', reason: 'period_closed' }, { type: 'member.changed', status: 'active' }]) {
  test(`R4-02a · invalidation en vol (${ev.type}${'reason' in ev ? '/' + ev.reason : ''}) : commit ≠ 'stored', affichage 'stale'`, () => {
    const s = snap(), c = cacheFor(); const t = c.beginRead(s.duoId, 'common')!;
    c.onSyncEvent({ ...ev, duoId: s.duoId, userId: 'autre' } as any);
    const r = c.commitForDisplay(t, ver(s, 5));
    assert.equal(r.result, 'stored_stale'); assert.equal(r.display!.syncStatus, 'stale');
    assert.equal(c.get(s.duoId, 'common', s.periodId)!.syncStatus, 'stale');
  });
}
test('R4-02b · sans invalidation : stored et affichage « fresh » ; rejet : aucun objet affichable', () => {
  const s = snap(), c = cacheFor();
  const ok = c.commitForDisplay(c.beginRead(s.duoId, 'common')!, ver(s, 5));
  assert.equal(ok.result, 'stored'); assert.equal(ok.display!.syncStatus, 'fresh');
  const old = c.commitForDisplay(c.beginRead(s.duoId, 'common')!, ver(s, 4));
  assert.equal(old.result, 'older_version'); assert.equal(old.display, null);
});
test('R4-02c · l’entrée périmée n’est jamais « rafraîchie » par un commit identique sans nouvelle lecture postérieure', () => {
  const s = snap(), c = cacheFor(); const t = c.beginRead(s.duoId, 'common')!;
  c.onSyncEvent({ type: 'snapshot.stale', duoId: s.duoId, reason: 'operation' });
  assert.equal(c.commit(t, ver(s, 5, '2026-11-26T16:36:16.682814+01:00')), 'stored_stale');
  assert.equal(c.commit(t, ver(s, 5, '2026-11-26T16:36:16.682814+01:00')), 'stored_stale');      // même ticket rejoué
  assert.equal(c.get(s.duoId, 'common', s.periodId)!.syncStatus, 'stale');
  const t2 = c.beginRead(s.duoId, 'common')!;                                                     // lecture APRÈS l'événement
  assert.equal(c.commit(t2, ver(s, 6)), 'stored'); assert.equal(c.get(s.duoId, 'common', s.periodId)!.syncStatus, 'offline_cache');
});

// ------------------------------------------------------------------------------------------------ R4-03
test('R4-03a · chemin réel : contexte complet obligatoire (UUID de session, duo, période explicite)', () => {
  const r = raw('partial_funding');
  for (const bad of [undefined, 'common', {}, { ...CTX, viewerUserId: 'u-viewer' }, { ...CTX, viewerUserId: 'unknown-viewer' }, { ...CTX, expectedDuoId: undefined },
    { ...CTX, expectedPeriod: undefined }, { ...CTX, expectedPeriod: 'current' }, { ...CTX, scope: undefined }])
    assert.throws(() => readFundsSnapshot(r, bad as any), violation, JSON.stringify(bad));
  assert.equal(readFundsSnapshot(r, { ...CTX, expectedPeriod: 'server_current' }).integrity, 'ok');
});
test('R4-03b · chemin réel : duo, période et espace contrôlés ; espace absent refusé', () => {
  assert.throws(() => readFundsSnapshot(raw('partial_funding'), { ...CTX, expectedDuoId: 'cccccccc-0000-4000-8000-00000000000c' }), violation);
  assert.throws(() => readFundsSnapshot(raw('partial_funding'), { ...CTX, expectedPeriod: { periodId: 'dddddddd-0000-4000-8000-00000000000d' } }), violation);
  const ns = raw('partial_funding'); delete ns.scope; assert.throws(() => readFundsSnapshot(ns, CTX), violation);
  const p = raw('personal_envelope_owner');
  assert.throws(() => readFundsSnapshot(p, { ...CTX, expectedDuoId: p.householdId, expectedPeriod: 'server_current' }), violation);   // personnel lu comme commun
  assert.equal(readFundsSnapshot(p, { ...CTX, scope: 'personal', expectedDuoId: p.householdId, expectedPeriod: 'server_current' }).ownerUserId, VIEWER);
});
test('R4-03c · chemin réel 006 : espace commun seulement, duo et période contrôlés', () => {
  const r = raw('budget_only_006'); const c = { viewerUserId: VIEWER, scope: 'common' as const, expectedDuoId: r.householdId, expectedPeriod: { periodId: r.period.periodId } };
  assert.equal(readEnvelopeSnapshot(r, c).realFundsSource, 'budget_only');
  assert.throws(() => readEnvelopeSnapshot(r, { ...c, scope: 'personal' }), violation);
  assert.throws(() => readEnvelopeSnapshot(r, { ...c, expectedDuoId: 'cccccccc-0000-4000-8000-00000000000c' }), violation);
  assert.throws(() => readEnvelopeSnapshot(r, { ...c, expectedPeriod: { periodId: 'dddddddd-0000-4000-8000-00000000000d' } }), violation);
});
test('R4-03d · compatibilité fixtures isolée : la forme historique reste lisible, n’entre jamais dans le cache', () => {
  const s = fromSqlFundsSnapshot(raw('partial_funding'), 'common'); const c = cacheFor();
  assert.equal(s.viewerUserId, 'unknown-viewer'); assert.equal(c.commit(c.beginRead(s.duoId, 'common')!, s), 'viewer_mismatch');
});

// ------------------------------------------------------------------------------------------------ R4-04
test('R4-04a · exactInstant : précision sous-milliseconde, fuseaux normalisés, Date.parse insuffisant', () => {
  const a = '2026-11-26T16:36:16.682814+01:00', b = '2026-11-26T16:36:16.682815+01:00';
  assert.equal(Date.parse(a), Date.parse(b));                                    // Date.parse ne distingue pas
  assert.ok(exactInstant(a)! < exactInstant(b)!);
  assert.equal(exactInstant('2026-11-26T15:36:16.682814Z'), exactInstant(a));    // même instant, fuseaux différents
  assert.equal(exactInstant('2026-11-26T16:36:16.123456789+01:00')! - exactInstant('2026-11-26T16:36:16.123456788+01:00')!, 1n);
  for (const bad of ['2026-02-30T10:00:00Z', '2026-11-26T24:00:00Z', '2026-11-26 16:36:16+01', '2026-11-26T16:36:16', 'hier']) assert.equal(exactInstant(bad), null, bad);
});
test('R4-04b · même version : la réponse lue une microseconde plus tôt, arrivée après, est refusée', () => {
  const s = snap(), c = cacheFor(); const tA = c.beginRead(s.duoId, 'common')!, tB = c.beginRead(s.duoId, 'common')!;
  const newer = ver(s, 6, '2026-11-26T16:40:00.000002+01:00', x => { x.envelopes[0].protection = available('protected'); });
  const older = ver(s, 6, '2026-11-26T16:40:00.000001+01:00', x => { x.envelopes[0].protection = available('none'); });
  assert.equal(c.commit(tB, newer), 'stored'); assert.equal(c.commit(tA, older), 'older_version');
  assert.deepEqual(c.get(s.duoId, 'common', s.periodId)!.envelopes[0].protection, available('protected'));
});
test('R4-04c · même version, même instant : contenu identique = sans effet ; contenu différent = ambigu, rien d’écrasé, relecture exigée', () => {
  const s = snap(), c = cacheFor();
  const x = ver(s, 6, '2026-11-26T15:40:00.5Z'), same = ver(s, 6, '2026-11-26T16:40:00.500000+01:00');
  assert.equal(c.commit(c.beginRead(s.duoId, 'common')!, x), 'stored');
  assert.equal(c.commit(c.beginRead(s.duoId, 'common')!, ver(same, 6, x.asOf)), 'stored');
  const diff = ver(s, 6, '2026-11-26T16:40:00.500000+01:00', y => { y.envelopes[0].protection = available('protected'); });
  assert.equal(c.commit(c.beginRead(s.duoId, 'common')!, diff), 'ambiguous_same_version');
  const g = c.get(s.duoId, 'common', s.periodId)!; assert.equal(g.syncStatus, 'stale'); assert.equal(g.asOf, x.asOf);
});
test('R4-04d · même version, horodatage illisible : ambigu (jamais de départage arbitraire)', () => {
  const s = snap(), c = cacheFor(); c.commit(c.beginRead(s.duoId, 'common')!, ver(s, 6, '2026-11-26T16:40:00Z'));
  assert.equal(c.commit(c.beginRead(s.duoId, 'common')!, ver(s, 6, 'pas-une-date')), 'ambiguous_same_version');
});

// ------------------------------------------------------------------------------------------------ R4-05
const M: UncertainMutation = { clientOperationId: 'k', duoId: 'd', authorUserId: 'u-camille', payloadFingerprint: 'h1', sentAtMs: 0, notFoundChecks: 0, resends: 0 };
const st = (found: boolean, nowMs: number, user = 'u-camille') => ({ kind: 'status' as const, sessionUserId: user, nowMs, lookup: found ? { found: true as const, operationId: 'op-1', status: 'done' as const, version: 1 } : { found: false as const } });
test('R4-05a · absence momentanée : attente, jamais de réémission immédiate ; jamais sous un autre utilisateur', () => {
  assert.deepEqual(reconcileUncertain(M, st(false, 100)).decision.action, 'wait');
  let m = M; for (let i = 0; i < RECONCILE_POLICY.minNotFoundChecks; i++) m = reconcileUncertain(m, st(false, 1000)).next;
  assert.equal(reconcileUncertain({ ...m, notFoundChecks: m.notFoundChecks - 1 }, st(false, 1000)).decision.action, 'wait');   // délai non écoulé
  assert.deepEqual(reconcileUncertain(M, st(true, 0, 'u-alex')).decision, { action: 'blocked', reason: 'other_user' });
  assert.equal(reconcileUncertain(M, { kind: 'status_unavailable', sessionUserId: 'u-camille', nowMs: 99_999 }).decision.action, 'wait');
  assert.equal(reconcileUncertain(M, { kind: 'status_unavailable', sessionUserId: 'u-camille', nowMs: 99_999 }).next.notFoundChecks, 0);
});
test('R4-05b · absence confirmée (N fois, délai écoulé) : réémission avec la MÊME clé seulement ; plafond puis décision utilisateur', () => {
  let m = M, d;
  for (let i = 0; i < RECONCILE_POLICY.minNotFoundChecks; i++) ({ decision: d, next: m } = reconcileUncertain(m, st(false, 10_000)));
  assert.deepEqual(d, { action: 'resend_same_key' }); assert.equal(m.resends, 1); assert.equal(m.clientOperationId, 'k');
  m = { ...m, resends: RECONCILE_POLICY.maxResends, notFoundChecks: RECONCILE_POLICY.minNotFoundChecks - 1 };
  assert.deepEqual(reconcileUncertain(m, st(false, 10_000)).decision, { action: 'blocked', reason: 'needs_user' });
  assert.deepEqual(reconcileUncertain(M, { kind: 'resend_result', sessionUserId: 'u-camille', payloadFingerprint: 'h2', outcome: { ok: true, operationId: 'x' } }).decision, { action: 'blocked', reason: 'payload_changed' });
  assert.deepEqual(reconcileUncertain(M, { kind: 'resend_result', sessionUserId: 'u-camille', payloadFingerprint: 'h1', outcome: { ok: false, code: 'IDEMPOTENCY_MISMATCH' } }).decision, { action: 'blocked', reason: 'idempotency_mismatch' });
  assert.equal(reconcileUncertain(M, { kind: 'resend_result', sessionUserId: 'u-camille', payloadFingerprint: 'h1', outcome: { ok: false, code: 'UNKNOWN_OUTCOME' } }).decision.action, 'wait');
});
test('R4-05c · bout en bout (mock) : réponse perdue, réconciliation puis réémission même clé : UNE seule opération', async () => {
  const camille = { userId: 'u-camille', email: 'c@example.invalid', emailVerified: true, displayName: 'Camille' };
  const be: any = createMockBackend(camille);
  const { data: { duoId } } = await be.createDuo({ clientOperationId: crypto.randomUUID(), name: 'Duo', currency: 'EUR', timezone: 'Europe/Paris' });
  const key = crypto.randomUUID(), cmd = { clientOperationId: key, duoId, amountMinor: '1000', status: 'done' as const, occurredOn: '2026-12-01' };
  const lost = await be.postContribution(cmd);                                              // exécutée, réponse « perdue »
  let m: UncertainMutation = { clientOperationId: key, duoId, authorUserId: 'u-camille', payloadFingerprint: JSON.stringify(cmd), sentAtMs: 0, notFoundChecks: 0, resends: 0 };
  const r1 = reconcileUncertain(m, { kind: 'status', sessionUserId: 'u-camille', nowMs: 1, lookup: await be.getOperationStatus(duoId, key) });
  assert.deepEqual(r1.decision, { action: 'confirmed', operationId: lost.data.operationId });
  const again = await be.postContribution(cmd);                                             // même réémise : rejeu
  assert.equal(again.data.operationId, lost.data.operationId);
  const ops = await be.listOperations(duoId, {});
  const list = (ops.data ?? ops.items ?? ops) as any[];
  assert.equal(list.filter((o: any) => o.clientOperationId === key).length, 1);
});

// ------------------------------------------------------------------------------------------------ R4-06
test('R4-06 · version synchronisée 3.4.0-candidate : code, instantanés, fixtures, documentation, CI', () => {
  assert.equal(ENVELOPE_CONTRACT_VERSION, '3.4.0-candidate');
  assert.equal(snap().contractVersion, '3.4.0-candidate');
  assert.equal(buildSnapshot({ scope: 'common', duoId: 'd', ownerUserId: null, currency: 'EUR', rows: [], unassigned: 0n, asOf: '2026-12-01T10:00:00Z', version: '1' }).contractVersion, '3.4.0-candidate');
  for (const f of ['README.md', 'COMPATIBILITY.md', 'ERRORS.md']) assert.match(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'), /3\.4\.0-candidate/, f);
  const ci = readFileSync(new URL('../../../../.github/workflows/v3-contract-tests.yml', import.meta.url), 'utf8');
  for (const t of ['c26.spec.test.ts', 'c26.hist.test.ts', 'r4.regression.test.ts']) assert.ok(ci.includes(t), `CI : ${t}`);
});

// ------------------------------------------------------------------------------------------------ R4-07
test('R4-07a · incident : plus aucun ancien instantané du duo (tous espaces et périodes), autres duos intacts', () => {
  const s = snap(), c = cacheFor();
  c.commit(c.beginRead(s.duoId, 'common')!, s);
  const other = ver(s, 1, undefined, x => { x.duoId = 'eeeeeeee-0000-4000-8000-00000000000e'; });
  c.commit(c.beginRead(other.duoId, 'common')!, other);
  const ri = raw('partial_funding'); ri.household.invariantHolds = false; ri.ledgerVersion = '9';
  const inc = readFundsSnapshot(ri, CTX);
  const r = c.commitForDisplay(c.beginRead(s.duoId, 'common')!, inc);
  assert.equal(r.result, 'integrity_incident'); assert.equal(r.display, null);
  assert.equal(c.get(s.duoId, 'common', s.periodId), null); assert.equal(c.integrityState(s.duoId), 'incident');
  assert.equal(c.get(other.duoId, 'common', other.periodId)!.version, '1'); assert.equal(c.integrityState(other.duoId), 'ok');
});
test('R4-07b · lecture commencée AVANT l’incident et revenue après : refusée ; lecture APRÈS et intègre : lève l’incident', () => {
  const s = snap(), c = cacheFor(); const before = c.beginRead(s.duoId, 'common')!;
  const ri = raw('partial_funding'); ri.household.invariantHolds = false; ri.ledgerVersion = '9';
  c.commit(c.beginRead(s.duoId, 'common')!, readFundsSnapshot(ri, CTX));
  assert.equal(c.commit(before, ver(s, 8)), 'superseded_by_incident'); assert.equal(c.get(s.duoId, 'common', s.periodId), null);
  const after = c.beginRead(s.duoId, 'common')!;
  assert.equal(c.commit(after, ver(s, 10)), 'stored'); assert.equal(c.integrityState(s.duoId), 'ok');
  assert.equal(c.get(s.duoId, 'common', s.periodId)!.version, '10');
});

// ------------------------------------------------------------------------------------------------ R4-08 (constat HTTP 006r1 du 01/12)
// Corps RÉEL renvoyé par duo_v3_get_envelope_snapshot (006r1, PostgREST 12.2.3) à un non-membre : period, position ET currency à null.
const neutral = () => JSON.parse(readFileSync(new URL('./fixtures/http_006r1_non_member_envelope.json', import.meta.url), 'utf8'));
const forbidden = (e: unknown) => e instanceof DuoError && e.code === 'FORBIDDEN';
test('R4-08a · réponse neutre réelle 006r1 (devise null) → FORBIDDEN, jamais CONTRACT_VIOLATION ni données', () => {
  const n = neutral(); assert.equal(n.currency, null); assert.equal(n.position, null); assert.equal(n.period, null);
  assert.throws(() => fromSqlEnvelopeSnapshot(n, { viewerUserId: VIEWER, scope: 'common' }), forbidden);
  assert.throws(() => readEnvelopeSnapshot(n, { viewerUserId: VIEWER, scope: 'common', expectedDuoId: n.householdId, expectedPeriod: 'server_current' }), forbidden);
});
test('R4-08b · aucun assouplissement hors réponse neutre : espace initialisé avec devise null ou inconnue → CONTRACT_VIOLATION', () => {
  const ok = JSON.parse(readFileSync(new URL('./fixtures/sql_budget_only_006.json', import.meta.url), 'utf8'));
  for (const cur of [null, 'CHF']) {
    const x = structuredClone(ok); x.currency = cur;
    assert.throws(() => fromSqlEnvelopeSnapshot(x, { viewerUserId: VIEWER, scope: 'common' }), violation);
  }
  const p = structuredClone(neutral()); p.position = { reserve_minor: '0', cash_minor: '0' };
  assert.throws(() => fromSqlEnvelopeSnapshot(p, { viewerUserId: VIEWER, scope: 'common' }), violation);
});
