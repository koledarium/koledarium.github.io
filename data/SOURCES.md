# Źródła danych

## Adresy i granice parafii – `krakow.json`

- © autorzy OpenStreetMap, licencja ODbL; zrzut Geofabrik (małopolskie)
  z 2026-12-24, przetworzony przez wcześniejszą wersję projektu.
- Adres jest przypisany do parafii, w której granicy (relacja OSM) leży.
  Część parafii nie ma poprawnej granicy w OSM – ich adresy mają parafię
  nieznaną i strona pokazuje „Brak danych dla podanego adresu”.
- Miasto lub wieś każdej dzielnicy i przysiółka ustalono 25.12.2026
  (`tools/cities.json`): dzielnice, których środek leży w granicy Krakowa
  z OSM, należą do Krakowa; pozostałe miejscowości mają nazwę z odwrotnego
  geokodowania Nominatim.
- Granice z OSM bywają niedokładne (np. Węgrzynowicka leży w OSM w innej
  parafii niż Ruszcza, a plan Ruszczy ją obejmuje), dlatego opublikowany plan
  parafii ma pierwszeństwo.

## Adresy reszty archidiecezji – `places.json`, `places/`

- © autorzy OpenStreetMap, licencja ODbL; zrzut Geofabrik (małopolskie)
  z 2026-12-24, przetworzony skryptem `tools/build_region.py`.
- Zakres: adresy w granicach dekanatów i parafii Archidiecezji Krakowskiej
  z OSM, poza adresami Krakowa (miasto i gmina), które są w `krakow.json`.
  Adresy z `krakow.json` (Kraków i okoliczne wsie) nie są powtarzane.
- Miejscowość to `addr:city`, a dla adresów bez ulicy `addr:place`; gdy
  brakuje obu, najbliższa miejscowość (miasto, wieś, przysiółek) z OSM.
- Nazwy miejscowości powtarzające się w kilku gminach mają gminę
  w nawiasie. Grupy adresów o tej samej nazwie leżące do 4 km od siebie
  traktowano jako jedną miejscowość przeciętą granicą gminy; pojedyncze
  adresy (mniej niż 10) z nazwą dużej miejscowości dołączono do niej
  (adres pocztowy).
- 17 granic parafii i dekanatów w OSM (głównie w Krakowie) jest
  niepoprawnych; ich adresy mają parafię nieznaną.

## Ruszcza – parafia św. Grzegorza Wielkiego (`plans/01371.json`)

- Plan: http://www.ruszcza.parafia.info.pl/?p=main&what=129
- Pobrano: 2026-12-25, zakres 28.12–31.12.2026.
- Strona parafii publikuje plan zwykle tylko na kolejny tydzień; dane trzeba
  odświeżać, gdy pojawi się nowy tydzień.

### Jak przypisano numery

Plan opisuje części ulic punktami orientacyjnymi („do Klubu Herkules”,
„do figurki”). Numery domów przypisano ręcznie z adresów OpenStreetMap
i położenia tych punktów:

- Tokarzewskiego: cz. I do Klubu Herkules (nr 29) – nr nieparzyste 1–29
  i parzyste 2–36; cz. II – nieparzyste 31–37, parzyste 38–44.
- Rzepakowa: tylko domy przed torami kolejowymi (nieparzyste 1–29,
  parzyste 2–14).
- Krakowska do figurki (kapliczka przy Galicyjskiej): 1–88 i parzyste
  90–100.
- Plastusia „od 1g”: domy 1, 1A–1F i 2 nie są objęte.
- Szymańskiego: bez nowych bloków 3B i 3C, z domami 72–79 (dojazd od
  Tokarzewskiego).

### Niepewne przypisania (do sprawdzenia)

- Igołomska „od nr 31 do 30c” – numeru 30c nie ma w OSM; przyjęto 30–31.
- Krakowska 98–100 – na granicy dwóch części; pokazywane są oba dni
  (28.12 i 30.12).
- Węgrzynowicka „15 domów” – przyjęto numery 1–16 (w OSM to domy 5–14b).
- Bankowa, Leśna – brak adresów w OSM; przyjęto całe ulice.

## Statusy parafii (`parishes.json`)

Stan stron parafii sprawdzono 25.12.2026: najpierw 95 parafii, których
granice obejmują adresy z `krakow.json`, potem 352 pozostałe parafie
Archidiecezji Krakowskiej z OSM. Liczy się tylko plan na sezon 2026/2027 –
parafie, które mają na stronie wyłącznie plan z wcześniejszych lat, mają
status `page_without_plan` z notatką. Strony za zaporą (np. Cloudflare,
filtr sieciowy) mają status `no_visit_info`. Wyszukiwarki blokowały
zapytania automatyczne, więc część parafii ze statusem `no_website` może
mieć stronę, której nie znaleziono (szukano w katalogu archidiecezji,
w OSM, w Wikipedii i po typowych nazwach domen). Pominięto rektoraty, kapelanie i parafię
wojskową. Ręcznie, w przeglądarce, sprawdzono strony, których nie dało się
odczytać automatycznie:

- Dębniki (salezjanie) – kolęda na zgłoszenie, bez planu ulic.
- NSJ Łagiewniki – plan na cały sezon, kolęda na zaproszenie.
- Złocień – plan opublikowany tylko jako obrazek, kolęda na zgłoszenie.

## Plany w `data/plans/`

Plany 44 parafii przepisano 25.12.2026, a plany kolejnych 155 parafii
26.12.2026 – razem 200 planów (w tym Ruszcza). Źródłem są strony parafii
(tekst, PDF, obrazki), przepisane na reguły ulic i numerów. Gdy plan
opisuje odcinki słownie („do kapliczki”, „domy prywatne”, części I/II bez
numerów), numery przyjęto z OSM, a ulica może mieć kilka możliwych dat.
Każde takie założenie jest w polu `uncertain` danego pliku. Część parafii
opublikowała dopiero pierwszy tydzień kolędy.

Poza Krakowem wiele parafii planuje kolędę według przysiółków, części wsi
albo kolejnych rodzin, bez numerów domów. Nazwy przysiółków zwykle nie
występują w adresach OSM, dlatego wieś dostaje wszystkie dni kolędy w tej
wsi. Gdy takich dni jest więcej niż trzy, strona pokazuje ich zakres
i odsyła po dokładny dzień do planu parafii. Wpisy planów spoza Krakowa
mają pole `city` – plan dotyczy wtedy tylko tej miejscowości.

Bez planu w danych zostały parafie:

- św. Wojciecha (01022) i Sidzina (01312) – terminy spotkań kolędowych
  w kościele, a nie wizyt w domach;
- Ślemień (01323) – plan jest, ale jego miejscowości leżą w województwie
  śląskim, poza danymi adresowymi;
- MB Ostrobramskiej w Lesie (10165) – plan wymienia tylko rodziny.

Stan 26.12.2026: termin ma 34 916 z 81 904 adresów `krakow.json` (43%).
