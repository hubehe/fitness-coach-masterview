-- Inwentaryzacja bazy Supabase (APH-005A). Tylko odczyt katalogu systemowego.
-- Nie czyta wierszy z tabel aplikacji i niczego nie zmienia.
-- Użycie: Supabase → SQL Editor → wklej całość → Run → Download CSV.
-- Wynik opisuje zabezpieczenia bazy, więc trzymaj go wyłącznie w prywatnym repozytorium.
-- Maskowanie adresów, identyfikatorów i kluczy jest pomocnicze. Przejrzyj wynik przed zapisaniem.
with managed(name) as (
  values ('auth'), ('storage'), ('realtime'), ('extensions'), ('graphql'), ('graphql_public'), ('vault'), ('pgsodium'),
    ('supabase_functions'), ('supabase_migrations'), ('net'), ('cron'), ('pgbouncer'), ('information_schema')
), own as (
  select oid, nspname from pg_namespace where nspname !~ '^pg_' and nspname not in (select name from managed)
), rel as (
  select c.oid, o.nspname, c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity, c.reloptions, c.relacl, c.relowner
  from pg_class c join own o on o.oid = c.relnamespace
  where c.relkind in ('r', 'p', 'v', 'm', 'f')
    and not exists (select from pg_depend d where d.objid = c.oid and d.classid = 'pg_class'::regclass and d.deptype = 'e')
), found(kategoria, schemat, nazwa, szczegoly) as (
  select '01 wersja', '', 'PostgreSQL', current_setting('server_version')
  union all
  select '02 rozszerzenie', n.nspname, e.extname, e.extversion
  from pg_extension e join pg_namespace n on n.oid = e.extnamespace
  union all
  select '03 tabela', rel.nspname, rel.relname, concat('RLS: ', case when relrowsecurity then 'włączone' else 'WYŁĄCZONE' end,
    case when relforcerowsecurity then ' (także dla właściciela)' end,
    '; używana od wyzerowania statystyk: ', case when coalesce(s.seq_scan, 0) + coalesce(s.idx_scan, 0) > 0 then 'odczyt' else 'brak odczytu' end,
    case when coalesce(s.n_tup_ins, 0) + coalesce(s.n_tup_upd, 0) + coalesce(s.n_tup_del, 0) > 0 then ', zapis' else ', brak zapisu' end)
  from rel left join pg_stat_user_tables s on s.relid = rel.oid where relkind in ('r', 'p', 'f')
  union all
  select '04 kolumna', nspname, relname || '.' || a.attname, concat(format_type(a.atttypid, a.atttypmod),
    case when a.attnotnull then ', wymagana' end, case when a.atthasdef then ', wartość domyślna: ' || pg_get_expr(d.adbin, d.adrelid) end)
  from rel join pg_attribute a on a.attrelid = rel.oid and a.attnum > 0 and not a.attisdropped
    left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where relkind in ('r', 'p', 'f')
  union all
  select '05 klucz lub reguła', nspname, relname || '.' || k.conname, pg_get_constraintdef(k.oid)
  from rel join pg_constraint k on k.conrelid = rel.oid
  union all
  select '06 indeks', nspname, relname || '.' || i.indexrelid::regclass, pg_get_indexdef(i.indexrelid)
  from rel join pg_index i on i.indrelid = rel.oid
  union all
  select '07 widok', nspname, relname, concat(case relkind when 'm' then 'zmaterializowany; ' end,
    case when array_to_string(reloptions, ',') ~ 'security_invoker=(true|on|1)' then 'uprawnienia czytającego' else 'uprawnienia właściciela, omija RLS czytającego' end)
  from rel where relkind in ('v', 'm')
  union all
  select '08 funkcja', o.nspname, p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
    concat(l.lanname, '; zwraca ', pg_get_function_result(p.oid), case when p.prosecdef then '; SECURITY DEFINER' end,
      case when p.prosecdef and not coalesce(array_to_string(p.proconfig, ','), '') ~ 'search_path' then ' BEZ ustalonego search_path' end,
      case when has_function_privilege('public', p.oid, 'execute') then '; może ją wywołać każda rola' end)
  from pg_proc p join own o on o.oid = p.pronamespace join pg_language l on l.oid = p.prolang
  where not exists (select from pg_depend d where d.objid = p.oid and d.classid = 'pg_proc'::regclass and d.deptype = 'e')
  union all
  select '09 wyzwalacz', n.nspname, c.relname || '.' || t.tgname, concat(t.tgfoid::regproc, case t.tgenabled when 'D' then '; WYŁĄCZONY' end)
  from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace join pg_proc p on p.oid = t.tgfoid
  where not t.tgisinternal and (n.oid in (select oid from own) or p.pronamespace in (select oid from own))
  union all
  select '10 polityka RLS', schemaname, tablename || '.' || policyname,
    concat(cmd, ' dla ', array_to_string(roles, ', '), '; widoczne: ' || qual, '; zapis: ' || with_check)
  from pg_policies where schemaname = 'storage' or schemaname in (select nspname from own)
  union all
  select '11 uprawnienia', nspname, relname, string_agg(who || ': ' || what, '; ' order by who)
  from (
    select rel.nspname, rel.relname, coalesce(r.rolname, 'PUBLIC') as who, string_agg(x.privilege_type, ', ' order by x.privilege_type) as what
    from rel cross join lateral aclexplode(coalesce(rel.relacl, acldefault('r', rel.relowner))) x left join pg_roles r on r.oid = x.grantee
    where x.grantee <> rel.relowner group by 1, 2, 3
  ) grants group by 2, 3
  union all
  select '12 rodzaj wyliczeniowy', o.nspname, t.typname, string_agg(e.enumlabel, ', ' order by e.enumsortorder)
  from pg_enum e join pg_type t on t.oid = e.enumtypid join own o on o.oid = t.typnamespace group by 2, 3
  union all
  -- Poniższe części mogą nie istnieć w projekcie. Treść zadania cyklicznego nie jest pokazywana, bo bywają w niej klucze.
  select '13 zadanie cykliczne', 'cron', x.name, x.detail
  from xmltable('/table/row' passing query_to_xml(case when to_regclass('cron.job') is null then 'select 1 as name, 1 as detail where false' else
    $q$select coalesce(jobname, 'zadanie ' || jobid) as name, concat(schedule, case when not active then '; WYŁĄCZONE' end,
      case when command ~* 'bearer|apikey|secret|token|password' then '; treść może zawierać klucz' end) as detail from cron.job$q$ end, false, false, '')
    columns name text, detail text) x
  union all
  select '14 magazyn plików', 'storage', x.name, x.detail
  from xmltable('/table/row' passing query_to_xml(case when to_regclass('storage.buckets') is null then 'select 1 as name, 1 as detail where false' else
    $q$select b.name, concat(case when b.public then 'PUBLICZNY' else 'prywatny' end, '; plików: ', (select count(*) from storage.objects o where o.bucket_id = b.id)) as detail from storage.buckets b$q$ end, false, false, '')
    columns name text, detail text) x
  union all
  select '15 migracje', 'supabase_migrations', x.name, x.detail
  from xmltable('/table/row' passing query_to_xml(case when to_regclass('supabase_migrations.schema_migrations') is null then 'select 1 as name, 1 as detail where false' else
    $q$select 'zapisane migracje' as name, concat(count(*), '; ostatnia: ', max(version)) as detail from supabase_migrations.schema_migrations$q$ end, false, false, '')
    columns name text, detail text) x
), masked as (
  select kategoria, schemat, nazwa, szczegoly, regexp_replace(regexp_replace(regexp_replace(szczegoly,
    '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}', '<adres>', 'g'),
    '[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}', '<identyfikator>', 'g'),
    'sb_(secret|publishable)_[[:alnum:]_-]+|eyJ[[:alnum:]_.-]{20,}|[[:alnum:]_-]{40,}', '<długi ciąg>', 'g') as safe
  from (select kategoria, schemat, nazwa, regexp_replace(szczegoly, '\s+', ' ', 'g') as szczegoly from found) one_line
)
select kategoria, schemat, nazwa, safe as szczegoly, case when safe <> szczegoly then 'TAK' else '' end as "wpisana na stałe wartość"
from masked order by 1, 2, 3;
