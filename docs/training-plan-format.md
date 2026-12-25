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
| `[SCHŁODZENIE]` | Czynności kończące trening. |
| `[DOSTOSOWANIE]` | Warunki i konkretne warianty modyfikacji przekazane przez trenera. Aplikacja niczego tu nie wylicza ani nie podpowiada. |
| `[WSKAZÓWKI]` | Dodatkowe wskazówki techniczne lub organizacyjne. |

Dodatkowe nagłówki, np. `[SPRZĘT]` lub `[MOBILNOŚĆ]`, wyświetlają się pod wprowadzoną nazwą i w przekazanej kolejności. Ich treść pozostaje zwykłym tekstem. Format pasuje także do prostych jednostek regeneracyjnych. Zakresy typu `165–175 bpm`, zapis tempa `4:15–4:20/km`, przecinek dziesiętny oraz jawne `0` pozostają w podanej postaci. Brak wartości nie tworzy ani zera, ani wartości domyślnej.

## Kompatybilność i błędy

- Instrukcja bez znacznika wersji w pierwszym niepustym wierszu pojawia się jako zwykły tekst. Starsze plany nie uzyskają automatycznie sekcji ani tabeli parametrów. Pełna struktura pojawi się po przygotowaniu instrukcji w formacie V1.
- Nieznana wersja, np. `[APH PLAN V2]`, pokazuje komunikat i pełny tekst źródłowy bez interpretacji.
- W V1 wiersz zaczynający się od `[` jest zarezerwowany dla nagłówka. Niekompletny nawias, brak jakiegokolwiek nagłówka, tekst przed pierwszą sekcją lub drugi znacznik wersji oznaczają błędny format. Aplikacja pokazuje wtedy pełną instrukcję jako zwykły tekst. Jeżeli w treści potrzebujesz wiersza rozpoczynającego się nawiasem kwadratowym, poprzedź go tekstem, np. `Uwaga [ustawienie]`.
- Obsługiwane są zakończenia wierszy LF, CRLF i CR. Żaden fragment nie jest wykonywany jako HTML ani Markdown. Przy rozpoznanym V1 pełna instrukcja, łącznie z pustymi wierszami i nagłówkami, jest dostępna po rozwinięciu „Oryginalna instrukcja”.
- Format opisuje wyłącznie prezentację. Obowiązuje dotychczasowe powiązanie planu ze statusem i raportem wykonania. Tekst nie zmienia statusu, czasów ani pomiarów.

## Tryb treningowy

Przycisk „Tryb treningowy” pojawia się na karcie jednostki „Do wykonania”, jeśli jej rodzaj to `easy`, `tempo`, `intervals`, `recovery`, `acceleration`, `sprints`, `cod` lub `test`, a instrukcja V1 zawiera co najmniej jeden etap. Każda niepusta rozgrzewka, część główna lub sekcja schłodzenia to osobny etap. Powtórzone bloki mają osobne numery i zachowują kolejność. Zapis „4 × 3 min” pozostaje instrukcją jednego etapu.

Lista etapów pokazuje pierwszy niepusty wiersz instrukcji każdego etapu. Dłuższy wiersz może być wizualnie skrócony. Po wybraniu etapu widać jego pełną instrukcję.

Pojedyncza sekcja pojawia się pod „Parametry całej jednostki”. Przy kilku sekcjach „Parametry w kontekście planu” pokazują je wraz z pozostałymi sekcjami w kolejności autora. V1 nie określa automatycznego powiązania parametrów z etapem. Jeżeli wartość dotyczy konkretnego etapu, warto wskazać to w etykiecie, np. „HR odcinków”. Tryb udostępnia też priorytet oraz wskazówki i dodatkowe sekcje z instrukcji.

Użytkownik może przechodzić między etapami, odhaczać je i cofać oznaczenia. Lokalny postęp pomaga wrócić do właściwego miejsca w tej samej karcie przeglądarki. Oficjalny status jednostki i statystyki nadal wynikają z planu i raportów.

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

```text
[APH PLAN V1]

[CEL]
Przećwiczenie stabilnej pozycji w przysiadzie i ruchu zawiasowym.

[PRIORYTET]
Zachowaj kontrolę zejścia w każdej serii.

[PARAMETRY]
Przysiad goblet: 3 × 8, 18–22 kg
Martwy ciąg z hantlami: 3 × 8, 2 × 12,5 kg
RPE serii: 6–7/10
Przerwa: 90 s pomiędzy seriami

[ROZGRZEWKA]
5 min spokojnego ruchu
Dwie lekkie serie przygotowawcze

[CZĘŚĆ GŁÓWNA]
Przysiad goblet
Wykonaj zaplanowane serie i przerwy.

[CZĘŚĆ GŁÓWNA]
Martwy ciąg z hantlami
Wykonaj zaplanowane serie i przerwy.

[SCHŁODZENIE]
3 min spokojnego marszu
Łagodna mobilizacja bioder

[DOSTOSOWANIE]
Jeśli tracisz ustawienie, wybierz lżejszy ciężar w zakresie uzgodnionym przez trenera.

[WSKAZÓWKI]
Odkładaj hantle spokojnie po każdej serii.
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
