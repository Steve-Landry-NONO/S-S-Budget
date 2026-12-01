#!/usr/bin/env python3
"""G1-HTTP-01 — Qualification HTTP AUTONOME de 006r1 (migrations 001–005 + 006r1 de #23 EXCLUSIVEMENT), 01/12/2026.

Dérivé (copie locale) de v3/database/qualification/postgrest/pgrst_qualify.py (#23 16deec8) avec la correction G1-ISO-01 :
  I1  environnement neutralisé AVANT tout import libpq : PG*, PGRST*, DATABASE_URL, SUPABASE_*, POSTGRES_*, LIBPQ*, PSQL* retirés
      de os.environ ; sous-processus (psql, node, PostgREST) lancés avec un environnement MINIMAL reconstruit (PATH, HOME temporaire,
      LANG) ; ~/.pgpass, pg_service.conf et psqlrc rendus inopérants (passfile=/dev/null, PGSYSCONFDIR vide, psql -X) ;
  I2  connexions EXPLICITES par socket Unix uniquement (host = répertoire absolu, non lien symbolique, contenant .s.PGSQL.<port>),
      sslmode=disable, options vides, application_name imposé ;
  I3  identité BLOQUANTE de la grappe jetable avant toute écriture : connexion par socket (inet_server_addr() IS NULL),
      cluster_name = valeur attendue, data_directory = valeur attendue, listen_addresses vide, PostgreSQL 17, identifiant système
      relevé ; base créée avec un commentaire propre à l'exécution et détruite SEULEMENT si ce commentaire correspond ;
  I4  aucun « assert » : tous les contrôles lèvent SystemExit (actifs sous python -O) ;
  I5  PostgREST écoute sur 127.0.0.1 (port aléatoire), joint la base par socket ; secret JWT aléatoire du processus.
Aucune connexion à Supabase DEV : aucune URL réseau n'est jamais construite pour PostgreSQL.

Usage : voir README.md (même répertoire). Exécution LOCALE uniquement, grappe jetable ; aucune cible distante possible."""
import os, sys
# ---------------------------------------------------------------------------------------------------------------- I1 (avant libpq)
_DROP = ("PG", "PGRST", "DATABASE_URL", "SUPABASE_", "POSTGRES_", "LIBPQ", "PSQL")
NEUTRALISED = sorted(k for k in os.environ if k.upper().startswith(_DROP))
for _k in NEUTRALISED: del os.environ[_k]
os.environ["PGSYSCONFDIR"] = "/nonexistent-duo-v3-g1"          # aucun pg_service.conf système
import argparse, base64, hashlib, hmac, json, pathlib, secrets, socket, stat, subprocess, tempfile, time, urllib.request, urllib.error, uuid
import psycopg

def die(msg): raise SystemExit(f"ISOLATION : {msg}")
ap = argparse.ArgumentParser()
for a in ("--postgrest", "--sql-root", "--contract-orig", "--contract-r4", "--archive-finance", "--label"): ap.add_argument(a, required=True)
ap.add_argument("--socket-dir", default="/tmp"); ap.add_argument("--port", default="54317")
ap.add_argument("--expect-cluster-name", default="duo-v3-disposable"); ap.add_argument("--expect-data-dir", required=True)
ap.add_argument("--contract-r4-commit", required=True)      # SHA du commit R4 dont --contract-r4 est l'extraction (consigné)
ap.add_argument("--base-template", default="supa")
A = ap.parse_args()
H = pathlib.Path(__file__).resolve().parent
OUTDIR = pathlib.Path(os.environ.get("G1H_OUT") or (H / "results"))   # sorties hors du dépôt par défaut recommandé : G1H_OUT
# Contrat : aucune copie dans cette branche. --contract-orig = extraction de #26 64a0e0f ; --contract-r4 = extraction du commit R4.
CONTRACT_FILES = ("duoBackend.contract.ts", "envelopeMapper.ts", "envelopeRead.contract.ts")
ARCHIVE_SHA256 = "a83389df7a0b06cb10a11d201d25922ccf51aa2fdaa09d86f72be86ae4258b4b"   # finance.js #7 f3e71d3 (= docs/legacy/…/finance.js.txt)
def contract_fp(d):
    p = pathlib.Path(d)
    for f in CONTRACT_FILES:
        if not (p / f).is_file(): die(f"contrat incomplet : {p / f}")
    return {f: hashlib.sha256((p / f).read_bytes()).hexdigest() for f in CONTRACT_FILES}
if not __import__("re").fullmatch(r"[0-9a-f]{40}", A.contract_r4_commit): die("--contract-r4-commit : SHA complet (40 hex) exigé")
if hashlib.sha256(pathlib.Path(A.archive_finance).read_bytes()).hexdigest() != ARCHIVE_SHA256:
    die("--archive-finance : octets différents de l'archive historique #7 (copie jetable de docs/legacy/finance-core-pr7-pr11/finance.js.txt exigée)")
