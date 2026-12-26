# Kopie zapasowe, odtwarzanie i wycofywanie zmian

Stan na 26.12.2026 (APH-005B). **Backend nie jest jeszcze zabezpieczony.** Kod i struktura są zapisane w prywatnym repozytorium, a ich odtworzenie sprawdzono. Nadal nie ma potwierdzonej kopii prawdziwych danych.

## Co jest potwierdzone

| Pytanie | Odpowiedź | Status |
|---|---|---|
| Czy istnieje kopia prawdziwych danych? | Żadnej nie znaleziono. Szczegóły są w prywatnym repozytorium. | Niepotwierdzone |
| Czy da się odtworzyć prawdziwą strukturę bazy? | Tak, z migracji, na lokalnym PostgreSQL 16 i zmyślonych danych | Potwierdzone |
| Czy kod funkcji jest zapisany? | Tak, w prywatnym repozytorium | Potwierdzone |
| Czy da się odtworzyć prawdziwe dane? | Nie próbowano, bo nie ma kopii | Niepotwierdzone |
| Czy procedura kopii i odtworzenia działa? | Tak, na zastępczym schemacie i zmyślonych danych, PostgreSQL 16 | Potwierdzone tylko w tym zakresie |
| Czy polecenia z tej strony mają poprawną składnię? | Tak, sprawdzone w pomocy Supabase CLI 3.8.0. Nie uruchomiono ich na projekcie. | Procedura przygotowana, niesprawdzona |

## Co obejmują kopie Supabase

Według dokumentacji Supabase, sprawdzonej 26.12.2026 w wynikach wyszukiwarki:

- Plan darmowy nie ma automatycznych kopii. Trzeba je robić samodzielnie.
- Plan Pro przechowuje codzienne kopie z 7 dni, Team z 14, Enterprise do 30. Dokładniejsze odtwarzanie do wybranej chwili (PITR) jest dodatkowo płatne.
- Kopia bazy nie zawiera plików ze Storage, tylko informacje o nich.
- Odtworzenie do nowego projektu nie przenosi kodu funkcji, plików, ustawień logowania ani kluczy API.

