// Correspondance entre les instantanés SQL des migrations candidates et le contrat de lecture v3. Spécification de l'adaptateur Supabase.
//  * fromSqlFundsSnapshot   : public.duo_v3_get_funds_snapshot (fonds réels, M2)   → realFundsSource 'funds_ledger' (ou 'budget_only' si non activé)
//  * fromSqlEnvelopeSnapshot: public.duo_v3_get_envelope_snapshot (006r1 seule)    → realFundsSource 'budget_only'
// v3.2 (26/11) — durcissement :
//  * VALIDATION D'EXÉCUTION de toute réponse (REV-01 et contrôles complémentaires) : montants et compteurs en chaînes d'entiers
//    (un nombre JSON est refusé : il a pu perdre sa précision avant même d'arriver ici), devise connue, identifiants UUID, dates ISO,
//    énumérations fermées. Toute non-conformité lève `CONTRACT_VIOLATION`, jamais une valeur par défaut.
//  * Réponse vide d'un espace non autorisé → `FORBIDDEN` ; espace membre sans période ouverte → `SPACE_NOT_INITIALIZED`. Aucun repli à zéro.
//  * Espace (commun / personnel) lu dans la réponse quand le serveur le fournit ; propriétaire = utilisateur de la SESSION (REV-04, G9).
//  * `invariantHolds = false` → instantané en incident d'intégrité : montants réels `not_available('integrity_incident')` (REV-03).
//  * `forecastState = 'contributions_only'` → `partial` (REV-05) ; `protectionState = 'lift_pending'` transmis tel quel (REV-06).
// Ce que la source ne fournit pas devient un état explicite : jamais un montant budgétaire présenté comme réel.
import { MINOR_DIGITS, publicError } from './duoBackend.contract.ts';
import type { CurrencyCode, Uuid } from './duoBackend.contract.ts';
import { available, notAvailable, partial, sumCapabilities, ENVELOPE_CONTRACT_VERSION } from './envelopeRead.contract.ts';
import type { Capability, EnvelopeFlag, EnvelopeListSnapshot, EnvelopeReadModel, EnvelopeScope, ProtectionState } from './envelopeRead.contract.ts';

type Period = { periodId: string; startsOn: string; endsBefore: string } | null;
export interface SqlFundsSnapshot {
  householdId: string; asOf: string; ledgerVersion: string; currency: CurrencyCode; fundsTracking: boolean; period: Period;
  scope?: EnvelopeScope;
  household: { realTreasury: string; unassignedRealFunds: string | null; assignedRealFunds: string; budgetReserve: string; invariantHolds: boolean;
    expectedContributions: string | null; expectedContributionsState: 'agreed' | 'provisional' | 'not_configured';
    expectedByMember?: Array<{ userId: string; expected: string; realized: string }>; realizedContributions: string;
    forecastTreasury: string | null; forecastState: 'not_available' | 'contributions_only' } | null;
  envelopes: Array<{ envelopeId: string; name: string; status: 'active' | 'archived'; protectionState: ProtectionState;
    target: string; budgetAllocation: string; carryOver: string; realizedExpenses: string; remainingBudget: string; budgetBalance: string;
    assignedRealFunds: string; realCarryOver: string; realAvailable: string; unfundedTarget: string; forecastBalance: null; flags: EnvelopeFlag[] }>;
}
export interface SqlEnvelopeSnapshot {
  householdId: string; scope: 'common'; asOf: string; ledgerVersion: string; currency: CurrencyCode; period: Period;
  position: { reserve_minor: string; cash_minor: string } | null;
  envelopes: Array<{ envelopeId: string; name: string; status: 'active' | 'archived'; target: string; allocated: string; carryOver: string;
    realizedExpenses: string; netInternalMovements: string; budgetBalance: string; remainingBudget: string; realAvailable: null; realAvailableState: string }>;
}
/** Contexte fourni par l'adaptateur à partir de la SESSION (jamais par l'écran). */
export interface ReadContext { viewerUserId: Uuid; scope: EnvelopeScope;
  /** C26-03 : duo et période attendus par l'adaptateur (requête émise) ; toute réponse pour une autre cible est refusée. */
  expectedDuoId?: Uuid; expectedPeriodId?: Uuid }

