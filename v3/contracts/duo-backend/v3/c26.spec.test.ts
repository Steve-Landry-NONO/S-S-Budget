// C26 — tests CIBLÉS (comportement attendu) pour C26-01 à C26-05 et ERR-02, revue indépendante du 01/12/2026.
// Exécutés tels quels sur la copie INCHANGÉE du contrat #26 (64a0e0f) : un échec = anomalie reproduite.
// Exécutés sur la copie CORRIGÉE (diff candidat) : tous doivent passer, avec les 64 tests d'origine.
// node --test c26.spec.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EnvelopeCache, sumCapabilities, available, partial, notAvailable } from './envelopeRead.contract.ts';
import type { Capability, EnvelopeListSnapshot } from './envelopeRead.contract.ts';
import { fromSqlFundsSnapshot, fromSqlEnvelopeSnapshot } from './envelopeMapper.ts';
import { DuoError, errorFromPostgrest, publicError } from './duoBackend.contract.ts';
import { createMockBackend } from './mockBackend.ts';

const raw = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/sql_${n}.json`, import.meta.url), 'utf8'));
const VIEWER = 'aaaaaaaa-0000-4000-8000-00000000000a';
const V = (scope: 'common' | 'personal' = 'common') => ({ viewerUserId: VIEWER, scope });
const isCode = (code: string) => (e: unknown) => e instanceof DuoError && e.code === code;
const notZero = (c: Capability<string>, msg: string) => assert.notDeepEqual(c, available('0'), msg);
const id = () => crypto.randomUUID();
/** Duo sans enveloppe, cohérent : tous les fonds réels sont non affectés (trésorerie = non affectés, affectés = 0). */
const noEnv = (r: any) => { r.envelopes = []; r.household.unassignedRealFunds = r.household.realTreasury; r.household.assignedRealFunds = '0'; return r; };

// ======================================================================== C26-01 agrégats vides et incident
test('C26-01a · fonds NON activés, aucune enveloppe protégée : le disponible protégé n’est pas un zéro confirmé', () => {
  const r = raw('partial_funding'); r.fundsTracking = false; const s = fromSqlFundsSnapshot(r, V());
  notZero(s.household.protectedRealAvailable, 'protectedRealAvailable affiché 0 alors que les fonds ne sont pas activés');
  assert.deepEqual(s.household.protectedRealAvailable, notAvailable('funds_not_activated'));
});
test('C26-01b · incident d’intégrité, aucune enveloppe protégée : aucun montant réel, pas même 0', () => {
  const r = raw('partial_funding'); r.household.invariantHolds = false; const s = fromSqlFundsSnapshot(r, V());
  assert.deepEqual(s.household.protectedRealAvailable, notAvailable('integrity_incident'));
});
test('C26-01c · duo sans enveloppe : 0 confirmé seulement si les fonds sont disponibles ; jamais de prévisionnel « 0 »', () => {
  const on = noEnv(raw('partial_funding')); const a = fromSqlFundsSnapshot(on, V());
  assert.deepEqual(a.totals.realAvailable, available('0'));                                 // fonds actifs, aucune enveloppe : zéro confirmé
  assert.deepEqual(a.totals.forecastBalance, notAvailable('planned_expenses_not_modeled'));   // jamais modélisé
  const off = noEnv(raw('partial_funding')); off.fundsTracking = false; const b = fromSqlFundsSnapshot(off, V());
  for (const k of ['assignedRealFunds', 'realAvailable'] as const) assert.deepEqual(b.totals[k], notAvailable('funds_not_activated'), k);
  for (const k of ['protectedRealAvailable', 'outsideProtectedRealAvailable'] as const) assert.deepEqual(b.household[k], notAvailable('funds_not_activated'), k);
  const inc = noEnv(raw('partial_funding')); inc.household.invariantHolds = false; const c = fromSqlFundsSnapshot(inc, V());
  assert.deepEqual(c.totals.realAvailable, notAvailable('integrity_incident'));
});
test('C26-01d · source 006 seule sans enveloppe : totaux réels indisponibles, pas « 0 »', () => {
  const r = raw('budget_only_006'); r.envelopes = []; const s = fromSqlEnvelopeSnapshot(r, V());
  assert.deepEqual(s.totals.realAvailable, notAvailable('funds_not_modeled'));
  assert.deepEqual(s.totals.assignedRealFunds, notAvailable('funds_not_modeled'));
});
test('C26-01e · incident reçu après un instantané valide en cache : l’ancien n’est plus présenté comme à jour', () => {
  const c = new EnvelopeCache(); c.openSession(VIEWER);
  const ok = fromSqlFundsSnapshot(raw('partial_funding'), V()); assert.equal(c.commit(c.beginRead(ok.duoId, 'common')!, ok), 'stored');
  const ri = raw('partial_funding'); ri.household.invariantHolds = false; ri.ledgerVersion = '5';
  assert.equal(c.commit(c.beginRead(ok.duoId, 'common')!, fromSqlFundsSnapshot(ri, V())), 'integrity_incident');
  // R4-07 (01/12, attendu RENFORCÉ) : l'ancien instantané n'est plus seulement « stale » ; il n'est plus lisible du tout tant
  // que dure l'incident, et l'état d'intégrité du duo est exposé à l'écran.
  assert.equal(c.get(ok.duoId, 'common', ok.periodId)?.syncStatus ?? 'absent', 'absent');
  assert.equal(c.integrityState(ok.duoId), 'incident');
});
test('C26-01f · zéro confirmé ≠ indisponible : sumCapabilities([]) n’est jamais employé sans élément neutre explicite', () => {
  assert.deepEqual(sumCapabilities([], notAvailable('not_in_source') as Capability<string>), notAvailable('not_in_source'));
  assert.deepEqual(sumCapabilities([], available('0')), available('0'));
});

// ======================================================================== C26-02 lectures en vol
const base = () => fromSqlFundsSnapshot(raw('partial_funding'), V());
const ver = (s: EnvelopeListSnapshot, v: number, f?: (x: EnvelopeListSnapshot) => void) => { const x = structuredClone(s); x.version = String(v); f?.(x); return x; };
for (const ev of [{ type: 'snapshot.stale', reason: 'operation' }, { type: 'operation.changed', operationId: 'op', version: 2 }, { type: 'snapshot.stale', reason: 'period_closed' }]) {
  test(`C26-02a · lecture en vol puis ${ev.type}${'reason' in ev ? '/' + ev.reason : ''} puis commit : stockée mais « stale »`, () => {
    const s = base(), c = new EnvelopeCache(); c.openSession(VIEWER);
    const t = c.beginRead(s.duoId, 'common')!; const resp = ver(s, 5);
    c.onSyncEvent({ ...ev, duoId: s.duoId } as any);
    c.commit(t, resp);
    assert.equal(c.get(s.duoId, 'common', s.periodId)?.syncStatus, 'stale');
  });
}
test('C26-02b · entrée existante marquée stale, réponse plus récente mais lue AVANT l’événement : reste stale', () => {
  const s = base(), c = new EnvelopeCache(); c.openSession(VIEWER);
  c.commit(c.beginRead(s.duoId, 'common')!, ver(s, 4));
  const t = c.beginRead(s.duoId, 'common')!; c.onSyncEvent({ type: 'snapshot.stale', duoId: s.duoId, reason: 'operation' });
  c.commit(t, ver(s, 5)); assert.equal(c.get(s.duoId, 'common', s.periodId)!.syncStatus, 'stale');
});
test('C26-02c · lecture commencée APRÈS l’événement : redevient à jour (non-régression)', () => {
  const s = base(), c = new EnvelopeCache(); c.openSession(VIEWER);
  c.onSyncEvent({ type: 'snapshot.stale', duoId: s.duoId, reason: 'operation' });
  assert.equal(c.commit(c.beginRead(s.duoId, 'common')!, ver(s, 6)), 'stored');
  assert.equal(c.get(s.duoId, 'common', s.periodId)!.syncStatus, 'offline_cache');
});
test('C26-02d · réponses dans le désordre, versions différentes : la plus ancienne refusée (non-régression)', () => {
  const s = base(), c = new EnvelopeCache(); c.openSession(VIEWER);
  const tA = c.beginRead(s.duoId, 'common')!, tB = c.beginRead(s.duoId, 'common')!;
  assert.equal(c.commit(tB, ver(s, 6)), 'stored'); assert.equal(c.commit(tA, ver(s, 5)), 'older_version');
});
test('C26-02e · même ledgerVersion (protection modifiée sans transaction), réponse plus ancienne arrivée après : refusée', () => {
  const s = base(), c = new EnvelopeCache(); c.openSession(VIEWER);
  const tA = c.beginRead(s.duoId, 'common')!, tB = c.beginRead(s.duoId, 'common')!;
  const newer = ver(s, 6, x => { x.asOf = '2026-11-26T16:40:00+01:00'; x.envelopes[0].protection = available('protected'); });
  const older = ver(s, 6, x => { x.asOf = '2026-11-26T16:30:00+01:00'; x.envelopes[0].protection = available('none'); });
  assert.equal(c.commit(tB, newer), 'stored'); assert.equal(c.commit(tA, older), 'older_version');
  assert.deepEqual(c.get(s.duoId, 'common', s.periodId)!.envelopes[0].protection, available('protected'));
});

// ======================================================================== C26-03 contexte authentifié
test('C26-03a · forme historique « personal » sans propriétaire : refusée (aucun « unknown-viewer » propriétaire)', () => {
  assert.throws(() => fromSqlFundsSnapshot(raw('personal_envelope_owner'), 'personal'), isCode('CONTRACT_VIOLATION'));
});
test('C26-03b · contexte de session explicite : réponse SANS espace refusée (le serveur M2 le fournit toujours)', () => {
  const r = raw('personal_envelope_owner'); delete r.scope;
  assert.throws(() => fromSqlFundsSnapshot(r, V('common')), isCode('CONTRACT_VIOLATION'));
});
test('C26-03c · duo ou période inattendus : refusés par le mapper quand le contexte les annonce', () => {
  const r = raw('partial_funding'); const expectedDuo = r.householdId; r.householdId = 'cccccccc-0000-4000-8000-00000000000c';
  assert.throws(() => fromSqlFundsSnapshot(r, { ...V(), expectedDuoId: expectedDuo } as any), isCode('CONTRACT_VIOLATION'));
  const p = raw('partial_funding'); const expectedPeriod = p.period.periodId; p.period.periodId = 'dddddddd-0000-4000-8000-00000000000d';
  assert.throws(() => fromSqlFundsSnapshot(p, { ...V(), expectedPeriodId: expectedPeriod } as any), isCode('CONTRACT_VIOLATION'));
  assert.equal(fromSqlFundsSnapshot(raw('partial_funding'), { ...V(), expectedDuoId: raw('partial_funding').householdId } as any).integrity, 'ok');
});
test('C26-03d · compatibilité : la forme historique « common » reste lisible mais n’entre jamais dans le cache', () => {
  const s = fromSqlFundsSnapshot(raw('partial_funding'), 'common'); const c = new EnvelopeCache(); c.openSession(VIEWER);
  assert.equal(c.commit(c.beginRead(s.duoId, 'common')!, s), 'viewer_mismatch');
});

// ======================================================================== C26-04 intégrité financière (définitions SQL exactes, sans recalcul de soldes)
const mutate: Record<string, (r: any) => void> = {
  'trésorerie ≠ non affectés + affectés (définition SQL de invariantHolds)': r => { r.household.realTreasury = String(BigInt(r.household.realTreasury) + 1n); },
  'Σ realAvailable des enveloppes ≠ assignedRealFunds du duo': r => { r.household.assignedRealFunds = String(BigInt(r.household.assignedRealFunds) + 1n); r.household.realTreasury = String(BigInt(r.household.realTreasury) + 1n); },
  'unfundedTarget ≠ max(target − assignedRealFunds, 0)': r => { r.envelopes[0].unfundedTarget = String(BigInt(r.envelopes[0].unfundedTarget) + 1n); },
  'remainingBudget ≠ carryOver + target − realizedExpenses': r => { r.envelopes[0].remainingBudget = String(BigInt(r.envelopes[0].remainingBudget) + 1n); },
  'drapeau budget_overrun sans dépassement': r => { r.envelopes[0].flags = [...r.envelopes[0].flags, 'budget_overrun']; },
  'drapeau real_deficit absent avec realAvailable < 0': r => { const e = r.envelopes[0]; const d = BigInt(e.realAvailable) + 1n;
    e.realAvailable = '-1'; e.realCarryOver = String(BigInt(e.realCarryOver) - d); r.household.assignedRealFunds = String(BigInt(r.household.assignedRealFunds) - d); r.household.realTreasury = String(BigInt(r.household.realTreasury) - d); },
};
for (const [k, f] of Object.entries(mutate)) test(`C26-04 · invariantHolds=true mais ${k} : CONTRACT_VIOLATION`, () => {
  const r = raw('partial_funding'); f(r); assert.equal(r.household.invariantHolds, true);
  assert.throws(() => fromSqlFundsSnapshot(r, V()), isCode('CONTRACT_VIOLATION'));
});
test('C26-04 · non-régression : les 17 instantanés SQL réels respectent ces définitions', () => {
  for (const n of ['target_no_funding','partial_funding','full_funding','real_deficit','budget_overrun','unassigned_real_reserve','carry_positive_negative','internal_transfer','protected_envelope','protection_lift_pending','usd_cents','xaf_large_amounts','future_operations','cancellation_step0_expense','cancellation_step1_cancelled','cancellation_step2_restored'])
    assert.doesNotThrow(() => fromSqlFundsSnapshot(raw(n), V()), n);
  assert.doesNotThrow(() => fromSqlFundsSnapshot(raw('personal_envelope_owner'), V('personal')));
});

// ======================================================================== C26-05 agrégation des capacités et validations
const pa = (v: string, m: any[]) => partial(v, 'contributions_only', m);
test('C26-05a · deux partielles : union des composantes manquantes', () => {
  assert.deepEqual(sumCapabilities([pa('1', ['planned_expenses']), pa('2', ['planned_contributions'])]), pa('3', ['planned_expenses', 'planned_contributions']));
});
test('C26-05b · plusieurs absences : l’incident d’intégrité prime, quel que soit l’ordre', () => {
  assert.deepEqual(sumCapabilities([{ state: 'not_declared' }, notAvailable('integrity_incident')]), notAvailable('integrity_incident'));
  assert.deepEqual(sumCapabilities([notAvailable('funds_not_activated'), notAvailable('integrity_incident')]), notAvailable('integrity_incident'));
});
test('C26-05c · partielle + absente : absente (non-régression) ; agrégat au-delà de 38 chiffres exact', () => {
  assert.equal(sumCapabilities([pa('1', ['planned_expenses']), notAvailable('planned_expenses_not_modeled')]).state, 'not_available');
  assert.deepEqual(sumCapabilities([available('9'.repeat(38)), available('9'.repeat(38))]), available('1' + '9'.repeat(37) + '8'));
});
for (const [k, mut] of Object.entries({ 'date inexistante 2026-02-30': (r: any) => { r.period.startsOn = '2026-02-30'; r.period.endsBefore = '2026-03-31'; },
  'mois 13': (r: any) => { r.period.startsOn = '2026-13-01'; r.period.endsBefore = '2026-14-01'; }, 'version négative': (r: any) => { r.ledgerVersion = '-1'; },
  'zéro négatif « -0 »': (r: any) => { r.envelopes[0].unfundedTarget = '-0'; }, 'asOf non ISO': (r: any) => { r.asOf = 'hier'; } }))
  test(`C26-05d · ${k} : CONTRACT_VIOLATION`, () => { const r = raw('partial_funding'); mut(r); assert.throws(() => fromSqlFundsSnapshot(r, V()), isCode('CONTRACT_VIOLATION')); });
test('C26-05e · six devises : échelle déclarée et montants exacts pour GBP, XOF, JPY (synthétiques, valeurs SQL de partial_funding)', () => {
  for (const [cur, digits] of [['EUR', 2], ['USD', 2], ['GBP', 2], ['XAF', 0], ['XOF', 0], ['JPY', 0]] as const) {
    const r = raw('partial_funding'); r.currency = cur; const s = fromSqlFundsSnapshot(r, V());
    assert.equal(s.minorDigits, digits, cur); assert.equal(s.household.realTreasury, raw('partial_funding').household.realTreasury, cur);
  }
});

// ======================================================================== ERR-02 (corps HTTP réels archivés : qualification R3 rc_http_t25.json)
const H = {
  N17: { code: '42501', details: null, hint: null, message: 'Not authorized for this household' },
  N18: { code: '42501', details: null, hint: null, message: 'permission denied for function duo_v3_post_contribution' },
  D09: { code: '42501', details: null, hint: null, message: 'permission denied for table duo_v3_transactions' },
  D02: { code: 'PGRST301', details: null, hint: null, message: 'JWT expired' },
  P302: { code: 'PGRST302', details: null, hint: null, message: 'Anonymous access is disabled' },
};
const map = (e: any, httpStatus?: number) => (errorFromPostgrest as any)(e, httpStatus === undefined ? undefined : { httpStatus });
test('ERR-02a · 401 + 42501 (aucun JWT) → UNAUTHENTICATED ; 403 + 42501 → FORBIDDEN', () => {
  assert.equal(map(H.N18, 401).code, 'UNAUTHENTICATED'); assert.equal(map(H.D09, 401).code, 'UNAUTHENTICATED');
  assert.equal(map(H.N17, 403).code, 'FORBIDDEN');
});
test('ERR-02b · expiration ≠ absence : PGRST301 « JWT expired » → SESSION_EXPIRED ; PGRST302 → UNAUTHENTICATED', () => {
  assert.equal(map(H.D02, 401).code, 'SESSION_EXPIRED'); assert.equal(map(H.P302, 401).code, 'UNAUTHENTICATED');
});
test('ERR-02c · compatibilité : sans statut HTTP, comportement 3.3 inchangé ; aucun message brut exposé', () => {
  assert.equal(map(H.N17).code, 'FORBIDDEN');
  for (const [e, st] of [[H.N17, 403], [H.N18, 401], [H.D02, 401], [H.P302, 401]] as const) { const d = map(e, st); assert.ok(!d.message.includes(e.message)); assert.equal(d.message.length > 0, true); }
});
test('ERR-02d · aucune réémission financière automatique : 401/403/expiration et résultat inconnu non rejouables', () => {
  for (const [e, st] of [[H.N17, 403], [H.N18, 401], [H.D02, 401]] as const) assert.equal(map(e, st).retryable, false);
  assert.equal(publicError('UNKNOWN_OUTCOME').retryable, false);
});
test('ERR-02e · échec de transport APRÈS envoi d’une commande financière → UNKNOWN_OUTCOME (non rejouable), avant envoi → NETWORK', async () => {
  const m: any = await import('./duoBackend.contract.ts');
  assert.equal(typeof m.transportFailure, 'function', 'aide transportFailure(sent) absente');
  assert.equal(m.transportFailure(true).code, 'UNKNOWN_OUTCOME'); assert.equal(m.transportFailure(true).retryable, false);
  assert.equal(m.transportFailure(false).code, 'NETWORK');
});
test('ERR-02f · risque documenté : la même clé rejouée sous un AUTRE utilisateur crée une seconde opération (file liée à l’auteur requise)', async () => {
  const camille = { userId: 'u-camille', email: 'c@example.invalid', emailVerified: true, displayName: 'Camille' };
  const alex = { userId: 'u-alex', email: 'a@example.invalid', emailVerified: true, displayName: 'Alex' };
  const be = createMockBackend(camille);
  const { data: { duoId } } = await be.createDuo({ clientOperationId: id(), name: 'Duo', currency: 'EUR', timezone: 'Europe/Paris' }) as any;
  const inv: any = await be.createInvitation({ clientOperationId: id(), duoId, channel: 'link' });
  be._switchUser(alex); await be.acceptInvitation(inv.data.shareUrl.split('/').pop()); be._switchUser(camille);
  const key = id(), cmd = { clientOperationId: key, duoId, amountMinor: '1000', status: 'done' as const, occurredOn: '2026-12-01' };
  const a: any = await be.postContribution(cmd);                       // envoi par Camille ; supposons la réponse perdue
  be._switchUser(alex);                                                // changement de session sur l'appareil
  assert.deepEqual(await be.getOperationStatus(duoId, key), { found: false });   // le statut n'est visible que pour l'auteur
  const b: any = await be.postContribution(cmd);                       // réémission sous Alex : NOUVELLE opération
  assert.notEqual(b.data.operationId, a.data.operationId);
});
