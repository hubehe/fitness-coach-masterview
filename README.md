# Athlete Performance Hub

Prywatna aplikacja jednego sędziego piłkarskiego: plan treningu, wykonanie, analiza i regeneracja. Działa w przeglądarce, na telefonie i komputerze. Zawartość repozytorium jest publiczna, a dane treningowe są dostępne tylko po zalogowaniu.

- Aplikacja: https://hubehe.github.io/fitness-coach-masterview/
- Zasady pracy, zakazy i wymagane zgody: [`AGENTS.md`](AGENTS.md). Ten plik ma pierwszeństwo przed README.
- Stan opisu: 26.12.2026. Backend opisano na podstawie odczytu projektu Supabase z tego dnia. Jego kod i struktura są w prywatnym repozytorium `hubehe/fitness-coach-backend`.

## Architektura

```text
Garmin ──(zadania cykliczne w Supabase)───────────────────▶ Supabase: baza, logowanie, funkcje
Raporty, serie, plan ──(zapis poza tą aplikacją)──────────▶        │
                                                                   ▼
Przeglądarka ◀── fitness-dashboard/api ─────── dane podstawowe
             ◀── fitness-dashboard-v3/api ──── FIT, plan, rodzaje sesji, ulubione
             ──▶ fitness-dashboard-v3/api ──── ulubione i rodzaj sesji
             ──▶ fitness-dashboard/api ─────── raport zawodnika i ręczny trening (po wdrożeniu nowej wersji funkcji)
```

- **Frontend (potwierdzone):** statyczne pliki HTML, CSS i moduły JavaScript. Bez frameworka i kroku budowania. Jedyna zewnętrzna biblioteka to `@supabase/supabase-js`, pobierana z `esm.sh` przy otwarciu strony. Gdy `esm.sh` nie działa, aplikacja się nie uruchomi, a `assets/v3-start.js` pokaże komunikat i przycisk ponowienia.
- **Supabase:** logowanie, dwie funkcje API i baza. Klucz w `assets/v3.js` jest kluczem publicznym. Ochrona danych zależy od logowania, listy dostępu po stronie serwera i RLS.
- **Skrót na telefonie:** `manifest.webmanifest` i `assets/icons/`. Adresy są względne, bo strona działa w podkatalogu GitHub Pages. Nie ma service workera, trybu offline ani pamięci podręcznej danych treningowych.
- **Garmin:** źródło aktywności, plików FIT i danych dziennych. Pobierają je funkcje w Supabase. Frontend nie łączy się z Garminem.
- **Pamięć przeglądarki:** postęp rozpoczętego treningu jest w `sessionStorage` bieżącej karty. Nie trafia do bazy. Niezapisany raport i formularz ręcznego treningu są tylko w pamięci strony i znikają po jej odświeżeniu.

Wywołania, pola i lista niewiadomych: [`docs/backend.md`](docs/backend.md).

### Przepływ w kodzie

1. `assets/v3-state.js` sprawdza sesję, pobiera oba źródła i czyści dane po wylogowaniu, odmowie dostępu lub zmianie konta.
2. `sessions()` w `assets/v3-model.js` łączy aktywności Garmin z raportami w jedną listę. Korzystają z niej wszystkie widoki.
3. Małe moduły `assets/v3-*.js` zawierają reguły i testuje się je bez przeglądarki.
4. `assets/v3.js` składa widoki, obsługuje kliknięcia i adresy `#...`.

Rolę każdego pliku opisuje `AGENTS.md`.

## Funkcje i źródła danych

| Obszar | Co pokazuje | Dane |
|---|---|---|
| Aktualność danych (znak „i” przy stanie w nagłówku) | godzina pobrania, synchronizacja Garmina, dostępność i limity źródeł | `imports` i stan pobranych danych |
| Dziś | dzisiejsza jednostka, sen i HRV, tydzień, sześć ostatnich sesji, wnioski z ostatnim raportem bólu z 14 dni | plan, dane dzienne, sesje |
| Plan | lista tygodnia lub 7 dni i szczegóły jednostki zależne od statusu, także możliwy zapis Garmina „Do sprawdzenia” | plan, sesje |
| Dziennik | wyszukiwanie, filtry, historia sesji i dodawanie treningu bez zegarka | aktywności, raporty |
| Postępy → Siła i moc | ćwiczenia, serie, porównanie ciężaru | serie, raporty |
| Postępy → Bieganie | cztery analizy według rodzaju treningu (Regeneracja, Baza tlenowa, Tempo, Interwały) liczone z potwierdzonej części głównej i porównanie dwóch treningów | aktywności, podsumowania FIT, potwierdzone zakresy (`main_parts`), zapis FIT pokazanego treningu |
| Postępy → Szybkość | sprinty i technika | aktywności, FIT |
| Postępy → Regeneracja | sen, HRV, tętno spoczynkowe | dane dzienne |
| Postępy → Analityka | tydzień do tygodnia, porównanie dwóch tygodni, objętość z 28 dni, stan źródeł | aktywności, raporty |
| Sędzia | obciążenie meczów, porównanie dwóch meczów, protokoły testów | aktywności, raporty |
| Szczegóły sesji | wynik zależny od rodzaju, plan siłowy obok zapisanych serii, raport i jego formularz, rodzaj sesji | wszystkie powyższe |
| Analiza FIT | okrążenia i ich porównanie, wybrany fragment, próbki tętna | plik FIT jednej aktywności |
| Tryb treningowy | bieg i szybkość etapami, siła seria po serii, historia ćwiczenia, zapis wykonanych serii na koncie (gdy serwer na to pozwala), tekst do skopiowania | instrukcja planu, pamięć karty |
| Konto | logowanie hasłem, kodem lub linkiem, zmiana hasła, wylogowanie | Supabase Auth |

