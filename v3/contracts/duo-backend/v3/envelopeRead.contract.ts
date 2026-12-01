// Duo Budget V3 — contrat de LECTURE des enveloppes, VERSION 3 (26/11/2026), aligné sur le modèle hybride
// recommandé (lot B : livre des fonds réels affectés, POST006-03/04) et sur les quatre orientations UX validées
// du Sprint 3 (PR #17) : ENV-UX-01 cartes verticales, ENV-UX-02 espaces Commun et Personnel distincts,
// ENV-UX-03 disponible réel prioritaire, ENV-UX-04 enveloppes protégées en section dédiée.
// PROPOSITION. Lecture seule : aucune mutation n'est définie ici.
//
// Règles du contrat
//  * Montants : chaînes d'entiers signés en unités mineures (`MinorUnits`) ; `minorDigits` donne l'échelle.
//  * « Disponible réel » (`realAvailable`) provient EXCLUSIVEMENT des fonds réels affectés à l'enveloppe.
//    Un montant purement budgétaire (`budgetBalance`, `remainingBudget`, allocation) ne le remplace JAMAIS,
//    même à titre de repli : si la source ne modélise pas les fonds réels, l'état est `not_available`.
//  * Toute notion que la source ne fournit pas encore est un `Capability` explicite (`not_available`,
//    `not_declared`), jamais un zéro fictif ni un null ambigu.
//  * Un instantané = une réponse = un seul état serveur (`asOf`, `version`).
//  * Espace personnel : uniquement les enveloppes de l'utilisateur authentifié ; aucune donnée ni agrégat du
//    partenaire. Le serveur filtre ; clé de cache distincte par (duo, espace, utilisateur).
import type { CurrencyCode, IsoDate, IsoDateTime, MinorUnits, Uuid } from './duoBackend.contract.ts';

export const ENVELOPE_CONTRACT_VERSION = '3.4.0-candidate';
export type EnvelopeScope = 'common' | 'personal';
export type SyncStatus = 'fresh' | 'stale' | 'offline_cache';

/** Raison d'indisponibilité d'une notion. */
export type NotAvailableReason =
  | 'funds_not_modeled'          // source 006 seule : pas de fonds réels par enveloppe
  | 'funds_not_activated'        // modèle hybride présent, duo non encore activé
  | 'planned_expenses_not_modeled'
  | 'protection_not_modeled'
  | 'not_in_source'               // la réponse de la source ne contient pas cette notion
  | 'integrity_incident';         // REV-03 : invariant comptable rompu côté serveur ; aucun montant réel n'est affiché
/** Composantes manquantes d'une valeur partielle (REV-05). */
export type MissingComponent = 'planned_expenses' | 'planned_contributions';
/** Base de calcul d'une valeur partielle : 'contributions_only' = trésorerie + contributions attendues restantes, SANS dépenses prévues. */
export type PartialBasis = 'contributions_only';
/** Notion fournie, fournie PARTIELLEMENT (base explicite, composantes manquantes), non fournie (avec raison), ou non déclarée. */
export type Capability<T> =
  | { state: 'available'; value: T }
  | { state: 'partial'; value: T; basis: PartialBasis; missing: MissingComponent[] }
  | { state: 'not_available'; reason: NotAvailableReason }
  | { state: 'not_declared' };
export const available = <T>(value: T): Capability<T> => ({ state: 'available', value });
export const partial = <T>(value: T, basis: PartialBasis, missing: MissingComponent[]): Capability<T> => ({ state: 'partial', value, basis, missing });
export const notAvailable = <T>(reason: NotAvailableReason): Capability<T> => ({ state: 'not_available', reason });

/** 'lift_pending' : levée demandée, en attente du second accord (R-B6) ; les fonds restent protégés. */
export type ProtectionState = 'none' | 'protected' | 'lift_pending';
/** États cumulables, libellés indépendants de la couleur (ENV-19). */
export type EnvelopeFlag = 'unfunded_target' | 'real_deficit' | 'budget_overrun' | 'protected' | 'archived';

