#!/usr/bin/env python3
"""Resolve the city, town or village of every OSM locality and district.

Districts whose centre lies inside the Krakow boundary get "Kraków". Other
localities get the city, town or village name from Nominatim reverse
geocoding (e.g. the hamlet Pod Górą → Gaj). Output: tools/cities.json
{locality id: city}. Existing entries are kept, so the script can be resumed.

Usage: python3 tools/resolve_cities.py <localities.json from .cache/osm/pl-krakow> [contact]
"""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

OUTPUT = os.path.join(os.path.dirname(__file__), "cities.json")


def fetch(url, contact):
    request = urllib.request.Request(url, headers={"User-Agent": f"koledarium/1.0 ({contact})"})
    return json.load(urllib.request.urlopen(request))


def inside(x, y, polygon):
    result = False
    j = len(polygon) - 1
    for i in range(len(polygon)):
        xi, yi = polygon[i]
        xj, yj = polygon[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            result = not result
        j = i
    return result


def main():
    localities = json.load(open(sys.argv[1]))
    contact = sys.argv[2] if len(sys.argv) > 2 else "koledarium"
    krakow = fetch("https://nominatim.openstreetmap.org/search?city=Krak%C3%B3w&country=Polska"
                   "&format=json&polygon_geojson=1&limit=1", contact)[0]["geojson"]["coordinates"][0]
    cities = json.load(open(OUTPUT)) if os.path.exists(OUTPUT) else {}
    for loc in localities:
        if loc["id"] in cities:
            continue
        x, y = loc["center"]
        if inside(x, y, krakow):
            cities[loc["id"]] = "Kraków"
            continue
        address = fetch("https://nominatim.openstreetmap.org/reverse?" + urllib.parse.urlencode(
            {"lat": y, "lon": x, "format": "json", "zoom": 14, "accept-language": "pl"}), contact).get("address", {})
        cities[loc["id"]] = address.get("city") or address.get("town") or address.get("village") or loc["name"]
        time.sleep(1.1)  # Nominatim usage policy: at most 1 request per second
    json.dump(dict(sorted(cities.items())), open(OUTPUT, "w"), ensure_ascii=False, indent=1)
    print(f"{len(cities)} localities, outside Krakow: {sum(v != 'Kraków' for v in cities.values())}")


if __name__ == "__main__":
    main()
