# Kolędarium

Prosta strona: wpisujesz adres (z podpowiedziami z listy) i widzisz, kiedy
dotrze do Ciebie wizyta duszpasterska (kolęda). Plany kolędy są
przepisane dla 44 parafii Krakowa; dla pozostałych parafii strona mówi, czy
parafia ma stronę WWW i czy opublikowała plan.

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
- `data/parishes.json` – parafie: strona WWW, podstrona z kolędą, status
  i ewentualny plik z planem. Statusy: `plan_published` (plan opublikowany;
  bez przepisanego pliku okienko odsyła na stronę parafii),
  `page_without_plan`, `no_visit_info`, `no_website`.
- `data/plans/<id>.json` – plan kolędy przepisany z ogłoszeń parafii na
  reguły: cała ulica, lista numerów albo zakres (z parzystością i wyjątkami).
  Plan ma pierwszeństwo przed granicą parafii z OSM; najpierw sprawdzany
  jest plan parafii adresu, potem plany sąsiednich parafii. Założenia przy
  przepisywaniu są w polu `uncertain` każdego planu.

Adresy na liście podpowiedzi mają postać „ulica numer, dzielnica, Kraków”,
a poza Krakowem „ulica numer, przysiółek, wieś”.

Skąd pochodzą dane i co jest niepewne: [`data/SOURCES.md`](data/SOURCES.md).
