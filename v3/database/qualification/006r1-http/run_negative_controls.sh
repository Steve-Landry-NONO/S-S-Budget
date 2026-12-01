#!/bin/sh
# G1-ISO-01 — contrôles négatifs du harnais (doivent TOUS s'arrêter avant de créer la moindre base).
# Exécutés sous python3 -O, avec un environnement libpq volontairement pollué. Aucune cible distante.
# Variables attendues (mêmes valeurs que l'exécution nominale, voir README.md) :
#   POSTGREST_BIN SQL_ROOT CONTRACT_ORIG CONTRACT_R4 CONTRACT_R4_COMMIT ARCHIVE_FINANCE EXPECT_DATA_DIR [SOCKET_DIR=/tmp] [PORT=54317]
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
SOCKET_DIR=${SOCKET_DIR:-/tmp}; PORT=${PORT:-54317}
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
ln -s "$SOCKET_DIR" "$TMP/socket_symlink"; mkdir "$TMP/no_socket"; printf 'x' > "$TMP/fake.js"
mkdir -p "$TMP/sqlroot_extra/supabase/migrations" && cp "$SQL_ROOT"/supabase/migrations/2026*.sql "$TMP/sqlroot_extra/supabase/migrations/" \
  && : > "$TMP/sqlroot_extra/supabase/migrations/20261126130000_duo_v3_membership_lifecycle.sql"   # migration lot 3 simulée (vide)
count() { psql -X -h "$SOCKET_DIR" -p "$PORT" -U supabase_admin -d postgres -Atc "select count(*) from pg_database where datname like 'g1h\_%'"; }
run() {
  id=$1; shift
  out=$(env PGOPTIONS="-c statement_timeout=1" PGAPPNAME=pollue PGHOST=/nonexistent PGDATABASE=dev \
        python3 -O "$HERE/pgrst_006r1_qualify.py" --postgrest "$POSTGREST_BIN" --sql-root "$SQL_ROOT" \
        --contract-orig "$CONTRACT_ORIG" --contract-r4 "$CONTRACT_R4" --contract-r4-commit "$CONTRACT_R4_COMMIT" \
        --archive-finance "$ARCHIVE_FINANCE" --expect-data-dir "$EXPECT_DATA_DIR" --socket-dir "$SOCKET_DIR" --port "$PORT" \
        --label "neg_$id" "$@" 2>&1 | tail -1); rc=$?
  n=$(count); case "$out" in ISOLATION*) verdict=ARRET_ATTENDU;; *) verdict=ECHEC_DU_CONTROLE;; esac
  [ "$n" = 0 ] || verdict=ECHEC_BASE_CREEE
  printf '%s | %s | bases g1h_=%s | %s\n' "$id" "$verdict" "$n" "$out"
}
run N1 --expect-cluster-name autre-grappe
run N2 --expect-data-dir /nonexistent/data
run N3 --socket-dir "$TMP/socket_symlink"
run N4 --socket-dir "$TMP/no_socket"
run N5 --sql-root "$TMP/sqlroot_extra"
run N6 --contract-r4-commit 193117f
run N7 --archive-finance "$TMP/fake.js"
