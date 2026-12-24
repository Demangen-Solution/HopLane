#!/usr/bin/env python3
"""Writes src/routes/places.ts: Karachi areas, well-known places and stop positions.

    python3 scripts/data/build-places.py DIR_FROM_fetch-overture

Positions come from open map data, so they are where the map says the name is. A stop gets a
position only when its neighbours on the bus routes are near it; otherwise it has none."""
import json, math, pickle, re, statistics, sys
from collections import defaultdict
from pathlib import Path

root, src = Path(__file__).resolve().parents[2], Path(sys.argv[1])
places, divisions, infra, land = (pickle.load(open(src / f"{n}.pkl", "rb")) for n in ("places", "div", "infra", "landuse"))
def name_of(r):
    n = r["names"] or {}
    for v in (dict(n.get("common") or []).get("en"), n.get("primary")):
        if v and re.search("[A-Za-z]{3}", v):
            v = re.sub(r"[^\x20-\x7eÀ-ž½]+", " ", v)
            v = re.sub(r"[\s,.(|-]+$", "", re.sub(r",?\s*(karachi|pakistan|sindh)\b\.?", "", v, flags=re.I))
            return re.sub(r"\s+", " ", re.sub(r"^\W+", "", v)).strip()
    return ""
def at(r):
    b = r["bbox"]; return round((b["ymin"] + b["ymax"]) / 2, 5), round((b["xmin"] + b["xmax"]) / 2, 5)
def metres(a, b):
    return math.hypot((a[0] - b[0]) * 111_000, (a[1] - b[1]) * 100_800)
def plain(s):
    return re.sub(r"[^a-z0-9]+", " ", s.lower().replace("-e-", " ").replace("'", "")).strip()

# Areas. The big towns reach further than a neighbourhood. Two entries of one name are one area.
areas = {}
for r in sorted(divisions, key=lambda r: (r["class"] not in ("town", "city"), r["subtype"])):
    n = re.sub(r" Town$", "", name_of(r)) if r["class"] == "town" else name_of(r)
    if not n or n in ("Hub", "Karachi", "Lyari Town") or len(n) > 40 or re.search(r"\b(apartment|residency|society|heights|bungalow|villas?|plaza|tower)", n, re.I): continue
    p = at(r)
    if plain(n) in areas and metres(areas[plain(n)][1], p) < 6000: continue
    areas.setdefault(plain(n), (n, p, 1800 if r["class"] == "town" else 1000 if r["subtype"] in ("macrohood", "locality") else 600))

# Many businesses share a made-up position in the middle of the city; those positions say nothing.
shared = defaultdict(int)
for r in places: shared[tuple(round(x, 3) for x in at(r))] += 1
middle = {(24.86, 67.01), (24.861, 67.01), (24.85, 66.983), (24.867, 67.05)}
rules = [  # kind, words the name must have, map classes, business categories, least confidence
    ("Masjid", r"masjid|mosque|eid ?gah", (), ("muslim_place_of_worship",), .7),
    ("Imambargah", r"imam ?bargah|imam ?bara", (), ("muslim_place_of_worship", "religious_organization"), .6),
    ("Mazar", r"mazar|dargah|shrine|tomb", (), ("muslim_place_of_worship", "historic_site"), .7),
    ("Church", r"church|cathedral", (), ("christian_place_of_worship",), .75),
    ("Mandir", r"mandir|temple", (), ("hindu_place_of_worship",), .55),
    ("Ground", r"ground|stadium|complex|gymkhana|maidan|academy", ("pitch", "stadium", "recreation_ground", "playground"), ("stadium_arena", "sport_field", "park"), .65),
    ("Park", r"park|garden|bagh", ("park", "garden", "theme_park", "zoo", "water_park"), ("park", "amusement_park"), .7),
    ("Hospital", r"hospital|nicvd|siut", ("hospital",), ("hospital",), .85),
    ("University or college", r"university|college", ("university", "college"), ("college_university",), .88),
    ("Market", r"market|bazar|bazaar|mall|mandi", ("commercial", "retail"), ("shopping_mall", "shopping", "farmers_market"), .72),
    ("Graveyard", r"cemetery|graveyard|qabristan", ("cemetery", "grave_yard"), (), 1),
    ("Beach", r"beach|sea ?view|hawks", (), ("beach",), .7),
    ("Museum", r"museum|hall|palace|quaid", (), ("museum",), .7),
]
junk = re.compile(r"\d{4}|official|page|\.com|www|@|studio|clinic|dr\.? |shop\b|store|enterprise|traders|department|society|student|alumni|ward|conference|online|property|estate|coaching|batch|hut|rent|farm ?house|snooker|club\b", re.I)
found = []
def keep(kind, name, p, rank):
    if not 4 <= len(name) <= 48 or name.isupper() and len(name) > 14 and kind != "Bus stop": return
    # "Bilal Masjid DHA" drawn in Lyari is a wrong position, not a Lyari mosque.
    words = f" {plain(name)} "
    for key, (_, where, reach) in areas.items():
        if len(key) > 4 and f" {key} " in words and metres(where, p) > reach + 2500: return
    if any(k == kind and plain(n) == plain(name) and metres(q, p) < 900 for k, n, q, _ in found): return
    found.append((kind, name, p, rank))
