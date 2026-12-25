"""Offline mapa: dlaždice z PMTiles, body, nejbližší pomoc a orientační trasy."""
import gzip, heapq, math, os, re, sqlite3, struct, threading, time, zlib
from contextlib import closing
from functools import lru_cache
from pathlib import Path
from zim import cti, otevri

KOREN=Path(__file__).resolve().parent.parent
ATLAS=KOREN.parent/'aplikace'/'atlas'
ZEME={'cz':('czech-republic',11.9,48.4,18.95,51.2),'sk':('slovakia',16.7,47.6,22.7,49.7),'at':('austria',9.4,46.3,17.3,49.1),
      'pl':('poland',14,48.9,24.3,55.1),'de':('germany',5.7,47.1,15.2,55.2),'ochrana':('public',12,47.8,24.3,55.1)}

# ---------- PMTiles v3 ----------
def _varint(b,i):
    r=s=0
    while True:
        c=b[i]; i+=1; r|=(c&127)<<s; s+=7
        if c<128: return r,i

def tile_id(z,x,y):
    acc=((1<<2*z)-1)//3; n=1<<z; d=0; s=n>>1
    while s:
        rx=1 if x&s else 0; ry=1 if y&s else 0
        d+=s*s*((3*rx)^ry)
        if ry==0:
            if rx: x,y=n-1-x,n-1-y
            x,y=y,x
        s>>=1
    return acc+d

class PMTiles:
    def __init__(self,path):
        self.fd=otevri(path); h=cti(self.fd,127,0)
        if h[:7]!=b'PMTiles' or h[7]!=3: raise ValueError('Vadný mapový soubor')
        self.root,self.rootn,_,_,self.leaf,_,self.data,_=struct.unpack_from('<8Q',h,8)
        self.internal=h[97]; self.tilecomp=h[98]; self.minz,self.maxz=h[100],h[101]
        self.dir=lru_cache(maxsize=512)(self._dir)
    def _dir(self,off,n):
        b=cti(self.fd,n,off)
        if self.internal==2: b=gzip.decompress(b)
        n,i=_varint(b,0); ids=[];runs=[];lens=[];offs=[];last=0
        for _ in range(n): v,i=_varint(b,i); last+=v; ids.append(last)
        for _ in range(n): v,i=_varint(b,i); runs.append(v)
        for _ in range(n): v,i=_varint(b,i); lens.append(v)
        for k in range(n):
            v,i=_varint(b,i); offs.append(offs[k-1]+lens[k-1] if v==0 and k else v-1)
        return ids,runs,lens,offs
    def get(self,z,x,y):
        import bisect
        t=tile_id(z,x,y); off,n=self.root,self.rootn
        for _ in range(4):
            ids,runs,lens,offs=self.dir(off,n); k=bisect.bisect_right(ids,t)-1
            if k<0: return None
            if runs[k]==0: off,n=self.leaf+offs[k],lens[k]; continue
            return cti(self.fd,lens[k],self.data+offs[k]) if t<ids[k]+runs[k] else None

_mapy={}
def dlazdice(jmeno,z,x,y):
    p=KOREN/'mapy.nosync'/(jmeno+'.pmtiles')
    if jmeno not in ('cesko','evropa') or not p.is_file(): return None
    if jmeno not in _mapy: _mapy[jmeno]=PMTiles(p)
    m=_mapy[jmeno]
    if not(m.minz<=z<=m.maxz and 0<=x<1<<z and 0<=y<1<<z): return None
    return m.get(z,x,y)

# ---------- body ----------
def db(zeme): return closing(sqlite3.connect((ATLAS/(ZEME[zeme][0]+'.db')).as_uri()+'?mode=ro&immutable=1',uri=True))
def zeme(): return [k for k,v in ZEME.items() if (ATLAS/(v[0]+'.db')).is_file()]

