"""Offline knihovna: seznam archivů ZIM, stavba vyhledávacího indexu a hledání.
Stavba indexu: python3 -B knihovna.py          (postaví chybějící)
               python3 -B knihovna.py wiki     (znovu postaví jednu knihu)"""
import html, os, re, sqlite3, sys, threading, time
from contextlib import closing
from pathlib import Path
import zim
from zim import fold

SLOZKA=Path(__file__).resolve().parent.parent/'knihovna.nosync'
KNIHY={
 'wiki':dict(soubor='wikipedia_cs_all_*.zim',nazev='Wikipedie',popis='Celá česká Wikipedie',licence='CC BY-SA 4.0',web='https://cs.wikipedia.org/wiki/'),
 'zdravi':dict(soubor='wikiskripta_cs_*.zim',nazev='WikiSkripta',popis='Lékařské učebnice od českých a slovenských lékařských fakult',licence='CC BY 4.0',web='https://www.wikiskripta.eu/w/'),
 'knihy':dict(soubor='wikibooks_cs_*.zim',nazev='Wikiknihy',popis='Volné učebnice a příručky',licence='CC BY-SA 4.0',web='https://cs.wikibooks.org/wiki/'),
 'ifixit':dict(soubor='ifixit_en_*.zim',nazev='iFixit',popis='Fotonávody na opravy, anglicky',licence='CC BY-NC-SA 3.0',web='https://www.ifixit.com/'),
}
_otevrene={}; _zamek=threading.Lock()
def soubor(k):
    # Přednost má verze s obrázky (maxi), potom bez obrázků (nopic), při shodě novější.
    f=sorted(SLOZKA.glob(KNIHY[k]['soubor']),key=lambda f:('_maxi_' in f.name,'_nopic_' in f.name,f.name)); return f[-1] if f else None
def kniha(k):
    if k not in KNIHY: return None
    with _zamek:
        if k not in _otevrene:
            f=soubor(k)
            if not f: return None
            _otevrene[k]=zim.Zim(f)
        return _otevrene[k]
def index(k): return SLOZKA/(k+'.idx')

