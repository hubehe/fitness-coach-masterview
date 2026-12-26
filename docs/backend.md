# Backend: co wiemy, a czego nie widać

Stan na 26.12.2026 (APH-005A). Ten plik jest publiczny. Schemat, polityki RLS, kod funkcji i wyniki inwentaryzacji trafiają wyłącznie do prywatnego repozytorium backendu.

Oznaczenia:

- **Potwierdzone** — wynika z kodu frontendu w tym repozytorium.
- **Deklarowane** — opisuje to dokumentacja projektu, ale nikt nie sprawdził tego w Supabase.
- **Nieznane** — nie było dostępu.

## Stan dostępu

| Element | Stan | Czego potrzeba |
|---|---|---|
| Kod funkcji `fitness-dashboard` i `fitness-dashboard-v3` | Nieznane. Potwierdzone są tylko adresy i odpowiedzi, których oczekuje frontend. | Odczyt projektu Supabase |
| Inne funkcje Edge Functions | Nieznane | Odczyt projektu |
| Tabele, relacje, indeksy, widoki, funkcje bazy | Nieznane. Nazwy pól w API nie dowodzą nazw tabel ani kolumn. | `tools/backend/inventory.sql` |
| Polityki RLS i uprawnienia | Deklarowane jako włączone | `tools/backend/inventory.sql` |
| Lista dostępu sprawdzana po stronie serwera | Deklarowane | Kod funkcji i inwentaryzacja |
| Synchronizacja z Garminem, zadania cykliczne | Nieznane: gdzie działa, jak często i na jakich danych logowania | Inwentaryzacja, kod funkcji i informacja od właściciela |
| Pliki FIT: Storage czy tabela | Nieznane | Inwentaryzacja |
| Kto zapisuje raporty, serie i plan | Nieznane. Frontend tego nie robi. | Informacja od właściciela |
| Prywatne repozytorium backendu | Nie istnieje albo nie jest udostępnione | Zgoda właściciela |

## Powiązania frontendu z backendem

Frontend nie czyta bazy bezpośrednio. Korzysta z logowania Supabase i dwóch funkcji. Każde żądanie ma token użytkownika i klucz publiczny (`publishable`), a czas oczekiwania to 30 s. Odpowiedź 401 lub 403 usuwa dane z ekranu. Obsługa jest w `assets/v3-state.js`.

| Wywołanie | Kiedy | Oczekiwana odpowiedź |
|---|---|---|
| `GET fitness-dashboard/api` | start i odświeżenie | `sessions`, `activities`, `daily`, `sets`, `runs`, `imports`. Brak którejkolwiek listy oznacza błąd danych podstawowych. |
| `GET fitness-dashboard-v3/api` | start i odświeżenie | `metadata`, `classifications`, `favorites`, `fit`, `summaries`, `plan` oraz znaczniki błędów `summaryError`, `planError`. Każda część może być niedostępna osobno. |
| `GET fitness-dashboard-v3/api?activity=<id>` | otwarcie analizy FIT | `laps` i `records` |
| `POST fitness-dashboard-v3/api` z `{"action":"favorite","name","value"}` | ulubione ćwiczenie | nowe `favorites` i `classifications` |
| `POST fitness-dashboard-v3/api` z `{"action":"classify","key","value"}` | zmiana rodzaju sesji | nowe `favorites` i `classifications` |
| Supabase Auth | logowanie hasłem, kodem lub linkiem, zmiana hasła, wylogowanie | sesja użytkownika |

To jedyne dwa zapisy wykonywane przez aplikację. Wykonanie treningu siłowego i biegowego zostaje w pamięci karty przeglądarki.

### Pola używane przez frontend

| Dane | Pola | Gdzie widoczne |
|---|---|---|
| `activities` | `garmin_activity_id`, `session_id`, `activity_name`, `activity_type`, `started_at_utc`, `duration_s`, `distance_m`, `average_hr_bpm`, `max_hr_bpm`, `training_load`, `segments` (połowy meczu) | wszystkie widoki |
| `sessions` | `id`, `garmin_activity_id`, `session_date`, `session_type`, `status`, `session_rpe`, `user_notes`, `match_role`, `pain_report`, `source`, `recorded_at` | Dziennik, Dziś, Sędzia |
| `sets` | `session_id`, `exercise_name`, `exercise_order`, `set_number`, `load_kg`, `repetitions`, `duration_seconds`, `rpe`, `reported_notes` | Siła i moc, szczegóły, tryb siłowy |
| `runs` | `session_id`, `duration_seconds`, `distance_m`, `effort_category` | biegi i mecze z raportu |
| `daily` | `calendar_date`, `sleep_seconds`, `hrv_last_night_ms`, `hrv_weekly_avg_ms`, `hrv_baseline_low_ms`, `hrv_baseline_high_ms`, `hrv_status`, `resting_hr_bpm` | Dziś, Regeneracja |
| `imports` | `status`, `finished_at` | Analityka, „Źródła i ograniczenia” |
| `metadata` | `id`, `kind` | rodzaj sesji |
| `classifications` | klucz `g:<aktywność>` lub `s:<raport>` → rodzaj sesji | wszystkie widoki |
| `fit` | `garmin_activity_id` | informacja, że plik FIT istnieje |
| `summaries` | `id`, `quality`, `lap` (`index`, `seconds`, `distance`, `hr`, `cadence`), `timeInRange` (`below`, `inside`, `valid`) | Bieganie, Dziś |
| `plan` | `plan_date`, `slot`, `status`, `kind`, `title`, `duration_label`, `location`, `intensity`, `instructions`, `linked_session_id`, `updated_at` | Dziś, Plan, tryby treningowe |

`max_hr_bpm` i `match_role` pochodzą ze starszego kodu frontendu. Nie wiadomo, czy API nadal je zwraca.

Limity odpowiedzi, z których korzystają ostrzeżenia w aplikacji: 300 aktywności, 150 raportów, 1000 serii, 90 rekordów dziennych i 20 podsumowań biegów (`assets/v3-coverage.js`). Są deklarowane, a nie odczytane z kodu funkcji.

## Jak uzupełnić inwentaryzację

1. Właściciel zakłada prywatne repozytorium albo zgadza się na jego utworzenie. Musi być oddzielne od tego.
2. Właściciel udostępnia projekt Supabase w trybie tylko do odczytu, ograniczonym do tego jednego projektu. Nie podaje haseł ani kluczy w rozmowie.
3. Uruchomienie `tools/backend/inventory.sql` w SQL Editor. Zapytanie czyta tylko katalog systemowy. Maskuje adresy, identyfikatory i klucze, a w ostatniej kolumnie wskazuje miejsca, w których były wpisane na stałe.
4. Pobranie kodu funkcji i schematu bez danych:

```bash
supabase functions download --use-api --remote=<projekt>
```

```bash
supabase db dump --remote=<projekt> -f schema.sql
```

5. Przegląd przed zapisaniem. Żadnych haseł, tokenów Garmin, kluczy, adresów, identyfikatorów użytkowników ani wierszy z tabel. Jeśli kod lub polityka zawiera taką wartość, plik nie trafia do repozytorium, a usunięcie wartości jest osobnym zadaniem.
6. Porównanie kodu funkcji z tabelą powiązań powyżej i oznaczenie, które elementy są naprawdę używane. „Brak odczytu” w inwentaryzacji to wskazówka, a nie dowód, bo statystyki można wyzerować.

Układ prywatnego repozytorium: `supabase/functions/`, `supabase/migrations/`, `schema.sql`, `docs/inventory.md`, `docs/configuration.md` (nazwy sekretów i ustawień, bez wartości).