export interface EnvelopeReadModel {
  envelopeId: Uuid; name: string; iconKey: string; status: 'active' | 'archived';
  protection: Capability<ProtectionState>;
  // ---- livre budget (objectifs) : jamais présentés comme de l'argent disponible
  /** Budget cible du cycle. */
  target: MinorUnits;
  /** Allocation budgétaire passée pour le cycle. */
  budgetAllocation: MinorUnits;
  /** Report budgétaire entrant (D-013 / D-017 / D-018). */
  carryOver: MinorUnits;
  realizedExpenses: MinorUnits;
  /** BUDGET RESTANT = carryOver + target − realizedExpenses. N'est pas de l'argent disponible. */
  remainingBudget: MinorUnits;
  /** Solde du compte budgétaire de l'enveloppe. N'est pas de l'argent disponible. */
  budgetBalance: MinorUnits;
  // ---- livre funds (argent réel)
  /** Fonds réels affectés à l'enveloppe pendant le cycle (net des désaffectations et annulations). */
  assignedRealFunds: Capability<MinorUnits>;
  /** Fonds réels reportés des cycles précédents (positifs ou négatifs). */
  realCarryOver: Capability<MinorUnits>;
  /** DISPONIBLE RÉEL (prioritaire, ENV-UX-03) = fonds réels de l'enveloppe. Négatif = déficit réel. */
  realAvailable: Capability<MinorUnits>;
  /** Part de la cible non financée par des fonds réels = max(target − assignedRealFunds, 0). */
  unfundedTarget: Capability<MinorUnits>;
  // ---- prévisions
  plannedExpenses: Capability<MinorUnits>;
  plannedAssignments: Capability<MinorUnits>;
  /** PRÉVISIONNEL = realAvailable + plannedAssignments − plannedExpenses. */
  forecastBalance: Capability<MinorUnits>;
  /** Progression de consommation exacte ; null si carryOver + target ≤ 0 (ENV-07). */
  consumption: { numerator: MinorUnits; denominator: MinorUnits } | null;
  flags: EnvelopeFlag[];
}

export interface HouseholdFundsView {
  /** Trésorerie réelle du duo (ou de l'espace personnel). */
  realTreasury: MinorUnits;
  /** Fonds réels non affectés (« réserve réelle »). */
  unassignedRealFunds: Capability<MinorUnits>;
  assignedRealFunds: Capability<MinorUnits>;
  /** Réserve BUDGÉTAIRE (D-014) : reliquats de budget, pas de l'argent mis de côté. */
  budgetReserve: MinorUnits;
  /** Contributions ATTENDUES selon la répartition hybride (R-B3) : objectif, jamais de l'argent ni une dette. */
  expectedContributions: Capability<MinorUnits>;
  /** 'agreed' : répartition acceptée par les deux ; 'provisional' : proposition non acceptée (CF-10) ; 'not_configured'. */
  expectedContributionsState: 'agreed' | 'provisional' | 'not_configured';
  expectedByMember: Array<{ userId: Uuid; expected: MinorUnits; realized: MinorUnits }>;
  realizedContributions: Capability<MinorUnits>;
  forecastTreasury: Capability<MinorUnits>;
  /** Disponible réel des enveloppes protégées / hors protection. */
  protectedRealAvailable: Capability<MinorUnits>;
  outsideProtectedRealAvailable: Capability<MinorUnits>;
}