RUN = secrets.token_hex(6); DB = f"g1h_{RUN}"; MARK = f"duo-v3-disposable:g1-http-006r1:{RUN}"
SECRET = secrets.token_urlsafe(48); BIG = 2 ** 53 + 1; RESULTS = []; EVAL = []
TMPHOME = tempfile.mkdtemp(prefix="g1h_home_")
MINENV = {"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": TMPHOME, "LANG": "C.UTF-8", "PGSYSCONFDIR": "/nonexistent-duo-v3-g1"}
EXPECTED_MIGS = {"20261120092413_duo_v3_ledger_foundation.sql": "2755fdd4", "20261120092416_duo_v3_ledger_integrity.sql": "438955ec",
                 "20261120092419_duo_v3_posting_rls.sql": "5d3b1fc0", "20261120102820_duo_v3_transfer_hardening.sql": "185cb023",
                 "20261121050030_duo_v3_privilege_hardening.sql": "be7657f3",
                 "20261126120000_duo_v3_financial_model_r1.sql": "836354d51c72168a91fb76311388ab12b81f8450cd317d102195e0c2a5b90b67"}

# ---------------------------------------------------------------------------------------------------------------- I2
sd = pathlib.Path(A.socket_dir)
if not sd.is_absolute() or sd.is_symlink() or not sd.is_dir(): die("répertoire de socket absolu, réel, existant exigé")
sock = sd / f".s.PGSQL.{A.port}"
if not sock.exists() or not stat.S_ISSOCK(sock.stat().st_mode): die(f"socket Unix {sock} absente")
if not A.port.isdigit(): die("port numérique exigé")
def conn(db, user="supabase_admin", **kw):
    return psycopg.connect(host=str(sd), port=A.port, user=user, dbname=db, sslmode="disable", passfile="/dev/null", options="",
                           application_name="duo-v3-g1-http-006r1", connect_timeout=5, **kw)

# ---------------------------------------------------------------------------------------------------------------- I3
def identity():
    with conn("postgres", autocommit=True) as c:
        r = c.execute("""select inet_server_addr() is null, current_setting('cluster_name'), current_setting('data_directory'),
                                current_setting('listen_addresses'), current_setting('server_version_num')::int,
                                (select system_identifier from pg_control_system())::text, current_setting('application_name'),
                                current_setting('statement_timeout')""").fetchone()
    ident = dict(socket=r[0], cluster_name=r[1], data_directory=r[2], listen_addresses=r[3], version_num=r[4], system_identifier=r[5],
                 application_name=r[6], statement_timeout=r[7])
    if not r[0]: die("connexion non-socket")
    if r[1] != A.expect_cluster_name: die(f"cluster_name {r[1]!r} ≠ {A.expect_cluster_name!r}")
    if r[2] != A.expect_data_dir: die(f"data_directory {r[2]!r} ≠ {A.expect_data_dir!r}")
    if r[3] != "": die("la grappe écoute en TCP")
    if not (170000 <= r[4] < 180000): die("PostgreSQL 17 attendu")
    if r[6] != "duo-v3-g1-http-006r1": die("application_name hérité")
    return ident
def adm(sql, db="postgres", args=()):
    with conn(db, autocommit=True) as c: c.execute(sql, args)
def drop_own_db():
    with conn("postgres", autocommit=True) as c:
        row = c.execute("select shobj_description(oid, 'pg_database') from pg_database where datname = %s", (DB,)).fetchone()
        if row is None: return "absente"
        if row[0] != MARK: die(f"refus de détruire {DB} : marqueur inattendu {row[0]!r}")
        c.execute(f'drop database "{DB}" with (force)'); return "détruite"

def psql_file(f):
    r = subprocess.run(["psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-h", str(sd), "-p", A.port, "-U", "postgres", "-d", DB, "-f", str(f)],
                       capture_output=True, text=True, env=MINENV)
    if r.returncode: raise SystemExit(f"migration {f.name} : {r.stderr[-400:]}")

def build_db():
    migdir = pathlib.Path(A.sql_root) / "supabase/migrations"
    migs = sorted(migdir.glob("2026*.sql"))
    names = [m.name for m in migs]
    if names != sorted(EXPECTED_MIGS): die(f"jeu de migrations inattendu : {names}")       # ni lot 3 ni M2
    shas = [(m.name, hashlib.sha256(m.read_bytes()).hexdigest()) for m in migs]
    for n, h in shas:
        if not h.startswith(EXPECTED_MIGS[n]): die(f"empreinte {n} {h[:16]} ≠ {EXPECTED_MIGS[n][:16]}")
    with conn("postgres", autocommit=True) as c:
        if c.execute("select count(*) from pg_database where datname = %s", (DB,)).fetchone()[0]: die("base déjà existante")
    adm(f'create database "{DB}" template "{A.base_template}" owner postgres')
    adm(f'comment on database "{DB}" is ' + "'" + MARK + "'")
    for m in migs: psql_file(m)
    with conn(DB) as c:
        dom = c.execute("select pg_get_constraintdef(c.oid) from pg_constraint c join pg_type t on t.oid = c.contypid where t.typname = 'minor_units'").fetchone()[0]
        lot3m2 = c.execute("""select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','duo_v3_private')
              and p.proname in ('duo_v3_get_funds_snapshot','duo_v3_move_funds','activate_funds','duo_v3_leave_household','duo_v3_accept_invitation')""").fetchone()[0]
        rpcs = [r[0] for r in c.execute("""select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute') and p.proname like 'duo\\_v3\\_%' order by 1""").fetchall()]
    cat = subprocess.run(["psql", "-X", "-qAt", "-h", str(sd), "-p", A.port, "-U", "supabase_admin", "-d", DB, "-f",
                          str(pathlib.Path(A.sql_root) / "v3/database/qualification/006r1/sql/catalog_dump.sql")], capture_output=True, text=True, env=MINENV).stdout
    return shas, dom, lot3m2, rpcs, hashlib.sha256(cat.encode()).hexdigest()[:16]

