#!/usr/bin/env bash
# Próba kopii, odtworzenia i wycofania zmiany na danych syntetycznych (APH-005B).
# Tworzy tymczasowy serwer PostgreSQL bez dostępu z sieci i usuwa go na końcu.
# Nie łączy się z Supabase i nie przyjmuje adresu żadnej innej bazy.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
if [ "$(id -u)" = 0 ]; then # PostgreSQL nie działa z konta root
  copy=$(mktemp -d); cp "$here"/*.sql "$here"/restore-drill.sh "$copy"; chmod -R a+rX "$copy"; code=0
  runuser -u postgres -- env -u PGHOST -u PGDATABASE -u PGUSER bash "$copy/restore-drill.sh" || code=$?
  rm -rf "$copy"; exit $code
fi
bin=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1); export PATH="${bin:+$bin:}$PATH"
unset PGHOSTADDR PGSERVICE PGPASSWORD PGOPTIONS
work=$(mktemp -d); cd "$work"
trap 'pg_ctl -D "$work/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
initdb -D db -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
pg_ctl -D db -w -l log -o "-c listen_addresses='' -k $work" start >/dev/null
export PGHOST=$work PGUSER=postgres
sql() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
ok() { echo "OK    $1"; }
same() { if diff "$2" "$3" >difference; then ok "$1"; else echo "BŁĄD  $1"; head -5 difference; exit 1; fi; }

# To, co w Supabase dostarcza platforma: role, konta i funkcja auth.uid().
platform() {
  createdb "$1"
  sql -d "$1" -c "create schema auth; create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as \$\$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;
    grant usage on schema auth, public to anon, authenticated;"
}
inventory() { sql -At -d "$1" -f "$here/inventory.sql" | sed 's/; używana od[^|]*//'; }
# Liczba wierszy i suma kontrolna każdej tabeli.
sums() {
  for t in auth.users $(sql -At -d "$1" -c "select format('%I.%I', schemaname, tablename) from pg_tables where schemaname = 'public' order by 1"); do
    sql -At -d "$1" -c "select '$t', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from $t x"
  done
}
restore() { # katalog kopii, nowa baza
  platform "$2" && sql -d "$2" --single-transaction -f "$1/schema.sql" -c "set session_replication_role = replica" -f "$1/data.sql" >/dev/null
}
seen() { sql -At -d "$1" -c "set role $2" -c "select set_config('request.jwt.claim.sub', '$3', false)" -c "select count(*) from public.sessions" | tail -1; }

sql -c "create role anon; create role authenticated; create role service_role bypassrls"
platform source; sql -d source -f "$here/synthetic.sql"

mkdir backup
pg_dump source --schema-only --schema=public | sed '/^CREATE SCHEMA public;$/d' >backup/schema.sql
pg_dump source --data-only --table='public.*' --table=auth.users >backup/data.sql
(cd backup && sha256sum schema.sql data.sql >sums.txt)
inventory source >source.schema; sums source >source.data
ok "kopia: $(wc -l <source.data) tabel, $(awk -F'|' '{n += $2} END {print n}' source.data) wierszy"

restore backup restored
inventory restored >restored.schema; sums restored >restored.data
# Pełna definicja obejmuje też treść funkcji i widoków. Wiersze \restrict zawierają losowy ciąg.
definition() { pg_dump "$1" --schema-only --schema=public | grep -v '^\\\(un\)\?restrict '; }
definition source >source.definition; definition restored >restored.definition
same "pełne definicje, także treść funkcji i widoków, są takie same" source.definition restored.definition
same "struktura, klucze, polityki i uprawnienia po odtworzeniu są takie same" source.schema restored.schema
same "wiersze i sumy kontrolne po odtworzeniu są takie same" source.data restored.data

a=00000000-0000-4000-8000-0000000000a1; b=00000000-0000-4000-8000-0000000000b2
[ "$(seen restored authenticated $a)/$(seen restored authenticated $b)/$(seen restored authenticated '')" = 160/40/0 ] || { echo "BŁĄD  RLS"; exit 1; }
! seen restored anon '' >/dev/null 2>&1 || { echo "BŁĄD  dostęp bez logowania"; exit 1; }
ok "RLS po odtworzeniu: każde konto widzi tylko swoje sesje, bez logowania nie ma dostępu"
sql -d restored -c "insert into public.sets (session_id, exercise_name, set_number) select id, 'Nowe', 1 from public.sessions limit 1"
ok "po odtworzeniu można dopisywać nowe wiersze"

cp -r backup damaged; head -c 20000 backup/data.sql >damaged/data.sql
! (cd damaged && sha256sum --status -c sums.txt) || { echo "BŁĄD  suma kontrolna"; exit 1; }
! restore damaged partial 2>/dev/null || { echo "BŁĄD  przyjęto uszkodzoną kopię"; exit 1; }
[ "$(sql -At -d partial -c "select count(*) from pg_tables where schemaname = 'public'")" = 0 ]
ok "uszkodzona kopia jest wykryta, a baza docelowa zostaje pusta"

! sql -d source --single-transaction -c "alter table public.sessions add column extra text" -c "update public.sessions set status = 'zła wartość'" 2>/dev/null
inventory source >now.schema; sums source >now.data
same "nieudana migracja nie zostawia śladu w strukturze" source.schema now.schema
same "nieudana migracja nie zostawia śladu w danych" source.data now.data

sql -d source --single-transaction -c "alter table public.sessions add column extra text"
sql -d source --single-transaction -c "alter table public.sessions drop column extra"
inventory source >now.schema; same "migrację dodającą kolumnę można wycofać" source.schema now.schema

sql -d source -c "update public.sessions set user_notes = null"
restore backup rescue; sums rescue >now.data
same "po błędnej zmianie danych pełny stan wraca z kopii do osobnej bazy" source.data now.data

grep -q 'hardcoded.*<identyfikator>.*<adres>.*|TAK$' source.schema && ! grep -q '@example.test\|0000000000a1' source.schema || { echo "BŁĄD  maskowanie"; exit 1; }
ok "inwentaryzacja maskuje identyfikator i adres wpisane w politykę"
echo "Próba zakończona. PostgreSQL $(sql -At -c 'show server_version'), dane syntetyczne."
