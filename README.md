# Kolędarium

Prosta strona: wpisujesz adres (z podpowiedziami z listy) i widzisz, kiedy
dotrze do Ciebie wizyta duszpasterska (kolęda). Strona obejmuje adresy
Archidiecezji Krakowskiej, diecezji tarnowskiej i bielsko-żywieckiej
oraz pozostałych parafii województw małopolskiego i podkarpackiego
(1986 parafii). Plany kolędy są przepisane dla 615 parafii; dla pozostałych
strona mówi, czy parafia ma stronę WWW i czy opublikowała plan na sezon
2026/2027. Gdy adres może należeć do kilku parafii, a żadna nie ma go
w planie, strona wymienia te parafie z odnośnikami do ich stron.

## Uruchomienie lokalne

Strona wczytuje dane przez `fetch`, więc potrzebuje serwera HTTP (nie działa
z `file://`):

```bash
python3 -m http.server 8137
# http://localhost:8137/
# http://localhost:8137/?date=2026-12-29  – podgląd „tak, jakby dziś był” ten dzień
```

## Testy

```bash
npm test
```

## Dane

- `data/krakow.json` – adresy Krakowa i okolic z OpenStreetMap, przy każdej
  ulicy numery pogrupowane według parafii (granice parafii z OSM) oraz
  miasto lub wieś (z `tools/cities.json`, ustalane skryptem
  `tools/resolve_cities.py`). Budowany skryptem `tools/build_krakow.py`.
- `data/places.json` i `data/places/<miejscowość>.json` – adresy reszty
  obszaru z OpenStreetMap, budowane skryptem `tools/build_region.py`
  (potrzebuje `pip install osmium shapely`) z wyciągów Geofabrik dla
  województw małopolskiego, śląskiego i podkarpackiego:

  ```bash
  python3 tools/build_region.py malopolskie.osm.pbf slaskie-latest.osm.pbf \
      podkarpackie-latest.osm.pbf --osm-date 2026-12-24
  ```

  `places.json` to lekki indeks ulic wczytywany na starcie (z liczbą
  adresów); numery domów każdej miejscowości są w osobnym pliku, który
  strona doczytuje dopiero wtedy, gdy wpisany adres go potrzebuje.
- `data/territory.json` – terytoria parafii diecezji tarnowskiej,
  bielsko-żywieckiej i pozostałych parafii województw małopolskiego
  i podkarpackiego, które nie mają granic w OSM: miejscowości i ulice
  (z zakresami numerów) przypisane do parafii. Czyta go tylko
  `tools/build_region.py`.
- `data/parishes.json` – parafie: strona WWW, podstrona z kolędą, status
  i ewentualny plik z planem. Statusy: `plan_published` (plan opublikowany;
  bez przepisanego pliku okienko odsyła na stronę parafii),
  `page_without_plan`, `no_visit_info`, `no_website`.
- `data/plans/<id>.json` – plan kolędy przepisany z ogłoszeń parafii na
  reguły: cała ulica, lista numerów albo zakres (z parzystością i wyjątkami).
  Plan ma pierwszeństwo przed granicą parafii z OSM; najpierw sprawdzany
  jest plan parafii adresu, potem plany sąsiednich parafii z tej samej
  miejscowości. Wpis z polem `city` dotyczy tylko tej miejscowości (wpis
  bez nazwy ulicy obejmuje całą miejscowość). Założenia przy
  przepisywaniu są w polu `uncertain` każdego planu.
- `data/plans.json` – wszystkie plany w jednym pliku, który wczytuje
  strona. Po zmianie planów trzeba go odbudować:
  `python3 tools/bundle_plans.py`.
- `tools/fetch_pages.py` – pobiera strony parafii (wraz z podstronami
  i plikami PDF lub obrazkami o kolędzie) do lokalnego katalogu i wycina
  z nich fragmenty o kolędzie, żeby plany przepisywać z kopii lokalnej.
  Wykrywa zmiany: po pobraniu zapisuje w `to_analyze.json` tylko parafie,
  których fragmenty o kolędzie lub pliki z planem zmieniły się od ostatniej
  analizy. Pozostałych nie trzeba czytać ponownie.

  ```bash
  python3 tools/fetch_pages.py --list data/parishes.json --out strony
  # przepisz plany parafii wymienionych w strony/to_analyze.json, potem:
  python3 tools/fetch_pages.py --out strony --mark-analyzed ID [ID ...]
  ```

Adresy na liście podpowiedzi mają postać „ulica numer, dzielnica, Kraków”,
a poza Krakowem „ulica numer, przysiółek, wieś”. Miejscowości o tej samej
nazwie w różnych gminach mają gminę w nawiasie, np. „Brzezie (gm. Kłaj)”.

Skąd pochodzą dane i co jest niepewne: [`data/SOURCES.md`](data/SOURCES.md).

## Aktualizacja terminów

`tools/check_updates.py` sprawdza strony wszystkich parafii z
`data/parishes.json` (pobiera je przez `tools/fetch_pages.py` do
`~/.cache/koledarium/pages`) i wypisuje tylko te, w których treść
o kolędzie zmieniła się od ostatniego sprawdzenia. Raport
`report.md` dzieli je na grupy: nowy plan u parafii bez planu, zmiana
w parafii z planem, inne zmiany i strony niedostępne.

```bash
# pierwsze uruchomienie: zapisuje obecny stan wszystkich stron
python3 tools/check_updates.py --baseline
# kolejne (np. co tydzień w sezonie kolędowym):
python3 tools/check_updates.py --batches 8
# przejrzyj ~/.cache/koledarium/pages/report.md, zaktualizuj
# data/plans i data/parishes.json, przebuduj plans.json, a potem:
python3 tools/check_updates.py --done ID [ID ...]   # albo --done all
```

`--batches N` dzieli parafie do przejrzenia na N plików
`batches/batch-NN.json`, żeby pracę dało się rozdzielić.
`--report-only` odtwarza raport bez ponownego pobierania stron.