# ---------------------------------------------------------------------------------------------------------------- HTTP
def b64(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def jwt(sub, role="authenticated", exp_delta=3600, secret=None, extra=None):
    h = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()); now = int(time.time())
    body = {"sub": sub, "role": role, "aud": "authenticated", "iat": now, "exp": now + exp_delta, **(extra or {})}
    p = b64(json.dumps(body).encode()); sig = b64(hmac.new((secret or SECRET).encode(), f"{h}.{p}".encode(), hashlib.sha256).digest())
    return f"{h}.{p}.{sig}"
def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p
def start_postgrest():
    port = free_port(); cfgdir = pathlib.Path(tempfile.mkdtemp(prefix="g1h_pgrst_")); cfg = cfgdir / "postgrest.conf"
    cfg.write_text("\n".join([f'db-uri = "postgresql://authenticator@/{DB}?host={sd}&port={A.port}&sslmode=disable&passfile=/dev/null"',
                              'db-schemas = "public"', 'db-anon-role = "anon"', f'jwt-secret = "{SECRET}"', 'jwt-aud = "authenticated"',
                              'server-host = "127.0.0.1"', f"server-port = {port}", "db-pool = 4", 'log-level = "error"']))
    proc = subprocess.Popen([A.postgrest, str(cfg)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env=MINENV)   # aucun PGRST_* hérité
    for _ in range(300):                                 # prêt = cache de schéma chargé (GET / → 200), pas seulement le port ouvert
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/", timeout=1) as r:
                if r.status == 200: return proc, port
        except Exception: pass
        time.sleep(0.1)
    proc.kill(); raise SystemExit("PostgREST ne démarre pas (cache de schéma)")
def http(port, method, path, body=None, token=None, headers=None):
    data = body.encode() if isinstance(body, str) else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=data, method=method)
    req.add_header("Content-Type", "application/json"); req.add_header("Accept", "application/json")
    if token: req.add_header("Authorization", f"Bearer {token}")
    for k, v in (headers or {}).items(): req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=15) as r: return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()
def numbers_in(text):
    found = []
    try: json.loads(text, parse_int=lambda s: found.append(s) or int(s), parse_float=lambda s: found.append(s) or float(s))
    except json.JSONDecodeError: return None
    return found
def code_of(body):
    try: return json.loads(body).get("code")
    except Exception: return None
def record(cid, title, expected, observed, ok, req=None, resp=None, groupe=None):
    s = "Réussi" if ok else "Échoué"
    RESULTS.append(dict(id=cid, groupe=groupe or cid.split("-")[0], cas=title, attendu=expected, observe=observed, statut=s, requete=req, reponse=resp))
    print(f"{cid:22} {s:7} {observed[:140]}", flush=True)

def fixture(currency, members=2):
    us = [str(uuid.uuid4()) for _ in range(members)]; h = str(uuid.uuid4())
    with conn(DB, user="postgres", autocommit=True) as c:
        for u in us: c.execute("insert into auth.users(id,aud,role,email,is_anonymous) values (%s,'authenticated','authenticated',%s,false)", (u, f"{u[:8]}@example.invalid"))
        c.execute("insert into public.duo_v3_households(id,currency) values (%s,%s)", (h, currency))
        for i, u in enumerate(us): c.execute("insert into public.duo_v3_members(household_id,user_id,role) values (%s,%s,%s)", (h, u, "owner" if i == 0 else "partner"))
        c.execute("select duo_v3_private.bootstrap_household(%s)", (h,))
        e = str(c.execute("select duo_v3_private.create_envelope(%s,'Courses',true)", (h,)).fetchone()[0])
        starts, pid = c.execute("select starts_on, id from public.duo_v3_periods where household_id=%s and state='open'", (h,)).fetchone()
        c.execute("select duo_v3_private.set_allocation(%s,%s,%s)", (e, 50000, starts))
        c.execute("select duo_v3_private.post_period_allocations(%s,%s)", (h, pid))
        env_acc = str(c.execute("select account_id from public.duo_v3_envelopes where id=%s", (e,)).fetchone()[0])
        res_acc = str(c.execute("select duo_v3_private.account_of(%s,'reserve')", (h,)).fetchone()[0])
    return dict(users=us, h=h, e=e, env_acc=env_acc, res_acc=res_acc, period=str(pid), cur=currency)

def contrib(h, raw, key=None, date="2026-11-27"):
    return '{"p_household":"%s","p_amount_minor":%s,"p_occurred_on":"%s","p_idempotency_key":"%s"}' % (h, raw, date, key or uuid.uuid4())
