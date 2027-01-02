# APH PLAN V1

To format zwykłego tekstu w istniejącym polu `instructions` jednostki treningowej. Służy do przekazania instrukcji wykonania, które w aplikacji pojawią się w Szczegółach jednostki. Nazwa, data, status, przewidywany czas, miejsce i intensywność wyświetlane w nagłówku pochodzą z osobnych pól jednostki.

## Jak przygotować instrukcję

1. Wstaw `[APH PLAN V1]` jako pierwszy niepusty wiersz instrukcji. Zapisz znacznik samodzielnie, bez cudzysłowów i bez otaczającego bloku Markdown. W API zapisz cały tekst w `instructions`.
2. Użyj co najmniej jednego nagłówka sekcji. Każdy nagłówek wpisz w nawiasach kwadratowych w osobnym wierszu. Użyj dokładnej nazwy sekcji z poniższej tabeli. Odstępy przed i po całym znaczniku są dopuszczalne.
3. Umieść treść pod nagłówkiem. Możesz używać wielu wierszy, akapitów i polskich znaków. Każda nazwana sekcja jest opcjonalna. Pomijaj sekcje, dla których nie masz zaleceń. Sekcje bez treści nie pojawią się na karcie.
4. Najlepiej umieść cel i priorytet na początku. Aplikacja zachowuje kolejność sekcji, wpisów i powtórzonych bloków. Nie scala kilku sekcji `[CZĘŚĆ GŁÓWNA]` w jedną.
5. W `[PARAMETRY]` wpisz jeden parametr na wiersz w postaci `Etykieta: wartość`. Po dwukropku wpisz co najmniej jedną spację lub tabulator. Etykieta i wartość muszą być niepuste, a etykieta nie powinna zawierać dwukropka. Kolejne dwukropki w wartości pozostają jej częścią. Wiersze bez prawidłowej pary zostają zwykłym tekstem w tym samym miejscu.

| Znacznik | Co napisać |
|---|---|
| `[CEL]` | Zamierzony efekt lub zadanie jednostki. |
| `[PRIORYTET]` | Najważniejsza rzecz, na którą użytkownik ma zwracać uwagę w trakcie treningu. |
| `[PARAMETRY]` | Zalecone zakresy, jednostki, obciążenia, długości odcinków, przerwy albo inne parametry wykonania. Zachowaj jednostki, których użył trener. |
| `[ROZGRZEWKA]` | Kolejność czynności przygotowawczych. |
| `[CZĘŚĆ GŁÓWNA]` | Kolejność ćwiczeń lub odcinków i kroki potrzebne do wykonania jednostki. Możesz powtórzyć nagłówek dla kolejnego bloku. |
| `[ĆWICZENIE]` | Jedno ćwiczenie siłowe z seriami. Powtórz nagłówek dla każdego kolejnego ćwiczenia. Dokładny zapis opisuje rozdział „Ćwiczenia siłowe”. |
| `[SCHŁODZENIE]` | Czynności kończące trening. |
| `[DOSTOSOWANIE]` | Warunki i konkretne warianty modyfikacji przekazane przez trenera. Aplikacja niczego tu nie wylicza ani nie podpowiada. |
| `[WSKAZÓWKI]` | Dodatkowe wskazówki techniczne lub organizacyjne. |

Dodatkowe nagłówki, np. `[SPRZĘT]` lub `[MOBILNOŚĆ]`, wyświetlają się pod wprowadzoną nazwą i w przekazanej kolejności. Ich treść pozostaje zwykłym tekstem. Format pasuje także do prostych jednostek regeneracyjnych. Zakresy typu `165–175 bpm`, zapis tempa `4:15–4:20/km`, przecinek dziesiętny oraz jawne `0` pozostają w podanej postaci. Brak wartości nie tworzy ani zera, ani wartości domyślnej.

## Ćwiczenia siłowe

Sekcja `[ĆWICZENIE]` pozwala prowadzić trening siłowy seria po serii. Działa dla jednostek rodzaju `lower`, `upper`, `strength` i `power`. Kolejność sekcji to kolejność ćwiczeń.

