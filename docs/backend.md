# Backend: co wiemy, a czego nie widać

Stan na 26.12.2026 (APH-005A). Ten plik jest publiczny. Schemat, polityki RLS, kod funkcji i wyniki inwentaryzacji trafiają wyłącznie do prywatnego repozytorium backendu.

Oznaczenia:

- **Potwierdzone** — wynika z kodu frontendu albo z odczytu projektu Supabase 26.12.2026.
- **Wniosek** — pasuje do odczytu, ale nikt tego nie potwierdził.
- **Nieznane** — nie sprawdzono.

## Stan dostępu

| Element | Stan | Gdzie szczegóły |
|---|---|---|
| Kod funkcji `fitness-dashboard` i `fitness-dashboard-v3` | Potwierdzone, zgodne z opisem poniżej | prywatne repozytorium |
| Pozostałe funkcje, tabele, relacje, indeksy, migracje | Potwierdzone, zapisane | prywatne repozytorium |
| Uprawnienia, RLS i lista dostępu po stronie serwera | Potwierdzone | prywatne repozytorium |
| Synchronizacja z Garminem | Potwierdzone: działa w Supabase jako zadanie cykliczne | prywatne repozytorium |
| Pliki FIT | Potwierdzone: prywatny magazyn plików Supabase, a odczytane próbki w bazie | prywatne repozytorium |
| Kto zapisuje raporty, serie i plan | Wniosek: asystent podłączony do bazy. Obecna produkcja nie robi tego z aplikacji. Nowa wersja funkcji przyjmuje raport zawodnika, trening dodany ręcznie i wykonane serie, ale nadal nie plan. | informacja od właściciela |
| Ustawienia logowania | Nieznane | panel Supabase |

Prywatne repozytorium to `hubehe/fitness-coach-backend`. Agent bez dostępu do niego nie zgaduje, tylko prosi właściciela o dostęp.

## Powiązania frontendu z backendem

Frontend nie czyta bazy bezpośrednio. Korzysta z logowania Supabase i dwóch funkcji. Każde żądanie ma token użytkownika i klucz publiczny (`publishable`), a czas oczekiwania to 30 s. Odpowiedź 401 lub 403 usuwa dane z ekranu. Obsługa jest w `assets/v3-state.js`.

