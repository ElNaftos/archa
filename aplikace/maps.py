"""Offline geographic queries. Coordinates in the database are 1e-5 degrees."""
import sqlite3, zlib, unicodedata, math
from contextlib import closing
from pathlib import Path
from functools import lru_cache

ROOT=Path(__file__).resolve().parent/'atlas'
AREAS={'czech-republic':('CZ',11.9,48.4,18.95,51.2),'slovakia':('SK',16.7,47.6,22.7,49.7),
       'austria':('AT',9.4,46.3,17.3,49.1),'poland':('PL',14,48.9,24.3,55.1),
       'germany':('DE',5.7,47.1,15.2,55.2),'public':('EU',12,47.8,24.3,55.1)}

def db(name):
    return closing(sqlite3.connect((ROOT/(name+'.db')).as_uri()+'?mode=ro&immutable=1',uri=True))

def available():
    return [k for k in AREAS if (ROOT/(k+'.db')).is_file()]

def fold(s):
    return ''.join(c for c in unicodedata.normalize('NFKD',s.lower().replace('ł','l').replace('ß','ss')) if not unicodedata.combining(c))

@lru_cache(maxsize=5)
def towns(country):
    with db(country) as d:
        return [(fold(n),k,x,y,n,AREAS[country][0]) for k,x,y,n in d.execute('select k,x,y,n from p where k<5')]

def search(q):
    query=fold(q['q'][0].strip())[:70]
    query={'viden':'wien','mnichov':'munchen','varsava':'warszawa','berlin':'berlin','drazdany':'dresden','vratislav':'wroclaw','linec':'linz','krakov':'krakow','braniborsko':'brandenburg','rezen':'regensburg'}.get(query,query)
    if len(query)<2:return []
    values=[v for c in available() if c!='public' for v in towns(c) if v[0].startswith(query)]
    values.sort(key=lambda i:(i[0]!=query,i[1],len(i[0])))
    return [i[1:] for i in values[:30]]

def getmap(q):
    lon,lat,z=[int(q[k][0]) for k in ('x','y','z')]
    if not (400000<lon<2600000 and 4500000<lat<5700000 and 6<=z<=18):raise ValueError()
    dx,dy=[min(max(1,int(q[k][0])),int(36000000*2050/(256*2**z))) for k in ('w','h')]
    a,b,c,d=lon-dx,lat-dy,lon+dx,lat+dy
    layers={int(v) for v in q.get('layers',[''])[0].split(',') if v}
    if not layers.issubset(range(5,16)):raise ValueError()
    places=[]; points=[]; segments=[];truncated=False
    for name in available():
        code,left,bottom,right,top=AREAS[name]
        if a>right*1e5 or b>top*1e5 or c<left*1e5 or d<bottom*1e5:continue
        with db(name) as conn:
            if name!='public':
                overview=ROOT/(name+'.lines')
                if z<=8 and overview.is_file():
                    segments.append(overview.read_text())
                for level,unit in enumerate([100000,25000,10000,5000]):
                    if z<[9,10,12,14][level]:break
                    for x in range(a//unit,c//unit+1):
                        start=level*10000000+x*10000
                        for row in conn.execute('select v from r where c between ? and ?',(start+b//unit,start+d//unit)):
                            segments.append(zlib.decompress(row[0]).decode())
            for k in [*range(1,2+(z>=9)+(z>=11)+(z>=13)),*sorted(layers)]:
                if name=='public' and k!=7:continue
                if k==7 and name!='public':continue
                rows=conn.execute('select k,x,y,n,d,i from p where k=? and x between ? and ? and y between ? and ? limit 401',(k,a,c,b,d)).fetchall()
                if k<5:places.extend([r[:4] for r in rows])
                else:
                    if len(rows)>400:truncated=True
                    points.extend(rows[:400])
    dist=lambda r: ((r[1]-lon)*.65)**2+(r[2]-lat)**2
    points.sort(key=dist)
    places.sort(key=lambda r:(r[0],dist(r)))
    return dict(roads=''.join(segments),towns=places[:300],points=points[:350],limit=truncated or len(points)>350)
