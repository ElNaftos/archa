#!/usr/bin/env python3
"""Sestaví Archu pro telefon i počítač, kterou si člověk uloží z jednoho odkazu: mobil.nosync/web a archa-web.tar.
Použití: python3 -B vydej_mobil.py [--zaklad /archa]. Mapu připraví mobil/mapa_mobil.py (jen když se změní mapová data)."""
import argparse, base64, hashlib, html, json, os, re, shutil, subprocess, sys, tarfile
from html.parser import HTMLParser
from pathlib import Path
O=Path(__file__).resolve().parent; sys.dont_write_bytecode=True; sys.path[:0]=[str(O/'portal'),str(O.parent/'aplikace'/'vendor')]
import knihovna, mapy, portal, server as puvodni
P=O/'portal'; M=O/'mobil'; N=O/'mobil.nosync'; C=N/'web'
ap=argparse.ArgumentParser(); ap.add_argument('--zaklad',default='/archa'); ap.add_argument('--adresa',default='https://elnaftos.github.io/archa/'); A=ap.parse_args(); Z=A.zaklad.rstrip('/')
CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
J=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
def pis(rel,d): p=C/rel; p.parent.mkdir(parents=True,exist_ok=True); p.write_bytes(d if isinstance(d,bytes) else d.encode())
def chrome(*a): subprocess.run([CHROME,'--headless=new','--user-data-dir='+str(N/'chrome'),'--no-first-run','--hide-scrollbars',*a],check=True,capture_output=True,timeout=90)

# ---------- články Wikipedie bez obrázků ----------
class Cisti(HTMLParser):
    NECH={'p','h2','h3','h4','ul','ol','li','b','i','strong','em','sub','sup','blockquote','dl','dt','dd','br','table','tr','td','th','tbody'}
    PRAZDNE={'img','br','hr','input','link','meta','wbr','source','area','col','embed','track'}
    PRYC=re.compile(r'infobox|navbox|reference|reflist|metadata|noprint|mw-editsection|hatnote|toc\b|thumb|gallery|ambox|sistersitebox|catlinks|mw-ref|error|noexcerpt|uvodni-upozorneni|authority|navigation|mbox|side-box|printfooter|vector-')
    def __init__(s,zna): super().__init__(convert_charrefs=True); s.o=[]; s.z=[]; s.skok=0; s.zna=zna; s.uvnitr=0
    def handle_starttag(s,t,a):
        a=dict(a); tr=(a.get('class') or '')+' '+(a.get('id') or '')
        if t in s.PRAZDNE:
            if t=='br' and s.uvnitr and not s.skok: s.o.append('<br>')
            return
        if 'mw-parser-output' in tr: s.uvnitr+=1; s.z.append((t,'u')); return
        zle=t in('style','script','figure','math','audio','video','noscript','header','nav','footer','button') or bool(s.uvnitr and s.PRYC.search(tr)) or 'display:none' in (a.get('style') or '').replace(' ','')
        if zle or s.skok: s.skok+=1; s.z.append((t,'s')); return
        if not s.uvnitr: s.z.append((t,'')); return
        if t=='a':
            c=re.sub(r'#.*','',a.get('href') or ''); from urllib.parse import unquote; c=unquote(c).lstrip('./')
            if c in s.zna: s.o.append(f'<a href="./{html.escape(c)}">'); s.z.append((t,'</a>')); return
            s.z.append((t,'')); return
        if t in s.NECH:
            sp=''.join(f' {k}="{int(a[k])}"' for k in('colspan','rowspan') if (a.get(k) or '').isdigit()); s.o.append(f'<{t}{sp}>'); s.z.append((t,f'</{t}>'))
        else: s.z.append((t,''))
    def handle_endtag(s,t):
        if t in s.PRAZDNE: return
        while s.z:
            x,k=s.z.pop()
            if k=='s': s.skok-=1
            elif k=='u': s.uvnitr-=1
            elif k: s.o.append(k)
            if x==t: break
    def handle_data(s,d):
        if s.uvnitr and not s.skok: s.o.append(html.escape(d,quote=False))