// ------------------------------------------------------------------------------------------------ validation d'exécution
// C26-05 : entier CANONIQUE (« -0 » refusé), date calendaire RÉELLE, horodatage ISO 8601 avec fuseau.
const INT = /^(0|-?[1-9][0-9]*)$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;
const realDate = (v: string) => { const [y, m, d] = v.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
const CURRENCIES = Object.keys(MINOR_DIGITS) as CurrencyCode[];
const FLAGS: EnvelopeFlag[] = ['unfunded_target', 'real_deficit', 'budget_overrun', 'protected', 'archived'];
const violation = (path: string, why: string): never => { const e = publicError('CONTRACT_VIOLATION'); (e as { detail?: string }).detail = `${path}: ${why}`; throw e; };
const obj = (v: unknown, p: string): Record<string, unknown> => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : violation(p, 'objet attendu'));
const arr = (v: unknown, p: string): unknown[] => (Array.isArray(v) ? v : violation(p, 'tableau attendu'));
const minor = (v: unknown, p: string): string => (typeof v === 'string' && INT.test(v) ? v : violation(p, typeof v === 'number' ? 'nombre JSON refusé (chaîne d\'entier exigée, REV-01)' : 'chaîne d\'entier attendue'));
const minorOrNull = (v: unknown, p: string): string | null => (v === null ? null : minor(v, p));
const str = (v: unknown, p: string): string => (typeof v === 'string' && v.length > 0 ? v : violation(p, 'texte non vide attendu'));
const uuid = (v: unknown, p: string): string => (typeof v === 'string' && UUID.test(v) ? v : violation(p, 'UUID attendu'));
const bool = (v: unknown, p: string): boolean => (typeof v === 'boolean' ? v : violation(p, 'booléen attendu'));
const oneOf = <T extends string>(v: unknown, xs: readonly T[], p: string): T => ((xs as readonly unknown[]).includes(v) ? v as T : violation(p, `valeur hors énumération (${String(v)})`));
const currency = (v: unknown, p: string): CurrencyCode => oneOf(v, CURRENCIES, p);
const version = (v: unknown, p: string): string => { const x = minor(v, p); return x.startsWith('-') ? violation(p, 'version négative') : x; };
const instant = (v: unknown, p: string): string => (typeof v === 'string' && DATETIME.test(v) && !Number.isNaN(Date.parse(v)) ? v : violation(p, 'horodatage ISO 8601 attendu'));
function periodOf(v: unknown, p: string): Period {
  if (v === null) return null;
  const o = obj(v, p);
  const s = typeof o.startsOn === 'string' && DATE.test(o.startsOn) && realDate(o.startsOn) ? o.startsOn : violation(`${p}.startsOn`, 'date calendaire ISO attendue');
  const e = typeof o.endsBefore === 'string' && DATE.test(o.endsBefore) && realDate(o.endsBefore) ? o.endsBefore : violation(`${p}.endsBefore`, 'date calendaire ISO attendue');
  if (e <= s) violation(p, 'période vide ou inversée');
  return { periodId: uuid(o.periodId, `${p}.periodId`), startsOn: s, endsBefore: e };
}

