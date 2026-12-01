// Évalue les réponses HTTP brutes de la qualification 006r1 avec un contrat donné (orig = #26 3.3, r4 = 3.4.0-candidate).
// stdin : JSON [{id, kind: 'envelope_snapshot'|'error', text, status, viewer?, duo?, period?, expect_forbidden?, expected?}]
const [dir, label] = process.argv.slice(2);
const M = await import(`${dir}/envelopeMapper.ts`);
const C = await import(`${dir}/duoBackend.contract.ts`);
const chunks: Buffer[] = []; for await (const c of process.stdin) chunks.push(c as Buffer);
const items = JSON.parse(Buffer.concat(chunks).toString('utf8'));
const out: any[] = [];
for (const it of items) {
  if (it.kind === 'envelope_snapshot') {
    let valid = false, detail = '', code: string | null = null;
    try {
      const raw = JSON.parse(it.text);
      const s = label === 'r4'
        ? M.readEnvelopeSnapshot(raw, { viewerUserId: it.viewer, scope: 'common', expectedDuoId: it.duo, expectedPeriod: { periodId: it.period } })
        : M.fromSqlEnvelopeSnapshot(raw, { viewerUserId: it.viewer, scope: 'common' });
      valid = s.duoId === it.duo && s.periodId === it.period && s.contractVersion.length > 0; detail = `${s.contractVersion} env=${s.envelopes.length}`;
    } catch (e: any) { code = e?.code ?? null; detail = `${e?.code ?? ''} ${e?.detail ?? e?.message ?? e}`.slice(0, 160); }
    out.push({ id: it.id, kind: it.kind, valid, expect_valid: !it.expect_forbidden, code, detail: it.expect_forbidden ? (code === 'FORBIDDEN' ? 'FORBIDDEN (attendu)' : detail) : detail,
               ...(it.expect_forbidden ? { valid: code === 'FORBIDDEN', expect_valid: true } : {}) });
  } else {
    let body: any = {}; try { body = JSON.parse(it.text); } catch { body = { message: it.text }; }
    const d = label === 'r4' ? C.errorFromPostgrest(body, { httpStatus: it.status }) : C.errorFromPostgrest(body);
    const raw = String(body.message ?? '');
    out.push({ id: it.id, kind: 'error', status: it.status, sqlstate: body.code ?? null, code: d.code, retryable: d.retryable, expected: it.expected ?? null,
               leak: raw.length > 0 && d.message.includes(raw), public: Object.values(C.PUBLIC_MESSAGES).includes(d.message) });
  }
}
process.stdout.write(JSON.stringify({ contrat: label, items: out }));