# OSM vede jako nemocnici i zubaře, léčebny nebo hospice. V nouzi by tam člověka neměla mapa posílat.
NEAKUTNI=re.compile(r'psych|l[ée]čeb|\bldn\b|následné péče|doléčov|rehab|rehos|\breha|hospi[cz]|sanator|estetic|plastick|ástetisch|ästhet|oční|nukleární|nuclear|radiolog|rezonance|transfúz|transfuz|soudního|'
    r'leteck|biologické ochrany|revmatolog|onkolog|pečovatel|zdravotní středisko|praktik|obvodní léka|záchran|zachran|informace|zahn|dental|stomatolog|zubn|augen|orthop|veterin|\btier|kosmet|uzdrowisk|uzdrawia|liečeb|kúpeľ|'
    r'kurklinik|kurzentrum|geriatr|pflege|tagesklinik|dermatolog|nervenklinik|okulist',re.I)
def akutni(k,n): return k!=8 or not NEAKUTNI.search(n or '')

def body(z,k):
    if z not in ZEME or not 5<=k<=15: raise ValueError()
    if z not in zeme(): return {'type':'FeatureCollection','features':[]}      # země, kterou si uživatel nestáhl
    with db(z) as d: rows=d.execute('select x,y,n,d,i from p where k=?',(k,)).fetchall()
    return {'type':'FeatureCollection','features':[{'type':'Feature','geometry':{'type':'Point','coordinates':[x/1e5,y/1e5]},
            'properties':{'k':k,'n':n,'d':' '.join((a or '').split())}} for x,y,n,a,_ in rows if akutni(k,n)]}

def vzdal(x1,y1,x2,y2):
    f=math.cos(math.radians((y1+y2)/2e5)); return math.hypot((x1-x2)*f,y1-y2)*1.11195   # metry; souřadnice jsou 1e-5 stupně

def nejblizsi(x,y,druhy,limit=3):
    out={}
    for k in druhy:
        found=[]
        for r in (6000,25000,90000):
            rx=int(r*1.55); found=[]
            for z in zeme():
                _,a,b,c,d=ZEME[z]
                if x+rx<a*1e5 or x-rx>c*1e5 or y+r<b*1e5 or y-r>d*1e5 or (k==7)!=(z=='ochrana'): continue
                with db(z) as conn:
                    found+=[(vzdal(x,y,u,v),u,v,n,' '.join((t or '').split())) for u,v,n,t in conn.execute(
                        'select x,y,n,d from p where k=? and x between ? and ? and y between ? and ?',(k,x-rx,x+rx,y-r,y+r)) if akutni(k,n)]
            found=[f for f in found if f[0]<=r*1.11]
            if len(found)>=limit: break
        found.sort(); out[k]=[{'m':round(m),'x':u/1e5,'y':v/1e5,'n':n,'d':t,
            'smer':round(math.degrees(math.atan2((u-x)*math.cos(math.radians(y/1e5)),v-y)))%360} for m,u,v,n,t in found[:limit]]
    return out

# ---------- trasy ----------
# Rychlosti v km/h podle třídy silnice (1 dálnice … 6 pěšina). Jednosměrky a zákazy v datech nejsou.
AUTO={1:105,2:75,3:62,4:48,5:26}; PESKY={2:4.2,3:4.4,4:4.7,5:4.8,6:4.6}; KOLO={3:15,4:17,5:15,6:11}
REZIMY={'auto':(AUTO,900000),'pesky':(PESKY,90000),'kolo':(KOLO,220000)}
UNIT=[100000,25000,10000,5000]

@lru_cache(maxsize=700)
def bunka(z,c):
    """Hrany buňky: uzel -> [(uzel, metry, třída, popis)]"""
    g={}
    with db(z) as d: rows=d.execute('select v from r where c=?',(c,)).fetchall()
    for (v,) in rows:
        for line in zlib.decompress(v).decode().splitlines():
            k,ref,name,raw=line.split('|'); k=int(k)
            if not 1<=k<=6: continue
            p=list(map(int,raw.split(','))); pop=(ref,name); a=(p[0],p[1])
            for i in range(2,len(p),2):
                b=(p[i],p[i+1])
                if a!=b:
                    m=vzdal(*a,*b); g.setdefault(a,[]).append((b,m,k,pop)); g.setdefault(b,[]).append((a,m,k,pop))
                a=b
    return g

