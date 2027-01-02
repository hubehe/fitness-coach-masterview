# Athlete Performance Hub (APH)

Prywatna aplikacja sędziego piłkarskiego do prowadzenia treningu i rozwoju. Jeden użytkownik.
Wspiera decyzje w pętli: PLAN → EXECUTE → ANALYZE → COMPARE → ADAPT.

Właściciel nie jest programistą. Pisz do niego po polsku, prostym językiem: co się zmieni, jakie jest ryzyko, jak to sprawdzić na ekranie.

## Stan systemu (sprawdzony 26.12.2026)

- Frontend: `index.html`, `assets/v3.js` (widoki, API, logowanie), `assets/v3-state.js` (sesja i stan danych), `assets/v3-model.js` (logika i obliczenia), `assets/v3-load.js` (sposób liczenia zapisanego ciężaru odczytany z notatki serii), `assets/v3-plan.js` (plan i rozliczanie realizacji), `assets/v3-prescription.js` (interpretacja instrukcji APH PLAN V1), `assets/v3-workout.js` (etapy i lokalny zapis postępu), `assets/v3-strength.js` (ćwiczenia, serie i szkic wykonania treningu siłowego), `assets/v3-strength-view.js` (widok trybu siłowego), `assets/v3-strength-save.js` (co i dokąd zapisuje „Zapisz trening” z trybu siłowego), `assets/v3-history.js` (poprzednie wykonania ćwiczenia w trybie siłowym), `assets/v3-today.js` (wybór jednostki i akcji w karcie Dzisiaj), `assets/v3-running.js` (kolejność biegów, stan analizy FIT i nazwy zakresów danych biegowych), `assets/v3-exercises.js` (wybór ćwiczenia, wyszukiwanie, ulubione i zakresy w widoku Siła i moc), `assets/v3-sets.js` (podsumowanie wykonania i wspólna kolejność danych serii), `assets/v3-journal.js` (wyszukiwanie, filtry i zakres dat Dziennika), `assets/v3-chart.js` (wykresy z osią czasu i odczyt wybranego pomiaru), `assets/v3-archive.js` (dobieranie starszej historii częściami i łączenie jej z danymi podstawowymi), `assets/v3-coverage.js` (limity pobierania i uwagi o niepełnych danych), `assets/v3-analytics.js` (objętość według kategorii), `assets/v3-weeks.js` (obciążenie tydzień do tygodnia w Analityce), `assets/v3-matches.js` (mecze w zakładce Sędzia: pomiary, rola i kompletność zapisu), `assets/v3-account.js` (stan okna konta oraz komunikaty logowania i zmiany hasła), `assets/v3-detail.js` (kolejność sekcji, części meczu i ich zapisy FIT w szczegółach sesji), `assets/v3-report.js` (raport zawodnika: formularz, korekta, historia zmian, niezapisany szkic i komunikaty zapisu), `assets/v3-manual.js` (formularz i szkic treningu dodawanego ręcznie), `assets/v3-link.js` (łączenie takiego treningu z aktywnością Garmin), `assets/v3-sections.js` (pięć obszarów menu i moduły Postępów), `assets/v3-navigation.js` (miejsce wejścia do szczegółów sesji i powrót), `assets/v3-focus.js` (utrzymanie fokusu i miejsca na stronie przy odświeżeniu widoku), `assets/v3-format.js` (formatowanie widoków) i `assets/v3.css`. Bez frameworka i bez kroku budowania.
- Hosting: GitHub Pages. Repozytorium jest publiczne, a zmiana na `main` trafia na produkcję.
- Frontend, `assets/v3-exercise-compare.js`: zestawienie dwóch wybranych wykonań ćwiczenia w widoku Siła i moc, bez oceny.
- Frontend, `assets/v3-run-pair.js`: porównanie części głównej dwóch treningów w widoku Bieganie. Różnica B − A powstaje tylko, gdy oba zakresy są potwierdzone, a wartości mają to samo źródło. Cały zapis jest wyłącznie w Dzienniku i szczegółach.
- Frontend, `assets/v3-run-fit.js`: wyniki części głównej, które wymagają próbek FIT (połowy biegu ciągłego). Zapis jest pobierany raz, tylko dla pokazanego treningu, i dzieli pamięć z analizą FIT w szczegółach.
- Frontend, `assets/v3-run-structure.js`: budowa treningu (np. „3 × 7 min / 2 min”). Tempo i Interwały łączą na wykresie tylko treningi o tej samej budowie: ta sama liczba odcinków oraz długość i przerwa zgodne do 5%, bez stałego zapasu w sekundach lub metrach. Trening o nierównych odcinkach, nierównych przerwach albo bez danych o przerwach można wybrać, ale zawsze sam.
- Frontend, `assets/v3-run-intervals.js`: fazy szybkie i wolne interwałów, pojedyncze powtórzenie z przerwą po nim i krzywa tętna z próbek FIT części głównej. Wzrost tętna w przerwie zostaje pokazany tak, jak go zmierzono, bez oceny.
- Frontend, `assets/v3-run-progress.js`: cztery analizy w widoku Bieganie (Regeneracja, Baza tlenowa, Tempo, Interwały) wybierane tylko według zapisanego rodzaju treningu. Bieżnia i teren są na wspólnych wykresach, a środowisko pokazują kształt, kolor i podpis z `assets/v3-run-view.js`. Nie ma przedziałów tętna ani udziału próbek w stałym zakresie.
- Frontend, `assets/v3-main-part.js`: część główna biegu z pochodzeniem każdej wartości i przyczyną pominięcia w trendzie. To jedyne źródło liczb do analizy postępów biegowych. Do trendu wchodzi tylko potwierdzona część główna. `assets/v3-run-view.js` rysuje z niej wykres, tabelę i podsumowanie pominiętych treningów. Kilka odcinków pracy daje jeden wynik: tempo to cały czas przez cały dystans, tętno waży czas pomiaru, a przerwy, rozgrzewka i schłodzenie są poza nim. Brak dystansu w jednym odcinku usuwa dystans i tempo całości. Średnie HR trafia na wykres i do różnic tylko przy pokryciu co najmniej 98% czasu (`fullHr`). Mniejsze albo nieznane pokrycie zostaje w treningu z podpisem, a pozostałe wartości są bez zmian. Raport potwierdza okrążenie tylko wtedy, gdy pasuje dokładnie jedno (`soleMatch` w `assets/v3-running.js`).
- Potwierdzony zakres części głównej i korekty z raportu przychodzą w polu `main_parts` funkcji `fitness-dashboard-v3` (kontrakt: `docs/main-part-api.md` w prywatnym repozytorium). Pole jest gotowe tylko w propozycji backendu, więc bez niego zostaje zgodność raportu z okrążeniem. Korekta zmienia tylko swój parametr i nie usuwa pomiaru zegarka. `assets/v3-segments.js` mierzy odcinek z próbek FIT tą samą regułą co serwer. Dystans i tempo odcinka `from`–`to` powstają tylko wtedy, gdy próbki obejmują co najmniej 98% jego czasu. Brakujących próbek na początku i końcu nie uzupełniamy. Pokrycie tętna liczymy od pełnego czasu odcinka (`length`), także bez próbek, z wyłączeniem zatrzymań zegarka. Próbka spoza odcinka nie zmienia jego średniego HR ani pokrycia. Zmianę tej reguły wprowadź jednocześnie w obu repozytoriach.
- Backend: Supabase, funkcje `fitness-dashboard` (dane podstawowe) i `fitness-dashboard-v3` (FIT, plan, preferencje).
- Frontend, `assets/v3-week-compare.js`: porównanie dwóch tygodni w Analityce na sumach z `assets/v3-weeks.js`. Różnicy nie ma, gdy tydzień trwa albo brakuje danych.
- Frontend, `assets/v3-match-pair.js`: porównanie dwóch meczów w zakładce Sędzia. Różnica B − A powstaje tylko przy tej samej, znanej roli i potwierdzonym zapisie wszystkich części. Mecz ukryty przez filtr nie jest podmieniany.
- Kod funkcji, migracje, zadania synchronizacji z Garminem i opis dostępu są w prywatnym repozytorium `hubehe/fitness-coach-backend`. Każda zmiana w Supabase musi najpierw się tam znaleźć. Scalenie w nim niczego nie wdraża.
- Frontend, `assets/v3-recovery.js`: ostatnie pomiary regeneracji z własną datą, średnie z liczbą pomiarów i trzy ostatnie noce. Status i zakres bazowy HRV należą do dnia pomiaru.
- Powiązania frontendu z backendem i listę niesprawdzonych elementów opisuje `docs/backend.md`. Inwentaryzację bazy wykonuje `tools/backend/inventory.sql` (tylko odczyt). Jej wynik, schemat i kod funkcji zapisuj wyłącznie w prywatnym repozytorium.
- Frontend, `assets/v3-plan-sets.js`: zestawienie ćwiczeń z planu z zapisanymi seriami w szczegółach treningu siłowego. Serie stoją numer przy numerze tylko przy jednoznacznym dopasowaniu.
- Frontend, `assets/v3-lap-compare.js`: porównanie okrążeń wybranych z jednego zapisu FIT, bez rozpoznawania interwałów. Próbki biegu kwalifikuje jedna reguła w `assets/v3-samples.js`, wspólna z analizą pojedynczego okrążenia.
- Kopie, odtwarzanie i wycofywanie zmian backendu opisuje `docs/backup.md`. Istnienie kopii prawdziwych danych nie jest potwierdzone, więc nie zmieniaj backendu przed jej sprawdzeniem.
- Frontend, `assets/v3-start.js`: jedyny skrypt wczytywany przez `index.html`. Uruchamia `v3.js` i pokazuje błąd startu z ponowieniem. Nie może mieć własnych importów, bo wtedy ich awaria znów zatrzyma ekran na „Sprawdzanie sesji…”.
- Frontend, `assets/v3-status.js`: wspólne znaki i podpisy statusów realizacji. Nowy widok bierze je stąd. Znak nie wpływa na rozliczanie planu, które liczy `assets/v3-plan.js`.
- Frontend, `assets/v3-week-view.js`: tydzień na ekranie Dziś i w Dzienniku oraz lista tygodnia w Planie. Tętno i RPE bierze tylko z jednoznacznych wierszy `[PARAMETRY]`.
- Frontend, `assets/v3-recent.js`: lista „Ostatnie sesje” i nazwa treningu na ekranie: tytuł powiązanego planu, nazwa z Garmina, rozpoznany rodzaj, typ źródłowy. Nazwa nie zmienia klasyfikacji (`kind`).
- „Do sprawdzenia” (`suggestMatches` w `assets/v3-plan.js`) to tylko podpowiedź na ekranie: jedna jednostka i jedna aktywność Garmin bez raportu (także zapisanego wprost przy aktywności), ten sam dzień i ustalony rodzaj. Status planu, podsumowania i dane pozostają bez zmian.
- Frontend, `assets/v3-unit.js`: parametry planu i wyniki wykonania w szczegółach jednostki. Kolejność informacji zależy od statusu, a każdy wynik ma podany zakres i źródło. Jednostka ze statusem „Wykonano” lub „Częściowo” może nie mieć sesji w pobranych danych. Wtedy status zostaje, a widok mówi, że szczegóły są niedostępne.
- Instrukcje struktury planu opisuje `docs/training-plan-format.md`.
- Frontend, `assets/v3-freshness.js`: panel „Aktualność danych” otwierany przy stanie danych w nagłówku. Godzina pobrania przez aplikację i godzina synchronizacji Garmina to dwie różne informacje.
- Frontend, `assets/v3-demo.js`: zmyślone dane demo w kształcie odpowiedzi API, z datami od dzisiaj i FIT na sekundę. Podsumowania FIT liczy tą samą regułą co serwer (`summary` w `fitness-dashboard-v3`), więc po jej zmianie popraw też demo. Demo nie wysyła żądań, a szkice trzyma tylko w pamięci. Nowy widok sprawdzaj też na tych danych.
- Testy logiki i prezentacji korzystają z danych syntetycznych. Uruchom je przez `node --test`.
- Frontend, `assets/v3-awake.js`: przełącznik „Nie wygaszaj ekranu podczas treningu”. Pokazuje rzeczywisty stan blokady w przeglądarce i zwalnia ją przy każdym wyjściu z trybu treningowego.

