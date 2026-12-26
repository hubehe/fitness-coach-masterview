-- Zastępczy schemat do ćwiczenia kopii i odtwarzania (APH-005B). Wszystkie dane są zmyślone.
-- To NIE jest kopia produkcji. Pola pochodzą z odpowiedzi API widocznych we frontendzie,
-- a nazwy tabel, klucze i polityki są wymyślone na potrzeby próby.
create table public.sessions (
  id uuid primary key, user_id uuid not null references auth.users on delete restrict, session_date date not null,
  session_type text not null, status text not null check (status in ('planned', 'completed', 'partial', 'cancelled')),
  session_rpe numeric(3, 1), user_notes text, recorded_at timestamptz not null default now()
);
create table public.activities (
  garmin_activity_id bigint primary key, user_id uuid not null references auth.users on delete restrict,
  session_id uuid references public.sessions, activity_type text, started_at_utc timestamptz not null,
  duration_s numeric, distance_m numeric, training_load numeric
);
create table public.sets (
  id bigint generated always as identity primary key, session_id uuid not null references public.sessions,
  exercise_name text not null, set_number int not null, load_kg numeric(6, 2), repetitions int, rpe numeric(3, 1),
  unique (session_id, exercise_name, set_number)
);
create table public.audit (id bigint generated always as identity primary key, what text not null);
create index sessions_by_day on public.sessions (user_id, session_date desc);

create function public.note_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.audit (what) values (tg_table_name || ' ' || tg_op); return new; end $$;
create trigger sessions_audit after insert or update on public.sessions for each row execute function public.note_change();
create view public.weekly with (security_invoker = true) as
  select user_id, date_trunc('week', session_date)::date as week, count(*) as sessions from public.sessions group by 1, 2;

alter table public.sessions enable row level security;
alter table public.activities enable row level security;
alter table public.sets enable row level security;
alter table public.audit enable row level security;
create policy own_sessions on public.sessions to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_activities on public.activities for select to authenticated using (user_id = auth.uid());
create policy own_sets on public.sets for select to authenticated
  using (exists (select from public.sessions s where s.id = session_id and s.user_id = auth.uid()));
-- Celowo zły przykład: inwentaryzacja ma wykryć i zamaskować identyfikator oraz adres.
create policy hardcoded on public.audit for select to authenticated
  using (auth.uid() = '00000000-0000-4000-8000-0000000000a1' or 'trener@example.test' = current_setting('app.email', true));
grant select, insert, update on public.sessions to authenticated;
grant select on public.activities, public.sets, public.audit, public.weekly to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'a@example.test'), ('00000000-0000-4000-8000-0000000000b2', 'b@example.test');
insert into public.sessions (id, user_id, session_date, session_type, status, session_rpe, user_notes, recorded_at)
select ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid,
  ('00000000-0000-4000-8000-0000000000' || case when n % 5 = 0 then 'b2' else 'a1' end)::uuid,
  date '2026-01-01' + n, (array['strength', 'running', 'match'])[1 + n % 3], case when n % 7 = 0 then 'partial' else 'completed' end,
  case when n % 4 = 0 then null when n % 9 = 0 then 0 else 6.5 end, E'Zażółć „gęślą" jaźń; \\N\tnowy\nwiersz ' || n, timestamptz '2026-01-01 18:00+01' + n * interval '1 day'
from generate_series(1, 200) n;
insert into public.activities
select n, s.user_id, s.id, 'running', s.recorded_at, case when n % 6 = 0 then null else 1800 + n end, case when n % 6 = 0 then 0 else 5000.5 + n end, null
from generate_series(1, 200) n join public.sessions s on s.id = ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid;
insert into public.sets (session_id, exercise_name, set_number, load_kg, repetitions, rpe)
select s.id, 'Rumuński martwy ciąg', k, case when k = 3 then null else 50 + 2.5 * k end, 6, case when k = 1 then null else 7 end
from public.sessions s cross join generate_series(1, 3) k where s.session_type = 'strength';