def clanky():
    T={w for p in json.loads((P/'data/plany.json').read_text('utf8')) for w in p.get('wiki',[])}
    app=(P/'web/app.js').read_text('utf8'); r=app.split('const RUBRIKY=',1)[1].split('\n',1)[0]; T|={x for g in re.findall(r"\['[^']+',\[(.*?)\]\]",r) for x in re.findall(r"'([^']+)'",g)}
    z=knihovna.kniha('wiki'); D={}; nenalezeno=[]
    for w in sorted(T):
        c=w.replace(' ','_'); x=z.get(c)
        if not x: nenalezeno.append(w); continue
        D[c]=x[1].decode('utf8')
    out={}
    for c,h in D.items():
        q=Cisti(set(D)); q.feed(h); t=re.sub(r'\[\s*(?:pozn\. )?\d+\s*\]','',''.join(q.o))
        t=re.split(r'<h2>\s*(?:Reference|Odkazy|Literatura|Související články|Externí odkazy|Poznámky|Galerie)\s*</h2>',t)[0]
        for _ in range(4): t=re.sub(r'<(\w+)[^>]*>\s*</\1>','',t)
        t=re.sub(r'\s+',' ',t).strip(); u=html.unescape(re.sub(r'<[^>]+>','',' '.join(re.findall(r'<p>(.*?)</p>',t)[:2]))).strip()
        if len(u)<40: nenalezeno.append(c+' (prázdný)'); continue
        if len(t)<200: sys.exit('NELZE VYDAT, článek je po vyčištění prázdný: '+c)
        out[c]={'t':c.replace('_',' '),'u':u[:170].rsplit(' ',1)[0]+'…','h':t}
    if nenalezeno: print('články, které nejsou:',nenalezeno)
    return out

# ---------- místa, ulice, vysílače ----------
def mista():
    cist=lambda s:' '.join((s or '').split()); obce={k:[] for k in 'kxyn'}; body={}
    with mapy.db('cz') as d:
        for k,x,y,n in d.execute('select k,x,y,n from p where k<5 order by k'):
            for a,b in zip('kxyn',(k,x,y,n)): obce[a].append(b)
        R=[r for r in d.execute('select k,x,y,n,d from p where k>=5') if mapy.akutni(r[0],r[3])]
    with mapy.db('ochrana') as d: R+=d.execute('select k,x,y,n,d from p where k=7 and x between 1190000 and 1895000 and y between 4840000 and 5120000').fetchall()
    for k,x,y,n,a in R:
        b=body.setdefault(str(k),{'x':[],'y':[],'n':[],'d':{}})
        if cist(a): b['d'][len(b['x'])]=cist(a)
        b['x'].append(x); b['y'].append(y); b['n'].append(n or '')
    return {'obce':obce,'body':body}
def ulice():
    import sqlite3
    d=sqlite3.connect(mapy.ULICE.as_uri()+'?mode=ro',uri=True); O_={}; U={k:[] for k in('n','o','x','y')}
    for n,o,x,y in d.execute('select n,o,x,y from u order by klic'): U['n'].append(n); U['o'].append(O_.setdefault(o,len(O_))); U['x'].append(x); U['y'].append(y)
    v={'Praha':0,'Brno':1,'Ostrava':2,'Plzeň':3,'Olomouc':4,'Liberec':5}
    return {'obce':list(O_),'v':[v.get(o,9) for o in O_],**U}

# ---------- balíčky zvuku a fotek ----------
def baliky():
    slozka=C/'balik'; slozka.mkdir(); B={}; S={}
    pr=set()
    for f in(P/'data/pomoc').glob('*.json'):
        def projdi(x):
            if isinstance(x,str): pr.update({x,x+'.'})
            elif isinstance(x,dict): [projdi(v) for v in x.values()]
            elif isinstance(x,list): [projdi(v) for v in x]
        projdi(json.loads(f.read_text('utf8')))
    sys.path.insert(0,str(O/'hlas')); from cteni import klic
    nej={klic(t) for t in pr}; prih={}
    # Balíček určuje otisk věty (nebo číslo opravy), ne pořadí. Nová věta tak změní jeden balíček, ne všechny za ním.
    for p in sorted((P/'web/zvuk').glob('*.m4a')): n=p.stem in nej; prih.setdefault(f"z{'a' if n else 'b'}{int(p.stem,16)%(36 if n else 28):02}",[]).append(('z/'+p.stem,p))
    for p in sorted(x for x in(P/'data/opravy').rglob('*') if x.is_file()): r=p.relative_to(P/'data/opravy'); prih.setdefault('o'+r.parts[0],[]).append(('o/'+r.as_posix(),p))
    for k,L in sorted(prih.items()):
        b=bytearray()
        for jm,p in L: d=p.read_bytes(); assert d,p; S[jm]=[k,len(b),len(d)]; b+=d
        h=hashlib.sha256(b).hexdigest()[:10]; (slozka/f'{k}.{h}.bin').write_bytes(b); B[k]=[h,len(b)]
    return B,S

