#!/usr/bin/env python3
"""Downloads the parts of the Overture Maps release that cover Karachi (needs pyarrow and requests).

    python3 scripts/data/fetch-overture.py OUTPUT_DIR
    python3 scripts/data/build-places.py OUTPUT_DIR

Reads only the row groups that touch the city, so it takes seconds rather than gigabytes."""
import io, pickle, re, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import pyarrow.parquet as pq
import requests
release = "2026-12-16.0"
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
B='https://overturemaps-us-west-2.s3.amazonaws.com/';S=requests.Session()
class F(io.RawIOBase):
    def __init__(s,k,n): s.k=k;s.n=n;s.p=0
    def readable(s):return True
    def seekable(s):return True
    def tell(s):return s.p
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.n+o; return s.p
    def read(s,c=-1):
        if c<0:c=s.n-s.p
        if c==0:return b''
        for t in range(4):
            r=S.get(B+s.k,headers={'Range':f'bytes={s.p}-{s.p+c-1}'},timeout=60)
            if r.status_code==206:break
        s.p+=len(r.content);return r.content
def ls(p):
    t=S.get(B+'?list-type=2&prefix='+p).text
    return [(k,int(n)) for k,n in re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>',t,re.S)]
W=(66.80,24.74,67.50,25.22)
def job(a,cols):
    f=pq.ParquetFile(F(*a),pre_buffer=False);m=f.metadata;keep=[]
    n=[m.schema.column(i).path for i in range(m.num_columns)];ix={c:n.index('bbox.'+c) for c in('xmin','xmax','ymin','ymax')}
    for g in range(m.num_row_groups):
        st={c:m.row_group(g).column(i).statistics for c,i in ix.items()}
        if st['xmin'].min<=W[2] and st['xmax'].max>=W[0] and st['ymin'].min<=W[3] and st['ymax'].max>=W[1]:keep.append(g)
    if not keep:return None
    print(a[0][-60:],len(keep),flush=True)
    t=f.read_row_groups(keep,columns=cols)
    return [r for r in t.to_pylist() if W[0]<=r['bbox']['xmin']<=W[2] and W[1]<=r['bbox']['ymin']<=W[3]]
for name,pre,cols in [('places','theme=places/type=place/',['id','names','basic_category','confidence','addresses','bbox','sources']),('div','theme=divisions/type=division/',['id','names','subtype','class','bbox','sources']),('infra','theme=base/type=infrastructure/',['id','names','class','subtype','bbox','sources']),('landuse','theme=base/type=land_use/',['id','names','class','subtype','bbox','sources'])]:
    fs=ls(f'release/{release}/'+pre)
    with ThreadPoolExecutor(12) as x: rs=[r for r in x.map(lambda a:job(a,cols),fs) if r]
    rows=[r for q in rs for r in q];pickle.dump(rows,open(out/f'{name}.pkl','wb'));print(name,len(fs),len(rows),flush=True)
