# Kolędarium

Prosta strona: wpisujesz adres i widzisz, kiedy dotrze do Ciebie wizyta
duszpasterska (kolęda). Pilotaż obejmuje jedną parafię: Ruszcza w Krakowie.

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

Każda parafia to jeden plik w `dane/`, dopisany do listy `PLIKI_PARAFII`
w `app.js`. Plan kolędy z ogłoszeń parafii jest przepisywany ręcznie na
reguły: cała ulica, lista numerów albo zakres (z parzystością i wyjątkami).
Skąd pochodzą dane i co jest niepewne: [`dane/ZRODLA.md`](dane/ZRODLA.md).

Autor: Karol Moryc