export interface EnvelopeListSnapshot {
  contractVersion: typeof ENVELOPE_CONTRACT_VERSION;
  /** REV-03 : 'incident' si le serveur signale un invariant rompu (trésorerie ≠ fonds affectés + non affectés). La répartition
   *  des fonds réels (affectés, non affectés, disponibles, protégés) est alors `not_available('integrity_incident')` ; la trésorerie
   *  (compte de caisse) et les montants budgétaires restent lisibles ; l'écran affiche un incident, jamais des fonds supposés justes. */
  integrity: 'ok' | 'incident';
  /** Utilisateur authentifié pour lequel l'instantané a été lu (session), jamais fourni par l'écran. */
  viewerUserId: Uuid;
  scope: EnvelopeScope; duoId: Uuid;
  ownerUserId: Uuid | null;                     // personnel : utilisateur authentifié ; commun : null
  periodId: Uuid; periodStartsOn: IsoDate; periodEndsBefore: IsoDate;
  currency: CurrencyCode; minorDigits: number; asOf: IsoDateTime; version: string; syncStatus: SyncStatus;
  /** Source des montants réels : 'funds_ledger' (modèle hybride) ou 'budget_only' (006 seule). */
  realFundsSource: 'funds_ledger' | 'budget_only';
  envelopes: EnvelopeReadModel[];               // ordinaires puis protégées (ENV-UX-04)
  household: HouseholdFundsView;
  totals: { target: MinorUnits; realizedExpenses: MinorUnits; remainingBudget: MinorUnits;
            assignedRealFunds: Capability<MinorUnits>; realAvailable: Capability<MinorUnits>; forecastBalance: Capability<MinorUnits> };
}

/** Montant mis en avant sur une carte (ENV-UX-03) : toujours « Disponible réel » ; jamais un montant budgétaire en repli. */
export function primaryAmount(e: EnvelopeReadModel): { label: 'Disponible réel'; amount: MinorUnits | null; unavailable: NotAvailableReason | 'not_declared' | 'partial' | null } {
  const r = e.realAvailable;
  if (r.state === 'available') return { label: 'Disponible réel', amount: r.value, unavailable: null };
  return { label: 'Disponible réel', amount: null, unavailable: r.state === 'not_available' ? r.reason : r.state === 'partial' ? 'partial' : 'not_declared' };
}

/** REV-04 : clé de cache = (utilisateur authentifié, duo, espace, période). L'utilisateur figure TOUJOURS dans la clé, y compris
 *  pour l'espace commun : un changement de compte sur le même appareil ne relit jamais le cache d'un autre compte. */
export function envelopeCacheKey(s: Pick<EnvelopeListSnapshot, 'duoId' | 'scope' | 'periodId'>, viewerUserId: Uuid): string {
  if (!viewerUserId) throw new Error('envelopeCacheKey : utilisateur authentifié requis');
  return `envelopes:v3:${viewerUserId}:${s.duoId}:${s.scope}:${s.periodId}`;
}

/** Motif de refus d'une écriture dans le cache (R2-02). */
export type CacheRejection =
  | 'no_session' | 'session_changed' | 'purged_since_read' | 'membership_revoked'
  | 'viewer_mismatch' | 'target_mismatch' | 'integrity_incident' | 'older_version'
  /** R4-04 : même version, même instant serveur, contenu différent : rien n'est écrasé, l'entrée existante devient `stale`. */
  | 'ambiguous_same_version'
  /** R4-07 : lecture commencée AVANT un incident d'intégrité du duo : jamais réintroduite comme donnée actuelle. */
  | 'superseded_by_incident';
/** R4-02 : résultat d'écriture. `stored_stale` = écrite mais déjà périmée (invalidation reçue pendant la lecture) : la réponse
 *  NE DOIT PAS être présentée comme fraîche. Utiliser `commitForDisplay` pour obtenir directement l'objet à afficher. */
export type CommitResult = 'stored' | 'stored_stale' | CacheRejection;

/** R4-04 : instant ISO 8601 → nanosecondes UTC (BigInt), sans perte (Date.parse tronque à la milliseconde et ignore
 *  les microsecondes que PostgreSQL renvoie). Retourne null si le texte n'est pas un horodatage ISO complet avec fuseau. */