/** Valide une réponse brute de duo_v3_get_funds_snapshot (texte JSON déjà parsé SANS conversion numérique). */
export function validateSqlFundsSnapshot(raw: unknown): SqlFundsSnapshot {
  const r = obj(raw, '$');
  const out = {
    householdId: uuid(r.householdId, '$.householdId'), asOf: r.household === null && r.asOf === undefined ? '' : instant(r.asOf, '$.asOf'), ledgerVersion: r.household === null && r.ledgerVersion === undefined ? '0' : version(r.ledgerVersion, '$.ledgerVersion'),
    currency: r.household === null && r.currency === undefined ? 'EUR' as CurrencyCode : currency(r.currency, '$.currency'),
    fundsTracking: r.household === null && r.fundsTracking === undefined ? false : bool(r.fundsTracking, '$.fundsTracking'),
    period: periodOf(r.period ?? null, '$.period'),
    scope: r.scope === undefined ? undefined : oneOf(r.scope, ['common', 'personal'] as const, '$.scope'),
    household: null as SqlFundsSnapshot['household'],
    envelopes: arr(r.envelopes, '$.envelopes').map((x, i) => {
      const e = obj(x, `$.envelopes[${i}]`), p = `$.envelopes[${i}]`;
      return { envelopeId: uuid(e.envelopeId, `${p}.envelopeId`), name: str(e.name, `${p}.name`), status: oneOf(e.status, ['active', 'archived'] as const, `${p}.status`),
        protectionState: oneOf(e.protectionState, ['none', 'protected', 'lift_pending'] as const, `${p}.protectionState`),
        target: minor(e.target, `${p}.target`), budgetAllocation: minor(e.budgetAllocation, `${p}.budgetAllocation`), carryOver: minor(e.carryOver, `${p}.carryOver`),
        realizedExpenses: minor(e.realizedExpenses, `${p}.realizedExpenses`), remainingBudget: minor(e.remainingBudget, `${p}.remainingBudget`),
        budgetBalance: minor(e.budgetBalance, `${p}.budgetBalance`), assignedRealFunds: minor(e.assignedRealFunds, `${p}.assignedRealFunds`),
        realCarryOver: minor(e.realCarryOver, `${p}.realCarryOver`), realAvailable: minor(e.realAvailable, `${p}.realAvailable`),
        unfundedTarget: minor(e.unfundedTarget, `${p}.unfundedTarget`), forecastBalance: null,
        flags: arr(e.flags, `${p}.flags`).map((f, j) => oneOf(f, FLAGS, `${p}.flags[${j}]`)) };
    }),
  } satisfies SqlFundsSnapshot;
  if (r.household !== null) {
    const h = obj(r.household, '$.household');
    out.household = { realTreasury: minor(h.realTreasury, '$.household.realTreasury'), unassignedRealFunds: minorOrNull(h.unassignedRealFunds, '$.household.unassignedRealFunds'),
      assignedRealFunds: minor(h.assignedRealFunds, '$.household.assignedRealFunds'), budgetReserve: minor(h.budgetReserve, '$.household.budgetReserve'),
      invariantHolds: bool(h.invariantHolds, '$.household.invariantHolds'), expectedContributions: minorOrNull(h.expectedContributions, '$.household.expectedContributions'),
      expectedContributionsState: oneOf(h.expectedContributionsState, ['agreed', 'provisional', 'not_configured'] as const, '$.household.expectedContributionsState'),
      expectedByMember: arr(h.expectedByMember ?? [], '$.household.expectedByMember').map((x, i) => { const m = obj(x, `$.household.expectedByMember[${i}]`);
        return { userId: uuid(m.userId, `$.household.expectedByMember[${i}].userId`), expected: minor(m.expected, `$.household.expectedByMember[${i}].expected`), realized: minor(m.realized, `$.household.expectedByMember[${i}].realized`) }; }),
      realizedContributions: minor(h.realizedContributions, '$.household.realizedContributions'), forecastTreasury: minorOrNull(h.forecastTreasury, '$.household.forecastTreasury'),
      forecastState: oneOf(h.forecastState, ['not_available', 'contributions_only'] as const, '$.household.forecastState') };
    if ((out.household.forecastState === 'contributions_only') !== (out.household.forecastTreasury !== null)) violation('$.household.forecastTreasury', 'incohérent avec forecastState');
  }
  return out;
}