def expense(h, e, raw, key=None, date="2026-11-27"):
    return '{"p_household":"%s","p_envelope":"%s","p_amount_minor":%s,"p_occurred_on":"%s","p_idempotency_key":"%s"}' % (h, e, raw, date, key or uuid.uuid4())
def transfer(h, a, b, raw, cur, key=None):
    return '{"p_household":"%s","p_from_account":"%s","p_to_account":"%s","p_amount_minor":%s,"p_currency":"%s","p_idempotency_key":"%s"}' % (h, a, b, raw, cur, key or uuid.uuid4())

def snapshot(port, F, tok=None):
    st, body = http(port, "POST", "/rpc/duo_v3_get_envelope_snapshot", {"p_household": F["h"]}, tok or jwt(F["users"][0]))
    EVAL.append(dict(id=f"snap-{len(EVAL)}", kind="envelope_snapshot", text=body, status=st, viewer=F["users"][0], duo=F["h"], period=F["period"]))
    return st, body

def major_to_minor(major, cur):
    r = subprocess.run(["node", "-e", "const f=require(process.argv[1]);try{process.stdout.write(String(f.parseAmount(process.argv[2],process.argv[3])))}catch(e){process.stdout.write('REFUS:'+e.message)}",
                        A.archive_finance, major, cur], capture_output=True, text=True, env=MINENV)
    return r.stdout