export function exactInstant(iso: string): bigint | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|([+-])(\d{2}):(\d{2}))$/.exec(iso);
  if (!m) return null;
  // R4-LIM-04 : bornes des composantes du décalage (RFC 3339 time-numoffset : heures 00–23, minutes 00–59). Hors bornes → null
  // (instant illisible ⇒ départage refusé, jamais d'instant fantaisiste). « -00:00 » reste accepté et vaut UTC.
  if (m[8] !== 'Z' && (Number(m[10]) > 23 || Number(m[11]) > 59)) return null;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  const ms = Date.UTC(y, mo - 1, d, h, mi, s);
  const chk = new Date(ms);
  if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) return null;
  const frac = BigInt((m[7] ?? '').padEnd(9, '0') || '0');
  const off = m[8] === 'Z' ? 0n : (m[9] === '-' ? -1n : 1n) * (BigInt(Number(m[10]) * 60 + Number(m[11])) * 60n * 1_000_000_000n);
  return BigInt(ms) * 1_000_000n + frac - off;
}
const canonical = (s: EnvelopeListSnapshot) => JSON.stringify({ ...s, syncStatus: undefined });
/** Ticket de lecture : obtenu AVANT l'appel réseau, présenté au retour. Il fige la session, l'époque de purge et l'épisode
 *  d'appartenance ; toute réponse dont le ticket est périmé est jetée (R2-02). */
export interface ReadTicket {
  readonly sessionId: string; readonly viewerUserId: Uuid; readonly duoId: Uuid; readonly scope: EnvelopeScope;
  readonly epoch: number; readonly membershipEpoch: number;
  /** C26-02 : nombre d'invalidations (snapshot.stale, operation.changed, member.changed) du duo connues au moment de beginRead. */
  readonly invalidation?: number;
}
/** Cache client des instantanés (REV-04, R2-02).
 *  - Lié à UNE session à la fois (`openSession`). Changer de compte, se déconnecter, être révoqué : purge totale et nouvelle session.
 *  - Aucune écriture sans ticket : `beginRead` avant la requête, `commit(ticket, snapshot)` au retour. Une réponse arrivée après
 *    une purge, un changement de compte, une reconnexion (même compte, nouvelle session) ou une perte d'appartenance est REFUSÉE.
 *  - Isolation par clé (utilisateur, duo, espace, période) ; jamais d'écrasement par une version plus ancienne.
 *  - « snapshot.stale » marque les entrées du duo comme à revalider (affichées `stale`, jamais `fresh`). */
export class EnvelopeCache {
  private readonly entries = new Map<string, { snapshot: EnvelopeListSnapshot; stale: boolean }>();
  private session: { sessionId: string; viewerUserId: Uuid } | null = null;
  private epoch = 0;                                              // incrémentée à chaque purge, quelle qu'en soit la cause
  private readonly membership = new Map<Uuid, { epoch: number; revoked: boolean }>();   // par duo, pour la session courante
  private readonly invalidations = new Map<Uuid, number>();                             // C26-02 : par duo, pour la session courante
  /** R4-07 : duo en incident d'intégrité → valeur du compteur d'invalidation au moment de l'incident. */
  private readonly incidents = new Map<Uuid, number>();
  private nextSession = 0;

  /** Ouvre (ou remplace) la session. Toute session précédente est fermée : purge totale, même si le compte est identique. */
  openSession(viewerUserId: Uuid): string {
    if (!viewerUserId) throw new Error('EnvelopeCache.openSession : utilisateur authentifié requis');
    this.closeSession();
    this.nextSession += 1;
    const sessionId = `s${this.nextSession}:${Date.now().toString(36)}`;
    this.session = { sessionId, viewerUserId }; return sessionId;
  }
  /** Déconnexion, révocation de session, suppression de compte. */
  closeSession(): void { this.session = null; this.purgeAll(); this.membership.clear(); this.invalidations.clear(); this.incidents.clear(); }
  /** R4-07 : état d'intégrité connu du duo pour la session (l'écran affiche l'incident, sans montant réel ni ancien cache). */
  integrityState(duoId: Uuid): 'ok' | 'incident' { return this.incidents.has(duoId) ? 'incident' : 'ok'; }
  get activeViewer(): Uuid | null { return this.session?.viewerUserId ?? null; }

