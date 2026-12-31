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

## Adresy reszty obszaru – `places.json`, `places/`

- © autorzy OpenStreetMap, licencja ODbL; zrzuty Geofabrik (małopolskie,
  śląskie, podkarpackie) z 2026-12-24, przetworzone skryptem
  `tools/build_region.py`.
- Zakres: adresy w granicach dekanatów i parafii Archidiecezji Krakowskiej
  z OSM oraz adresy parafii diecezji tarnowskiej, bielsko-żywieckiej
  i pozostałych parafii województw małopolskiego i podkarpackiego
  (granice z OSM albo `territory.json`), poza adresami Krakowa (miasto
  i gmina), które są w `krakow.json`.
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

## Diecezje tarnowska i bielsko-żywiecka – `territory.json`

- Listy parafii: katalogi diecezji (diecezjatarnow.pl/parafie,
  diecezja.bielsko.pl), pobrane 26.12.2026 – 466 parafii tarnowskich
  (w tym Nowy Sącz i dekanaty w woj. podkarpackim) i 210 bielsko-żywieckich.
- Granice w OSM ma tylko 61 parafii tarnowskich. Terytorium pozostałych
  ustalono tak:
  - katalog bielsko-żywiecki podaje dla parafii listy ulic i miejscowości –
    przepisano je na reguły (z zakresami numerów, gdy są podane);
  - wieś należy do parafii, która ma w niej siedzibę, albo do parafii, która
    wymienia ją w katalogu, porządku Mszy lub na swojej stronie; pozostałe
    wsie przypisano do najbliższej siedziby parafii.
- Przypisania wsi do najbliższej parafii są niepewne. W miastach z kilkoma
  parafiami bez granic adres dostaje kilka możliwych parafii – jeśli żadna
  nie ma go w planie, strona wymienia je wszystkie.
- Statusy parafii sprawdzono 26.12.2026 na stronach pobranych skryptem
  `tools/fetch_pages.py`.

## Województwo podkarpackie – `territory.json`

- Listy parafii: katalogi archidiecezji przemyskiej (przemyska.pl),
  diecezji rzeszowskiej (diecezja.rzeszow.pl), sandomierskiej
  (diecezjasandomierska.pl) i zamojsko-lubaczowskiej
  (diecezja.zamojskolubaczowska.pl), pobrane 26.12.2026 – 750 parafii
  rzymskokatolickich z terenu województwa: 392 przemyskie, 227 rzeszowskie,
  98 sandomierskie i 33 zamojsko-lubaczowskie. Parafie diecezji tarnowskiej
  z tego województwa są opisane wyżej; parafii greckokatolickich nie ujęto.
- Strony parafii: z katalogów, z OSM, a gdy brakowało obu – znalezione
  w wyszukiwarce. 204 parafie nie mają znanej strony.
- Terytorium: granice parafii z OSM (około 410 parafii); poza nimi wieś
  należy do parafii, która ma w niej siedzibę, a miejscowości przecięte
  granicami z OSM – do parafii, do której należy większość ich adresów.
  Pozostałe wsie przypisano do parafii wymieniającej je na swojej stronie
  albo do najbliższej siedziby parafii; takie przypisania są niepewne.
- W miastach z kilkoma parafiami bez granic w OSM (np. Stalowa Wola,
  Jasło, Tarnobrzeg, Łańcut) adres dostaje kilka możliwych parafii.
- Statusy parafii sprawdzono 26.12.2026 na stronach pobranych skryptem
  `tools/fetch_pages.py`.

## Pozostała część województwa małopolskiego – `territory.json`

- Listy parafii: katalogi diecezji kieleckiej (diecezja.kielce.pl, przez
  kopię w web.archive.org), sosnowieckiej (diecezja.sosnowiec.pl)
  i rzeszowskiej (diecezja.rzeszow.pl), pobrane 26.12.2026 – 113 parafii
  z terenu województwa: 55 kieleckich (powiaty miechowski, proszowicki
  i część krakowskiego), 37 sosnowieckich (okolice Olkusza i Wolbromia)
  i 21 rzeszowskich (dekanaty gorlicki i biecki).