# ---------- papír ----------
KRATCE='zdravi-ozivovani zdravi-ozivovani-dite zdravi-dycha zdravi-na-bok zdravi-krvaceni zdravi-duseni zdravi-duseni-kojenec zdravi-hrud zdravi-mrtvice zdravi-pad-nekdo zdravi-popalenina zdravi-podchlazeni zdravi-otrava zdravi-krece zdravi-alergie ohen-byt ohen-kour ohen-nemuzu ohen-plyn-ano ohen-co ohen-centrala odejit-sirena-kolisava odejit-vyzva odejit-co-vzit odejit-vybuchy odejit-voda-vys odejit-chemie-venku proud-ted proud-hodiny voda-kde voda-pitna zachod teplo-kroky vedro-upal pomoc-nejde soused-klepat podvod-telefon'.split()
def papir(soubor,vyber=None):
    e=html.escape; uz={}
    for f in('zdravi','ohen','odejit','proud','voda','lide'): uz.update(json.loads((P/'data/pomoc'/(f+'.json')).read_text('utf8')))
    plany=json.loads((P/'data/plany.json').read_text('utf8'))
    def karta(u): return f'<section class="k"><h3>{e(u["nadpis"])}</h3>'+(f'<p>{e(u["veta"])}</p>' if u.get('veta') else '')+(f'<p class="v">Volejte: {e(", ".join(u["volat"]))}</p>' if u.get('volat') else '')+(f'<p class="n"><b>Nedělejte:</b> {e(" ".join(u["nikdy"]))}</p>' if u.get('nikdy') else '')+'<ol>'+''.join('<li>'+e(k['t'])+(f' <i>Nejde to? {e(k["jinak"])}</i>' if k.get('jinak') else '')+'</li>' for k in u['kroky'])+'</ol></section>'
    if vyber: assert not(set(vyber)-set(uz)),set(vyber)-set(uz); uz={k:uz[k] for k in vyber}; plany=[]
    K=''.join(karta(u) for u in uz.values() if u.get('kroky'))
    L=''.join(f'<section class="p"><h3>{e(p["nazev"])}</h3><p>{e(p["popis"])}</p>'+''.join(f'<h4>{e(f["cas"])}</h4><ul>'+''.join(f'<li>{e(x)}</li>' for x in f['kroky'])+'</ul>' for f in p['faze'])+'</section>' for p in plany)
    h=f'''<!doctype html><html lang="cs"><meta charset="utf-8"><title>Archa na papír</title><style>@page{{size:A4;margin:14mm 13mm 15mm;@bottom-center{{content:"Archa na papír, strana " counter(page)". Tísňová linka 112, záchranka 155, hasiči 150, policie 158.";font:9pt Helvetica}}}}
body{{font:11pt/1.35 Helvetica,Arial,sans-serif;color:#000;margin:0}}h1{{font-size:34pt;margin:0 0 4mm}}h2{{font-size:20pt;margin:0 0 4mm;break-before:page}}h3{{font-size:14pt;margin:0 0 1.5mm}}h4{{margin:2mm 0 1mm;font-size:11.5pt}}p{{margin:0 0 1.5mm}}ol,ul{{margin:0;padding-left:6mm}}li{{margin:.8mm 0}}
.k{{break-inside:avoid;border-top:1.5pt solid #000;padding:3mm 0 4mm}}.p{{border-top:1.5pt solid #000;padding:3mm 0 5mm}}.p h3,h4{{break-after:avoid}}li{{break-inside:avoid}}.v{{font-weight:700}}.n{{border-left:3pt solid #000;padding-left:3mm}}i{{color:#333}}.c{{font-size:19pt;line-height:1.7;font-weight:700}}.r{{border:1.5pt solid #000;padding:4mm;margin:5mm 0}}.l{{border-bottom:1pt solid #000;height:10mm}}</style>
<h1>Archa na papír</h1><p>Co dělat v nouzi, když nejde proud, internet ani telefon. Uložte k baterce a rádiu.</p><div class="r c">112 tísňová linka<br>155 záchranka<br>150 hasiči<br>158 policie<br>1239 únik plynu</div>
<p><b>Důležité:</b> Zdravotní rady zatím nečetl český záchranář ani lékař. Vycházejí z veřejných zdrojů, které jsou u každého návodu v Arše. Co vám řeknou na lince 155, má vždy přednost.</p><p>Když text mluví o tlačítku, najděte tady návod se stejným názvem.</p>
<h3 style="margin-top:7mm">Naše adresa, patro a jméno na zvonku</h3><div class="l"></div><div class="l"></div><h3 style="margin-top:7mm">Důležité telefony</h3>{'<div class="l"></div>'*5}<h3 style="margin-top:7mm">Kde se sejdeme</h3><div class="l"></div>
<h2>Co se děje? Krok za krokem</h2>{K}{'<h2>Krizové plány</h2>'+L if L else ''}<p style="margin-top:8mm">Projekt Archa, {e(A.adresa)}. Texty CC BY-SA 4.0. Prosinec 2026.</p></html>'''
    (N/'papir.html').write_text(h,'utf8'); chrome('--no-pdf-header-footer','--print-to-pdf='+str(C/soubor),(N/'papir.html').as_uri())
    # Bez času vytvoření, ať dvě sestavení ze stejných textů dají stejný soubor.
    d=(C/soubor).read_bytes(); (C/soubor).write_bytes(re.sub(rb'/(CreationDate|ModDate) \(D:[^)]*\)',lambda m:b'/'+m[1]+b' (D:'+b'20260101000000'.ljust(len(m[0])-len(m[1])-6,b'0')+b')',d))