  /** À appeler AVANT l'appel réseau. Refuse (null) sans session ou pour un duo dont l'appartenance a été retirée. */
  beginRead(duoId: Uuid, scope: EnvelopeScope): ReadTicket | null {
    if (!this.session) return null;
    const m = this.membership.get(duoId) ?? { epoch: 0, revoked: false };
    if (m.revoked) return null;
    return Object.freeze({ sessionId: this.session.sessionId, viewerUserId: this.session.viewerUserId, duoId, scope, epoch: this.epoch, membershipEpoch: m.epoch,
      invalidation: this.invalidations.get(duoId) ?? 0 });
  }
  /** Au retour de la requête : n'écrit que si le ticket est toujours valide. Renvoie 'stored' ou le motif du refus. */
  commit(t: ReadTicket, s: EnvelopeListSnapshot): CommitResult {
    if (!this.session) return 'no_session';
    if (t.sessionId !== this.session.sessionId) return 'session_changed';
    if (t.epoch !== this.epoch) return 'purged_since_read';
    const m = this.membership.get(t.duoId) ?? { epoch: 0, revoked: false };
    if (m.revoked || m.epoch !== t.membershipEpoch) return 'membership_revoked';
    if (s.viewerUserId !== t.viewerUserId || s.viewerUserId !== this.session.viewerUserId) return 'viewer_mismatch';
    if (s.duoId !== t.duoId || s.scope !== t.scope) return 'target_mismatch';
    if (s.integrity !== 'ok') {                                       // un instantané en incident n'est jamais mis en cache ;
      // R4-07 : TOUTES les entrées du duo (tous espaces, toutes périodes) sont retirées, et toute lecture en vol commencée avant
      // l'incident est refusée à son retour. Seule une lecture commencée APRÈS l'incident et revenue intègre lève l'incident.
      this.invalidateDuo(s.duoId); this.incidents.set(s.duoId, this.invalidations.get(s.duoId) ?? 0);
      for (const [k, e] of this.entries) if (e.snapshot.duoId === s.duoId) this.entries.delete(k);
      return 'integrity_incident';
    }
    const inc = this.incidents.get(t.duoId);
    if (inc !== undefined) { if ((t.invalidation ?? 0) < inc) return 'superseded_by_incident'; this.incidents.delete(t.duoId); }
    const key = envelopeCacheKey(s, s.viewerUserId), prev = this.entries.get(key);
    // C26-02 / R4-02 : une invalidation reçue pendant la lecture rend la réponse immédiatement périmée.
    const invalidated = (this.invalidations.get(t.duoId) ?? 0) !== (t.invalidation ?? 0);
    if (prev) {
      const pv = BigInt(prev.snapshot.version), nv = BigInt(s.version);
      if (pv > nv) return 'older_version';
      if (pv === nv) {
        // R4-04 : ledgerVersion ne compte que les transactions (protection, cibles, appartenance n'y figurent pas). À version
        // égale, départage par l'instant serveur EXACT (nanosecondes, fuseaux normalisés) ; à instant égal, contenu identique
        // = rien à faire, contenu différent = ambiguïté : rien n'est écrasé et l'entrée doit être relue.
        const pa = exactInstant(prev.snapshot.asOf), na = exactInstant(s.asOf);
        if (pa === null || na === null) { prev.stale = true; return 'ambiguous_same_version'; }
        if (pa > na) return 'older_version';
        if (pa === na) {
          if (canonical(prev.snapshot) !== canonical(s)) { prev.stale = true; return 'ambiguous_same_version'; }
          if (invalidated) prev.stale = true;
          return prev.stale ? 'stored_stale' : 'stored';
        }
      }
    }
    this.entries.set(key, { snapshot: structuredClone(s), stale: invalidated }); return invalidated ? 'stored_stale' : 'stored';
  }
  /** R4-02 : écriture ET objet à afficher. Le résultat porte `syncStatus` = 'fresh' seulement si la réponse est écrite et
   *  qu'aucune invalidation n'est survenue pendant la lecture ; 'stale' si elle est périmée ; null si elle est refusée.
   *  L'adaptateur réel n'affiche QUE ce retour, jamais l'instantané brut issu du mapper. */
  commitForDisplay(t: ReadTicket, s: EnvelopeListSnapshot): { result: CommitResult; display: EnvelopeListSnapshot | null } {
    const result = this.commit(t, s);
    if (result !== 'stored' && result !== 'stored_stale') return { result, display: null };
    const d = this.get(t.duoId, t.scope, s.periodId);
    if (d) d.syncStatus = result === 'stored' ? 'fresh' : 'stale';
    return { result, display: d };
  }
  /** Lecture pour la session courante uniquement. */
  get(duoId: Uuid, scope: EnvelopeScope, periodId: Uuid): EnvelopeListSnapshot | null {
    if (!this.session) return null;
    const m = this.membership.get(duoId); if (m?.revoked) return null;
    if (this.incidents.has(duoId)) return null;                 // R4-07 : jamais d'ancien instantané pendant un incident
    const e = this.entries.get(envelopeCacheKey({ duoId, scope, periodId }, this.session.viewerUserId)); if (!e) return null;
    const copy = structuredClone(e.snapshot); copy.syncStatus = e.stale ? 'stale' : 'offline_cache'; return copy;
  }
  /** Revalidation : toutes les entrées du duo (tous espaces, toutes périodes) deviennent `stale`. */
  invalidateDuo(duoId: Uuid): void {
    this.invalidations.set(duoId, (this.invalidations.get(duoId) ?? 0) + 1);   // C26-02 : périme aussi les lectures en vol
    for (const [, e] of this.entries) if (e.snapshot.duoId === duoId) e.stale = true;
  }
  /** Départ, exclusion ou révocation d'appartenance : purge des entrées du duo et refus des lectures en vol et futures,
   *  jusqu'à confirmation explicite d'un NOUVEL épisode d'appartenance par le serveur (`membershipConfirmed`). */
  revokeMembership(duoId: Uuid): void {
    const m = this.membership.get(duoId) ?? { epoch: 0, revoked: false };
    this.membership.set(duoId, { epoch: m.epoch + 1, revoked: true });
    for (const [k, e] of this.entries) if (e.snapshot.duoId === duoId) this.entries.delete(k);
    this.epoch += 1;
  }
  /** Nouvel épisode d'appartenance confirmé par le serveur (ex. : invitation acceptée de nouveau). Les tickets antérieurs restent périmés. */
  membershipConfirmed(duoId: Uuid): void {
    const m = this.membership.get(duoId) ?? { epoch: 0, revoked: false };
    this.membership.set(duoId, { epoch: m.epoch + 1, revoked: false });
  }
  /** Purge totale (la session reste ouverte) ; toute lecture en vol devient périmée. */
  purgeAll(): void { this.entries.clear(); this.epoch += 1; }
  get size(): number { return this.entries.size; }
  /** Branchement sur `DuoBackend.subscribe` (événements sans montant). */
  onSyncEvent(e: { type: string; duoId?: Uuid; userId?: Uuid; status?: string; reason?: string }): void {   // R4 : accepte tout SyncEvent publié (champ reason)
    if (e.type === 'session.revoked') return this.closeSession();
    if (e.type === 'member.changed' && (e.status === 'left' || e.status === 'removed' || e.status === 'revoked')
        && e.userId === this.session?.viewerUserId && e.duoId) return this.revokeMembership(e.duoId);
    if ((e.type === 'snapshot.stale' || e.type === 'operation.changed' || e.type === 'member.changed') && e.duoId) this.invalidateDuo(e.duoId);
  }
}