def run(port):
    E = lambda body, st, exp: EVAL.append(dict(id=f"err-{len(EVAL)}", kind="error", text=body, status=st, expected=exp))
    for cur in ("EUR", "USD", "GBP", "XAF", "XOF", "JPY"):
        # ---------------------------------------------------------------- C : post_contribution (version 006r1)
        for cid, raw, want, label in ((f"C01-{cur}", f'"{BIG}"', str(BIG), "chaîne 2^53+1"), (f"C02-{cur}", str(BIG), str(BIG), "nombre JSON 2^53+1"),
                                      (f"C03-{cur}", '"' + "9" * 38 + '"', "9" * 38, "chaîne 10^38−1")):
            F = fixture(cur); st, b = http(port, "POST", "/rpc/duo_v3_post_contribution", contrib(F["h"], raw), jwt(F["users"][0]))
            s2, snap = snapshot(port, F); j = json.loads(snap) if s2 == 200 else {}; got = ((j.get("position") or {}).get("cash_minor"))
            record(cid, f"post_contribution {label} puis instantané", f"200 ; cash_minor '{want}' exact ; 0 nombre JSON", f"post={st} snap={s2} cash={got!r} nombres={numbers_in(snap)}",
                   st == 200 and s2 == 200 and got == want and numbers_in(snap) == [], contrib(F["h"], raw, "…"), dict(statut=st, corps=b[:200]))
        F = fixture(cur); tok = jwt(F["users"][0])
        for cid, raw, exp_st, exp_code, label in ((f"C04-{cur}", '"1' + "0" * 38 + '"', 400, "22023", "10^38 (hors domaine)"), (f"C05-{cur}", '"100.0"', 400, "23514", "« 100.0 » (NUM-01)"),
                (f"C06-{cur}", '"1.5"', 400, "22023", "« 1.5 » (fraction d'unité mineure)"), (f"C07-{cur}", '"1e3"', 200, None, "« 1e3 » (normalisé par numeric, G1-HTTP-02)"),
                (f"C08a-{cur}", '"+7"', 200, None, "« +7 »"), (f"C08b-{cur}", '" 42 "', 200, None, "« 42 » avec espaces"), (f"C09a-{cur}", '"0"', 400, "22023", "zéro"),
                (f"C09b-{cur}", '"-5"', 400, "22023", "négatif"), (f"C10a-{cur}", '"abc"', 400, "22P02", "« abc »"), (f"C10b-{cur}", '""', 400, "22P02", "chaîne vide"),
                (f"C10c-{cur}", "null", 400, "22023", "null"), (f"C11a-{cur}", '"NaN"', 400, "22023", "« NaN »"), (f"C11b-{cur}", '"Infinity"', 400, "22023", "« Infinity »")):
            st, b = http(port, "POST", "/rpc/duo_v3_post_contribution", contrib(F["h"], raw), tok)
            if st >= 400: E(b, st, None)
            record(cid, f"post_contribution {label}", f"HTTP {exp_st}" + (f" / {exp_code}" if exp_code else ""), f"{st} code={code_of(b)}",
                   st == exp_st and (exp_code is None or code_of(b) == exp_code), contrib(F["h"], raw, "…"), dict(statut=st, corps=b[:200]))
        s2, snap = snapshot(port, F); j = json.loads(snap)
        record(f"C12-{cur}", "Instantané après les saisies acceptées (1000 + 7 + 42) : exact, lisible", "cash_minor '1049' ; 0 nombre JSON",
               f"snap={s2} cash={(j.get('position') or {}).get('cash_minor')!r} nombres={numbers_in(snap)}", s2 == 200 and (j.get("position") or {}).get("cash_minor") == "1049" and numbers_in(snap) == [])
        key = str(uuid.uuid4()); s1, b1 = http(port, "POST", "/rpc/duo_v3_post_contribution", contrib(F["h"], '"500"', key), tok)
        s3, b3 = http(port, "POST", "/rpc/duo_v3_post_contribution", contrib(F["h"], '"500"', key), tok)
        s4, b4 = http(port, "POST", "/rpc/duo_v3_post_contribution", contrib(F["h"], '"501"', key), tok); E(b4, s4, None)
        record(f"C13-{cur}", "Idempotence : même clé même montant → même id ; montant différent → 409/23505", "200 = 200 ; 409 23505",
               f"{s1}/{s3} même={b1 == b3} ; {s4} {code_of(b4)}", s1 == 200 and s3 == 200 and b1 == b3 and s4 == 409 and code_of(b4) == "23505")
        st, b = http(port, "POST", "/rpc/duo_v3_post_contribution", contrib(F["h"], '"10"', date="2999-01-01"), tok); E(b, st, None)
        record(f"C14-{cur}", "Contribution datée dans le futur", "400 / 22023", f"{st} {code_of(b)}", st == 400 and code_of(b) == "22023")
        # ---------------------------------------------------------------- X : post_expense (version 006r1)
        G = fixture(cur); tg = jwt(G["users"][0])
        for cid, raw, exp_st, exp_code, label in ((f"X01-{cur}", '"1200"', 200, None, "dépense 1200"), (f"X02-{cur}", f'"{BIG}"', 200, None, "dépense 2^53+1 (déficit permis, D-016)"),
                (f"X03-{cur}", '"100.0"', 400, "23514", "« 100.0 »"), (f"X04-{cur}", '"1.5"', 400, "22023", "« 1.5 »"), (f"X05-{cur}", '"1' + "0" * 38 + '"', 400, "22023", "10^38"),
                (f"X06-{cur}", '"0"', 400, "22023", "zéro"), (f"X07-{cur}", '"abc"', 400, "22P02", "« abc »")):
            st, b = http(port, "POST", "/rpc/duo_v3_post_expense", expense(G["h"], G["e"], raw), tg)
            if st >= 400: E(b, st, None)
            record(cid, f"post_expense {label}", f"HTTP {exp_st}" + (f" / {exp_code}" if exp_code else ""), f"{st} code={code_of(b)}",
                   st == exp_st and (exp_code is None or code_of(b) == exp_code), expense(G["h"], G["e"], raw, "…"), dict(statut=st, corps=b[:200]))
        st, b = http(port, "POST", "/rpc/duo_v3_post_expense", expense(G["h"], G["e"], '"10"', date="2999-01-01"), tg); E(b, st, None)
        record(f"X08-{cur}", "Dépense datée dans le futur", "400 / 22023", f"{st} {code_of(b)}", st == 400 and code_of(b) == "22023")
        st, b = http(port, "POST", "/rpc/duo_v3_post_expense", expense(G["h"], F["e"], '"10"'), tg); E(b, st, None)
        record(f"X09-{cur}", "Enveloppe d'un autre duo", "409 / 23503", f"{st} {code_of(b)}", st == 409 and code_of(b) == "23503")
        s2, snap = snapshot(port, G); j = json.loads(snap); env = (j.get("envelopes") or [{}])[0]
        spent = str(1200 + BIG); remaining = str(50000 - 1200 - BIG)
        record(f"X10-{cur}", "Instantané après dépenses : dépenses, restant et caisse exacts", f"realizedExpenses '{spent}', remainingBudget '{remaining}', cash '-{spent}'",
               f"spent={env.get('realizedExpenses')!r} restant={env.get('remainingBudget')!r} cash={(j.get('position') or {}).get('cash_minor')!r} nombres={numbers_in(snap)}",
               env.get("realizedExpenses") == spent and env.get("remainingBudget") == remaining and (j.get("position") or {}).get("cash_minor") == "-" + spent and numbers_in(snap) == [])
        # ---------------------------------------------------------------- T : post_transfer via la réserve
        T = fixture(cur); tt = jwt(T["users"][0])
        cases = ((f"T01-{cur}", T["env_acc"], T["res_acc"], '"10000"', cur, 200, None, "enveloppe → réserve 10000"),
                 (f"T02-{cur}", T["res_acc"], T["env_acc"], '"4000"', cur, 200, None, "réserve → enveloppe 4000"),
                 (f"T03-{cur}", T["res_acc"], T["env_acc"], '"6001"', cur, 400, "23514", "réserve insuffisante (D-015)"),
                 (f"T04-{cur}", T["env_acc"], T["res_acc"], '"44001"', cur, 400, "23514", "enveloppe insuffisante (pas de déficit par transfert)"),
                 (f"T05-{cur}", T["env_acc"], T["env_acc"], '"1"', cur, 400, "22023", "même compte"),
                 (f"T06-{cur}", T["env_acc"], T["res_acc"], '"1"', "CHF", 400, "22023", "devise hors liste"),
                 (f"T07-{cur}", T["env_acc"], T["res_acc"], '"1"', "EUR" if cur != "EUR" else "USD", 409, "23503", "devise valide ≠ devise du duo"),
                 (f"T08-{cur}", T["env_acc"], F["res_acc"], '"1"', cur, 409, "23503", "compte d'un autre duo"),
                 (f"T09-{cur}", T["env_acc"], T["res_acc"], '"100.0"', cur, 400, "23514", "« 100.0 »"),
                 (f"T10-{cur}", T["env_acc"], T["res_acc"], '"1.5"', cur, 400, "22023", "« 1.5 »"),
                 (f"T11-{cur}", T["env_acc"], T["res_acc"], '"0"', cur, 400, "22023", "zéro"))
        for cid, a, bacc, raw, c2, exp_st, exp_code, label in cases:
            st, b = http(port, "POST", "/rpc/duo_v3_post_transfer", transfer(T["h"], a, bacc, raw, c2), tt)
            if st >= 400: E(b, st, None)
            record(cid, f"post_transfer {label}", f"HTTP {exp_st}" + (f" / {exp_code}" if exp_code else ""), f"{st} code={code_of(b)}",
                   st == exp_st and (exp_code is None or code_of(b) == exp_code), transfer(T["h"], a, bacc, raw, c2, "…"), dict(statut=st, corps=b[:200]))
        key = str(uuid.uuid4()); a1, r1 = http(port, "POST", "/rpc/duo_v3_post_transfer", transfer(T["h"], T["env_acc"], T["res_acc"], '"100"', cur, key), tt)
        a2, r2 = http(port, "POST", "/rpc/duo_v3_post_transfer", transfer(T["h"], T["env_acc"], T["res_acc"], '"100"', cur, key), tt)
        a3, r3 = http(port, "POST", "/rpc/duo_v3_post_transfer", transfer(T["h"], T["env_acc"], T["res_acc"], '"101"', cur, key), tt); E(r3, a3, None)
        record(f"T12-{cur}", "Transfert idempotent ; même clé autre montant → 409/23505", "200 = 200 ; 409", f"{a1}/{a2} même={r1 == r2} ; {a3} {code_of(r3)}",
               a1 == 200 and a2 == 200 and r1 == r2 and a3 == 409 and code_of(r3) == "23505")
        s2, snap = snapshot(port, T); j = json.loads(snap); env = (j.get("envelopes") or [{}])[0]; pos = j.get("position") or {}
        record(f"T13-{cur}", "Instantané après transferts : réserve et enveloppe exactes, conservation", "reserve '6100' ; budgetBalance '43900' ; cash '0' ; 0 nombre",
               f"reserve={pos.get('reserve_minor')!r} env={env.get('budgetBalance')!r} interne={env.get('netInternalMovements')!r} cash={pos.get('cash_minor')!r} nombres={numbers_in(snap)}",
               pos.get("reserve_minor") == "6100" and env.get("budgetBalance") == "43900" and pos.get("cash_minor") == "0" and numbers_in(snap) == [])
        # ---------------------------------------------------------------- M : saisie en unités MAJEURES (client) ≠ transport en unités MINEURES (serveur)
        Mx = fixture(cur); tm = jwt(Mx["users"][0])
        conv = {m: major_to_minor(m, cur) for m in ("12.34", "12", "0.5", "1e3", "12.345")}
        sent = [v for v in conv.values() if not v.startswith("REFUS")]
        for v in sent: http(port, "POST", "/rpc/duo_v3_post_contribution", contrib(Mx["h"], f'"{v}"'), tm)
        s2, snap = snapshot(port, Mx); j = json.loads(snap); want = str(sum(int(v) for v in sent))
        record(f"M01-{cur}", "Saisie majeure convertie par parseAmount (archive #7/#11) puis envoyée en mineures ; l'instantané relit la somme exacte",
               f"conversions conformes à l'échelle {cur} ; cash '{want}'", f"conversions={conv} cash={(j.get('position') or {}).get('cash_minor')!r}",
               (j.get("position") or {}).get("cash_minor") == want and all(conv[m].startswith("REFUS") for m in ("1e3", "12.345"))
               and (conv["12.34"].startswith("REFUS") == (cur in ("XAF", "XOF", "JPY"))))
        st, b = http(port, "POST", "/rpc/duo_v3_post_contribution", contrib(Mx["h"], '"12.34"'), tm); E(b, st, None)
        record(f"M02-{cur}", "Le serveur ne connaît que les unités mineures : « 12.34 » envoyé tel quel est refusé quelle que soit l'échelle",
               "400 / 22023", f"{st} {code_of(b)}", st == 400 and code_of(b) == "22023")
        record(f"S01-{cur}", "Instantané : devise annoncée", cur, (j.get("currency")), j.get("currency") == cur)

    # ---------------------------------------------------------------- A : authentification, autorisations, exposition
    F = fixture("EUR"); stranger = fixture("EUR", members=1)["users"][0]; tok = jwt(F["users"][0])
    rpcs = {"post_contribution": contrib(F["h"], '"100"'), "post_expense": expense(F["h"], F["e"], '"100"'),
            "post_transfer": transfer(F["h"], F["env_acc"], F["res_acc"], '"100"', "EUR"), "get_envelope_snapshot": json.dumps({"p_household": F["h"]})}
    for name, body in rpcs.items():
        st, b = http(port, "POST", f"/rpc/duo_v3_{name}", body)                                         # aucun JWT
        E(b, st, "UNAUTHENTICATED"); record(f"A01-{name}", f"{name} sans JWT (anon)", "401 / 42501", f"{st} {code_of(b)}", st == 401 and code_of(b) == "42501")
        st, b = http(port, "POST", f"/rpc/duo_v3_{name}", body, jwt(F["users"][0], exp_delta=-60))
        E(b, st, "SESSION_EXPIRED"); record(f"A02-{name}", f"{name} JWT expiré", "401 / PGRST301", f"{st} {code_of(b)}", st == 401 and code_of(b) in ("PGRST301", "PGRST303"))
        st, b = http(port, "POST", f"/rpc/duo_v3_{name}", body, jwt(F["users"][0], secret="faux-" + secrets.token_hex(8)))
        E(b, st, "SESSION_EXPIRED"); record(f"A03-{name}", f"{name} signature invalide", "401 / PGRST301", f"{st} {code_of(b)}", st == 401)
        st, b = http(port, "POST", f"/rpc/duo_v3_{name}", body, jwt(stranger))
        if name == "get_envelope_snapshot":
            jb = json.loads(b) if st == 200 else {}
            EVAL.append(dict(id="snap-stranger", kind="envelope_snapshot", text=b, status=st, viewer=stranger, duo=F["h"], period=F["period"], expect_forbidden=True))
            OUTDIR.mkdir(parents=True, exist_ok=True); (OUTDIR / "http_006r1_non_member_snapshot.json").write_text(b)
            record(f"A04-{name}", "Instantané demandé par un non-membre", "200 neutre (period/position null, 0 enveloppe) → FORBIDDEN au contrat ; aucune donnée",
                   f"{st} {b[:160]}", st == 200 and jb.get("period") is None and jb.get("position") is None and jb.get("envelopes") == [] and F["e"] not in b)
        else:
            E(b, st, "FORBIDDEN"); record(f"A04-{name}", f"{name} JWT d'un non-membre", "403 / 42501, aucune donnée du duo", f"{st} {code_of(b)} {b[:80]}",
                                           st == 403 and code_of(b) == "42501" and F["e"] not in b)
        st, b = http(port, "POST", f"/rpc/duo_v3_{name}", body, jwt(F["users"][0], extra={"is_anonymous": True}))
        if name != "get_envelope_snapshot":
            E(b, st, "FORBIDDEN"); record(f"A05-{name}", f"{name} jeton d'utilisateur anonyme (is_anonymous)", "403 / 42501", f"{st} {code_of(b)}", st == 403 and code_of(b) == "42501")
    st, b = http(port, "POST", "/rpc/duo_v3_post_contribution", '{"p_household":"%s","p_occurred_on":"2026-11-27","p_idempotency_key":"%s"}' % (F["h"], uuid.uuid4()), tok)
    E(b, st, None); record("A06", "Paramètre p_amount_minor absent", "404 PGRST202", f"{st} {code_of(b)}", st == 404 and code_of(b) == "PGRST202")
    st, b = http(port, "POST", "/rpc/bootstrap_household", {"p_household": F["h"]}, tok, {"Content-Profile": "duo_v3_private"})
    record("A07", "Fonction privée via le schéma duo_v3_private", "406 (schéma non exposé)", f"{st} {code_of(b)}", st == 406)
    st, b = http(port, "POST", "/rpc/bootstrap_household", {"p_household": F["h"]}, tok)
    record("A08", "Fonction privée appelée dans public", "404 PGRST202", f"{st} {code_of(b)}", st == 404)
    st, b = http(port, "POST", "/duo_v3_entries", {"transaction_id": str(uuid.uuid4()), "account_id": F["env_acc"], "amount_minor": "1"}, tok)
    record("A09", "Écriture directe dans duo_v3_entries", "401/403/405", f"{st} {code_of(b)}", st in (401, 403, 405))
    st, b = http(port, "DELETE", "/duo_v3_transactions?household_id=eq." + F["h"], None, tok)
    record("A10", "Suppression directe de transactions", "refus ou 0 ligne", f"{st} {b[:60]}", st in (401, 403, 405) or (st in (200, 204) and b in ("", "[]")))
    st, b = http(port, "GET", "/duo_v3_transactions?select=id&household_id=eq." + F["h"], None, jwt(stranger))
    record("A11", "Lecture directe des transactions d'un autre duo", "200 []", f"{st} {b[:60]}", st == 200 and b.strip() == "[]")
    st, b = http(port, "GET", "/duo_v3_transactions?select=id", None)
    E(b, st, "UNAUTHENTICATED"); record("A12", "Lecture anonyme des transactions", "401 / 42501", f"{st} {code_of(b)}", st == 401)
    st, b = http(port, "PATCH", "/duo_v3_periods?household_id=eq." + F["h"], {"state": "closed"}, tok)
    record("A13", "Modification directe d'une période", "refus ou 0 ligne", f"{st} {b[:60]}", st in (401, 403, 405) or (st in (200, 204) and b in ("", "[]")))
    st, b = http(port, "GET", "/", None)
    paths = sorted(p for p in (json.loads(b).get("paths") or {}) if p.startswith("/rpc/")) if st == 200 else []
    record("A14", "RPC exposées (OpenAPI anonyme)", "aucune RPC financière listée pour anon, ou seulement les 4 RPC publiques",
           f"{st} rpc={paths}", st == 200 and not any(x in " ".join(paths) for x in ("bootstrap", "close_period", "activate_funds", "admin_catch_up")))