for r in land:
    n = name_of(r)
    for kind, words, classes, _, _ in rules:
        if n and r["class"] in classes and re.search(words, n, re.I) and not junk.search(n): keep(kind, n, at(r), 2); break
for r in infra:
    if r["class"] == "railway_station" and name_of(r): keep("Railway station", name_of(r), at(r), 2)
for r in sorted(places, key=lambda r: -r["confidence"]):
    n, p = name_of(r), at(r)
    q = tuple(round(x, 3) for x in p)
    if not n or junk.search(n) or q in middle: continue
    for kind, words, _, cats, least in rules:
        if r["basic_category"] in cats and r["confidence"] >= least and re.search(words, n, re.I): keep(kind, n, p, 1); break

# Where the listed stops are. Every same-named thing on the map is a candidate.
text = (root / "src/routes/karachi.ts").read_text()
routes = [m.split(" > ") for m in re.findall(r'"([^"\n]* > [^"\n]*)"', text + (root / "src/routes/unofficial.ts").read_text())]
stops = sorted({s for r in routes for s in r})
generic = r"\b(chowrangi|stop|bus|mor|chowk|railway|station|flyover|pull|pul|no)\b"
def skeleton(s):
    """Spellings differ mostly in vowels: Quaidabad, Qaidabad, Qaid Abad."""
    s = re.sub(r"\b(chowrangi|chorangi|stop|bus|chowk|railway|station|karachi)\b", "", s).replace("ph", "f").replace("ck", "k")
    s = re.sub(r"[aeiouyhw ]", "", s.replace("q", "k").replace("c", "k"))
    return re.sub(r"(.)\1+", r"\1", s)
index = defaultdict(set)
def add(n, p, trust):
    k = plain(n)
    for key in {k, plain(re.sub(generic, "", k))}:
        if len(key) > 2: index[key].add((p, trust))
    if len(skeleton(k)) > 3: index["~" + skeleton(k)].add((p, trust + 1))
for r in infra:
    if r["class"] in ("bus_stop", "bus_station", "railway_station", "stop_position", "platform") and name_of(r): add(name_of(r), at(r), 0)
for n, p, _ in areas.values(): add(n, p, 1)
for r in land:
    if name_of(r): add(name_of(r), at(r), 1)
for r in places:
    p = at(r)
    if r["confidence"] > .5 and tuple(round(x, 3) for x in p) not in middle and name_of(r): add(name_of(r), p, 2)
hand = {  # read off the same map by street address
    "Saeed Manzil": (24.8626, 67.0198), "Dil Pasand": (24.8603, 67.0166), "Mobile Market Saddar": (24.8635, 67.0251)}
cands = {}
for s in stops:
    if s in hand: cands[s] = [(hand[s], 0)]; continue
    base = re.sub(r"\(.*?\)", "", s).split(" - ")[0]
    keys = [plain(s), plain(base), plain(re.sub(generic, "", plain(base))), "~" + skeleton(plain(base))]
    cands[s] = next((sorted(index[k], key=lambda c: c[1]) for k in keys if len(k) > 2 and index.get(k)), [])