# ---------- čeština <-> angličtina pro iFixit ----------
SLOVNIK=[l.split('=') for l in '''battery=baterie
rear glass=zadní sklo
back glass=zadní sklo
back cover=zadní kryt
rear cover=zadní kryt
charging port=nabíjecí konektor
lightning connector=konektor Lightning
usb-c port=konektor USB-C
usb port=konektor USB
charge port=nabíjecí konektor
front camera=přední fotoaparát
rear camera=zadní fotoaparát
rear-facing camera=zadní fotoaparát
camera=fotoaparát
loudspeaker=reproduktor
earpiece speaker=sluchátko
speaker=reproduktor
microphone=mikrofon
display assembly=displej s rámem
display=displej
screen=displej
lcd=displej LCD
logic board=základní deska
motherboard=základní deska
power button=zapínací tlačítko
home button=tlačítko Plocha
volume buttons=tlačítka hlasitosti
sim card=karta SIM
taptic engine=vibrační motor
vibration motor=vibrační motor
adhesive strips=lepicí pásky
adhesive=lepidlo
keyboard=klávesnice
trackpad=trackpad
touchpad=touchpad
hard drive=pevný disk
ssd=SSD disk
ram=paměť RAM
heat sink=chladič
heatsink=chladič
fan=ventilátor
hinge=pant
power supply=napájecí zdroj
drain pump=vypouštěcí čerpadlo
water pump=vodní čerpadlo
pump=čerpadlo
door seal=těsnění dvířek
door gasket=těsnění dvířek
door latch=západka dvířek
door lock=zámek dvířek
heating element=topné těleso
thermostat=termostat
drive belt=hnací řemen
belt=řemen
filter=filtr
brushes=uhlíky
motor=motor
inlet valve=napouštěcí ventil
compressor=kompresor
brake pads=brzdové destičky
air filter=vzduchový filtr
cabin air filter=kabinový filtr
oil change=výměna oleje
spark plugs=zapalovací svíčky
headlight=světlomet
bulb=žárovka
tire=pneumatika
inner tube=duše
chain=řetěz
washing machine=pračka
dishwasher=myčka
refrigerator=lednice
fridge=lednice
freezer=mrazák
dryer=sušička
vacuum cleaner=vysavač
vacuum=vysavač
coffee maker=kávovar
coffee machine=kávovar
microwave=mikrovlnka
oven=trouba
stove=sporák
kettle=konvice
toaster=toustovač
faucet=kohoutek
toilet=záchod
zipper=zip
button=knoflík
soldering=pájení
multimeter=multimetr
water damage=poškození vodou
liquid damage=poškození vodou
teardown=rozebrání
disassembly=rozebrání
troubleshooting=hledání závady
cleaning=čištění
repair=oprava
replacement=výměna
installation=montáž
removal=demontáž
radio=rádio
generator=elektrocentrála
flashlight=svítilna
watch=hodinky
laptop=notebook
phone=telefon
tablet=tablet
headphones=sluchátka
bicycle=kolo
car=auto
power tool=nářadí
drill=vrtačka
chainsaw=motorová pila
heater=topení'''.splitlines()]
SYNONYMA={'nabijeni':'charging','konektor':'port connector','obrazovka':'screen display','nabijecka':'charger','lednicka':'refrigerator','mobil':'phone','kolobezka':'scooter','kotel':'boiler','wc':'toilet','baterka':'battery','akumulator':'battery','sklo':'glass','kryt':'cover','tlacitko':'button','pracka':'washing','mycka':'dishwasher','susicka':'dryer','ventil':'valve','cerpadlo':'pump','tesneni':'seal gasket','voda':'water liquid','navod':'guide','vymena':'replacement','nevypousti':'drain pump','neodcerpava':'drain pump','nenabiji':'charging battery port','nezapne':'power','nezapina':'power','netopi':'heating element','nehreje':'heating element','nechladi':'compressor thermostat','netoci':'motor belt','tece':'leaking seal gasket','hluci':'bearing fan','praskly':'cracked screen','rozbity':'broken screen','loziska':'bearing bearings','lozisko':'bearing bearings','cerpadla':'pump'}
_en=[(re.compile(r'\b'+re.escape(a)+r'\b',re.I),b) for a,b in sorted(SLOVNIK,key=lambda r:-len(r[0]))]
def cesky(t):
    """„iPhone 15 Battery Replacement“ -> „iPhone 15: výměna – baterie“ (jen když je díl známý)."""
    m=re.match(r'^(.*?)\s+(Replacement|Repair|Teardown|Troubleshooting|Removal|Installation|Cleaning|Disassembly)$',t)
    if not m: return ''
    telo,co=m[1],{'Replacement':'výměna','Repair':'oprava','Teardown':'rozebrání','Troubleshooting':'hledání závady','Removal':'demontáž','Installation':'montáž','Cleaning':'čištění','Disassembly':'rozebrání'}[m[2]]
    for r,cs in _en:
        n=re.search(r'^(.*?)\s*'+r.pattern+r'$',telo,re.I)
        if n and n[1]: return f'{n[1]}: {co} – {cs}'
    return f'{telo}: {co}' if co=='rozebrání' else ''
_cs={}
for a,b in SLOVNIK:
    for w in fold(b).split():
        if len(w)>2: _cs.setdefault(w,set()).update(fold(a).split())
for a,b in SYNONYMA.items(): _cs.setdefault(a,set()).update(b.split())
_fraze={}      # české slovo -> anglické fráze, které musí v názvu být celé
for a,b in SLOVNIK:
    for w in fold(b).split():
        if len(w)>2: _fraze.setdefault(w,[]).append(set(fold(a).split()))
for a,b in SYNONYMA.items(): _fraze.setdefault(a,[]).extend({x} for x in b.split())

