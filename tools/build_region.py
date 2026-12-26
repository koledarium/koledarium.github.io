#!/usr/bin/env python3
"""Build the region data: addresses (OSM) of the Archdiocese of Krakow, of the
dioceses of Tarnow and Bielsko-Zywiec and of the other parishes of the Malopolskie
(Kielce, Sosnowiec, Rzeszow) and Podkarpackie (Przemysl, Rzeszow, Sandomierz,
Zamosc-Lubaczow) voivodeships outside data/krakow.json, split into one file per locality.

Output:
- data/places.json: {cities: [[name, file]], streets: [[name, locality, city index,
  address count]]} - the street name index loaded at startup,
- data/places/<file>.json: {streets: [{parish ids: [numbers]}]} - house numbers of
  the index rows of that locality, in the index order, loaded on demand.

Addresses already in data/krakow.json are skipped. A locality name used in more
than one gmina gets the gmina in brackets, e.g. "Wola (gm. Zabierzów)".

Parish of an address:
- Archdiocese of Krakow: the OSM parish boundaries (religious_administration),
- other dioceses: the OSM parish boundary if there is one, otherwise the rules of
  data/territory.json: [parish ids, gmina TERYT, locality, street or null, house
  number ranges]. A street rule wins over a locality rule; a street rule with
  ranges only covers the listed numbers. Several ids ("a,b") mean the parish is
  not known for sure. OSM boundaries of parishes missing from data/parishes.json
  (e.g. rectorates, parishes outside the covered area) are ignored.

Input: Geofabrik extracts, e.g. https://download.geofabrik.de/europe/poland/malopolskie-latest.osm.pbf
(malopolskie, slaskie, podkarpackie)
Needs: pip install osmium shapely
Usage: python3 tools/build_region.py <a.osm.pbf> [<b.osm.pbf> ...] [--osm-date DATE]
"""
import json
import os
import re
import shutil
import sys
import unicodedata
from collections import Counter, defaultdict

import osmium
import shapely
import shapely.wkb

DIOCESE = "Archidiecezja krakowska"
TERRITORY_DIOCESES = {"Diecezja tarnowska", "Diecezja bielsko-żywiecka", "Archidiecezja przemyska",
                      "Diecezja rzeszowska", "Diecezja sandomierska", "Diecezja zamojsko-lubaczowska",
                      "Diecezja kielecka", "Diecezja sosnowiecka"}
ROOT = os.path.join(os.path.dirname(__file__), "..", "data")
PLACE_TYPES = {"city", "town", "village", "hamlet"}


def normalize(text):
    text = text.lower().replace("ł", "l")
    text = "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", re.sub(r"[.\-–\"„”]", " ", text)).strip()


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", normalize(text)).strip("-")


def number_key(nr):
    m = re.match(r"(\d+)(.*)", nr)
    return (int(m.group(1)), m.group(2).lower(), nr) if m else (10**9, nr.lower(), nr)