| Wywołanie | Kiedy | Oczekiwana odpowiedź |
|---|---|---|
| `GET fitness-dashboard/api` | start i odświeżenie | `sessions`, `activities`, `daily`, `sets`, `runs`, `imports`. Brak którejkolwiek listy oznacza błąd danych podstawowych. |
| `GET fitness-dashboard/api?from=&to=&cursor=` | starszy okres w Dzienniku, Sile i mocy, Analityce, Bieganiu, Szybkości lub u Sędziego, tylko gdy odpowiedź podstawowa ma `capabilities.history = 1` | część historii: `history` (`covered`, `next`, `sources`, `undated_activities`), `sessions`, `activities`, `sets`, `runs`, `metadata`, `fit` |
| `GET fitness-dashboard-v3/api` | start i odświeżenie | `metadata`, `classifications`, `favorites`, `fit`, `summaries`, `plan` oraz znaczniki błędów `summaryError`, `planError`. Każda część może być niedostępna osobno. |
| `GET fitness-dashboard-v3/api?activity=<id>` | otwarcie analizy FIT, w meczu osobno dla wybranej połowy (`id` z `segments`) | `laps` i `records` |
| `POST fitness-dashboard/api` z `{"action":"report","target","request_id","values"}` | „Zapisz raport”, tylko gdy odpowiedź podstawowa ma `capabilities.reports = 1` | `target` i aktualny `report`; przy odmowie `error` i zwykle `report` |
| `POST fitness-dashboard/api` z `{"action":"create","request_id","session"}` | „Dodaj trening” w Dzienniku, tylko gdy `capabilities.manual_sessions = 1`. Pola `session`: `date`, `kind`, `status`, opcjonalnie `match_role`, `duration_seconds`, `distance_m` | `target` nowej sesji, `date`, `kind`, `status`; `already_created`, gdy pod tym numerem jest już inny trening |
| `POST fitness-dashboard/api` z `{"action":"link","target","activity"}` | „Połącz z aktywnością Garmin” w szczegółach ręcznego treningu, tylko gdy `capabilities.links = 1` | `target` i `activity`; przy odmowie `error`, np. `activity_taken` lub `report_conflict`. Trening ma potem klucz `g:<aktywność>`, a adres `s:<sesja>` nadal do niego prowadzi |
| `POST fitness-dashboard/api` z `{"action":"save_sets","target","sets"}` | „Zapisz trening” w podsumowaniu trybu siłowego, tylko gdy `capabilities.sets = 1` i `manual_sessions = 1`. Seria: `exercise_order`, `set_number`, `exercise_name`, opcjonalnie `repetitions`, `load_kg`, `rpe`, `duration_seconds`, `reported_notes` | `target` i liczba `sets`; przy odmowie `error`, np. `sets_exist`. Ponowienie tego samego zestawu niczego nie dubluje |
| `POST fitness-dashboard/api` z `{"action":"correct","target","request_id","version","before","values"}` | „Zatwierdź zmiany”, tylko gdy `capabilities.corrections = 1` | aktualny `report`; `conflict`, gdy raport zmienił się w międzyczasie |
| `POST fitness-dashboard-v3/api` z `{"action":"favorite","name","value"}` | ulubione ćwiczenie | nowe `favorites` i `classifications` |
| `POST fitness-dashboard-v3/api` z `{"action":"classify","key","value"}` | zmiana rodzaju sesji | nowe `favorites` i `classifications` |
| Supabase Auth | logowanie hasłem, kodem lub linkiem, zmiana hasła, wylogowanie | sesja użytkownika |

To jedyne zapisy wykonywane przez aplikację. Raport nie tworzy ani nie zmienia sesji, planu i pomiarów. Ponowienie z tym samym `request_id` nie tworzy duplikatu. Wykonanie treningu siłowego i biegowego zostaje w pamięci karty przeglądarki.

### Pola używane przez frontend

| Dane | Pola | Gdzie widoczne |
|---|---|---|
| `activities` | `garmin_activity_id`, `session_id`, `activity_name`, `activity_type`, `started_at_utc`, `duration_s`, `distance_m`, `average_hr_bpm`, `max_hr_bpm`, `training_load`, `segments` (połowy meczu), `segments_expected` (liczba powiązanych części, tylko nowa wersja funkcji) | wszystkie widoki |
| `sessions` | `id`, `garmin_activity_id`, `session_date`, `session_type`, `status`, `session_rpe`, `user_notes`, `match_role`, `pain_report`, `source` (`manual` oznacza trening dodany w aplikacji), `recorded_at` | Dziennik, Dziś, Sędzia |
| `report` w sesji lub w aktywności bez sesji, tylko nowa wersja funkcji | `values` (`session_rpe`, `pain_level`, `pain_location`, `notes`), `pain_report`, `saved_at`, `version`, `corrected_at`, `history` (`saved_at`, `changed`, `previous`, `values`) | szczegóły, Dziś, formularz raportu |
| `sets` | `session_id`, `exercise_name`, `exercise_order`, `set_number`, `load_kg`, `repetitions`, `duration_seconds`, `rpe`, `reported_notes` | Siła i moc, szczegóły, tryb siłowy |
| `runs` | `session_id`, `duration_seconds`, `distance_m`, `effort_category` | biegi i mecze z raportu |
| `daily` | `calendar_date`, `sleep_seconds`, `hrv_last_night_ms`, `hrv_weekly_avg_ms`, `hrv_baseline_low_ms`, `hrv_baseline_high_ms`, `hrv_status`, `resting_hr_bpm` | Dziś, Regeneracja |
| `imports` | `status`, `started_at`, `finished_at`, `resources_succeeded`, `resources_failed` | Analityka, „Źródła i ograniczenia”, oraz panel „Aktualność danych” |
| `metadata` | `id`, `kind` | rodzaj sesji |
| `classifications` | klucz `g:<aktywność>` lub `s:<raport>` → rodzaj sesji | wszystkie widoki |
| `fit` | `garmin_activity_id` | informacja, że plik FIT istnieje |
| `summaries` | `id`, `quality`, `lap` (`index`, `seconds`, `distance`, `hr`, `cadence`), `timeInRange` (`below`, `inside`, `valid`) | Bieganie, Dziś |
| `main_parts` | `session_id`, `activity_id`, `confirmed`, `environment`, `segments` (`role`, `lap` albo `from` i `to`, korekty, `measured`), `corrections`, `unmeasured`; brak pola to starszy serwer | Bieganie, Dziennik, szczegóły biegu |
| `plan` | `plan_date`, `slot`, `status`, `kind`, `title`, `duration_label`, `location`, `intensity`, `instructions`, `linked_session_id`, `updated_at` | Dziś, Plan, tryby treningowe |