def ikony():
    s=(P/'web/znak.svg').read_text('utf8')
    for n,px,okraj in(('ikona-192.png',192,0),('ikona-512.png',512,0),('ikona-180.png',180,0),('ikona-maska.png',512,.12)):
        # Maska a iPhone si rohy zaoblí samy, proto plná plocha.
        x=re.sub(r'rx="9" ','',s) if px==180 or okraj else s
        (N/'i.html').write_text(f'<body style="margin:0;background:{"#18372e" if px==180 or okraj else "transparent"}"><div style="width:{px}px;height:{px}px;display:grid;place-items:center"><div style="width:{px*(1-2*okraj)}px;height:{px*(1-2*okraj)}px">{x.replace("<svg ","<svg style=display:block ")}</div></div>','utf8')
        chrome('--default-background-color=00000000','--force-device-scale-factor=1',f'--window-size={px},{px}','--screenshot='+str(C/'web'/n),(N/'i.html').as_uri())
    import segno; segno.make(A.adresa,error='m').save(str(C/'web/qr.png'),scale=8,border=2)

if __name__=='__main__':
    shutil.rmtree(C,ignore_errors=True); C.mkdir(parents=True)
    shutil.copytree(P/'web',C/'web',ignore=shutil.ignore_patterns('zvuk','.DS_Store','index.html'))
    shutil.copytree(P/'data',C/'data',ignore=shutil.ignore_patterns('opravy','.DS_Store','mesta.json','zarizeni.json')); pis('data/zarizeni.json','[]')
    for f in('ulozeni.js','mobil.css','start.js'): shutil.copy2(M/'web'/f,C/'web'/f)
    W=clanky(); print('článků',len(W)); pis('data/mobil/clanky.json',J(W)); pis('data/mobil/mista.json',J(mista())); pis('data/mobil/ulice.json',J(ulice()))
    pl=json.loads((P/'data/plany.json').read_text('utf8'))
    for p in pl: p['wiki']=[w for w in p.get('wiki',[]) if w.replace(' ','_') in W]
    pis('data/plany.json',J(pl))
    pis('data/mobil/vysilace.json',J(portal.vysilace())); pis('data/mobil/navody.json',J(puvodni.guides()))
    kat,soub=puvodni.catalog(puvodni.REAL); dok=[p for p in kat['polozky'] if p['id'] in('archa-cr','rodinny-plan','checklist-offline') and p['dostupne']]
    pis('data/mobil/archiv.json',J({'polozky':dok}))
    for p in dok: pis('soubor/'+p['id'],Path(soub[p['id']]).read_bytes())
    kn=[{'id':k['id'],'nazev':k['nazev'],'popis':'Vybrané články české Wikipedie, zkrácené a bez obrázků' if k['id']=='wiki' else k['popis'],'clanku':len(W) if k['id']=='wiki' else 0,'datum':k['datum']} for k in knihovna.stav()]
    pis('data/mobil/stav.json',J({'archa':2,'mobil':True,'knihy':kn,'mapy':{'cesko':True,'evropa':True},'zeme':['cz','ochrana'],'sdileni':None,'verze':json.loads((P/'data/verze.json').read_text('utf8'))}))
    B,S=baliky(); ikony(); papir('archa-cela-na-papir.pdf'); papir('archa-na-papir.pdf',KRATCE)
    pis('manifest.webmanifest',J({'name':'Archa','short_name':'Archa','description':'Co dělat v nouzi. Funguje i bez internetu.','lang':'cs','start_url':Z+'/','scope':Z+'/','id':Z+'/','display':'standalone','background_color':'#ecefeb','theme_color':'#18372e',
        'icons':[{'src':f'{Z}/web/ikona-{n}.png','sizes':f'{n}x{n}','type':'image/png'} for n in(192,512)]+[{'src':Z+'/web/ikona-maska.png','sizes':'512x512','type':'image/png','purpose':'maskable'}],
        'shortcuts':[{'name':'Tísňová čísla','url':Z+'/#cisla'},{'name':'První pomoc','url':Z+'/#pomoc/zdravi'},{'name':'Nejbližší pomoc na mapě','url':Z+'/#mapa/nejblizsi'}]}))
    csp=portal.CSP.replace("; frame-ancestors 'self'",'').replace("media-src 'self'","media-src 'self' blob:").replace("default-src 'self'","default-src 'self'; manifest-src 'self'")
    h=(P/'web/index.html').read_text('utf8')
    for a,b in(('<title>Archa</title>',f'<title>Archa</title>\n<meta http-equiv="Content-Security-Policy" content="{csp}">\n<meta name="description" content="Co dělat v nouzi, krok za krokem a česky. Uložte si Archu do telefonu nebo počítače, funguje i bez internetu.">\n<meta property="og:title" content="Archa: co dělat v nouzi"><meta property="og:description" content="Uložte si ji do telefonu. Funguje i bez internetu, zdarma."><meta property="og:image" content="{A.adresa}web/ikona-512.png">\n<meta name="theme-color" content="#18372e"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Archa">\n<link rel="manifest" href="{Z}/manifest.webmanifest"><link rel="apple-touch-icon" href="/web/ikona-180.png">'),
               ('<link rel="stylesheet" href="/web/style.css">','<link rel="stylesheet" href="/web/style.css"><link rel="stylesheet" href="/web/mobil.css">'),
               ('<script type="module" src="/web/app.js"></script>','<script type="module" src="/web/start.js"></script>\n<noscript><p style="padding:1rem">Archa potřebuje zapnutý JavaScript. V nouzi volejte 112 nebo 155.</p></noscript>')):
        assert h.count(a)==1,a; h=h.replace(a,b)
    pis('index.html',h)
    # Web neběží v kořeni domény, všechny místní adresy proto dostanou předponu.
    for f in[C/'index.html',*(C/'web').glob('*.js'),*(C/'web').glob('*.css')]:
        s=f.read_text('utf8').replace('__ZAKLAD__',Z); s=re.sub(r"""(["'`(=])/(web|api|data|dlazdice|kniha|soubor)/""",lambda m:m[1]+Z+'/'+m[2]+'/',s); f.write_text(s,'utf8')
    mapa=json.loads((N/'mapa.json').read_text()); (C/'mapa').mkdir()
    for k,(h_,n) in mapa.items(): os.link(N/'mapa'/f'{k}.{h_}.bin',C/'mapa'/f'{k}.{h_}.bin')
    # Jádro se uloží hned při prvním otevření, zbytek na pozadí.
    vse=sorted('/'+p.relative_to(C).as_posix() for p in C.rglob('*') if p.is_file() and p.relative_to(C).parts[0] in('web','data','soubor') and p.suffix not in('.txt',) and '@2x' not in p.name and p.name!='balicky.json')
    vse+=['/web/vendor/sprites/'+p.name for p in(C/'web/vendor/sprites').iterdir() if '@2x' in p.name]
    pozdeji=re.compile(r'^/(web/vendor/|soubor/|web/mapa\.js|web/qr|web/ikona-|web/pisma/geist-mono|data/licence|data/mobil/(clanky|ulice|mista|archiv)|data/opravy/)')
    ot=hashlib.sha256()
    for u in vse+['/index.html','/manifest.webmanifest','/archa-na-papir.pdf','/archa-cela-na-papir.pdf']: ot.update(u.encode()+(C/u[1:]).read_bytes())
    for x in(B,S,mapa): ot.update(J(x).encode())
    ot.update((M/'web/sw.js').read_bytes()); V=ot.hexdigest()[:12]
    jadro=['/','/manifest.webmanifest','/web/vendor/maplibre-gl.css']+[u for u in vse if not pozdeji.match(u)]; zb=['/data/mobil/balicky.json']+[u for u in vse if u not in jadro]+['/archa-na-papir.pdf']
    q=lambda L:[u.replace(' ','%20') for u in L]
    pis('data/mobil/balicky.json',J({'verze':V,'jadro':q(jadro),'zbytek':q(zb),'mapa':mapa,'balik':B,'soubory':S}))
    otisky={q([u])[0]:base64.b64encode(hashlib.sha256((C/(u[1:] or 'index.html')).read_bytes()).digest()).decode() for u in jadro+zb}
    pis('sw.js',(M/'web/sw.js').read_text('utf8').replace('__VERZE__',V).replace("'__ZAKLAD__'",J(Z)).replace('__JADRO__',J(q(jadro))).replace('__ZBYTEK__',J(q(zb))).replace('__OTISKY__',J(otisky))); pis('.nojekyll','')
    for f in C.rglob('*'):
        if f.is_file() and f.suffix in('.js','.json','.html','.css','.webmanifest') and re.search(str(Path.home()).encode()+rb'|[\w.+-]+@(?:gmail|seznam|email|icloud|outlook)\.\w+|gh[pousr]_\w{20}',f.read_bytes()): sys.exit('NELZE VYDAT, osobní údaj: '+str(f))
    sys.path.insert(0,str(M)); import over_web; over_web.over(C)
    # Balík pro GitHub: všechno kromě mapy, ta je zvlášť v archa-web.tar a mění se jen s mapovými daty.
    subprocess.run(['tar','--exclude','./mapa','-cf',str(N/'archa-web-texty.tar'),'-C',str(C),'.'],check=True,env={**os.environ,'COPYFILE_DISABLE':'1'})
    vel=lambda L:round(sum((C/(u[1:] or 'index.html')).stat().st_size for u in L)/1e6,2)
    print('verze',V,'jádro',len(jadro),vel(jadro),'MB, zbytek',len(zb),vel(zb),'MB, hlas',round(sum(v[1] for k,v in B.items() if k[0]=='z')/1e6),'fotky',round(sum(v[1] for k,v in B.items() if k[0]=='o')/1e6),'celkem MB',round(sum(f.stat().st_size for f in C.rglob('*') if f.is_file())/1e6),'souborů',sum(f.is_file() for f in C.rglob('*')),'PDF',round((C/'archa-na-papir.pdf').stat().st_size/1e6,1))