/** Valide une réponse brute de duo_v3_get_envelope_snapshot (006r1). */
export function validateSqlEnvelopeSnapshot(raw: unknown): SqlEnvelopeSnapshot {
  const r = obj(raw, '$');
  const pos = r.position === null || r.position === undefined ? null : obj(r.position, '$.position');
  return {
    householdId: uuid(r.householdId, '$.householdId'), scope: oneOf(r.scope, ['common'] as const, '$.scope'), asOf: r.period === null && r.asOf === undefined ? '' : instant(r.asOf, '$.asOf'),
    ledgerVersion: r.period === null && r.ledgerVersion === undefined ? '0' : version(r.ledgerVersion, '$.ledgerVersion'),
    // R4-08 : réponse NEUTRE réelle de 006r1 pour un non-membre (HTTP, 01/12) : period, position et currency à null (RLS).
    // Elle doit aboutir à FORBIDDEN, pas à CONTRACT_VIOLATION ; la devise n'est alors jamais utilisée.
    currency: r.period === null && (r.currency === undefined || (r.currency === null && (r.position === null || r.position === undefined))) ? 'EUR' : currency(r.currency, '$.currency'), period: periodOf(r.period ?? null, '$.period'),
    position: pos ? { reserve_minor: minor(pos.reserve_minor, '$.position.reserve_minor'), cash_minor: minor(pos.cash_minor, '$.position.cash_minor') } : null,
    envelopes: arr(r.envelopes, '$.envelopes').map((x, i) => {
      const e = obj(x, `$.envelopes[${i}]`), p = `$.envelopes[${i}]`;
      return { envelopeId: uuid(e.envelopeId, `${p}.envelopeId`), name: str(e.name, `${p}.name`), status: oneOf(e.status, ['active', 'archived'] as const, `${p}.status`),
        target: minor(e.target, `${p}.target`), allocated: minor(e.allocated, `${p}.allocated`), carryOver: minor(e.carryOver, `${p}.carryOver`),
        realizedExpenses: minor(e.realizedExpenses, `${p}.realizedExpenses`), netInternalMovements: minor(e.netInternalMovements, `${p}.netInternalMovements`),
        budgetBalance: minor(e.budgetBalance, `${p}.budgetBalance`), remainingBudget: minor(e.remainingBudget, `${p}.remainingBudget`),
        realAvailable: null, realAvailableState: str(e.realAvailableState, `${p}.realAvailableState`) };
    }),
  };
}

// ------------------------------------------------------------------------------------------------ correspondance
const consumption = (carry: string, target: string, spent: string) => {
  const den = BigInt(carry) + BigInt(target); return den > 0n ? { numerator: spent, denominator: den.toString() } : null;
};
const isProt = (e: EnvelopeReadModel) => e.protection.state === 'available' && e.protection.value !== 'none';
const sum = (xs: string[]) => xs.reduce((a, b) => a + BigInt(b), 0n).toString();
// C26-01 : élément neutre explicite — zéro confirmé seulement si la notion est disponible pour cette source.
function totals(envs: EnvelopeReadModel[], realEmpty: Capability<string>) {
  return { target: sum(envs.map(e => e.target)), realizedExpenses: sum(envs.map(e => e.realizedExpenses)), remainingBudget: sum(envs.map(e => e.remainingBudget)),
           assignedRealFunds: sumCapabilities(envs.map(e => e.assignedRealFunds), realEmpty), realAvailable: sumCapabilities(envs.map(e => e.realAvailable), realEmpty),
           forecastBalance: sumCapabilities(envs.map(e => e.forecastBalance), notAvailable('planned_expenses_not_modeled')) };
}
function context(raw: unknown, ctx: ReadContext | EnvelopeScope, legacyOwner?: Uuid | null): ReadContext {
  // Compatibilité 3.1 : (raw, scope, ownerUserId). L'appelant historique fournissait l'espace et le propriétaire ; en 3.2 seul
  // l'utilisateur de session est accepté, et l'espace annoncé par le serveur prime.
  if (typeof ctx === 'string') {
    // C26-03 : l'espace personnel exige toujours son propriétaire de session ; aucun « unknown-viewer » propriétaire.
    if (ctx === 'personal' && !legacyOwner) violation('$context', 'espace personnel sans utilisateur de session');
    return { scope: ctx, viewerUserId: legacyOwner ?? 'unknown-viewer' };
  }
  void raw; return ctx;
}

/** Compatibilité : formes historiques `(raw, scope, owner)` réservées aux fixtures et aux outils de qualification.
 *  Le raccordement réel utilise `readFundsSnapshot` (R4-03), qui exige le contexte authentifié complet. */