def evaluate():
    script = H / "eval_006r1.ts"
    out = {}
    for label, d in (("orig", A.contract_orig), ("r4", A.contract_r4)):
        r = subprocess.run(["node", str(script), d, label], input=json.dumps(EVAL), capture_output=True, text=True, env=MINENV)
        out[label] = json.loads(r.stdout) if r.returncode == 0 and r.stdout else {"erreur": r.stderr[-600:]}
    return out

def contract_records(ev):
    for label in ("orig", "r4"):
        x = ev.get(label, {})
        if "erreur" in x: record(f"K-{label}", "Évaluation par le contrat", "exécution", x["erreur"][-200:], False); continue
        snaps = [r for r in x["items"] if r["kind"] == "envelope_snapshot"]
        okv = [r for r in snaps if r["valid"] == r["expect_valid"]]
        record(f"K01-{label}", f"Instantanés 006r1 HTTP lus par le contrat {label} ({'fromSqlEnvelopeSnapshot' if label == 'orig' else 'readEnvelopeSnapshot, contexte complet'})",
               "100 % conformes à l'attendu (valides ; non-membre → FORBIDDEN)", f"{len(okv)}/{len(snaps)} ; écarts={[ (r['id'], r.get('detail')) for r in snaps if r not in okv][:4]}", len(okv) == len(snaps) and len(snaps) > 0)
        errs = [r for r in x["items"] if r["kind"] == "error"]
        leaks = [r for r in errs if r["leak"]]
        record(f"K02-{label}", f"Erreurs HTTP traduites par errorFromPostgrest ({label}) : message public, aucune fuite", "0 fuite",
               f"{len(errs)} erreurs ; codes={sorted(set(r['code'] for r in errs))} ; fuites={len(leaks)}", not leaks and len(errs) > 0)
        exp = [r for r in errs if r.get("expected")]
        bad = [(r["id"], r["status"], r["expected"], r["code"]) for r in exp if r["code"] != r["expected"]]
        record(f"K03-{label}", f"Erreurs d'authentification et d'autorisation : code attendu ({label})", "UNAUTHENTICATED / SESSION_EXPIRED / FORBIDDEN conformes",
               f"{len(exp) - len(bad)}/{len(exp)} conformes ; écarts={bad[:6]}", not bad, groupe="K")
        if label == "orig":                                   # 3.3 : reproductions attendues (ERR-02, R4-08), pas des échecs de la suite
            if bad and all(b[1] == 401 and b[2] == "UNAUTHENTICATED" and b[3] == "FORBIDDEN" for b in bad): RESULTS[-1]["statut"] = "Constat (ERR-02 reproduit sur 3.3)"
            k1 = RESULTS[-3]; nonok = [r for r in snaps if r not in okv]
            if nonok and all(r["id"] == "snap-stranger" for r in nonok): k1["statut"] = "Constat (R4-08 reproduit sur 3.3)"

