# Kolędarium

Prosta strona: wpisujesz adres (z podpowiedziami z listy) i widzisz, kiedy
dotrze do Ciebie wizyta duszpasterska (kolęda). Plany kolędy są na razie
przepisane dla parafii Ruszcza; dla pozostałych parafii strona mówi, czy
parafia ma stronę WWW i czy opublikowała plan.

## Uruchomienie lokalne

Strona wczytuje dane przez `fetch`, więc potrzebuje serwera HTTP (nie działa
z `file://`):

```bash
python3 -m http.server 8137
# http://localhost:8137/
# http://localhost:8137/?data=2026-12-29  – podgląd „tak, jakby dziś był” ten dzień
```

## Testy

```bash
npm test
```

## Dane

- `dane/krakow.json` – adresy Krakowa i okolic z OpenStreetMap, przy każdej
  ulicy numery pogrupowane według parafii (granice parafii z OSM). Budowany
  skryptem `narzedzia/zbuduj_krakow.py`.
- `dane/parafie.json` – parafie: strona WWW, podstrona z kolędą, status
  i ewentualny plik z planem. Statusy: `jest_plan` (plan opublikowany;
  bez przepisanego pliku okienko odsyła na stronę parafii),
  `jest_zakladka_bez_planu`, `brak_danych_koledy`, `brak_strony`.
- `dane/ruszcza.json`, `dane/plany/<id>.json` – plan kolędy przepisany z ogłoszeń parafii na
  reguły: cała ulica, lista numerów albo zakres (z parzystością i wyjątkami).
  Plan ma pierwszeństwo przed granicą parafii z OSM; najpierw sprawdzany
  jest plan parafii adresu, potem plany sąsiednich parafii. Założenia przy
  przepisywaniu są w polu `niepewne` każdego planu.
Skąd pochodzą dane i co jest niepewne: [`dane/ZRODLA.md`](dane/ZRODLA.md).

Autor: Karol Moryc