Pierwszy wiersz sekcji to nazwa ćwiczenia. Pod nią wpisz serie, wspólne parametry, a na końcu opisy:

| Wiersz | Znaczenie |
|---|---|
| `Serie: 3 × 6` | Trzy jednakowe serie po 6 powtórzeń. Dopuszczalny jest też sam zapis `3 × 6`. |
| `Seria 1: 70 kg × 4` | Jedna konkretna seria: ciężar × powtórzenia lub czas. Numeruj kolejno od 1. |
| `Seria 1: 70 kg × 4; RPE 6; przerwa 2 min` | Seria z własnym docelowym RPE lub przerwą. Oddziel je średnikiem. |
| `Seria rozgrzewkowa 1: 40 kg × 5` | Seria rozgrzewkowa. Ma osobną numerację od 1. |
| `Seria robocza 1: 70 kg × 4` lub `Serie robocze: 3 × 6` | Seria wyraźnie oznaczona jako robocza. |
| `Ciężar: 50–55 kg` | Wspólny ciężar. |
| `Docelowe RPE: 6–7` | Wspólne docelowe RPE serii. |
| `Przerwa: 3 min` | Wspólna przerwa między seriami. |
| `Technika: …` | Wskazówki techniczne. Mogą zająć kilka wierszy. |
| `Dostosowanie: …` | Warunki zmiany obciążenia ustalone przez trenera. Mogą zająć kilka wierszy. |

Zasady:

1. Wybierz jeden sposób zapisu serii: `Serie:` dla jednakowych albo osobne wiersze `Seria 1:`, `Seria 2:` dla różnych. Serie rozgrzewkowe możesz dodać do obu.
2. Parametr w wierszu serii ma pierwszeństwo przed wspólnym. Wspólne parametry nie obejmują serii rozgrzewkowych.
3. `Technika:` i `Dostosowanie:` umieść na końcu. Żaden wiersz pod nimi nie może zaczynać się od `Seria`, `Serie:`, `Ciężar:`, `Docelowe RPE:` ani `Przerwa:`.
4. Pomiń parametr, którego nie ustalasz. Aplikacja go nie uzupełni.
5. Pozostałe wiersze pojawią się jako „Uwagi do ćwiczenia”.

Powtórzenia i czas zapisuj jako `6`, `6–8`, `max`, `20 s`, `20–30 s` lub `1 min`. Dla ćwiczeń jednostronnych dodaj stronę: `6 na nogę`, `20 s na stronę`.

Ciężar zapisuj w jednej z tych postaci:

| Zapis | Znaczenie |
|---|---|
| `72,5 kg` | Ciężar całkowity. |
| `50–55 kg` | Zakres. Użytkownik sam wpisuje użyty ciężar. |
| `2 hantle po 14 kg`, `2 × 14 kg` | Ciężar jednego hantla. Aplikacja nie sumuje hantli. |
| `14 kg na rękę`, `14 kg na stronę` | Ciężar na rękę lub stronę. |
| `masa własna` | Bez dodatkowego ciężaru. |
| `masa własna + 10 kg`, `+10 kg` | Dodatkowe obciążenie. |
| `pomoc 15 kg`, `odciążenie 15 kg` | Pomoc lub odciążenie. |

Zawsze podawaj jednostkę `kg` albo `lb`. Inny opis słowny, np. `ok. 70 kg` lub `czerwona guma`, pojawi się bez zmian, ale nie da się go potwierdzić jednym dotknięciem jako dokładnego wyniku.

Jeżeli zapis serii jest niejednoznaczny, aplikacja pokazuje całe ćwiczenie jako opis trenera i nie odczytuje z niego liczb. Dotyczy to m.in. braku serii, przerwanej numeracji, powtórzonego parametru, ciężaru bez jednostki oraz nieznanej jednostki pracy. Ćwiczenie można wtedy odhaczyć lub pominąć w całości.

## Kompatybilność i błędy