export function fromSqlFundsSnapshot(raw: unknown, ctxOrScope: ReadContext | EnvelopeScope, legacyOwner?: Uuid | null): EnvelopeListSnapshot {
  const ctx = context(raw, ctxOrScope, legacyOwner);
  const sql = validateSqlFundsSnapshot(raw);
  if (!sql.household) throw publicError('FORBIDDEN');                                   // réponse neutre d'un espace non autorisé
  if (!sql.period) throw publicError('SPACE_NOT_INITIALIZED');
  // C26-03 : contexte de session explicite → l'espace DOIT venir du serveur (M2 le fournit toujours) ; cible attendue vérifiée.
  if (sql.scope === undefined && typeof ctxOrScope !== 'string') violation('$.scope', 'espace absent de la réponse');
  if (sql.scope !== undefined && sql.scope !== ctx.scope) violation('$.scope', `espace serveur « ${sql.scope} » ≠ espace demandé « ${ctx.scope} »`);
  if (ctx.expectedDuoId !== undefined && sql.householdId !== ctx.expectedDuoId) violation('$.householdId', 'duo inattendu');
  if (ctx.expectedPeriodId !== undefined && sql.period.periodId !== ctx.expectedPeriodId) violation('$.period.periodId', 'période inattendue');
  checkSqlDefinitions(sql);
  const p = sql.period, H = sql.household, on = sql.fundsTracking, incident = on && !H.invariantHolds;
  const funds = (v: string): Capability<string> => incident ? notAvailable('integrity_incident') : on ? available(v) : notAvailable('funds_not_activated');
  const realEmpty = funds('0');                                                          // C26-01
  const envelopes: EnvelopeReadModel[] = sql.envelopes.map(e => ({
    envelopeId: e.envelopeId, name: e.name, iconKey: 'default', status: e.status, protection: available(e.protectionState),
    target: e.target, budgetAllocation: e.budgetAllocation, carryOver: e.carryOver, realizedExpenses: e.realizedExpenses,
    remainingBudget: e.remainingBudget, budgetBalance: e.budgetBalance,
    assignedRealFunds: funds(e.assignedRealFunds), realCarryOver: funds(e.realCarryOver), realAvailable: funds(e.realAvailable), unfundedTarget: funds(e.unfundedTarget),
    plannedExpenses: notAvailable('planned_expenses_not_modeled'), plannedAssignments: notAvailable('planned_expenses_not_modeled'),
    forecastBalance: notAvailable('planned_expenses_not_modeled'),
    consumption: consumption(e.carryOver, e.target, e.realizedExpenses),
    flags: on && !incident ? e.flags : e.flags.filter(f => f !== 'unfunded_target' && f !== 'real_deficit'),
  }));
  const ordered = [...envelopes.filter(e => !isProt(e)), ...envelopes.filter(isProt)];
  return {
    contractVersion: ENVELOPE_CONTRACT_VERSION, integrity: incident ? 'incident' : 'ok', viewerUserId: ctx.viewerUserId,
    scope: ctx.scope, duoId: sql.householdId, ownerUserId: ctx.scope === 'personal' ? ctx.viewerUserId : null,
    periodId: p.periodId, periodStartsOn: p.startsOn, periodEndsBefore: p.endsBefore,
    currency: sql.currency, minorDigits: MINOR_DIGITS[sql.currency], asOf: sql.asOf, version: sql.ledgerVersion, syncStatus: 'fresh',
    realFundsSource: on ? 'funds_ledger' : 'budget_only', envelopes: ordered,
    household: {
      realTreasury: H.realTreasury,
      unassignedRealFunds: incident ? notAvailable('integrity_incident') : on && H.unassignedRealFunds !== null ? available(H.unassignedRealFunds) : notAvailable('funds_not_activated'),
      assignedRealFunds: funds(H.assignedRealFunds), budgetReserve: H.budgetReserve,
      expectedContributions: H.expectedContributionsState !== 'not_configured' && H.expectedContributions !== null ? available(H.expectedContributions) : { state: 'not_declared' },
      expectedContributionsState: H.expectedContributionsState, expectedByMember: H.expectedByMember ?? [],
      realizedContributions: available(H.realizedContributions),
      // REV-05 : la trésorerie prévisionnelle « contributions seules » est PARTIELLE (dépenses prévues non modélisées, R-B2).
      forecastTreasury: incident ? notAvailable('integrity_incident')
        : H.forecastState === 'contributions_only' && H.forecastTreasury !== null ? partial(H.forecastTreasury, 'contributions_only', ['planned_expenses'])
        : notAvailable('planned_expenses_not_modeled'),
      protectedRealAvailable: sumCapabilities(ordered.filter(isProt).map(e => e.realAvailable), realEmpty),
      outsideProtectedRealAvailable: sumCapabilities(ordered.filter(e => !isProt(e)).map(e => e.realAvailable), realEmpty),
    },
    totals: totals(ordered, realEmpty),
  };
}

