# Kolędarium

Prosta strona: wpisujesz adres (z podpowiedziami z listy) i widzisz, kiedy
dotrze do Ciebie wizyta duszpasterska (kolęda). Strona obejmuje adresy
całej Archidiecezji Krakowskiej. Plany kolędy są przepisane dla 44 parafii
Krakowa; dla pozostałych parafii strona mówi, czy parafia ma stronę WWW
i czy opublikowała plan na sezon 2026/2027.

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
  Archidiecezji Krakowskiej z OpenStreetMap, budowane skryptem
  `tools/build_region.py` (potrzebuje `pip install osmium shapely`).
  `places.json` to lekki indeks ulic wczytywany na starcie (z liczbą
  adresów); numery domów każdej miejscowości są w osobnym pliku, który
  strona doczytuje dopiero wtedy, gdy wpisany adres go potrzebuje.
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
- `tools/fetch_pages.py` – pobiera strony parafii (wraz z podstronami
  i plikami PDF lub obrazkami o kolędzie) do lokalnego katalogu i wycina
  z nich fragmenty o kolędzie, żeby plany przepisywać z kopii lokalnej.

Adresy na liście podpowiedzi mają postać „ulica numer, dzielnica, Kraków”,
a poza Krakowem „ulica numer, przysiółek, wieś”. Miejscowości o tej samej
nazwie w różnych gminach mają gminę w nawiasie, np. „Brzezie (gm. Kłaj)”.

Skąd pochodzą dane i co jest niepewne: [`data/SOURCES.md`](data/SOURCES.md).
