# FlowOptima — Production Flow Simulator

Aplikacja do deterministycznego modelowania przepływu produkcji w przeglądarce. To uproszczony symulator zdolności produkcyjnej, a nie pełny cyfrowy bliźniak (Digital Twin), model Monte Carlo ani system predykcyjnego utrzymania ruchu.

## Live Demo

https://markucjusz.github.io/flow-optima-sim/

## Funkcje

- model niezawodności stanowisk oparty na MTBF i MTTR,
- automatycznie wyliczana dostępność techniczna,
- analiza wąskiego gardła na podstawie efektywnego czasu cyklu,
- estymacja wydajności godzinowej i liczby sztuk na zmianę,
- przezbrojenia SMED, długość zmiany i wielkość partii,
- jawnie konfigurowana pojemność bufora przy gardle,
- lokalny zapis scenariuszy oraz import/eksport JSON,
- przykładowe konfiguracje CNC i montażu.

## Model obliczeniowy

Dostępność techniczna stanowiska:

`A = MTBF / (MTBF + MTTR)`

MTBF i MTTR są przeliczane na zgodne jednostki czasu. Efektywny czas cyklu:

`cykl efektywny = cykl nominalny / A`

Wydajność godzinowa:

`60 / cykl efektywny [min/szt.]`

Szacowany czas strat awaryjnych dla partii:

`czas obróbki × (1/A − 1)`

Straty awaryjne są uwzględniane przez korektę cyklu i nie są drugi raz odejmowane od czasu zmiany. Zdolność stanowiska na zmianę jest ograniczana wielkością partii i czasem pozostałym po przezbrojeniu.

Wąskie gardło to stanowisko o najdłuższym efektywnym cyklu. Przybliżony Lead Time partii zakłada przepływ potokowy:

`Lead Time ≈ Σ(SMEDᵢ + cykl efektywnyᵢ) + (N−1) × max(cykl efektywnyᵢ)`

Bufor jest prezentowany jako zadana pojemność przy gardle, a nie jako wyliczony rzeczywisty WIP.

## Ważne ograniczenia

Model zakłada stabilne czasy i uproszczony przepływ. Nie odwzorowuje szczegółowo blokowania i głodzenia stanowisk, zmienności rozkładów awarii, jakości/OEE, operatorów współdzielonych ani wszystkich ograniczeń logistycznych. Wyniki służą do porównywania scenariuszy i wstępnej analizy, nie zastępują danych MES/CMMS ani pomiarów produkcyjnych.

## Zgodność importu

Starsze pliki JSON z polami dostępności i częstości/czasu awarii są nadal przyjmowane. Przy imporcie ich parametry awaryjności są przeliczane do przybliżonego MTBF/MTTR; zalecane jest zapisanie scenariusza ponownie w nowym formacie.

## Uruchomienie

Otwórz `index.html` bezpośrednio lub uruchom lokalny serwer:

```bash
python3 -m http.server 8000
```

Następnie przejdź pod adres `http://localhost:8000`.

## Technologie

HTML5, CSS3 i Vanilla JavaScript, bez zależności i backendu.

## Portfolio autora

Więcej aplikacji i projektów: [Project Lab — portfolio projektów](https://markucjusz.github.io/Project-Hub/).