Jeżeli kod mówi co innego niż ten plik, wierz kodowi i popraw ten plik w tej samej zmianie.

## Zasady nienaruszalne

1. Żadnych danych zdrowotnych, adresów e-mail, identyfikatorów użytkownika, sekretów ani prawdziwych plików FIT w repozytorium. W testach tylko dane syntetyczne.
2. Nie kasuj i nie nadpisuj danych historycznych. Migracje tylko dodają. Usunięcie kolumny, tabeli lub rekordów wymaga kopii zapasowej i zgody właściciela.
3. Nie osłabiaj RLS, listy dostępu ani weryfikacji logowania.
4. Brak pomiaru to `null`, nigdy zero.
5. Jedna aktywność Garmin to jedna sesja, także gdy istnieje do niej raport ręczny.
6. Każda metryka ma oznaczone pochodzenie: zmierzona, raportowana, wyliczona albo szacowana.
7. Jeżeli wynik opiera się na niepełnym zakresie danych (limit API, brak pomiarów), pokaż to na ekranie.

## Co wolno samodzielnie, a co wymaga zgody

| Samodzielnie | Po akceptacji właściciela |
|---|---|
| Analiza kodu, testy, dokumentacja | Scalenie do `main` |
| Poprawka błędu bez zmiany metodologii (na gałęzi) | Każda zmiana w produkcyjnej bazie lub funkcjach Supabase |
| Układ, czytelność, dostępność (na gałęzi) | Nowa zależność, usługa lub koszt |
| | Metodologia: strefy tętna, progi, definicja postępu, klasyfikacja sesji, reguły gotowości, interpretacja bólu |

