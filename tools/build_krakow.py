#!/usr/bin/env python3
"""Build data/krakow.json: Krakow area addresses (OSM) grouped by parish.

Input: directory with the output of the old OSM pipeline (streets-index.json,
localities.json and addr/*.json), e.g. koledarium/dist/data/pl-krakow/osm from
the koledarium-stare-2026-12-25.tar.gz archive. The city of each locality comes
from tools/cities.json (see tools/resolve_cities.py).

Usage: python3 tools/build_krakow.py <osm_dir> [osm_date]
"""
import glob
import json
import os
import re
import sys

CITIES = os.path.join(os.path.dirname(__file__), "cities.json")


def number_key(nr):
    m = re.match(r"(\d+)(.*)", nr)
    return (int(m.group(1)), m.group(2).lower(), nr) if m else (10**9, nr.lower(), nr)


def base_id(locality_id):
    # The pipeline gave a few duplicated localities ids like "ruczaj-2".
    return re.sub(r"-\d+$", "", locality_id)


def main():
    osm_dir = sys.argv[1]
    osm_date = sys.argv[2] if len(sys.argv) > 2 else "2026-12-24"
    city_of = json.load(open(CITIES))
    index = json.load(open(os.path.join(osm_dir, "streets-index.json")))["streets"]
    osm_streets = {s["street_key"]: s for s in index}
    # Addresses without a street (e.g. "Bosutów 43") have the key place--<locality id>.
    locality_names = {}
    for loc in json.load(open(os.path.join(osm_dir, "localities.json")))["localities"]:
        locality_names[loc["id"]] = loc["name"]
        osm_streets.setdefault(f"place--{loc['id']}", {"name_osm": loc["name"], "localities": []})

    cities = []
    streets = []
    for path in sorted(glob.glob(os.path.join(osm_dir, "addr", "*.json"))):
        key = os.path.basename(path)[:-5]
        street = osm_streets[key]
        # One street file covers one locality or district: <street>--<locality id>.
        locality_id = key.split("--", 1)[1]
        locality = locality_names.get(locality_id) or locality_names.get(base_id(locality_id), "")
        city = city_of.get(locality_id) or city_of[base_id(locality_id)]
        if key.startswith("place--") or locality == street["name_osm"]:
            locality = ""
        by_parish = {}
        for a in json.load(open(path))["addresses"]:
            by_parish.setdefault(",".join(sorted(a["parish_ids"])), set()).add(a["housenumber"])
        if not by_parish:
            continue
        if city not in cities:
            cities.append(city)
        streets.append([street["name_osm"], locality,
                        {p: sorted(n, key=number_key) for p, n in sorted(by_parish.items())},
                        cities.index(city)])

    order = sorted(cities, key=lambda c: (c != "Kraków", c))
    streets = [s[:3] + [order.index(cities[s[3]])] for s in streets]
    streets.sort(key=lambda s: (s[0].lower(), s[1], s[3]))
    result = {
        "source": "© autorzy OpenStreetMap, licencja ODbL",
        "osm_date": osm_date,
        "description": "streets: [name, locality/district, {parish id (several comma-separated, '' = unknown): [house numbers]}, index in cities]",
        "cities": order,
        "streets": streets,
    }
    json.dump(result, open("data/krakow.json", "w"), ensure_ascii=False, separators=(",", ":"))
    print(f"{len(streets)} streets, {sum(len(n) for s in streets for n in s[2].values())} addresses, {len(order)} cities")


if __name__ == "__main__":
    main()