/** Somme de capacités : disponible si toutes le sont ; partielle si au moins une est partielle (et aucune absente), avec l'UNION
 *  des composantes manquantes (C26-05) ; sinon l'absence la plus grave (l'incident d'intégrité prime, puis toute autre
 *  indisponibilité, puis « non déclaré »), indépendamment de l'ordre.
 *  C26-01 / R4-01 : une liste VIDE renvoie l'élément neutre `empty`, OBLIGATOIRE dans ce cas, que l'appelant choisit selon l'état
 *  réel de la source (zéro confirmé seulement si la notion est disponible). Aucune valeur par défaut. */
export function sumCapabilities(xs: Capability<MinorUnits>[], empty?: Capability<MinorUnits>): Capability<MinorUnits> {
  // R4-01 : aucun zéro implicite. Une liste vide SANS élément neutre explicite est une erreur de programmation.
  if (xs.length === 0) { if (empty === undefined) throw new TypeError('sumCapabilities : élément neutre explicite requis pour une liste vide'); return empty; }
  const rank = (x: Capability<MinorUnits>) => x.state === 'not_available' ? (x.reason === 'integrity_incident' ? 3 : 2) : x.state === 'not_declared' ? 1 : 0;
  let worst: Capability<MinorUnits> | null = null;
  for (const x of xs) if (rank(x) > 0 && (worst === null || rank(x) > rank(worst))) worst = x;
  if (worst) return worst;
  let t = 0n; let basis: PartialBasis | null = null; const missing: MissingComponent[] = [];
  for (const x of xs) {
    if (x.state === 'partial') { basis = basis ?? x.basis; for (const m of x.missing) if (!missing.includes(m)) missing.push(m); }
    t += BigInt((x as { value: string }).value);
  }
  return basis ? partial(t.toString(), basis, missing) : available(t.toString());
}