# ---------- stavba indexu ----------
_ven=re.compile(r'<(script|style|table|sup|figure|nav|math|svg)\b.*?</\1>',re.S|re.I); _tag=re.compile(r'<[^>]+>'); _mez=re.compile(r'\s+')
def text(h): return _mez.sub(' ',html.unescape(_tag.sub('',h))).strip()
def vytah(k,raw):
    h=raw.decode('utf8','replace')
    if k=='ifixit':
        b=re.search(r'<body.*',h,re.S); h=_ven.sub(' ',b[0] if b else h)
        m=re.search(r'data-guide-introduction\s+class="[^"]*"\s*>(.{10,6000}?)</div>',h,re.S) or re.search(r'(?:itemprop="description"|class="[^"]*(?:guide-intro|introduction|wiki-?content|banner-blurb)[^"]*")[^>]*>(.{20,4000}?)</div>',h,re.S)
        t=text(m[1]) if m else ''
        return t[:190],t[:900]+' '+' '.join(text(x) for x in re.findall(r'<h[23][^>]*>(.*?)</h[23]>',h,re.S)[:30])[:800]
    a=h.find('mw-parser-output'); a=h.find('>',a)+1 if a>=0 else max(0,h.find('<body'))
    h=_ven.sub(' ',h[a:a+60000])
    ps=[text(p) for p in re.findall(r'<p\b[^>]*>(.*?)</p>',h,re.S)[:8]]; ps=[p for p in ps if len(p)>30]
    lead=' '.join(ps)[:1100]; heads=' '.join(text(x) for x in re.findall(r'<h[23][^>]*>(.*?)</h[23]>',h,re.S)[:24])
    return lead[:190],lead+' '+heads[:500]

def _davka(a):
    k,f,ids=a; global _z
    try: z=_z
    except NameError: z=_z=zim.Zim(f)
    out=[]
    for i in ids:
        try:
            _,p,t,m,(c,b)=z.entry(i); raw=z.blob(c,b); s,l=vytah(k,raw); out.append((p,t,len(raw),s,l))
        except Exception as e: out.append(None)
    return out

CHCI_IFIXIT=('Guide/','Teardown/','Device/','Wiki/','Info/','Topic/','Tools/')
def postav(k):
    import multiprocessing as mp
    f=soubor(k)
    if not f: print(k,'archiv chybí'); return
    t0=time.time(); z=zim.Zim(f); cl=[]; presm=[]
    for i in range(z.count):
        ns,p,t,m,x=z.entry(i)
        if ns!='C' or (k=='ifixit' and not p.startswith(CHCI_IFIXIT)): continue
        if m is None: presm.append((p,t,x))
        elif m.startswith('text/html'): cl.append((x[0],i))
    cl.sort(); ids=[i for _,i in cl]; n=400
    tmp=index(k).with_suffix('.tmp'); tmp.unlink(missing_ok=True)
    d=sqlite3.connect(tmp); d.executescript("""pragma journal_mode=off;pragma synchronous=off;
      create table a(id integer primary key,cesta text,titul text,cs text,delka int,uryvek text,klic text);
      create virtual table f using fts5(titul,uvod,content='',detail=column,tokenize="unicode61 remove_diacritics 2",prefix='3 4 5');""")
    r=0; chyb=0; poloha={}
    with mp.get_context('spawn').Pool(max(2,(os.cpu_count() or 4)-3)) as pool:
        for davka in pool.imap(_davka,[(k,str(f),ids[i:i+n]) for i in range(0,len(ids),n)]):
            for v in davka:
                if v is None: chyb+=1; continue
                p,t,l,s,u=v; r+=1; cs=cesky(t) if k=='ifixit' else ''; poloha[p]=r
                d.execute('insert into a values(?,?,?,?,?,?,?)',(r,p,t,cs,l,s,fold(t))); d.execute('insert into f(rowid,titul,uvod) values(?,?,?)',(r,t+' '+cs,u))
            if r%20000<n: print(k,r,'/',len(ids),round(time.time()-t0),'s',flush=True)
    clanku=r
    for p,t,x in presm:       # přesměrování = další názvy téhož článku
        try: cil=z.resolve(x)[1]
        except Exception: continue
        if cil in poloha and fold(t)!=fold(cil.replace('_',' ')):
            r+=1; d.execute('insert into a values(?,?,?,?,?,?,?)',(r,cil,t,'→',0,'',fold(t))); d.execute('insert into f(rowid,titul,uvod) values(?,?,?)',(r,t,''))
    d.executescript("create index ak on a(klic);create table m(k,v);insert into f(f) values('optimize');")
    d.executemany('insert into m values(?,?)',[('clanku',clanku),('chyb',chyb),('soubor',f.name),('datum',z.meta('Date'))]); d.commit(); d.close()
    na_misto(tmp,index(k)); print(k,'HOTOVO článků',clanku,'názvů',r,'chyb',chyb,round(time.time()-t0),'s',index(k).stat().st_size>>20,'MB')