Przy decyzji metodologicznej podaj: obecną regułę, propozycję, przykład liczbowy na danych syntetycznych, skutek dla wyników historycznych. Potem czekaj.

## Przebieg zmiany

Jedna zmiana funkcjonalna = jedna gałąź = jeden pull request.

1. **Specyfikacja.** Wypełnij szablon poniżej. Jeżeli nie da się wskazać decyzji, którą funkcja wspiera, powiedz to i zaproponuj rezygnację.
2. **Inspekcja.** Przeczytaj kod i schemat, których zmiana dotyczy. Bez dostępu do backendu napisz, czego nie widzisz, i nie zgaduj.
3. **Wdrożenie.** Najmniejsza zmiana spełniająca kryteria. Bez przebudowy przy okazji.
4. **Sprawdzenie.** Test dla każdej zmienionej reguły obliczeń. Tryb demo i logowanie działają. Widok przy 390 px i na komputerze. Brak błędów w konsoli.
5. **Akceptacja.** Pokaż, co kliknąć, żeby to zweryfikować. Czekaj na zgodę przed scaleniem.
6. **Po wdrożeniu.** Sprawdź działającą stronę i podaj sposób wycofania zmiany.

### Szablon specyfikacji

- Decyzja: jaką decyzję treningową lub sędziowską podejmę dzięki temu?
- Dziś: jak podejmuję ją teraz i czego brakuje?
- Dane: skąd pochodzą, jak kompletne są, co przy ich braku?
- Reguła: jak liczony jest wynik (przykład wejście → wynik)?
- Kryteria akceptacji: 3–5 zdań do sprawdzenia na ekranie.
- Poza zakresem:

## Raport końcowy

Użyj dokładnie jednego statusu: **Projekt** (nic nie zmieniono) / **Na gałęzi** / **Wdrożone** / **Wdrożone i sprawdzone na produkcji**.
Podaj też: zmienione pliki, wynik testów, czego nie sprawdzono, znane ograniczenia.

## Interfejs

- Każdy element odpowiada na pytanie „co z tym zrobię?”. Jeżeli nie odpowiada, usuń go.
- Obserwacja, dowód, działanie: wniosek zawsze z datą i liczbą, na której się opiera.
- Pokazuj regres tak samo wyraźnie jak postęp.
- Jedna nazwa na jeden rodzaj pomiaru: „Cały zapis”, „Okrążenie N”, „Próbki biegu”, „Średnie HR”, „Maks. HR”, „RPE serii”, „RPE sesji”, „Obciążenie Garmin”. Tempo podawaj w min/km, a prędkość w km/h. Przy ciężarze podaj sposób liczenia, jeżeli wynika z notatki.
- Czas wykonanego treningu, jego części i okrążenia zapisuj przez `formatDuration`: `32:54`, a od godziny `01:10:21`. Czas serii, krótkich odcinków i dokładnych porównań okrążeń zostaje w `formatSegmentDuration`. Czas z planu zostaje w brzmieniu trenera, np. „50–65 min”.
- Gdy aplikacja nie ma danych, pisz, że nie ma ich w APH lub w pobranych danych. Nie pisz, że pomiaru nie wykonano.
- Bez dekoracyjnych gradientów, nadmiaru kart i wskaźników typu „wynik 0–100” bez jawnej reguły.