/** Identités de définition (tests et recette uniquement ; l'application affiche les valeurs reçues). */
export function checkEnvelopeIdentities(e: EnvelopeReadModel): string[] {
  const b = BigInt, errs: string[] = [];
  const remaining = b(e.carryOver) + b(e.target) - b(e.realizedExpenses);
  if (remaining !== b(e.remainingBudget)) errs.push(`remainingBudget ${e.remainingBudget} ≠ ${remaining}`);
  if (e.realAvailable.state === 'available' && e.realCarryOver.state === 'available' && e.assignedRealFunds.state === 'available') {
    const real = b(e.realCarryOver.value) + b(e.assignedRealFunds.value) - b(e.realizedExpenses);
    if (real !== b(e.realAvailable.value)) errs.push(`realAvailable ${e.realAvailable.value} ≠ ${real}`);
  }
  if (e.unfundedTarget.state === 'available' && e.assignedRealFunds.state === 'available') {
    const u = b(e.target) - b(e.assignedRealFunds.value);
    if ((u > 0n ? u : 0n) !== b(e.unfundedTarget.value)) errs.push('unfundedTarget incohérent');
  }
  if (e.forecastBalance.state === 'available') {
    if (e.realAvailable.state !== 'available' || e.plannedAssignments.state !== 'available' || e.plannedExpenses.state !== 'available') errs.push('prévisionnel sans ses composantes');
    else if (b(e.realAvailable.value) + b(e.plannedAssignments.value) - b(e.plannedExpenses.value) !== b(e.forecastBalance.value)) errs.push('forecastBalance incohérent');
  }
  const den = b(e.carryOver) + b(e.target);
  if (den > 0n ? e.consumption === null || b(e.consumption.denominator) !== den || b(e.consumption.numerator) !== b(e.realizedExpenses) : e.consumption !== null)
    errs.push('consumption incohérente');
  return errs;
}