Źródła: [kopie bazy](https://supabase.com/docs/guides/platform/backups), [kopia i odtworzenie przez CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore), [odtworzenie do nowego projektu](https://supabase.com/docs/guides/platform/clone-project).

| Element | Czy jest w kopii bazy | Jak zabezpieczyć |
|---|---|---|
| Treningi, raporty, serie, dane dzienne, plan | tak, jeśli są w bazie | kopia danych |
| Konta i skróty haseł | w kopii Supabase tak, w kopii z CLI do sprawdzenia | kopia danych |
| Struktura, funkcje bazy, RLS | tak | kopia schematu w prywatnym repozytorium |
| Kod Edge Functions | nie | prywatne repozytorium |
| Pliki FIT, jeśli leżą w Storage | nie | osobna kopia plików |
| Nazwy sekretów i ustawienia logowania | nie | lista w prywatnym repozytorium, bez wartości |
| Wartości sekretów i dostęp do Garmina | nie | menedżer haseł właściciela |
| Zadania cykliczne | nie zakładaj, że tak | polecenia w prywatnym repozytorium |

## Decyzje właściciela

1. **Miejsce kopii danych.** To dane zdrowotne. Zalecane: zaszyfrowany dysk na własnym komputerze i druga zaszyfrowana kopia poza nim. Nie GitHub, nie rozmowa z asystentem, nie niezaszyfrowany dysk w chmurze.
2. **Automatyczne kopie.** Wymagają płatnego planu. Bez niego kopię trzeba robić ręcznie przed każdą zmianą backendu i regularnie, np. raz w tygodniu.

## Kopia przed zmianą backendu

Polecenia uruchamia właściciel na swoim komputerze, poza folderem tego repozytorium. Potrzebne są Docker i Supabase CLI. Program sam zapyta o hasło do bazy. Nie wpisuj go w poleceniu ani w rozmowie.

Role:

```bash
supabase db dump --remote=<projekt> -f roles.sql --role-only
```

Schemat:

```bash
supabase db dump --remote=<projekt> -f schema.sql
```

Dane:

```bash
supabase db dump --remote=<projekt> -f data.sql --data-only --use-copy
```

Kod funkcji:

```bash
supabase functions download --use-api --remote=<projekt>
```

Sumy kontrolne, na komputerze Mac polecenie to `shasum -a 256`:

```bash
sha256sum roles.sql schema.sql data.sql > sums.txt
```

Potem:

- Jeśli inwentaryzacja pokaże pliki w Storage, pobierz je osobno. Porównaj ich liczbę z inwentaryzacją.
- Jeśli jest historia migracji, zapisz ją osobno (`--schema supabase_migrations`).
- Zapisz datę, wersję PostgreSQL i liczbę wierszy w najważniejszych tabelach.
- `schema.sql` i kod funkcji po przeglądzie trafiają do prywatnego repozytorium. `data.sql` i `roles.sql` nigdy.

## Czy kopia jest poprawna

Istniejący plik to jeszcze nie sprawdzona kopia. Uznaj ją za sprawdzoną dopiero wtedy, gdy:

1. Sumy kontrolne się zgadzają.
2. Odtworzenie do pustej, lokalnej bazy kończy się bez błędu.
3. Liczba wierszy zgadza się z zapisaną.
4. Wynik `tools/backend/inventory.sql` jest taki sam jak na produkcji, poza informacją o użyciu tabel.
5. Zalogowane konto widzi tylko swoje dane, a bez logowania nie widać nic.

## Odtworzenie

Zawsze do osobnej bazy. Nigdy na działającą produkcję.

```bash
supabase db start
```

```bash
psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file roles.sql --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql --dbname "<adres lokalnej bazy>"
```

`--single-transaction` sprawia, że błąd w środku nie zostawia połowy danych. `session_replication_role` wyłącza wyzwalacze na czas wczytywania, żeby nie zmieniły odtwarzanych wierszy. Lokalna baza musi mieć tę samą główną wersję PostgreSQL co projekt.

**Pułapka:** Supabase domyślnie daje rolom `anon` i `authenticated` prawa do nowych tabel w `public`, a zwykły `schema.sql` z `pg_dump` ich nie odbiera. Dla tego projektu bezpieczniej jest odtworzyć strukturę z migracji, a potem wczytać same dane. Jeśli używasz `schema.sql`, odbierz te prawa przed wczytaniem danych i sprawdź uprawnienia inwentaryzacją.

Jeśli produkcja jest utracona: nowy projekt → baza → funkcje → pliki → sekrety z menedżera haseł → ustawienia logowania i adresy powrotu → zadania cykliczne → adres projektu i klucz publiczny w `assets/v3.js`. Każdy krok na produkcji wymaga zgody właściciela.

## Zmiana backendu i jej wycofanie

Przed zmianą: świeża, sprawdzona kopia, zgoda właściciela, plik migracji i opis wycofania w prywatnym repozytorium, próba na lokalnej bazie. Migracje tylko dodają elementy.

| Co się nie udało | Wycofanie |
|---|---|
| Migracja przerwana błędem | Nic, jeśli była w jednej transakcji. Sprawdź inwentaryzacją. |
| Nowa kolumna lub tabela sprawia kłopot | Najpierw przywróć poprzednią funkcję. Kolumnę można zostawić. Usunięcie wymaga kopii i zgody. |
| Nowa wersja funkcji działa źle | Wdróż poprzednią wersję z prywatnego repozytorium. Dlatego musi się tam znaleźć przed zmianą. |
| Zmiana uprawnień lub RLS odsłania dane | Od razu przywróć poprzednią politykę. Potem ustal, co było widoczne. |
| Dane zostały błędnie zmienione | Zatrzymaj zapisy i synchronizację. Odtwórz kopię do osobnej bazy, porównaj i przenieś tylko uszkodzone wiersze. Nie nadpisuj całej produkcji, bo zniknęłyby nowsze wpisy. |

Po zmianie sprawdź logowanie, oba adresy API, zapis ulubionego ćwiczenia i odmowę dostępu bez logowania.

## Wykonana próba

26.12.2026, tymczasowy serwer PostgreSQL 16.16 bez dostępu z sieci, 5 tabel i 800 zmyślonych wierszy:

```bash
bash tools/backend/restore-drill.sh
```

| Sprawdzenie | Wynik |
|---|---|
| Definicje, klucze, polityki i uprawnienia po odtworzeniu takie same | tak |
| Wiersze i sumy kontrolne takie same, także braki, zera i polskie znaki | tak |
| Konto widzi tylko swoje sesje, brak dostępu bez logowania | tak |
| Po odtworzeniu można dopisywać dane | tak |
| Uszkodzona kopia wykryta, baza docelowa pusta | tak |
| Nieudana migracja nie zostawia śladu | tak |
| Migrację dodającą kolumnę można wycofać | tak |
| Błędnie zmienione dane wracają z kopii do osobnej bazy | tak |

Próba wykryła też każdą z czterech celowo podstawionych usterek: usuniętą politykę, zmieniony wiersz, zmienioną treść funkcji i wyłączone RLS.

`tools/backend/synthetic.sql` to schemat wymyślony na podstawie pól API. Druga próba, na prawdziwej strukturze i nadal na zmyślonych danych, jest w prywatnym repozytorium i też się powiodła. To ona wykryła pułapkę z `schema.sql`.

**Czego obie próby nie dowodzą:** nie objęły prawdziwych danych, rozszerzeń Supabase, wdrożenia Edge Functions, Storage, działania zadań cyklicznych ani kopii zrobionej przez Supabase CLI.

## Pozostałe ryzyka

- Awaria lub błędna zmiana w Supabase może dziś oznaczać trwałą utratę historii.
- Nie wiadomo, czy Garmin pozwoli ponownie pobrać całą historię. Raporty, serie i plan nie pochodzą z Garmina, więc stamtąd ich nie odzyskasz.
- Do czasu sprawdzonej kopii danych nie należy zmieniać backendu.
