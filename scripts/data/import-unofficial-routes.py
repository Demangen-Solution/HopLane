#!/usr/bin/env python3
"""Turns the collected karachi_routes.csv into src/routes/unofficial.ts.

    python3 scripts/data/import-unofficial-routes.py path/to/karachi_routes.csv

Only names and stop order are taken. Sources spell one stop many ways, so spellings are
joined here; without that no change of bus could be found. Places that merely sound alike
are kept apart. Only the stops in `local` are added."""
import csv, json, re, sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
official = (root / "src/routes/karachi.ts").read_text()
names = set()
for text in re.findall(r'"([^"\n]* > [^"\n]*)"', official):
    names.update(text.split(" > "))

# canonical name: other spellings found in the sources
same = {
    "2 Minute Chowrangi": "2 Minute", "Surjani Chowrangi (4K)": "4-k Chowrangi|4K Chowrangi", "Do Talwar": "2 Talwar",
    "Teen Hatti": "3 Hatti|Teen Hati", "Abdullah College": "Abdullah Govt College for Women", "Lucky Star (Saddar)": "Lucky Star|Lucky Star - Saddar",
    "Abdullah Shah Ghazi": "Abdullah Shah|Abdullah Shah Gazi Mazar", "Agra Taj": "Agra Taj Colony|Agrah Taj", "Akhtar Colony": "Akhter Colony",
    "Al-Asif Square": "Al Asif Square", "Aladdin Park": "Aladeen|Aladeen Park|Aladin Park", "Al Noor Mor": "Alnoor mor", "Ayesha Manzil": "Aisha Manzil",
    "Annu Bhai Park": "", "American Embassy": "American Embassy Karachi", "Baloch Colony Flyover": "Baloch Colony Pull|Baloch Pul",
    "Banaras": "Banaras Bus Stop", "Baradari": "Baradari Bus Stop", "Bhains Colony": "Bhens Colony|Bhains Colony (Cattle Colony)", "Bhains Colony Mor": "Bhens Colony Mor",
    "Bhitaiabad": "Bhitayabad", "Board Office": "Board Office Chowrangi", "Bolton Market": "Boulton Market", "Brookes Chowrangi": "Brooks Chorangi", "Buffer Zone": "Bufferzone",
    "Cantt Station": "Railway Cantt Station", "Chiragh Hotel": "Chirag Hotel|Chiragh Hotel - Sector 36 E Landhi Town", "Chhota Gate": "Chota Gate - Shah Faisal Colony",
    "Civic Center": "Civic Centre", "Continental Bakery": "Continental Bakers - Gulshan-e-Iqbal", "Liaquatabad Dak Khana": "Daak Khana - Liaquatabad|Dak Khana|Dakhana|Post Office (Liaquatabad)",
    "Defence Mor": "Denfence Mour", "Defence Phase 2": "DHA Phase 2", "Dow Ojha Campus": "DOW Ojha Campus|Dow University Ojha Campus", "Drigh Road": "Drigh Road Stop",
    "Eid Gah Mor": "Eid Gah Morh - Orangi", "Erum Shopping Mall": "Erum Shopping|Erum Shopping - Shadman No 2", "FTC": "FTC Building", "Fazal Mill": "Fazal Mill - Block 21 Federal B Area",
    "Fast University": "FAST University - Bhains Colony", "Fareed Colony": "Fareed Colony - Orangi Town", "Five Star Chowrangi": "Five star", "Frontier Mor": "Frontier Morr Metroville",
    "Future Colony": "Future Colony - Landhi Town", "German School": "German School - Ghaziabad", "Ghaghar Phatak": "Ghaghar Phatak - Bin Qasim Town", "Golimar": "Golimar Old",
    "Gora Qabristan": "Gora Qabaristan|Gora Qabrustan", "Gulbai": "Gulbai Chowk", "Gulistan-e-Johar": "Gulistan-e-jouhar", "Gulshan-e-Ghazi": "Gulshan Ghazi", "Gulshan-e-Hadeed": "Gulshan Hadeed|Gulshan e Hadeed",
    "Gulzar-e-Hijri": "Gulzaar-e-Hijri", "Guru Mandir": "Guru Mandar|Guromandar|Gurumandir", "Habib Bank Chowrangi": "Habib Bank", "Hassan Square": "Hasan Square", "Hawksbay": "Hawksbay Beach",
    "Hospital Chowrangi": "", "Hub River Road": "", "Hyderi": "Hydri|Haidri|Hyderi Market", "ICI Flyover": "ICI Bridge|ICI Brigde", "Ibrahim Hyderi": "Ibrahim Haidri", "I.I. Chundrigar Road": "I.I. Chundrigar",
    "Indus Hospital": "Indus Hospital - Korangi", "Islam Chowk": "Islam Chowk - Orangi Town", "Islamia College": "Islamia College – New M.A Jinnah Road", "Ittehad Town": "Itihad Town", "Jackson Market": "Jackson Market - keamari",
    "Jahangir Road": "Jehangir Road", "Jamali Pull": "Jamali Flyover", "Jama Cloth Market": "Jama Cloth", "Jamat Khana": "Khoja Jamat Khana", "Jummah Bazaar": "Jummah Bazar (Bhayani Shopping Center)",
    "Johar Mor": "Jauhar Mor", "Jungle School (Baldia)": "Jangal School", "K Area": "K Area - Sherabad Colony", "KDA Chowrangi": "KDA|Kda Stop", "KDA Flats (Surjani)": "KDA Flats- Surjani", "Kala Board": "Kala Board Malir", "Kala Pull": "Kala Pul|Kalapul",
    "Karachi University": "University|Karachi Univerity - Silver Jubilee Gate", "Karimabad": "Karimabad - Meena Bazaar", "Karsaz": "Karsaz Mor", "Keamari": "Keemari", "Khayaban-e-Ittehad": "Khayaban E Ittehad|Khayaban-e-Itihad",
    "Khalid Bin Waleed Road": "Khalid Bin Walid Rd", "Khamosh Colony": "Khamosh Colony - Nazimabad", "Khuda Ki Basti": "Khuda Ki Basti - Taiser Town", "Khyber Chowk": "Khaibar Chowk|Khyber Chowk - Ittihad Town",
    "Korangi Crossing": "Korangi Crossing Road", "Labour Square": "Labor Square - Metroville SITE", "Lal Kothi": "Lal Kothi Shahrah-e-Faisal", "Lalukhet": "Liaquatabad No.10 - Lalukhet|Liaqatabad 10", "Liaquatabad": "Liaqatabad", "Liaquatabad 4": "Liaqatabad 4",
    "Landi Kotal Chowrangi": "Landhi kotal|Landi Kotal|Landi Kotal Chowrangi Roundabout", "89 Chowrangi": "89 Landhi Rd|89|Landhi 89", "Lasbela Chowk": "Lasbela", "Lucky One Mall": "Lucky One", "M.A. Jinnah Road": "M.a Jinnah Road|MA Jinnah Road",
    "Malir 15": "Maleer 15|Malir No. 15", "Malir Halt": "Maleer Halt", "Maripur": "Mauripur", "Marora Goth": "Maroora Goth|Maroora Goth Bus Stop", "Mazar-e-Quaid": "", "Mehran Highway": "Mehran High Way", "Mehran Hotel": "Mehran Hotel - Shahrah-e-Faisal Rd",
    "Metro Store (Safari Park)": "Metro Safari Store", "Miran Naka": "Miran Nakka Lyari|Meranaka", "Moach Goth": "Mwach Goth", "Mohatta Palace": "Mohatta Palace Museum|Mohta Palace", "Mominabad": "Mominabad - Orangi Town", "Mosamiyat": "Mosmiat", "Moti Mahal": "Moti mahal bus stop",
    "Musharraf Colony": "Musharaf Colony|Musharraf Colony - Keamari", "Murghi Khana": "Murgi Khana", "NADRA Mega Centre DHA": "Nadra Mega Center DHA", "NIPA": "N.I.P.A|N.I.P.A Chowrangi|NIPA Chowrangi", "Nagan Chowrangi": "", "Natha Khan": "Natha Khan Goth", "National Stadium": "National Cricket Stadium",
    "Naya Nazimabad": "Naya nazimabad - Main Gate", "Mianwali Colony": "New Mianwali Colony - Manghopir Rd", "Nazimabad Petrol Pump": "Petrol Pump|Petrol Pump (Nazimabad)|Petrol Pump Chorangi", "Nazimabad No. 1": "Nazimabad 1", "Nazimabad No. 2": "Nazimabad 2|Nazimabad No.2", "Nazimabad No. 7": "Nazimabad 7",
    "New Town": "New Town Chowk|New Town Police Station", "Nishan-e-Haider": "Nishan Hyder - Orangi Town", "Numaish": "Numaish Chowrangi", "Nusrat Bhutto Colony": "Nusrat Bhutto colony - Mustafabad", "Old Sabzi Mandi": "Purani Sabzi Mandi", "PAF Masroor Base": "PAF Masroor Base - Mauripur",
    "Pahar Ganj": "", "Pakistan Marine Academy": "Pakistan Marine Academy Maripur", "Pakhtoonabad": "Pakhtunabad", "Patel Para": "Patel Para (Guru Mandir)", "Pehlwan Goth": "Pahalwan Goth", "Philips": "Philips Factory  - SITE Karachi", "Piyala Hotel": "Piyala Hotel - Peoples Colony", "Pone Panch Chowrangi": "Pone 5 Chowrangi",
    "Power House Chowrangi": "Power House", "Punjab Adda": "Punjab Adda - Bus Stand", "Qazafi Town": "Qaddafi Town", "Qalandria Chowk": "Qalandaria Chowk", "Qatar Hospital": "Qatar Hospital - Orangi Town", "Qayyumabad": "Qayoomabad|Qayumabad", "Rabia City": "Rabia City- Gulistan-e-Johar", "Race Course": "Race Course Road|Race Course Rd - Malir cantt",
    "Ranchore Line": "Ranchor Lane", "Regent Plaza": "Regent Palaz", "Rehmania Mor": "Rahmania Mor", "Road 2400": "Road 2400 - Aisha Complex", "Road 4200": "Road 4200 - Saleem Centre|Saleem Center", "Saddar": "Sadar", "Safari Park": "Karachi Safari Park", "Safoora": "Safoora Chowrangi|Safoora Goth|Safora Goth|Saforah Goth",
    "Sakhi Hasan": "Sakhi Hasan Chowrangi", "Sanitary Market": "Sanitary Market (Gulbahar)", "Saudabad": "Saoodabad", "Saudi Embassy": "Saudi Embassy - DHA Phase 5|Saudi Sifaratkhana", "Sea View": "Sea View - Clifton", "Seventh-day Adventist Hospital": "7th Day Hospital|Seven Day Hospital", "Shafiq Mor": "Shafique Mor",
    "Shan Chowrangi": "Shaan Chowrangi (Chamra Chowrangi)|Chamra Chorangi", "Shah Latif Town": "Shah Lateef Town", "Shahrah-e-Quaideen": "Shahrah-e-Qaideen", "Sher Shah": "Shershah|Sher Shah Chowk", "Shireen Jinnah Colony": "Shereen Jinnah Colony|Sherin Jinnah|Sherin Jinnah Colony", "SITE Police Station": "Site Thana|SITE Police Station - A",
    "Sindhi Hotel": "Sindhi Hotel - New Karachi", "Sohrab Goth": "Sohrab Goth Chorangi", "South City Hospital": "South City Hospital - Clifton", "Star Gate": "Star Gate - Shah Faisal Colony", "Taj Complex": "Taj Complex Numaish", "Tower": "", "Maripur Truck Adda": "Truck Ada - Mauripur|Truck Adda|Truck Adda Maripur", "U.P. Mor": "UP Mor", "Urdu Chowk": "Urdu Chowk - Orangi Town",
    "Urdu University": "Urdu College|Federal Urdu University - University Rd", "Vita Chowrangi": "Veta Chorangi|Vita Chowrangi - Korangi", "W-9 Stop": "W9 Stop", "Wireless Gate": "Wireless Gate Bus Stop", "Yousuf Goth": "Yousaf Goth", "Zainab Market": "", "Ziauddin Hospital (North Nazimabad)": "Ziauddin Hospital - North Nazimabad",
    "Dolmen Mall": "Dolmen Mall - Clifton", "Metropole": "", "Orangi 4": "Orangi No 4", "Orangi 10": "Orangi No 10", "Muhajir Camp": "Mohajir Camp", "Muhajir Camp 7": "Mohajir Camp No. 7", "Muhajir Camp 8": "Mohajir Camp No. 8", "Chaukhandi Mor": "Chokandi Qabristan", "Sultanabad (New Karachi)": "Sultanabad  - New Karachi",
    "Abdullah Chowk (Surjani)": "Abdullah Chowk", "Gulshan": "Gulshan Chowrangi", "Khokhrapar": "", "Landhi 3½": "Landhi 3 1/2", "Korangi 2½": "Korangi 2 ½", "Korangi 5½": "Korangi No. 5 1/2",
}
def key(name):
    k = name.lower().replace("chorangi", "chowrangi").replace("–", "-")
    k = re.sub(r"\bmor[er]\b|\bmorr\b|\bmorh\b", "mor", k)
    k = re.sub(r"\b(korangi|landhi) no\.? ?", r"\1 ", k)
    return re.sub(r"[^a-z0-9½⅓]+", "", k)
