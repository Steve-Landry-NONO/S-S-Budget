#!/usr/bin/env python3
"""Rend la matrice Markdown à partir d'un résultat JSON de pgrst_006r1_qualify.py. Usage : python3 render_matrix.py RESULT.json > MATRIX.md"""
import json, sys, collections
d = json.load(open(sys.argv[1])); R = d["resultats"]
G = {"C": "post_contribution (version 006r1)", "X": "post_expense (version 006r1)", "T": "post_transfer via la réserve",
     "M": "Unités majeures (saisie) ≠ unités mineures (transport)", "S": "Instantané : devise",
     "A": "Authentification, autorisations, exposition", "K": "Évaluation par le contrat (3.3 d'origine / R4)"}
CUR = ("EUR", "USD", "GBP", "XAF", "XOF", "JPY")
L = ["# Matrice HTTP autonome 006r1 (G1-HTTP-01) — résultats", "",
     f"Exécution `{d['label']}`, {d['debut']} → {d['fin']} (UTC). Base jetable `{d['base_jetable']}` : **{d['destruction']}** ; "
     f"bases restantes de ce nom : {d['base_restante']} ; autres bases `g1h_*` : {len(d['autres_g1h'])}.", "",
     f"- Contrat R4 évalué : commit `{d['contrat_r4']['commit']}` ; SHA-256 des sources : "
     + ", ".join(f"`{k}` `{v[:16]}…`" for k, v in d['contrat_r4']['sha256'].items()) + ".",
     f"- Contrat de comparaison : {d['contrat_orig']['reference']} (3.3).",
     f"- PostgreSQL {d['identite_grappe']['version_num']}, grappe `{d['identite_grappe']['cluster_name']}`, socket : {d['identite_grappe']['socket']}, "
     f"`listen_addresses` vide, `statement_timeout` effectif `{d['identite_grappe']['statement_timeout']}`, `application_name` `{d['identite_grappe']['application_name']}`.",
     f"- `python3 -O` (`optimize = {d['python_optimise']}`) ; variables héritées neutralisées : " + ", ".join(f"`{v}`" for v in d['variables_neutralisees']) + ".",
     f"- PostgREST sha256 `{d['postgrest_sha256']}` ; archive `finance.js` sha256 `{d['archive_finance_sha256'][:16]}…`.",
     f"- Objets lot 3 / M2 : **{d['objets_lot3_m2_presents']}** ; catalogue 006r1 `{d['catalogue_006r1_sha16']}…` ; RPC `authenticated` : "
     + ", ".join(f"`{x}`" for x in d['rpc_executables_authenticated']) + ".",
     f"- Domaine `minor_units` : `{d['domaine_minor_units']}`.", "", "| Migration | SHA-256 |", "|---|---|"]
L += [f"| `{n}` | `{h}` |" for n, h in d['migrations']]
L += ["", "## Bilan", "", "| Statut | Nombre |", "|---|---|"] + [f"| {k} | {v} |" for k, v in d['bilan'].items()]
by = collections.OrderedDict()
for r in R: by.setdefault(r['id'][0], []).append(r)
for g, rs in by.items():
    L += ["", f"## {g} — {G.get(g, g)} ({sum(r['statut'] == 'Réussi' for r in rs)}/{len(rs)} réussis)", ""]
    if g in "CXTMS":
        cases = collections.OrderedDict()
        for r in rs:
            cid, cur = r['id'].rsplit('-', 1); cases.setdefault(cid, {"cas": r['cas'], "att": r['attendu'], "res": {}})["res"][cur] = (r['statut'], r['observe'])
        L += ["| Cas | Libellé | Attendu | " + " | ".join(CUR) + " |", "|---|---|---|" + "---|" * len(CUR)]
        for cid, c in cases.items():
            cells = []
            for cur in CUR:
                s, o = c["res"].get(cur, ("—", "")); o = o.split(" nombres=")[0]; o = o if len(o) <= 48 else o[:48] + "…"
                cells.append(("✅ " if s == "Réussi" else "❌ ") + o.replace("|", "\\|"))
            L.append(f"| {cid} | {c['cas']} | {c['att']} | " + " | ".join(cells) + " |")
    else:
        L += ["| Cas | Libellé | Attendu | Observé | Statut |", "|---|---|---|---|---|"]
        for r in rs:
            o = r['observe'].replace("|", "\\|"); o = o if len(o) < 200 else o[:200] + "…"
            L.append(f"| {r['id']} | {r['cas']} | {r['attendu']} | {o} | {r['statut']} |")
L += ["", "## Traduction des erreurs HTTP par les deux contrats"]
for lab, title in (("orig", "3.3 d'origine — `errorFromPostgrest(e)`"), ("r4", "R4 — `errorFromPostgrest(e, { httpStatus })`")):
    it = d['evaluation_contrat'][lab]['items']; errs = [x for x in it if x['kind'] == 'error']
    c = collections.Counter((x['sqlstate'], x['status'], x['code']) for x in errs)
    snaps = [x for x in it if x['kind'] == 'envelope_snapshot']
    L += ["", f"**{title}** — instantanés conformes : {sum(x['valid'] for x in snaps)}/{len(snaps)} ; erreurs : {len(errs)} ; "
          f"fuite de message brut : {sum(x['leak'] for x in errs)} ; hors catalogue public : {sum(not x['public'] for x in errs)}.", "",
          "| SQLSTATE / code PostgREST | HTTP | Code du contrat | Occurrences |", "|---|---|---|---|"]
    L += [f"| `{s}` | {st} | `{code}` | {n} |" for (s, st, code), n in sorted(c.items(), key=lambda x: (str(x[0][0]), x[0][1]))]
print("\n".join(L))