/** 006 révisée seule : aucun fonds réel par enveloppe ; le solde budgétaire n'est JAMAIS repris comme disponible réel. */
/** Compatibilité fixtures et outils de qualification. Chemin de raccordement réel : `readEnvelopeSnapshot` (R4-03). */
export function fromSqlEnvelopeSnapshot(raw: unknown, ctx: ReadContext = { viewerUserId: 'unknown-viewer', scope: 'common' }): EnvelopeListSnapshot {
  const sql = validateSqlEnvelopeSnapshot(raw);
  if (!sql.period && !sql.position) throw publicError('FORBIDDEN');
  if (!sql.period) throw publicError('SPACE_NOT_INITIALIZED');
  if (ctx.scope !== 'common') violation('$context', 'la source 006 ne sert que l’espace commun');
  if (ctx.expectedDuoId !== undefined && sql.householdId !== ctx.expectedDuoId) violation('$.householdId', 'duo inattendu');
  if (ctx.expectedPeriodId !== undefined && sql.period.periodId !== ctx.expectedPeriodId) violation('$.period.periodId', 'période inattendue');
  if (!sql.position) violation('$.position', 'position absente pour un espace initialisé (aucun repli à zéro)');
  const p = sql.period, pos = sql.position!, na = notAvailable<string>('funds_not_modeled');
  const envelopes: EnvelopeReadModel[] = sql.envelopes.map(e => {
    const flags: EnvelopeFlag[] = [];
    if (BigInt(e.remainingBudget) < 0n) flags.push('budget_overrun');
    if (e.status === 'archived') flags.push('archived');
    return {
      envelopeId: e.envelopeId, name: e.name, iconKey: 'default', status: e.status, protection: notAvailable('protection_not_modeled'),
      target: e.target, budgetAllocation: e.allocated, carryOver: e.carryOver, realizedExpenses: e.realizedExpenses,
      remainingBudget: e.remainingBudget, budgetBalance: e.budgetBalance,
      assignedRealFunds: na, realCarryOver: na, realAvailable: na, unfundedTarget: na,
      plannedExpenses: notAvailable('planned_expenses_not_modeled'), plannedAssignments: notAvailable('planned_expenses_not_modeled'),
      forecastBalance: notAvailable('planned_expenses_not_modeled'), consumption: consumption(e.carryOver, e.target, e.realizedExpenses), flags,
    };
  });
  return {
    contractVersion: ENVELOPE_CONTRACT_VERSION, integrity: 'ok', viewerUserId: ctx.viewerUserId,
    scope: 'common', duoId: sql.householdId, ownerUserId: null,
    periodId: p.periodId, periodStartsOn: p.startsOn, periodEndsBefore: p.endsBefore,
    currency: sql.currency, minorDigits: MINOR_DIGITS[sql.currency], asOf: sql.asOf, version: sql.ledgerVersion, syncStatus: 'fresh',
    realFundsSource: 'budget_only', envelopes,
    household: {
      realTreasury: pos.cash_minor, unassignedRealFunds: na, assignedRealFunds: na,
      budgetReserve: pos.reserve_minor, expectedContributions: { state: 'not_declared' },
      expectedContributionsState: 'not_configured', expectedByMember: [],
      realizedContributions: notAvailable('not_in_source'), forecastTreasury: notAvailable('planned_expenses_not_modeled'), protectedRealAvailable: na, outsideProtectedRealAvailable: na,
    },
    totals: totals(envelopes, na),
  };
}