Instrukcje dla trybu treningowego mają format [APH PLAN V1](docs/training-plan-format.md). Demo korzysta wyłącznie ze zmyślonych danych z `assets/v3-demo.js`. Zawiera plan, tryby treningowe, zapisy FIT, mecze i regenerację, a daty liczy od dnia otwarcia. Niczego nie pobiera z serwera ani nie zapisuje na koncie.

## Rozwój

Potrzebne są Git i Node.js 22 (na tej wersji uruchamiano testy). Niczego nie trzeba instalować.

Uruchomienie lokalne, potem adres `http://localhost:8000`:

```bash
python3 -m http.server 8000
```

Otwarcie samego pliku `index.html` nie wystarczy, bo przeglądarka blokuje wtedy moduły. Demo działa od razu. Lokalnie loguj się hasłem lub kodem, bo link z e-maila wymaga adresu dopuszczonego w ustawieniach Supabase.

Testy:

```bash
node --test
```

- Każda reguła obliczeń ma test w `tests/`. Dane w testach są zawsze zmyślone.
- Zmiany widoku sprawdź przy 390 i 1280 px, w demo i po zalogowaniu na podstawionym API. Scenariusze przeglądarkowe nie są częścią repozytorium.
- Nowa gałąź z aktualnego `main`, jedna zmiana w jednym pull requeście. Kroki i wzór raportu są w `AGENTS.md`.
- GitHub nie uruchamia testów przed scaleniem. Trzeba to zrobić ręcznie.

## Wdrożenie i wycofanie

1. Właściciel akceptuje pull request.
2. Scalenie do `main` publikuje stronę przez GitHub Pages, zwykle w kilka minut. Nie ma środowiska pośredniego.
3. Sprawdź zakończenie publikacji w zakładce Actions, potem otwórz stronę i odśwież ją. Przejdź demo, logowanie i zmieniony ekran.
4. Gdy coś nie działa, cofnij scalenie nowym pull requestem (przycisk „Revert”). Kilka zależnych zmian cofaj od ostatniej. Dane w bazie się nie zmieniają.

Frontend zależy od obu funkcji API. Zmiana ich odpowiedzi może popsuć działającą stronę bez żadnego wdrożenia tutaj, dlatego nowe pola najpierw dodaje się w backendzie, a potem używa we frontendzie.

Zgody właściciela wymagają między innymi: scalenie do `main`, każda zmiana w Supabase, metodologia, nowa zależność lub koszt. Pełna lista jest w `AGENTS.md`. Kopie i wycofywanie zmian backendu: [`docs/backup.md`](docs/backup.md).

## Znane ograniczenia

**Potwierdzone w kodzie**

- Starszą historię dobierają Dziennik, Siła i moc, Analityka, Bieganie, Szybkość i Sędzia, o ile serwer to umożliwia (`capabilities.history`). Produkcyjny serwer jeszcze tego nie robi, a wdrożenie jest osobnym krokiem. Starsza historia zawiera sesje, ale nie podsumowania FIT, więc starszy bieg może być na liście i nie mieć punktu na wykresie tempa. Bez tego mechanizmu aplikacja ostrzega przy 300 aktywnościach, 150 raportach, 1000 seriach, 90 rekordach dziennych i 20 podsumowaniach biegów. Mniejsza liczba nie dowodzi pełnej historii.
- Postępy biegowe liczą tylko potwierdzoną część główną. Bez pola `main_parts` (propozycja backendu, jeszcze niewdrożona) wykres mają tylko spokojne biegi zgodne z dokładnie jednym okrążeniem. Średnie HR jest na wykresie i w różnicach tylko przy pokryciu co najmniej 98% czasu. Dotychczasowy serwer nie podaje pokrycia, więc aplikacja uznaje je za pełne tylko wtedy, gdy zakwalifikowanych próbek jest prawie tyle co sekund. Regeneracja, Tempo i Interwały pokazują wtedy historię z przyczyną pominięcia. Nowy serwer mierzy zakresy w 20 najnowszych biegach, a starszy bieg ma przyczynę „poza limitem”.
- Raport można dodać tylko do istniejącej sesji lub aktywności Garmin i dopiero po wdrożeniu nowej wersji funkcji (`capabilities.reports`). Wcześniej aplikacja mówi, że zapis nie jest włączony. Poprawianie wymaga `capabilities.corrections`. Każda wersja zostaje w historii zmian.
- Na stałe wpisane są między innymi: progi kwalifikowania próbek FIT, okno 14 dni dla bólu i protokoły testów sędziowskich.
- Różne nazwy tego samego ćwiczenia mogą dzielić jego historię.
- Mecz z dwóch osobnych zapisów Garmin to jedno spotkanie w zakładce Sędzia i dwie sesje w Analityce.
- Zamknięcie karty usuwa niedokończony szkic treningu.

**Niezweryfikowane**

- Istnienie kopii zapasowej prawdziwych danych i możliwość jej odtworzenia. Strukturę odtworzono w próbie, danych nie.
- Kto zapisuje serie, plan i raporty spoza aplikacji.
- Ustawienia logowania w Supabase i kompletność historii względem Garmina.

## Bezpieczeństwo

W repozytorium nie może być danych treningowych i zdrowotnych, plików FIT, adresów e-mail, identyfikatorów użytkowników, kluczy prywatnych ani haseł. Schemat i kod backendu trafiają tylko do prywatnego repozytorium. `.gitignore` blokuje typowe nazwy kopii, ale nie zastępuje przeglądu zmian.