## Znane problemy

- [x] Kod i struktura backendu są w prywatnym repozytorium. Wdrożenie nadal jest ręczne.
- [ ] Brak potwierdzonej kopii zapasowej i próby odtworzenia prawdziwej bazy.
- [x] `compareExercise` uwzględnia spadek, wzrost i brak zmiany względem najbliższej wcześniejszej porównywalnej sesji. Serie o niezgodnym lub niepotwierdzonym sposobie liczenia ciężaru (np. łącznie i na jeden hantel) nie dają werdyktu.
- [ ] `canonical` rozdziela historię tego samego ćwiczenia („Romanian deadlift” i „Rumuński martwy ciąg”, „Hip thrust” i „hip thrust”).
- [x] Wynik całego meczu powstaje tylko z kompletu pomiarów ze wszystkich części. Pilnuje tego też `sessions` w `assets/v3-model.js`, bo produkcyjna funkcja nadal liczy brak jako zero.
- [ ] Starszą historię dobierają Dziennik, Siła i moc, Analityka, Bieganie, Szybkość i Sędzia, ale dopiero po wdrożeniu nowej wersji funkcji `fitness-dashboard`. Do tego czasu działają limity i ostrzeżenia. Pierwszy odczyt obejmuje do 20 podsumowań spokojnych biegów i do 20 pomiarów zakresów. Po udostępnieniu `capabilities.run_history` przycisk w Bieganiu dobiera pomiary po pięć sesji przez `assets/v3-run-pages.js`. Starszy serwer nadal pokazuje ograniczenie.
- [ ] Raport zawodnika można dodać i poprawić w aplikacji dopiero po wdrożeniu nowej wersji funkcji `fitness-dashboard` i jej migracji.
- [ ] Trening bez zegarka można dodać w Dzienniku i połączyć z Garminem dopiero po wdrożeniu nowej wersji funkcji `fitness-dashboard` i jej migracji. Taki trening nie rozlicza automatycznie jednostki planu, bo reguła obejmuje tylko raporty (`user_report`).
- [ ] „Zapisz trening” w trybie siłowym pojawi się dopiero po wdrożeniu nowej wersji funkcji `fitness-dashboard` i jej migracji. Do tego czasu zostaje kopiowanie podsumowania. Zapis bez odpowiedzi serwera wiąże szkic z jednym treningiem i tymi samymi seriami do czasu rozstrzygnięcia. Wybór innego treningu po ostrzeżeniu zdejmuje tę blokadę dopiero przy wysłaniu, więc rezygnacja niczego nie zmienia. Zapisanych serii nie da się poprawić w aplikacji, a zapis nie zmienia statusu jednostki planu.
- [ ] Regeneracja, Tempo i Interwały w widoku Bieganie mają wykresy dopiero po wdrożeniu pola `main_parts`. Stare raporty nie mówią, które okrążenia były częścią główną, więc pozostają poza trendem do ręcznego uzupełnienia.
- [x] Strefa 130–145 bpm nie jest już wskaźnikiem aplikacji. Zostaje w podsumowaniu serwera, którego interfejs nie pokazuje, i w treści planów.
- [x] README opisuje aktualną architekturę, uruchomienie i wdrożenie.