// ---------------------------------------------------------------------------------------------------------------- R4-03
/** Période attendue : identifiant connu, ou choix EXPLICITE de la période courante décidée par le serveur. */
export type ExpectedPeriod = { periodId: Uuid } | 'server_current';
/** Contexte OBLIGATOIRE du raccordement réel : utilisateur de session (UUID), espace, duo et période attendus. */
export interface AuthenticatedReadContext { viewerUserId: Uuid; scope: EnvelopeScope; expectedDuoId: Uuid; expectedPeriod: ExpectedPeriod }
function strictContext(c: unknown): ReadContext {
  const o = c !== null && typeof c === 'object' ? c as Record<string, unknown> : violation('$context', 'contexte authentifié requis');
  const viewerUserId = typeof o.viewerUserId === 'string' && UUID.test(o.viewerUserId) ? o.viewerUserId : violation('$context.viewerUserId', 'UUID de session requis');
  const scope = o.scope === 'common' || o.scope === 'personal' ? o.scope : violation('$context.scope', 'espace requis');
  const expectedDuoId = typeof o.expectedDuoId === 'string' && UUID.test(o.expectedDuoId) ? o.expectedDuoId : violation('$context.expectedDuoId', 'duo attendu requis');
  const ep = o.expectedPeriod;
  const expectedPeriodId = ep === 'server_current' ? undefined
    : ep !== null && typeof ep === 'object' && typeof (ep as { periodId?: unknown }).periodId === 'string' && UUID.test((ep as { periodId: string }).periodId)
      ? (ep as { periodId: string }).periodId : violation('$context.expectedPeriod', "période attendue requise ({ periodId } ou 'server_current')");
  return { viewerUserId, scope, expectedDuoId, expectedPeriodId };
}
/** Chemin RÉEL (R4-03) : fonds réels (M2). Contexte complet obligatoire ; l'espace DOIT venir du serveur. */
export function readFundsSnapshot(raw: unknown, ctx: AuthenticatedReadContext): EnvelopeListSnapshot { return fromSqlFundsSnapshot(raw, strictContext(ctx)); }
/** Chemin RÉEL (R4-03) : source 006 seule (espace commun). Contexte complet obligatoire. */
export function readEnvelopeSnapshot(raw: unknown, ctx: AuthenticatedReadContext): EnvelopeListSnapshot { return fromSqlEnvelopeSnapshot(raw, strictContext(ctx)); }

/** C26-04 : cohérence de la réponse avec les DÉFINITIONS SQL de duo_v3_private.funds_snapshot_all (M2, f086090b), comparées
 *  valeur à valeur sur les champs reçus. Aucun solde n'est recalculé ni substitué : une contradiction rend la réponse non
 *  conforme (CONTRACT_VIOLATION → incident d'affichage, jamais de cache). L'identité realAvailable = realCarryOver + assigned −
 *  dépenses n'est PAS imposée ici (règles de report et d'annulation : reste un contrôle de recette, checkEnvelopeIdentities). */
function checkSqlDefinitions(sql: SqlFundsSnapshot): void {
  const H = sql.household!, b = BigInt, on = sql.fundsTracking;
  sql.envelopes.forEach((e, i) => {
    const p = `$.envelopes[${i}]`, has = (f: EnvelopeFlag) => e.flags.includes(f);
    if (b(e.remainingBudget) !== b(e.carryOver) + b(e.target) - b(e.realizedExpenses)) violation(`${p}.remainingBudget`, '≠ carryOver + target − realizedExpenses');
    if (has('budget_overrun') !== (b(e.remainingBudget) < 0n)) violation(`${p}.flags`, 'budget_overrun incohérent');
    if (has('protected') !== (e.protectionState !== 'none')) violation(`${p}.flags`, 'protected incohérent');
    if (has('archived') !== (e.status === 'archived')) violation(`${p}.flags`, 'archived incohérent');
    if (on) {
      const u = b(e.target) - b(e.assignedRealFunds);
      if (b(e.unfundedTarget) !== (u > 0n ? u : 0n)) violation(`${p}.unfundedTarget`, '≠ max(target − assignedRealFunds, 0)');
      if (has('unfunded_target') !== (u > 0n)) violation(`${p}.flags`, 'unfunded_target incohérent');
      if (has('real_deficit') !== (b(e.realAvailable) < 0n)) violation(`${p}.flags`, 'real_deficit incohérent');
    }
  });
  if (on) {
    if (sql.envelopes.reduce((a, e) => a + b(e.realAvailable), 0n) !== b(H.assignedRealFunds)) violation('$.household.assignedRealFunds', '≠ Σ realAvailable des enveloppes');
    if (H.invariantHolds && (H.unassignedRealFunds === null || b(H.realTreasury) !== b(H.unassignedRealFunds) + b(H.assignedRealFunds)))
      violation('$.household.invariantHolds', 'invariant annoncé vrai mais trésorerie ≠ non affectés + affectés');
  }
}