def na_misto(tmp,cil):
    """Nejdřív opravdu zapsat na disk, potom přejmenovat. Výpadek proudu pak nenechá poloviční soubor."""
    with open(tmp,'rb+') as f: os.fsync(f.fileno())
    for pokus in range(90):                     # Windows nepustí výměnu, dokud má běžící Archa starý soubor otevřený
        try: return os.replace(tmp,cil)
        except PermissionError:
            if pokus==89: raise
            time.sleep(1)

# ---------- články na mapě ----------
_geo=re.compile(rb'<meta name="geo\.position" content="(-?[\d.]+);(-?[\d.]+)"')
def _davka_geo(a):
    f,ids=a; global _z
    try: z=_z
    except NameError: z=_z=zim.Zim(f)
    out=[]
    for i in ids:
        try:
            _,p,t,m,(c,b)=z.entry(i); g=_geo.search(z.blob(c,b)[:6000])
            if g: out.append((p,float(g[1]),float(g[2])))
        except Exception: pass
    return out
def postav_polohu():
    """Články Wikipedie se souřadnicemi ve střední Evropě -> wiki-poloha.db (python3 -B knihovna.py poloha)"""
    import multiprocessing as mp
    f=soubor('wiki'); d0=spoj('wiki')
    if not f or d0 is None: print('Wikipedie chybí'); return
    t0=time.time(); z=zim.Zim(f); ids=[]
    for i in range(z.count):
        ns,p,t,m,x=z.entry(i)
        if ns=='C' and m and m.startswith('text/html'): ids.append((x[0],i))
    ids=[i for _,i in sorted(ids)]; n=400; cil=SLOZKA/'wiki-poloha.db'; tmp=cil.with_suffix('.tmp'); tmp.unlink(missing_ok=True)
    d=sqlite3.connect(tmp); d.executescript('create table b(id integer primary key,cesta text,titul text,uryvek text,delka int,x real,y real);create virtual table r using rtree(id,x0,x1,y0,y1);')
    info={c:(t,u,l) for c,t,u,l in d0.execute("select cesta,titul,uryvek,delka from a where cs<>'→'")}; k=0
    with mp.get_context('spawn').Pool(max(2,(os.cpu_count() or 4)-3)) as pool:
        for davka in pool.imap_unordered(_davka_geo,[(str(f),ids[i:i+n]) for i in range(0,len(ids),n)]):
            for p,y,x in davka:
                if p in info and 4<=x<=26 and 45<=y<=57:
                    t,u,l=info[p]; k+=1; d.execute('insert into b values(?,?,?,?,?,?,?)',(k,p,t,u,l,x,y)); d.execute('insert into r values(?,?,?,?,?)',(k,x,x,y,y))
    d.commit(); d.close(); na_misto(tmp,cil); print('poloha HOTOVO',k,'článků',round(time.time()-t0),'s',cil.stat().st_size>>20,'MB')
