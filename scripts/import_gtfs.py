"""Convert a permission-cleared GTFS ZIP to HopLane's small route graph.
Only complete, priced, single pattern trip examples are exported; no schedule claims.
This importer never downloads data. Supply a licensed file and its source metadata.
"""
import argparse,csv,io,json,math,zipfile
from collections import defaultdict
from pathlib import Path

def rows(z,name):
    try: return list(csv.DictReader(io.TextIOWrapper(z.open(name),encoding='utf-8-sig',newline='')))
    except KeyError: return []

def seconds(t):
    h,m,s=map(int,t.split(':')); return h*3600+m*60+s

def convert(z,agency,source,verified_at):
    rs={r['route_id']:r for r in rows(z,'routes.txt') if not agency or r.get('agency_id')==agency}
    trips={t['trip_id']:t for t in rows(z,'trips.txt') if t['route_id'] in rs}
    all_stops={s['stop_id']:s for s in rows(z,'stops.txt')}
    by_trip=defaultdict(list)
    for t in rows(z,'stop_times.txt'):
        if t['trip_id'] in trips: by_trip[t['trip_id']].append(t)
    prices={}
    for f in rows(z,'fare_attributes.txt'):
        try:
            val=float(f['price'])
            if f['currency_type']=='PKR' and math.isfinite(val) and val>=0: prices[f['fare_id']]=round(val)
        except (KeyError,ValueError): pass
    route_prices=defaultdict(set)
    for item in rows(z,'fare_rules.txt'):
        if item.get('route_id') and not any(item.get(k) for k in ('origin_id','destination_id','contains_id')) and item.get('fare_id') in prices:
            route_prices[item['route_id']].add(prices[item['fare_id']])
    result=[];stops={};seen=set();skipped=0
    for trip_id,items in sorted(by_trip.items()):
        t=trips[trip_id];rid=t['route_id'];p=route_prices.get(rid,set())
        if len(p)!=1: skipped+=1;continue # cannot invent fares or assume fare zones
        try:
            seq=sorted(items,key=lambda v:int(v['stop_sequence']));ids=tuple(v['stop_id'] for v in seq)
            if len(ids)<2 or len(set(ids))!=len(ids) or any(i not in all_stops for i in ids): skipped+=1;continue
            # This graph has no per-stop pickup/drop-off restrictions. Reject
            # unsupported trips rather than turning forbidden stops into travel advice.
            if any(v.get(k,'') not in ('','0') for v in seq for k in ('pickup_type','drop_off_type')):
                skipped+=1;continue
            pattern=(rid,t.get('direction_id',''),ids)
            if pattern in seen:continue
            mins=[math.ceil((seconds(b['arrival_time'])-seconds(a['departure_time']))/60) for a,b in zip(seq,seq[1:])]
            if any(m<=0 or m>180 for m in mins):skipped+=1;continue
            branch_stops={}
            for i in ids:
                s=all_stops[i];lat,lon=float(s['stop_lat']),float(s['stop_lon'])
                if not (-90<=lat<=90 and -180<=lon<=180): raise ValueError('bad coordinates')
                branch_stops[i]={'id':i,'name':s['stop_name'],'lat':lat,'lon':lon}
            stops.update(branch_stops);seen.add(pattern);r=rs[rid];result.append({'id':f'{rid}:{t.get("direction_id", "") or "unknown"}:{len(result)}','name':r.get('route_short_name') or r.get('route_long_name') or rid,'direction':t.get('direction_id') or 'unknown','stopIds':list(ids),'segmentMinutes':mins,'farePkr':next(iter(p)),'waitMinutes':None})
        except (KeyError,ValueError,OverflowError):skipped+=1
    return {'source':source,'verifiedAt':verified_at,'notice':'Static GTFS patterns; wait time unavailable. Verify service dates, current fares and exact stops before travel.','stops':list(stops.values()),'routes':result,'skippedTripExamples':skipped}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('zipfile');p.add_argument('--agency');p.add_argument('--source',required=True);p.add_argument('--verified-at',required=True);p.add_argument('--out',required=True);a=p.parse_args()
    with zipfile.ZipFile(a.zipfile) as z: result=convert(z,a.agency,a.source,a.verified_at)
    Path(a.out).write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f"{len(result['routes'])} route patterns, {len(result['stops'])} stops, {result['skippedTripExamples']} skipped trip examples")