lookup = {key(n): n for n in names}
for canonical, others in same.items():
    lookup.setdefault(key(canonical), canonical)
    for other in filter(None, others.split("|")):
        lookup[key(other)] = canonical
wrong = [n for n in names if lookup[key(n)] != n]
if wrong: sys.exit(f"official stops renamed: {wrong}")

def stop_names(raw):
    out, area = [], None
    for name in (re.sub(r"\s+", " ", s).strip() for s in raw.split(" > ")):
        found = re.match(r"(Korangi|Landhi|Liaqatabad|Orangi|Baldia|Nazimabad)\b", name)
        bare = re.fullmatch(r"(?:No\.? ?)?(\d{1,2}½?|\d½)", name)
        if found:
            area = found[1]
        elif bare and name != "89":
            # "No.6" straight after "Korangi" is Korangi 6; without that it names no place.
            if not area: continue
            name = f"{area} {bare[1]}"
        elif name == "Crossing" and area == "Korangi": name = "Korangi Crossing"
        else: area = None
        name = lookup.get(key(name)) or lookup.setdefault(key(name), re.sub("Chorangi", "Chowrangi", name))
        if not out or out[-1] != name: out.append(name)
    return out

# HopLane's owner knows these stops on M.A. Jinnah Road (24 December 2026); no list has them. Coming from
# Mobile Market Saddar a bus reaches Saeed Manzil, then Dil Pasand, then Urdu Bazar and Jama Cloth.
local = ["Saeed Manzil", "Dil Pasand"]
before, after = {"Mobile Market Saddar", "Gul Plaza", "Tibet Center", "Radio Pakistan", "Plaza", "M.A. Jinnah Road"}, {"Urdu Bazar", "Jama Cloth Market"}
def with_local(stops):
    out = []
    for name in stops:
        if out and out[-1] in before and name in after: out += local
        elif out and out[-1] in after and name in before: out += local[::-1]
        out.append(name)
    return out

