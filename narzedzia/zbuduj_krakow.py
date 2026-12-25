#!/usr/bin/env python3
"""Buduje dane/krakow.json: adresy Krakowa (OSM) pogrupowane według parafii.

Wejście: katalog z danymi starego pipeline'u OSM (streets-index.json i addr/*.json),
np. koledarium/dist/data/pl-krakow/osm z archiwum koledarium-stare-2026-12-25.tar.gz.

Użycie: python3 narzedzia/zbuduj_krakow.py <katalog_osm> [stan_osm]
"""
import glob
import json
import os
import re
import sys


def klucz_numeru(nr):
    m = re.match(r"(\d+)(.*)", nr)
    return (int(m.group(1)), m.group(2).lower()) if m else (10**9, nr.lower())


def main():
    katalog = sys.argv[1]
    stan = sys.argv[2] if len(sys.argv) > 2 else "2026-12-24"
    indeks = json.load(open(os.path.join(katalog, "streets-index.json")))["streets"]
    ulice_osm = {u["street_key"]: u for u in indeks}
    # Adresy bez ulicy (np. „Bosutów 43”) mają klucz place--<miejscowość>.
    nazwy_miejscowosci = {}
    for m in json.load(open(os.path.join(katalog, "localities.json")))["localities"]:
        nazwy_miejscowosci[m["id"]] = m["name"]
        ulice_osm.setdefault(f"place--{m['id']}", {"name_osm": m["name"], "localities": []})

    ulice = []
    for plik in sorted(glob.glob(os.path.join(katalog, "addr", "*.json"))):
        klucz = os.path.basename(plik)[:-5]
        u = ulice_osm[klucz]
        # Plik ulicy dotyczy jednej miejscowości/dzielnicy: <ulica>--<id miejscowości>.
        id_miejscowosci = klucz.split("--", 1)[1]
        miejscowosc = nazwy_miejscowosci.get(id_miejscowosci, "")
        if klucz.startswith("place--") or miejscowosc == u["name_osm"]:
            miejscowosc = ""
        wg_parafii = {}
        for a in json.load(open(plik))["addresses"]:
            wg_parafii.setdefault(",".join(sorted(a["parish_ids"])), set()).add(a["housenumber"])
        if not wg_parafii:
            continue
        ulice.append([u["name_osm"], miejscowosc,
                      {p: sorted(n, key=klucz_numeru) for p, n in sorted(wg_parafii.items())}])

    ulice.sort(key=lambda u: (u[0].lower(), u[1]))
    wynik = {
        "zrodlo": "© autorzy OpenStreetMap, licencja ODbL",
        "stan_osm": stan,
        "opis": "ulice: [nazwa, miejscowość/dzielnica, {id parafii (lub kilka po przecinku, '' = nieznana): [numery]}]",
        "ulice": ulice,
    }
    json.dump(wynik, open("dane/krakow.json", "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"{len(ulice)} ulic, {sum(len(n) for u in ulice for n in u[2].values())} adresów")


if __name__ == "__main__":
    main()
