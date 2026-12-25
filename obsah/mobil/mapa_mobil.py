#!/usr/bin/env python3
"""Zmenší offline mapu pro telefon: vynechá pole a louky a rozdělí ji na malé balíčky (celé Česko přehledně, podrobně po okolí).
Balíček: počet dlaždic (uint32), pak [číslo dlaždice, začátek, délka] po 3×uint32 a za tím dlaždice v gzip."""
import collections, gzip, hashlib, json, math, multiprocessing as mp, struct, sys
from pathlib import Path
O=Path(__file__).resolve().parent.parent; sys.dont_write_bytecode=True; sys.path.insert(0,str(O/'portal'))
import mapy
CIL=O/'mobil.nosync'/'mapa'
BOX=(12.05,48.5,18.9,51.1)
PRYC={'farmland','farm','farmyard','meadow','grass','grassland','orchard','vineyard','allotments','greenhouse_horticulture','plant_nursery','garden','heath','scrub','village_green','golf_course','pitch','playground','recreation_ground'}
def var(b,i):
    r=s=0
    while True:
        c=b[i]; i+=1; r|=(c&127)<<s; s+=7
        if c<128: return r,i
def nevar(n):
    o=bytearray()
    while n>127: o.append(n&127|128); n>>=7
    o.append(n); return bytes(o)
def pole(b):
    """Postupně vrací (číslo pole, celé pole i se značkou, jen obsah)."""
    i=0
    while i<len(b):
        z=i; t,i=var(b,i); w=t&7
        if w==2: l,j=var(b,i); i=j+l; yield t>>3,b[z:i],b[j:i]
        elif w==0: _,i=var(b,i); yield t>>3,b[z:i],None
        else: i+=8 if w==1 else 4; yield t>>3,b[z:i],None
def plochy(l):
    P=list(pole(l)); klice=[o.decode() for n,_,o in P if n==3]; hod=[o for n,_,o in P if n==4]
    if 'kind' not in klice: return l
    k=klice.index('kind'); zle=set()
    for i,h in enumerate(hod):
        for n,_,o in pole(h):
            if n==1 and o.decode() in PRYC: zle.add(i)
    out=[]
    for n,cele,o in P:
        if n==2:
            tagy=next((x for m,_,x in pole(o) if m==2),b''); j=0; t=[]
            while j<len(tagy): v,j=var(tagy,j); t.append(v)
            if any(a==k and b in zle for a,b in zip(t[::2],t[1::2])): continue
        out.append(cele)
    return b''.join(out)
def zmensi(t,z):
    out=[]
    for n,cele,l in pole(gzip.decompress(t)):
        jm=next(o for m,_,o in pole(l) if m==1).decode()
        if jm=='landcover' or jm=='pois' and z<14: continue
        if jm=='landuse':
            l=plochy(l); cele=b'\x1a'+nevar(len(l))+l
        out.append(cele)
    return gzip.compress(b''.join(out),9,mtime=0)
def xy(z,l,f): n=1<<z; return int((l+180)/360*n),int((1-math.asinh(math.tan(math.radians(f)))/math.pi)/2*n)
def seznam():
    S=collections.defaultdict(list); E=(5.5,45.5,25,55.5)
    def obdelnik(z,b): (x0,y1),(x1,y0)=xy(z,b[0],b[1]),xy(z,b[2],b[3]); return ((x,y) for x in range(x0,x1+1) for y in range(y0,y1+1))
    for z in range(0,8): S['e0']+=[('evropa',z,x,y) for x,y in obdelnik(z,E)]
    for z in range(8,11):
        for x,y in obdelnik(z,BOX): S[f'e-{x>>z-8}-{y>>z-8}'].append(('evropa',z,x,y))
    for z in (11,12):
        for x,y in obdelnik(z,BOX): S[f'p-{x>>z-9}-{y>>z-9}'].append(('cesko',z,x,y))
    for z in (13,14):
        for x,y in obdelnik(z,BOX): S[f'd-{x>>z-11}-{y>>z-11}'].append(('cesko',z,x,y))
    return S
def balik(a):
    k,T=a; D=[]; stat=collections.Counter()
    for j,z,x,y in T:
        t=mapy.dlazdice(j,z,x,y)
        if t: t=zmensi(t,z); D.append((mapy.tile_id(z,x,y),t)); stat[z]+=len(t)
    if not D: return k,None,0,stat
    D.sort(); o=4+12*len(D); hl=[]
    for i,t in D: hl.append(struct.pack('<3I',i,o,len(t))); o+=len(t)
    b=struct.pack('<I',len(D))+b''.join(hl)+b''.join(t for _,t in D); h=hashlib.sha256(b).hexdigest()[:10]
    (CIL/f'{k}.{h}.bin').write_bytes(b); return k,h,len(b),stat
if __name__=='__main__':
    CIL.mkdir(parents=True,exist_ok=True); S=seznam(); jen=sys.argv[1:]; M={}; C=collections.Counter()
    U=[(k,v) for k,v in S.items() if not jen or k in jen or any(k.startswith(j) for j in jen if j.endswith('-') )]; U.sort(key=lambda a:-len(a[1]))
    with mp.Pool(4) as p:
        for i,(k,h,n,s) in enumerate(p.imap_unordered(balik,U)):
            C+=s
            if h: M[k]=[h,n]
            if i%200==0: print(i,len(U),flush=True)
    if not jen: (CIL.parent/'mapa.json').write_text(json.dumps(M,separators=(',',':')))
    print({z:round(v/1e6,1) for z,v in sorted(C.items())},'MB celkem',round(sum(v[1] for v in M.values())/1e6),'balíčků',len(M),'největší',sorted(((v[1]//1000,k) for k,v in M.items()),reverse=True)[:5])