def na_mape(x0,y0,x1,y1,limit=60):
    f=SLOZKA/'wiki-poloha.db'
    if not f.is_file(): return []
    s=_db.__dict__.setdefault('s',{})
    if 'poloha' not in s: s['poloha']=sqlite3.connect(f.as_uri()+'?mode=ro&immutable=1',uri=True)
    try: rady=s['poloha'].execute('select b.cesta,b.titul,b.uryvek,b.x,b.y from r join b on b.id=r.id where r.x0>=? and r.x1<=? and r.y0>=? and r.y1<=? order by b.delka desc limit ?',(x0,x1,y0,y1,limit)).fetchall()
    except sqlite3.Error: zavri(); return []
    return [dict(zip(('cesta','titul','uryvek','x','y'),r)) for r in rady]

# ---------- hledání ----------
_db=threading.local()
def zavri():
    """Zavře rejstříky tohoto vlákna. Na Windows by otevřený soubor nešel vyměnit za opravený."""
    s=_db.__dict__.pop('s',{})
    for d in s.values(): d.close()
def spoj(k):
    s=_db.__dict__.setdefault('s',{})
    if k not in s:
        if not index(k).is_file(): return None
        s[k]=sqlite3.connect(index(k).as_uri()+'?mode=ro&immutable=1',uri=True)
    return s[k]
# Jak se lidé ptají -> jak se to jmenuje v encyklopedii (české knihy)
PTAM_SE={fold(a):[fold(x) for x in b.split()] for a,b in {'vyčistit':'čištění úprava','vycistim':'čištění úprava','jódové':'jodid jod','jodové':'jodid jod','tablety':'tableta jodid','jedovaté':'jedovatá otrava muchomůrka','zavařit':'zavařování','usušit':'sušení','uvařit':'vaření',
 'zastavit':'zástava','postavit':'stavba','vysílačky':'vysílačka radiostanice','generátor':'elektrocentrála motorgenerátor','elektrocentrála':'motorgenerátor','krvácení':'krvácení','baterka':'svítilna','solární':'fotovoltaický','iontový':'rehydratační','zlomená':'zlomenina','zlomený':'zlomenina','rozdělat':'rozdělávání','oheň':'oheň ohně'}.items()}
STOP=set('a i o u v ve z ze k ke s se na do od po za pro pri jak co je jsou si to ten ta kdyz nebo bez pred the of'.split())
NESDILNA=set('nejde nefunguje rozbity rozbita rozbite porucha oprava opravit nefungujici moje muj'.split())
def kmen(w): return w if len(w)<5 or w[-1].isdigit() else w[:-1] if len(w)<8 else w[:-2]
def hledej(k,q,limit=8):
    """Vadný index jedné knihy nesmí vypnout hledání v ostatních."""
    try: return _hledej(k,q,limit)
    except sqlite3.Error: zavri(); return []