class Reader(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.wkb = osmium.geom.WKBFactory()
        self.parishes, self.deaneries, self.gminas = [], [], []
        self.other_parishes = []
        self.addresses, self.places = [], []

    def geometry(self, area):
        try:
            return shapely.wkb.loads(self.wkb.create_multipolygon(area), hex=True)
        except Exception:
            return None

    def area(self, a):
        t = a.tags
        if (t.get("boundary") == "religious_administration" and t.get("diocese") in TERRITORY_DIOCESES
                and t.get("admin_level") == "10" and t.get("parish:id")):
            g = self.geometry(a)
            if g is not None:
                self.other_parishes.append((t["parish:id"], g))
        elif t.get("boundary") == "religious_administration" and t.get("diocese") == DIOCESE:
            g = self.geometry(a)
            if g is None:
                return
            if t.get("admin_level") == "10" and t.get("parish:id"):
                self.parishes.append((t["parish:id"], g))
            elif t.get("admin_level") == "8":
                self.deaneries.append(g)
        elif t.get("boundary") == "administrative" and t.get("admin_level") == "7":
            g = self.geometry(a)
            if g is not None:
                self.gminas.append((re.sub(r"^gmina ", "", t.get("name", ""), flags=re.I),
                                    t.get("teryt:terc", ""), g))

    def address(self, t, x, y):
        if "addr:housenumber" in t and ("addr:street" in t or "addr:place" in t):
            self.addresses.append((t.get("addr:street"), t.get("addr:place"), t.get("addr:city"),
                                   t["addr:housenumber"].strip(), x, y))

    def node(self, n):
        if n.tags.get("place") in PLACE_TYPES and "name" in n.tags:
            self.places.append((n.tags["name"], n.location.lon, n.location.lat))
        self.address(n.tags, n.location.lon, n.location.lat)

    def way(self, w):
        if "addr:housenumber" not in w.tags:
            return
        try:
            xs = [n.location.lon for n in w.nodes]
            ys = [n.location.lat for n in w.nodes]
        except osmium.InvalidLocationError:
            return
        self.address(w.tags, sum(xs) / len(xs), sum(ys) / len(ys))


def krakow_keys():
    krakow = json.load(open(os.path.join(ROOT, "krakow.json")))
    keys = set()
    for name, _locality, by_parish, city in krakow["streets"]:
        for numbers in by_parish.values():
            keys.update((normalize(name), nr.lower(), normalize(krakow["cities"][city])) for nr in numbers)
    return keys


def label_cities(groups, max_km=4, postal_km=20):
    """Name of each (locality, gmina) group. Groups of one name lying close to each other
    are one locality split by a gmina border; distinct localities get the gmina of their
    largest group in brackets. A few addresses up to postal_km from a large locality of
    their name are treated as part of it (postal address)."""
    by_name = defaultdict(list)
    for (city, gmina), (sx, sy, n) in groups.items():
        by_name[city].append((gmina, sx / n, sy / n, n))
    labels = {}
    for city, parts in by_name.items():
        parts.sort(key=lambda p: -p[3])
        clusters = []  # [main gmina, x, y, members]
        for gmina, x, y, n in parts:
            near = next((c for c in clusters
                         if ((c[1] - x) * 71.5) ** 2 + ((c[2] - y) * 111.2) ** 2 <= max_km ** 2), None)
            if (not near and n < 10 and parts[0][3] >= 100
                    and ((clusters[0][1] - x) * 71.5) ** 2 + ((clusters[0][2] - y) * 111.2) ** 2 <= postal_km ** 2):
                near = clusters[0]
            if near:
                near[3].append(gmina)
            else:
                clusters.append([gmina, x, y, [gmina]])
        for main_gmina, _x, _y, members in clusters:
            name = f"{city} (gm. {main_gmina})" if len(clusters) > 1 and main_gmina else city
            for gmina in members:
                labels[(city, gmina)] = name
    return labels


def parse_ranges(specs):
    """House number ranges of a territory rule, e.g. ["1-31", "33"] -> [(1, 31), (33, 33)].
    None when a range cannot be read (then the rule covers the whole street)."""
    out = []
    for spec in specs:
        m = re.fullmatch(r"\s*(\d+)\s*[a-zA-Z]?\s*(?:[-–]\s*(\d+)\s*[a-zA-Z]?)?\s*", spec)
        if not m:
            return None
        out.append((int(m.group(1)), int(m.group(2) or m.group(1))))
    return out


class Territory:
    """Parish rules of the dioceses without OSM parish boundaries (data/territory.json)."""

    def __init__(self, path):
        data = json.load(open(path)) if os.path.exists(path) else {"osm_parish_ids": {}, "rules": []}
        self.osm_ids = data["osm_parish_ids"]
        self.localities = defaultdict(set)  # (teryt, locality) -> parish ids
        self.streets = defaultdict(list)  # (teryt, locality, street) -> [(ranges or None, ids)]
        for ids, teryt, locality, street, ranges in data["rules"]:
            key = (teryt, normalize(locality))
            if street is None:
                self.localities[key].update(ids.split(","))
            else:
                self.streets[key + (normalize(street),)].append((parse_ranges(ranges) if ranges else None, ids))

    def parishes(self, teryt, locality, street, nr):
        key = (teryt, normalize(locality or ""))
        rules = self.streets.get(key + (normalize(street or ""),))
        if rules:
            num = number_key(nr)[0]
            hits = set()
            for ranges, ids in rules:
                if ranges is None or any(lo <= num <= hi for lo, hi in ranges):
                    hits.update(ids.split(","))
            if hits:
                return hits
        return self.localities.get(key, set())


def main():
    args = sys.argv[1:]
    osm_date = ""
    if "--osm-date" in args:
        i = args.index("--osm-date")
        osm_date = args[i + 1]
        del args[i:i + 2]
    r = Reader()
    for pbf in args:
        r.apply_file(pbf, locations=True)
    # Neighbouring extracts overlap at the borders.
    r.addresses = list(dict.fromkeys((s, p, c, n, round(x, 6), round(y, 6)) for s, p, c, n, x, y in r.addresses))
    territory = Territory(os.path.join(ROOT, "territory.json"))
    known = set(json.load(open(os.path.join(ROOT, "parishes.json")))["parishes"])
    r.other_parishes = [(territory.osm_ids.get(pid, pid), g) for pid, g in r.other_parishes
                        if territory.osm_ids.get(pid, pid) in known]

    xs = [a[4] for a in r.addresses]
    ys = [a[5] for a in r.addresses]
    points = shapely.points(xs, ys)
    in_diocese = shapely.contains_xy(shapely.union_all(r.deaneries + [g for _, g in r.parishes]), xs, ys)
    parish_of = defaultdict(list)
    for i, j in zip(*shapely.STRtree([g for _, g in r.parishes]).query(points, predicate="within")):
        parish_of[int(i)].append(r.parishes[j][0])
    other_of = defaultdict(list)
    for i, j in zip(*shapely.STRtree([g for _, g in r.other_parishes]).query(points, predicate="within")):
        other_of[int(i)].append(r.other_parishes[j][0])
    gmina_of = {}
    for i, j in zip(*shapely.STRtree([g for _, _, g in r.gminas]).query(points, predicate="within")):
        gmina_of[int(i)] = r.gminas[j]
    place_tree = shapely.STRtree(shapely.points([(p[1], p[2]) for p in r.places]))

    skip = krakow_keys()
    groups = defaultdict(lambda: [0.0, 0.0, 0])  # (city, gmina) -> sum x, sum y, count
    rows = defaultdict(lambda: defaultdict(set))  # (city, gmina, name, locality) -> parishes -> numbers
    for i, (street, place, city, nr, x, y) in enumerate(r.addresses):
        gmina, teryt, _ = gmina_of.get(i, ("", "", None))
        # Krakow (city and gmina) is fully covered by data/krakow.json.
        if city == "Kraków" or gmina == "Kraków":
            continue
        if in_diocese[i]:
            parishes = set(parish_of[i])
        elif other_of[i]:
            parishes = set(other_of[i])
        else:
            parishes = territory.parishes(teryt, city or place, street or place, nr)
            if not parishes:
                continue
        if not city:
            city = place or r.places[int(place_tree.nearest(points[i]))][0]
        name = street or place
        locality = place if street and place and place != city else ""
        if (normalize(name), nr.lower(), normalize(city)) in skip:
            continue
        rows[(city, gmina, name, locality)][",".join(sorted(parishes))].add(nr)
        group = groups[(city, gmina)]
        group[0] += x
        group[1] += y
        group[2] += 1

    city_label = label_cities(groups)

    by_city = defaultdict(list)
    for (city, gmina, name, locality), by_parish in rows.items():
        by_city[city_label[(city, gmina)]].append((name, locality, by_parish))

    out_dir = os.path.join(ROOT, "places")
    shutil.rmtree(out_dir, ignore_errors=True)
    os.makedirs(out_dir)
    cities, streets, files = [], [], Counter()
    for city in sorted(by_city, key=lambda c: (normalize(c), c)):
        file = slug(city)
        files[file] += 1
        if files[file] > 1:
            file = f"{file}-{files[file]}"
        numbers = []
        for name, locality, by_parish in sorted(by_city[city], key=lambda s: (normalize(s[0]), normalize(s[1]))):
            entry = {p: sorted(nrs, key=number_key) for p, nrs in sorted(by_parish.items())}
            streets.append([name, locality, len(cities), sum(len(v) for v in entry.values())])
            numbers.append(entry)
        with open(os.path.join(out_dir, f"{file}.json"), "w") as f:
            json.dump({"streets": numbers}, f, ensure_ascii=False, separators=(",", ":"))
        cities.append([city, file])

    index = {
        "source": "OpenStreetMap (© OpenStreetMap contributors, ODbL)",
        "osm_date": osm_date,
        "description": "Addresses of the Archdiocese of Krakow, the dioceses of Tarnow and Bielsko-Zywiec and the other parishes of the Malopolskie and Podkarpackie voivodeships outside krakow.json; house numbers in places/<file>.json",
        "cities": cities,
        "streets": streets,
    }
    with open(os.path.join(ROOT, "places.json"), "w") as f:
        json.dump(index, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(cities)} localities, {len(streets)} streets, {sum(s[3] for s in streets)} addresses")


if __name__ == "__main__":
    main()