CAS_TRASY=20; _trasy=threading.BoundedSemaphore(2)
def trasa(x1,y1,x2,y2,rezim='pesky'):
    """Nejvýš dvě trasy naráz a každá s časovým stropem, jinak dálková trasa zahltí starší počítač."""
    if not _trasy.acquire(timeout=CAS_TRASY): return {'chyba':'Počítají se jiné trasy. Zkuste to za chvíli.'}
    try: return _trasa(x1,y1,x2,y2,rezim)
    finally: _trasy.release()
def _trasa(x1,y1,x2,y2,rezim):
    konec=time.monotonic()+CAS_TRASY
    rych,maxd=REZIMY[rezim]; primo=vzdal(x1,y1,x2,y2)
    if primo>maxd: return {'chyba':'Cíl je moc daleko pro tento způsob (nejvýš %d km vzdušnou čarou).'%(maxd//1000)}
    zs=[z for z in zeme() if z!='ochrana']; vmax=max(rych.values())/3.6
    def useky(n,blizko):
        """Sousedé uzlu; vedlejší ulice se u auta berou jen poblíž startu a cíle."""
        x,y=n
        for lvl,u in enumerate(UNIT):
            if lvl==0 and 1 not in rych: continue
            if lvl==3 and not blizko: continue
            c=lvl*10000000+x//u*10000+y//u
            for z in zs:
                _,a,b,cc,dd=ZEME[z]
                if a*1e5<=x<=cc*1e5 and b*1e5<=y<=dd*1e5:
                    yield from bunka(z,c).get(n,())
    def prichyt(x,y):
        best=None
        for ring in range(0,3):
            for dx in range(-ring,ring+1):
                for dy in range(-ring,ring+1):
                    if max(abs(dx),abs(dy))!=ring: continue
                    for lvl,u in ((3,5000),(2,10000),(1,25000)):
                        for z in zs:
                            _,a,b,cc,dd=ZEME[z]
                            if not(a*1e5<=x<=cc*1e5 and b*1e5<=y<=dd*1e5): continue
                            for n,e in bunka(z,lvl*10000000+(x//u+dx)*10000+y//u+dy).items():
                                if any(k in rych for _,_,k,_ in e):
                                    m=vzdal(x,y,*n)
                                    if best is None or m<best[0]: best=(m,n)
            if best and best[0]<3000: break
        return best
    s,t=prichyt(x1,y1),prichyt(x2,y2)
    if not s or not t: return {'chyba':'Poblíž startu nebo cíle není v mapě žádná cesta.'}
    start,cil=s[1],t[1]
    vaha=1.0 if primo<60000 else 1.25      # u dálkových tras mírně hladové hledání kvůli rychlosti
    h=lambda n: vzdal(*n,*cil)/vmax*vaha
    okoli=lambda n: rezim!='auto' or primo<15000 or vzdal(*n,*start)<4500 or vzdal(*n,*cil)<4500
    dist={start:0}; prev={}; hotovo=set(); q=[(h(start),start)]
    while q:
        _,n=heapq.heappop(q)
        if n in hotovo: continue
        if n==cil: break
        hotovo.add(n)
        if not len(hotovo)&1023 and time.monotonic()>konec: return {'chyba':'Výpočet trasy trvá moc dlouho. Zkuste bližší cíl.'}
        if len(hotovo)>1500000: return {'chyba':'Trasa je příliš složitá. Zkuste bližší cíl.'}
        dn=dist[n]
        for b,m,k,pop in useky(n,okoli(n)):
            if k not in rych or b in hotovo: continue
            c=dn+m/(rych[k]/3.6)
            if c<dist.get(b,1e18): dist[b]=c; prev[b]=(n,m,k,pop); heapq.heappush(q,(c+h(b),b))
    if cil not in dist: return {'chyba':'Souvislá trasa v datech není. Zkuste start nebo cíl posunout na silnici.'}
    cesta=[cil]; kroky=[]; n=cil; celkem=0
    while n!=start:
        p,m,k,pop=prev[n]; celkem+=m; cesta.append(p)
        jm=pop[1] or pop[0] or {6:'stezka nebo polní cesta'}.get(k,'místní cesta')
        if pop[0] and pop[1]: jm=pop[1]+' ('+pop[0]+')'
        if kroky and kroky[-1]['ulice']==jm: kroky[-1]['m']+=m; kroky[-1]['bod']=p
        else: kroky.append({'ulice':jm,'m':m,'bod':p})
        n=p
    cesta.reverse(); kroky.reverse()
    # krátké bezejmenné spojky přilep k předchozímu úseku
    out=[]
    for k in kroky:
        if out and k['m']<60 and k['ulice'] in ('místní cesta','stezka nebo polní cesta'): out[-1]['m']+=k['m']
        elif out and out[-1]['ulice']==k['ulice']: out[-1]['m']+=k['m']
        else: out.append(k)
    return {'metry':round(celkem),'minuty':round(dist[cil]/60),'cara':[[x/1e5,y/1e5] for x,y in cesta],
            'kroky':[{'ulice':k['ulice'],'m':round(k['m']),'bod':[k['bod'][0]/1e5,k['bod'][1]/1e5]} for k in out],
            'pristup':[round(s[0]),round(t[0])]}

# ---------- ulice ----------
ULICE=KOREN/'mapy.nosync'/'ulice.idx'
def postav_ulice():
    """Rejstřík „ulice, obec“ pro Česko z mapových dat."""
    from zim import fold
    d=2500; mesta={}; videno={}
    with db('cz') as c:
        for k,x,y,n in c.execute('select k,x,y,n from p where k<=3'): mesta.setdefault((x//20000,y//20000),[]).append((k,x,y,n))
        def obec(x,y):
            best=None
            for i in range(-1,2):
                for j in range(-1,2):
                    for k,u,v,n in mesta.get((x//20000+i,y//20000+j),()):
                        m=vzdal(x,y,u,v)/{1:6,2:2.2,3:1}[k]
                        if best is None or m<best[0]: best=(m,n)
            return best[1] if best and best[0]<9000 else ''
        for cc,v in c.execute('select c,v from r where c>=20000000'):
            for line in zlib.decompress(v).decode().splitlines():
                k,ref,name,raw=line.split('|')
                if not name or k not in '23456': continue
                p=raw.split(','); i=len(p)//4*2; x,y=int(p[i]),int(p[i+1]); o=obec(x,y)
                if o: videno.setdefault((name,o),[]).append((x,y))
    tmp=ULICE.with_suffix('.tmp'); tmp.unlink(missing_ok=True); s=sqlite3.connect(tmp)
    s.execute('create table u(klic text,n text,o text,x int,y int)')
    s.executemany('insert into u values(?,?,?,?,?)',((fold(n),n,o,*sorted(v)[len(v)//2]) for (n,o),v in videno.items()))
    s.execute('create index uk on u(klic)'); s.commit(); s.close(); os.replace(tmp,ULICE); print('ulic',len(videno))
def ulice(q,limit=8):
    from zim import fold
    if not ULICE.is_file(): return []
    q=fold(q).strip(); casti=[c.strip() for c in q.split(',')]; u=casti[0].rstrip('0123456789/ ') ; o=casti[1] if len(casti)>1 else ''
    if len(u)<3: return []
    with closing(sqlite3.connect(ULICE.as_uri()+'?mode=ro',uri=True)) as d:
        rows=d.execute('select n,o,x,y,klic from u where klic>=? and klic<? limit 3000',(u,u+'\uffff')).fetchall()
        if not rows and ' ' in u:            # „Dlouhá Praha“ bez čárky
            a,_,b=u.rpartition(' '); o=b; rows=d.execute('select n,o,x,y,klic from u where klic>=? and klic<? limit 3000',(a,a+'\uffff')).fetchall(); u=a
    if o: rows=[r for r in rows if fold(r[1]).startswith(o)]
    velka={'Praha':0,'Brno':1,'Ostrava':2,'Plzeň':3,'Olomouc':4,'Liberec':5}
    rows.sort(key=lambda r:(r[4]!=u,velka.get(r[1],9),len(r[4]))); return [r[:4] for r in rows[:limit]]
if __name__=='__main__': postav_ulice()