def _hledej(k,q,limit):
    d=spoj(k)
    if d is None: return []
    q=fold(q).strip(); slova=re.findall(r'\w+',q)[:8]; hlavni=[w for w in slova if w not in STOP] or slova
    if not hlavni: return []
    if k=='ifixit': hlavni=[w for w in hlavni if w not in NESDILNA] or hlavni
    preklad={w:[x for x in sorted(_cs.get(w,()) or next((_cs[c] for c in _cs if len(w)>4 and c.startswith(kmen(w))),())) if len(x)>2] if k=='ifixit' else [] for w in hlavni}
    fraze={w:_fraze.get(w) or next((_fraze[c] for c in _fraze if len(w)>4 and c.startswith(kmen(w))),[]) for w in hlavni} if k=='ifixit' else {}
    def vyraz(w):
        v=['"'+kmen(w)+'"'+('' if k=='ifixit' and w[-1].isdigit() else '*')]      # iPhone 13 není iPhone 1
        if k=='ifixit': v+=['"'+x+'"' for x in preklad[w]]
        else: v+=['"'+x+'"*' for x in PTAM_SE.get(w,())]
        return '('+' OR '.join(v)+')'
    out={}; skore={}
    def pridej(rows,zaklad):
        for i,(c,t,cs,l,s,b) in enumerate(rows):
            v=zaklad+b
            if c not in skore or v>skore[c]:
                stary=out.get(c); skore[c]=v
                if not(stary and cs=='→'): out[c]=[c,t,cs,l,s]
    pridej([(*r,0) for r in d.execute('select cesta,titul,cs,delka,uryvek from a where klic=? limit 5',(q,))],1000)
    pridej([(*r,min(r[3],300000)/6000) for r in d.execute('select cesta,titul,cs,delka,uryvek from a where klic>=? and klic<? order by delka desc limit 12',(q,q+'\uffff'))],60)
    for spojka,zaklad in ((' AND ',0),(' OR ',-60)):
        if spojka==' OR ' and (len(out)>=limit or len(hlavni)<2): break
        rows=d.execute('select a.cesta,a.titul,a.cs,a.delka,a.uryvek,-bm25(f,9.0,1.0) from f join a on a.id=f.rowid where f match ? order by bm25(f,9.0,1.0) limit ?',(spojka.join(map(vyraz,hlavni)),400 if k=='ifixit' else 90)).fetchall()
        def bonus(r):
            if k=='ifixit':      # názvy jsou anglicky, dotaz česky: porovnává se i překlad a číslo modelu přesně
                tit=set(re.findall(r'\w+',fold(r[1]+' '+(r[2] or ''))))
                sedi=sum(w in tit or any(x<=tit for x in fraze[w]) or (not w[-1].isdigit() and any(x.startswith(kmen(w)) for x in tit)) for w in hlavni)/len(hlavni)
            else: tit=[x for x in re.findall(r'\w+',fold(r[1]))]; sedi=sum(any(x.startswith(y) and (len(y)>4 or len(x)-len(y)<3) for x in tit for y in (kmen(w),*(PTAM_SE.get(w,()) if k!='ifixit' else ()))) for w in hlavni)/len(hlavni)
            b=(r[5]*2 if k!='ifixit' else r[5]-1.5*len(re.findall(r'\w+',r[1])))+sedi*30+min(r[3],150000)/12000-(14 if r[0].startswith(('Portál:','Šablona:','Kategorie:')) else 0)
            if zaklad<0 and sedi<.3: return None      # částečná shoda jen někde v textu je šum
            if k=='ifixit': b+=6 if r[0].startswith('Guide/') and r[2] else 4 if r[0].startswith('Device/') else 0
            return b
        pridej([(*r[:5],b) for r in rows if (b:=bonus(r)) is not None],zaklad)
    vys=sorted(out.values(),key=lambda r:-skore[r[0]])[:limit]
    for r in vys:                       # u přesměrování doplň úryvek cílového článku
        if r[2]=='→':
            c=d.execute("select titul,uryvek from a where cesta=? and cs<>'→' limit 1",(r[0],)).fetchone()
            if c: r[1],r[2],r[4]=c[0],'',c[1]
    return [{'kniha':k,'cesta':r[0],'titul':r[1],'cs':r[2],'uryvek':r[4]} for r in vys]
def stav():
    out=[]
    for k,v in KNIHY.items():
        try: d=spoj(k); m=dict(d.execute('select k,v from m')) if d else {}
        except sqlite3.Error: zavri(); m={}
        out.append(dict(id=k,nazev=v['nazev'],popis=v['popis']+({True:' s obrázky',False:' bez obrázků'}['_maxi_' in soubor(k).name] if k=='wiki' and soubor(k) else ''),licence=v['licence'],web=v['web'],je=bool(soubor(k)),clanku=m.get('clanku',0),datum=m.get('datum')))
    return out

if __name__=='__main__':
    for k in sys.argv[1:] or [k for k in KNIHY if not index(k).is_file()]: postav_polohu() if k=='poloha' else postav(k)