- Instrukcja bez znacznika wersji w pierwszym niepustym wierszu pojawia się jako zwykły tekst. Starsze plany nie uzyskają automatycznie sekcji ani tabeli parametrów. Pełna struktura pojawi się po przygotowaniu instrukcji w formacie V1.
- Nieznana wersja, np. `[APH PLAN V2]`, pokazuje komunikat i pełny tekst źródłowy bez interpretacji.
- W V1 wiersz zaczynający się od `[` jest zarezerwowany dla nagłówka. Niekompletny nawias, brak jakiegokolwiek nagłówka, tekst przed pierwszą sekcją lub drugi znacznik wersji oznaczają błędny format. Aplikacja pokazuje wtedy pełną instrukcję jako zwykły tekst. Jeżeli w treści potrzebujesz wiersza rozpoczynającego się nawiasem kwadratowym, poprzedź go tekstem, np. `Uwaga [ustawienie]`.
- Obsługiwane są zakończenia wierszy LF, CRLF i CR. Żaden fragment nie jest wykonywany jako HTML ani Markdown. Przy rozpoznanym V1 pełna instrukcja, łącznie z pustymi wierszami i nagłówkami, jest dostępna po rozwinięciu „Oryginalna instrukcja”.
- Format opisuje wyłącznie prezentację. Obowiązuje dotychczasowe powiązanie planu ze statusem i raportem wykonania. Tekst nie zmienia statusu, czasów ani pomiarów.

## Tryb treningowy

Przycisk „Tryb treningowy” pojawia się na karcie jednostki o statusie „Zaplanowano”, jeśli jej rodzaj to `easy`, `tempo`, `intervals`, `recovery`, `acceleration`, `sprints`, `cod` lub `test`, a instrukcja V1 zawiera co najmniej jeden etap. Każda niepusta rozgrzewka, część główna lub sekcja schłodzenia to osobny etap. Powtórzone bloki mają osobne numery i zachowują kolejność. Zapis „4 × 3 min” pozostaje instrukcją jednego etapu.

Lista etapów pokazuje pierwszy niepusty wiersz instrukcji każdego etapu. Dłuższy wiersz może być wizualnie skrócony. Po wybraniu etapu widać jego pełną instrukcję.

Pojedyncza sekcja pojawia się pod „Parametry całej jednostki”. Przy kilku sekcjach „Parametry w kontekście planu” pokazują je wraz z pozostałymi sekcjami w kolejności autora. V1 nie określa automatycznego powiązania parametrów z etapem. Jeżeli wartość dotyczy konkretnego etapu, warto wskazać to w etykiecie, np. „HR odcinków”. Tryb udostępnia też priorytet oraz wskazówki i dodatkowe sekcje z instrukcji.

Użytkownik może przechodzić między etapami, odhaczać je i cofać oznaczenia. Lokalny postęp pomaga wrócić do właściwego miejsca w tej samej karcie przeglądarki. Oficjalny status jednostki i statystyki nadal wynikają z planu i raportów.

### Trening siłowy

Dla rodzajów `lower`, `upper`, `strength` i `power` przycisk „Tryb treningowy” pojawia się, gdy instrukcja V1 zawiera co najmniej jedno ćwiczenie albo etap. Sekcje `[ROZGRZEWKA]`, `[CZĘŚĆ GŁÓWNA]` i `[SCHŁODZENIE]` są wtedy blokami opisowymi do odhaczenia. Starsze plany siłowe w formacie V1 działają w ten sposób bez zmian w treści. Aplikacja nie odczytuje z nich serii ani ciężarów.

Każdą serię można odhaczyć bez wyniku, potwierdzić zgodnie z planem, zapisać z własnymi wartościami, pominąć lub cofnąć. Potwierdzenie zgodnie z planem jest dostępne tylko przy dokładnych wartościach. Docelowe RPE nigdy nie staje się RPE wykonania. Czas wykonania zapisuje się w sekundach.

Szkic wykonania istnieje tylko w bieżącej karcie przeglądarki, dopóki użytkownik nie wybierze „Zapisz trening” w podsumowaniu. Wtedy do wskazanego albo nowego treningu trafiają serie oznaczone jako wykonane:

- wartości z planu tylko po potwierdzeniu serii, zakres (np. 6–8) nigdy nie staje się wynikiem;
- pominięte i niepotwierdzone serie oraz bloki opisowe nie są zapisywane;
- `load_kg` to liczba z zapisu trenera, np. `2 hantle po 14 kg` daje 14. Sposób liczenia, masa własna, odciążenie, strona i rozgrzewka są w `reported_notes`.

Aplikacja ocenia zmianę ciężaru tylko wtedy, gdy notatki obu serii podają ten sam sposób liczenia albo żadna go nie podaje. Dlatego w raportach zapisuj go zawsze tak samo: `2 hantle po 14 kg`, `28 kg łącznie`, `14 kg na rękę`, `+ 10 kg`. Przy różnych lub niejasnych zapisach widać obie wartości bez oceny. Nic nie jest przeliczane.

Gdy serwer nie potwierdzi zapisu, szkic pamięta numer próby, trening i wysłane serie. Można wtedy tylko ponowić tę samą próbę. Wybór innego treningu wraca dopiero po jednoznacznej odmowie serwera.

Zapis nie zmienia statusu jednostki w planie. Gdy serwer nie przyjmuje jeszcze serii, przycisku nie ma. Podsumowanie zawsze można skopiować do czatu 02. Po zmianie instrukcji odhaczone serie nie przechodzą na nową wersję, ale tekst wcześniejszego wykonania pozostaje do skopiowania.

Przy ćwiczeniu widać poprzednie wykonanie: do trzech wcześniejszych treningów z raportów. Dopasowanie opiera się na nazwie, dlatego używaj w planie tej samej nazwy co w raportach. Inna pisownia, np. „Hip thrust” i „hip thrust”, może oznaczać brak historii. Aplikacja nie łączy podobnych nazw samodzielnie.

## Przykłady syntetyczne

Liczby pokazują sposób zapisu pól. Nie stanowią uniwersalnych zaleceń treningowych.

### Bieg

```text
[APH PLAN V1]

[CEL]
Utrzymanie powtarzalnej intensywności w odcinkach roboczych.

[PRIORYTET]
Kontroluj tętno w odcinkach. Oceniaj podobny moment każdego odcinka.

[PARAMETRY]
HR: 165–175 bpm
Tempo sugerowane: 4:15–4:20/km
RPE docelowe: 7/10
Przerwa: 2 min truchtu

[ROZGRZEWKA]
12 min spokojnego biegu
Mobilizacja dynamiczna
3 × 60 m przebieżki

[CZĘŚĆ GŁÓWNA]
4 × 3 min biegu
2 min truchtu pomiędzy odcinkami

[SCHŁODZENIE]
10 min spokojnego biegu

[DOSTOSOWANIE]
Gdy tętno przekroczy przyjęty zakres, zwolnij zgodnie z ustaleniem trenera.

[WSKAZÓWKI]
Wybierz płaski odcinek. Zaczynaj wszystkie powtórzenia z podobnego tempa.
```

### Siła

Kompletny wzór dla asystenta przygotowującego plany. Rodzaj jednostki: `lower`.

```text
[APH PLAN V1]

[CEL]
Utrzymanie siły dolnej części ciała i stabilizacji.

[PRIORYTET]
Zachowaj kontrolę zejścia w każdej serii.

[ROZGRZEWKA]
5 min spokojnego ruchu
Mobilizacja bioder i skoków

[ĆWICZENIE]
Back Squat
Seria rozgrzewkowa 1: 40 kg × 5
Seria 1: 70 kg × 4
Seria 2: 72,5 kg × 4
Seria 3: 75 kg × 4
Docelowe RPE: 6–7
Przerwa: 3 min
Technika: Kolana prowadź w linii stóp.
Utrzymaj tę samą głębokość.
Dostosowanie: Gdy RPE przekroczy 8, wróć do ciężaru z pierwszej serii.

[ĆWICZENIE]
Romanian Deadlift
Serie: 3 × 6
Ciężar: 50–55 kg
Docelowe RPE: 7
Przerwa: 2 min

[ĆWICZENIE]
Bulgarian split squat
Serie: 3 × 6 na nogę
Ciężar: 2 hantle po 14 kg
Przerwa: 90 s

[ĆWICZENIE]
Pull-up
Serie: 4 × 5
Ciężar: masa własna
Docelowe RPE: 7–8

[ĆWICZENIE]
Copenhagen plank
Serie: 3 × 20 s na stronę
Przerwa: 60 s
Dostosowanie: Przy bólu przywodziciela przerwij ćwiczenie.

[SCHŁODZENIE]
3 min spokojnego marszu
Łagodna mobilizacja bioder

[WSKAZÓWKI]
Między seriami odkładaj hantle spokojnie.
```