notes = [("adhoore", "Some stops are missing from this list."), ("tarteeb", "The stop order may be wrong."), ("mukhtalif", "Sources disagree on this route.")]
kinds = {"Local bus/minibus/coach": "bus", "Chinchi / Qingqi": "chingchi"}
rows, seen = [], set()
for r in csv.DictReader(open(sys.argv[1], encoding="utf-8-sig")):
    kind = kinds.get(r["category"])
    if not kind: continue
    stops = with_local(stop_names(r["stops_in_order"]))
    if len(stops) < 2: print("skipped, fewer than two places:", r["route_code"], file=sys.stderr); continue
    if (kind, r["route_code"]) in seen: sys.exit(f"duplicate {kind} {r['route_code']}")
    seen.add((kind, r["route_code"]))
    rows.append([kind, r["route_code"], " > ".join(stops), " ".join(t for w, t in notes if w in r["warnings"]), r["source_url"].split(" ")[0]])
body = ",\n".join("  " + json.dumps(row, ensure_ascii=False) for row in rows)
(root / "src/routes/unofficial.ts").write_text(
    "// Written by scripts/data/import-unofficial-routes.py. Riders' lists, not confirmed by any operator.\n"
    "// Credits and terms: data/routes/SOURCES.md\n"
    'export const unofficialRows: ["bus" | "chingchi", string, string, string, string][] = [\n' + body + ",\n];\n")
print(len(rows), "routes,", len({s for row in rows for s in row[2].split(" > ")}), "stop names")