API zwraca `max_hr_bpm` i `match_role` (potwierdzone w kodzie funkcji). Pusta wartość oznacza, że nie ma jej w bazie.

Limity odpowiedzi, z których korzystają ostrzeżenia w aplikacji: 300 aktywności, 150 raportów, 1000 serii, 90 rekordów dziennych i 20 podsumowań biegów (`assets/v3-coverage.js`). Potwierdzone w kodzie funkcji. Dodatkowo plan obejmuje 180 dni wstecz i do przodu, a szczegóły biegów z raportów są ograniczone do 150.

### Starsza historia (APH-003B)

Kod funkcji jest przygotowany w prywatnym repozytorium. **Nie jest wdrożony.** Bez niego aplikacja pokazuje, że serwer nie oddaje starszej historii, i działa jak dotychczas.

- Aplikacja pobiera części od najnowszej, aż `covered.from` sięgnie początku okresu. Tylko wtedy pisze, że pobrano wszystkie treningi zapisane w bazie.
- Sesja pochodzi zawsze w całości z jednej odpowiedzi, razem z seriami. Świeższa odpowiedź zastępuje starszą.
- Błąd, nieznana odpowiedź albo brak listy nie jest kompletem. Pobrane dni zostają, a ponowienie zaczyna od brakujących.
- Historia oddaje listę plików FIT, ale nie podsumowania biegów. Starszy bieg bez podsumowania jest na liście sesji, a nie na wykresie tempa.
- Komplet wierszy z bazy nie dowodzi, że zegarek zapisał każdy trening.

## Jak powtórzyć inwentaryzację

1. Dostęp do Supabase tylko do tego jednego projektu, najlepiej tylko do odczytu. Bez haseł i kluczy w rozmowie.
2. `tools/backend/inventory.sql` w SQL Editor albo w transakcji `begin transaction read only`. Zapytanie czyta tylko katalog systemowy. Maskuje adresy, identyfikatory i klucze, a w ostatniej kolumnie wskazuje takie miejsca. Może tam trafić także długa nazwa indeksu, więc każde „TAK” trzeba obejrzeć.
3. Porównanie z prywatnym repozytorium: kod funkcji, migracje, zadania cykliczne i struktura. Różnica oznacza zmianę zrobioną poza repozytorium.
4. Przegląd przed zapisaniem. Żadnych haseł, tokenów Garmin, kluczy, adresów, identyfikatorów użytkowników ani wierszy z tabel. Jeśli kod lub polityka zawiera taką wartość, plik nie trafia do repozytorium, a usunięcie wartości jest osobnym zadaniem.

„Brak odczytu” w inwentaryzacji to wskazówka, a nie dowód, bo statystyki można wyzerować.