def main():
    proc = None; created = False; ident = identity(); destroy = None
    try:
        shas, dom, lot3m2, rpcs, cat = build_db(); created = True
        proc, port = start_postgrest()
        run(port)
        ev = evaluate(); contract_records(ev)
        return ident, shas, dom, lot3m2, rpcs, cat, ev
    finally:
        if proc: proc.terminate(); proc.wait(timeout=10)
        globals()["DESTROY"] = drop_own_db()

if __name__ == "__main__":
    t0 = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    ident, shas, dom, lot3m2, rpcs, cat, ev = main()
    with conn("postgres", autocommit=True) as c:
        remaining = c.execute("select count(*) from pg_database where datname = %s", (DB,)).fetchone()[0]
        others = [r[0] for r in c.execute("select datname from pg_database where datname like 'g1h\\_%'").fetchall()]
    s = {}
    for r in RESULTS: s[r["statut"]] = s.get(r["statut"], 0) + 1
    out = dict(label=A.label, debut=t0, fin=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), variables_neutralisees=NEUTRALISED,
               identite_grappe=ident, base_jetable=DB, marqueur=MARK, destruction=DESTROY, base_restante=remaining, autres_g1h=others,
               postgrest_sha256=hashlib.sha256(pathlib.Path(A.postgrest).read_bytes()).hexdigest(), migrations=shas, domaine_minor_units=dom,
               contrat_orig=dict(reference="#26 64a0e0f4ff353c25b2f40ac6844eebb55094b313", sha256=contract_fp(A.contract_orig)),
               contrat_r4=dict(commit=A.contract_r4_commit, sha256=contract_fp(A.contract_r4)), archive_finance_sha256=ARCHIVE_SHA256,
               objets_lot3_m2_presents=lot3m2, rpc_executables_authenticated=rpcs, catalogue_006r1_sha16=cat, python_optimise=sys.flags.optimize,
               bilan=s, resultats=RESULTS, evaluation_contrat=ev)
    outdir = OUTDIR; outdir.mkdir(parents=True, exist_ok=True); (outdir / f"{A.label}.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
    print(json.dumps(dict(bilan=s, destruction=DESTROY, base_restante=remaining, catalogue=cat, lot3_m2=lot3m2), ensure_ascii=False))