- Strony parafii: z katalogów i z OSM; 49 parafii nie ma znanej strony.
- Terytorium: granice parafii z OSM (16 parafii), poza nimi siedziba
  parafii, większość adresów w granicach z OSM albo wymienienie wsi na
  stronie parafii; pozostałe wsie przypisano do najbliższej siedziby
  parafii i takie przypisania są niepewne. W miastach z kilkoma parafiami
  bez granic (Olkusz, Wolbrom, Gorlice, Bukowno, Biecz) adres dostaje kilka
  możliwych parafii.
- Przy tej okazji uzupełniono kilka wsi Archidiecezji Krakowskiej
  i diecezji tarnowskiej, które wypadały poza granice parafii z OSM
  (m.in. Rząska, Modlniczka, Zerwana, Wilczkowice, Zegartowice, Łęg
  Tarnowski, Gaboń); Krzesławice w gminie Raciechowice zostały bez parafii.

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
26.12.2026 – razem 200 planów Archidiecezji Krakowskiej (w tym Ruszcza).
Tego samego dnia przepisano 225 planów diecezji tarnowskiej
i bielsko-żywieckiej. Część parafii bielsko-żywieckich odwiedza domy już
w adwencie, od końca listopada – te terminy też są w planach.
Także 26.12.2026 przepisano 55 planów parafii z województwa
podkarpackiego. Następnie przepisano 15 planów parafii diecezji
kieleckiej, sosnowieckiej i rzeszowskiej z województwa małopolskiego. Źródłem są strony parafii
(tekst, PDF, obrazki), przepisane na reguły ulic i numerów. Gdy plan
opisuje odcinki słownie („do kapliczki”, „domy prywatne”, części I/II bez
numerów), numery przyjęto z OSM, a ulica może mieć kilka możliwych dat.
Każde takie założenie jest w polu `uncertain` danego pliku. Część parafii
opublikowała dopiero pierwszy tydzień kolędy.

27.12.2026 skrypt `tools/check_updates.py` sprawdził strony wszystkich
parafii. Na tej podstawie dopisano 120 nowych planów i uzupełniono 47
istniejących o kolejne dni kolędy. Terminy Mszy i spotkań kolędowych
w kościele nie są wpisywane jako wizyty w domach. Gdy strona parafii
przestała wspominać kolędę (ogłoszenia zmieniają się co tydzień),
zostaje wcześniejszy status.

28.12.2026 kolejne sprawdzenie stron dodało 104 nowe plany i uzupełniło
41 istniejących. Gdy parafia opisuje odcinki ulicy nazwiskami albo
punktami orientacyjnymi („od sklepu”, „od rodziny …”) i ulica wypada
w kilku dniach, ulica dostaje wszystkie te dni zamiast zgadywanego
podziału numerów.

30.12.2026 kolejne sprawdzenie stron dodało 64 nowe plany i uzupełniło
53 istniejące. Plany podane tylko jako obrazek lub PDF zostały odczytane
z tych plików. Ta sama zasada obowiązuje dla numerów: gdy parafia nie
podaje parzystości ani granic numerów, ulica dostaje wszystkie swoje dni.

31.12.2026 kolejne sprawdzenie stron dodało 26 nowych planów i uzupełniło
36 istniejących.

Poza Krakowem wiele parafii planuje kolędę według przysiółków, części wsi
albo kolejnych rodzin, bez numerów domów. Nazwy przysiółków zwykle nie
występują w adresach OSM, dlatego wieś dostaje wszystkie dni kolędy w tej
wsi. Gdy takich dni jest więcej niż trzy, strona pokazuje ich zakres
i odsyła po dokładny dzień do planu parafii. Wpisy planów spoza Krakowa
mają pole `city` – plan dotyczy wtedy tylko tej miejscowości.

Bez planu w danych zostały parafie:

- św. Wojciecha (01022) i Sidzina (01312) – terminy spotkań kolędowych
  w kościele, a nie wizyt w domach;
- MB Ostrobramskiej w Lesie (10165) – plan wymienia tylko rodziny;
- Wielka Wieś (431) i Wieprz (Niepokalanego Serca NMP) – plan podaje tylko
  numery grup lub rejonów, bez miejscowości i ulic;
- Stare Żukowice (166) – strona podaje tylko początek kolędy.

Stan 26.12.2026: termin ma 34 916 z 81 904 adresów `krakow.json` (43%).