# Shops write "near Numaish Chowrangi" in their address. Where most of them agree, that is where it is.
written = []
for r in places:
    p = at(r)
    if tuple(round(x, 3) for x in p) in middle: continue
    written.append((f" {plain(name_of(r))} | {plain(str((r['addresses'] or [{}])[0].get('freeform') or ''))} ", p))
def by_address(s):
    names = {plain(re.sub(r"\(.*?\)", "", s).split(" - ")[0])}
    names |= {re.sub(a, b, n) for n in names for a, b in ((r"\bmor$", "more"), (r"\bmor$", "morr"), ("chowrangi", "chorangi"), ("mor$", ""), (r"^(korangi|landhi|orangi|nazimabad|liaquatabad) ", r"\1 no "))}
    names = {n.strip() for n in names if len(n.strip()) > 4 or n in ("ftc",)}
    p = [q for t, q in written if any(f" {n} " in t for n in names)]
    if len(p) < 3: return None
    centre = min(p, key=lambda a: statistics.median(metres(a, b) for b in p))
    return centre if statistics.median(metres(centre, b) for b in p) < 700 else None
for s, c in cands.items():
    p = s not in hand and by_address(s)
    if p: c.append((p, 1 if c else 0))
near = defaultdict(set)
for r in routes:
    for a, b in zip(r, r[1:]): near[a].add(b); near[b].add(a)
    for a, b in zip(r, r[2:]): near[a].add(b); near[b].add(a)
where = {s: c[0][0] for s, c in cands.items() if c}
print(len(where), 'stops found; not found', [s for s in sorted(cands, key=lambda s: -sum(s in r for r in routes)) if not cands[s]][:60])
def misfit(s, p):
    d = sorted(metres(p, where[n]) for n in near[s] if n in where and n != s)
    return d[len(d) // 3] if d else 9e9
for _ in range(12):
    for s, c in cands.items():
        if c: where[s] = min(c, key=lambda c: misfit(s, c[0]) + 400 * c[1])[0]
for _ in range(4):
    gone = [s for s in where if s not in hand and misfit(s, where[s]) > 3500]
    for s in gone: del where[s]
    print(len(where), "stops still placed; dropped", gone[:12])

listed = {plain(s) for s in stops}
for r in infra:
    n = name_of(r)
    if r["class"] == "bus_stop" and n and plain(n) not in listed: keep("Bus stop", n, at(r), 2)
# "Dolmen Mall Hyderi" drawn far from Hyderi has a wrong position too.
far = [(plain(s), p) for s, p in where.items() if len(plain(s)) > 4 and not re.search(r"masjid|market|hospital|park|mall|ground|colony|plaza|gate", s, re.I)]
found = [f for f in found if f[0] == "Bus stop" or not any(f" {k} " in f" {plain(f[1])} " and metres(p, f[2]) > 4000 for k, p in far)]
found.sort(key=lambda f: (-f[3], f[1]))
row = lambda *v: "  " + json.dumps(v, ensure_ascii=False, separators=(",", ":"))
body = ["// Written by scripts/data/build-places.py from the Overture Maps release 2026-12-16.0.",
    "// © OpenStreetMap contributors, Overture Maps Foundation. Terms: data/routes/SOURCES.md",
    "/** name, latitude, longitude, how far the area reaches in metres */",
    "export const areaRows: [string, number, number, number][] = [", *[row(n, *p, reach) + "," for n, p, reach in areas.values()], "];",
    "/** kind, name, latitude, longitude */",
    "export const placeRows: [string, string, number, number][] = [", *[row(k, n, *p) + "," for k, n, p, _ in found], "];",
    "/** Listed stops whose position on the map is known: name, latitude, longitude */",
    "export const stopRows: [string, number, number][] = [", *[row(s, *where[s]) + "," for s in stops if s in where], "];", ""]
(root / "src/routes/places.ts").write_text("\n".join(body))
from collections import Counter
print(len(areas), "areas", len(found), "places", Counter(f[0] for f in found)); print(len(where), "of", len(stops), "stops placed")