### Szybkość

```text
[APH PLAN V1]

[CEL]
Przećwiczenie powtarzalnego startu z tej samej pozycji.

[PRIORYTET]
Skup się na pierwszych krokach podczas przyspieszenia.

[PARAMETRY]
Odcinki: 5 × 20 m
Przerwa: 2–3 min marszu
Dodatkowe powtórzenia: 0

[ROZGRZEWKA]
8 min spokojnego truchtu
Mobilizacja dynamiczna
3 narastające przyspieszenia na 15 m

[CZĘŚĆ GŁÓWNA]
5 startów z pozycji stojącej
Wracaj marszem i wykorzystaj resztę przerwy przed kolejnym startem.

[SCHŁODZENIE]
6 min spokojnego marszu

[DOSTOSOWANIE]
Jeśli tor jest śliski, wykonaj tylko ćwiczenia techniczne z rozgrzewki zgodnie z ustaleniem trenera.

[WSKAZÓWKI]
Zaznacz początek i koniec odcinka.
```

### Prosty trening regeneracyjny

```text
[APH PLAN V1]

[CZĘŚĆ GŁÓWNA]
15 min spokojnego spaceru.
```

### Kontrola przed zapisem planu siłowego

Dla lower, upper, strength i power zapisz każde ćwiczenie robocze osobno pod dokładną nazwą wariantu z historii. Wspólną rozgrzewkę i schłodzenie pozostaw opisami. Serie wprowadzające numeruj osobno. Warunki zmiany ciężaru i alternatywy umieść na końcu ćwiczenia w Dostosowaniu. Zachowaj kolejność trenera. Przed zapisem sprawdź wynik parsera, nazwy, liczbę ćwiczeń oraz serii roboczych i wprowadzających. Zgłoś każdy blok tylko opisowy. Bez możliwości uruchomienia parsera oznacz wynik jako kontrolę ręczną wymagającą sprawdzenia w APH.

Próba parsera obejmuje dwa ćwiczenia, cztery serie robocze i jedną wprowadzającą.

```text
[APH PLAN V1]

[CEL]
Utrzymanie siły nóg.

[PRIORYTET]
Pełny zakres ruchu.

[ROZGRZEWKA]
Lekka mobilizacja.

[ĆWICZENIE]
Back squat
Seria rozgrzewkowa 1: 40 kg × 5
Seria robocza 1: 60 kg × 4
Seria robocza 2: 62,5 kg × 4
Docelowe RPE: 7
Przerwa: 3 min
Technika: Utrzymaj stabilny tułów.

[ĆWICZENIE]
Romanian deadlift
Serie: 2 × 6
Ciężar: 45–50 kg
Docelowe RPE: 6–7
Przerwa: 2 min

[SCHŁODZENIE]
Spokojny marsz.
```

Dystans zapisuj w metrach, np. `2 × 25–30 m na stronę`. Wpisz odległość jednej strony. Jedna minuta w planie odpowiada 60 sekundom w tabeli. Dla gumy podaj opis oporu. Warianty zastępcze wpisuj pod Dostosowaniem.

```text
[APH PLAN V1]

[ĆWICZENIE]
Pull-up
Serie: 2 × 5
Ciężar: masa własna

[ĆWICZENIE]
Wyciskanie hantli
Serie: 2 × 8
Ciężar: 2 hantle po 12 kg

[ĆWICZENIE]
Copenhagen plank
Serie: 2 × 20 s na stronę
Ciężar: masa własna

[ĆWICZENIE]
Suitcase carry
Serie: 2 × 25–30 m na stronę
Ciężar: 20 kg
Dostosowanie: Zastosuj wcześniej ustalony wariant.
```
