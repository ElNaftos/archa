#!/usr/bin/env python3
"""Zkoušky portálu. Spuštění: python3 -B test_portal.py  (samostatný server na náhodném portu)"""
import http.client,json,os,re,sys,threading,unittest
from pathlib import Path
from urllib.parse import quote,unquote
import knihovna,mapy,portal
Z=Path(__file__).resolve().parent
# Automatická zkouška má mapu mít. Kdyby se nestáhla, testy se nesmí tiše přeskočit.
PLNE=bool(os.environ.get('ARCHA_PLNE'))
def server():
    s=portal.spust('127.0.0.1',0); threading.Thread(target=s.serve_forever,daemon=True).start(); return s
class Portal(unittest.TestCase):
    @classmethod
    def setUpClass(c): c.s=server(); c.port=c.s.server_address[1]
    @classmethod
    def tearDownClass(c): c.s.shutdown(); c.s.server_close()
    def g(self,p,metoda='GET',**h):
        k=http.client.HTTPConnection('127.0.0.1',self.port,timeout=30); k.request(metoda,p,headers=h); r=k.getresponse(); t=r.read(); k.close(); return r.status,r.headers,t
    def j(self,p): s,_,t=self.g(p); self.assertEqual(s,200,p); return json.loads(t)
    def test_stranka_a_soubory(self):
        for p in('/','/web/app.js','/web/mapa.js','/web/style.css','/web/clanek.css','/web/ikony.svg','/web/vendor/maplibre-gl.mjs','/web/vendor/maplibre-gl-worker.mjs','/web/vendor/basemaps.js'):
            s,h,t=self.g(p); self.assertEqual(s,200,p); self.assertTrue(t)
    def test_bez_ciziho_obsahu(self):
        for f in('index.html','app.js','mapa.js','pomoc.js','hlas.js','hledani.js','zpravy.js','style.css','clanek.css','vzhled.js'):
            t=(Z/'web'/f).read_text()
            self.assertEqual(set(re.findall(r'https?://[\w.]+',t))-{'https://rozhlas.stream'},set(),f)
    def test_ikony_existuji(self):
        mam=set(re.findall(r'id="([\w-]+)"',(Z/'web/ikony.svg').read_text()))
        t=(Z/'web/app.js').read_text()+(Z/'web/mapa.js').read_text()+(Z/'web/index.html').read_text()+(Z/'web/pomoc.js').read_text()+(Z/'web/hlas.js').read_text()
        self.assertEqual({x for x in re.findall(r"ik\('([\w-]+)'\)|ikony\.svg#([\w-]+)\"",t) for x in x if x}-mam,set())
    def test_zvuk_po_castech(self):
        # iPhone žádá zvuk po částech; bez odpovědi 206 by mlčel.
        f=next(iter(sorted((Z/'web/zvuk').glob('*.m4a')))); d=f.read_bytes(); p='/web/zvuk/'+f.name
        s,h,t=self.g(p); self.assertEqual((s,h['Content-Type'],t),(200,'audio/mp4',d))
        s,h,t=self.g(p,Range='bytes=0-1'); self.assertEqual((s,t,h['Content-Range']),(206,d[:2],f'bytes 0-1/{len(d)}'))
        s,h,t=self.g(p,Range='bytes=-10'); self.assertEqual((s,t),(206,d[-10:]))
        self.assertEqual(self.g(p,Range=f'bytes={len(d)}-')[0],416); self.assertEqual(self.g(p,Range='nesmysl')[2],d)
    def test_vsechno_jde_precist_nahlas(self):
        # Každá věta, kterou umí obrazovka přečíst, má nahrávku. Po změně textů: hlas/texty.py a hlas/namluv.py namluv
        sys.path.insert(0,str(Z.parent/'hlas'))
        if not (Z.parent/'hlas/texty.py').is_file(): self.skipTest('ve vydané verzi se nenamlouvá')
        import texty,cteni
        chybi=[t for t in texty.sber() if re.search(r'\w',t) and not (Z/'web/zvuk'/(cteni.klic(t)+'.m4a')).is_file()]; self.assertEqual(chybi[:5],[],len(chybi))
    def test_pruvodce(self):
        import subprocess
        r=subprocess.run([sys.executable,'-X','utf8','-B',str(Z/'test_pomoc.py')],capture_output=True,text=True,encoding='utf-8'); self.assertEqual(r.returncode,0,r.stdout[-3000:])
    def test_zdroje_zprav(self):
        z=self.j('/api/zdroje'); self.assertTrue({x['druh'] for x in z}=={'urad','redakce','overeni'} and all(x['url'].startswith('https://') for x in z))
    @unittest.skipUnless((knihovna.SLOZKA/'wiki-poloha.db').is_file(),'poloha článků není sestavená')
    def test_clanky_na_mape(self):
        c=self.j('/api/clanky?x0=14.35&x1=14.5&y0=50.05&y1=50.12'); self.assertTrue(20<len(c)<=60); self.assertEqual(self.g('/kniha/wiki/'+quote(c[0]['cesta']))[0],200)
        self.assertEqual(self.g('/api/clanky?x0=a&x1=1&y0=1&y1=1')[0],422)
    def test_utoky(self):
        for p in('/../portal.py','/web/../portal.py','/web/%2e%2e/portal.py','/data/../portal.py','/web/%2e%2e%2f%2e%2e%2fSTAV.md','/kniha/wiki/../../x','/soubor/../../etc/passwd','/web/','/data'): self.assertIn(self.g(p)[0],(400,404),p)
        self.assertEqual(self.g('/',Host='evil.cz')[0],403)
        self.assertEqual(self.g('/api/zpravy','POST',Origin='http://evil.cz')[0],403)
        self.assertEqual(self.g('/api/zpravy','POST')[0],403)
    def test_spatne_vstupy(self):
        for p in('/api/nejblizsi?x=999&y=1&k=8','/api/nejblizsi?x=nan&y=50&k=8','/api/trasa?x1=a&y1=50&x2=14&y2=50&rezim=auto','/api/trasa?x1=14&y1=50&x2=14&y2=50&rezim=letadlo','/api/body?zeme=xx&k=8','/dlazdice/jine/1/0/0'):
            s=self.g(p)[0]; self.assertTrue(400<=s<500,(p,s))
        self.assertEqual(self.g('/api/hledat?q=')[0],422)
        for q in('"','*','a OR','(((','🙂',"x'--",'NEAR('): self.assertEqual(self.g('/api/hledat?q='+quote(q))[0],200,q)
    def test_nestazena_zeme_je_prazdna(self):
        import mapy
        puvodni=mapy.zeme; mapy.zeme=lambda:['cz']
        try: self.assertEqual(self.j('/api/body?zeme=pl&k=8')['features'],[])
        finally: mapy.zeme=puvodni
    def test_vic_telefonu_najednou(self):
        # Fronta spojení musí pojmout nával; s výchozími pěti místy se prohlížeče zasekly na 30 s.
        self.assertGreaterEqual(portal.Server.request_queue_size,64)
    def test_cteni_bez_pread(self):
        # Windows nemá os.pread, náhradní cesta musí číst totéž.
        import os,zim
        fd=zim.otevri(Z/'web/app.js'); a=zim.cti(fd,5000,777); p=getattr(os,"pread",None)
        if p: del os.pread
        try: b=zim.cti(fd,5000,777)
        finally:
            if p: os.pread=p
            os.close(fd)
        self.assertEqual(a,b)
    def test_nemocnice_jsou_akutni(self):
        import mapy
        for n in('Nemocnice Mariánské Lázně','Úrazová nemocnice v Brně','FN u sv. Anny','Krankenhaus Grafenau',''): self.assertTrue(mapy.akutni(8,n),n)
        for n in('Psychiatrická nemocnice','LDN','Hospic v Mostě','Dr. Gerd Pöschl - Zahnheilkunde Grafenau','Nemocnice následné péče'): self.assertFalse(mapy.akutni(8,n),n)
    def test_wikipedie(self):
        if not knihovna.kniha('wiki') or not knihovna.index('wiki').is_file(): self.skipTest('Archiv Wikipedie není stažený')
        r=self.g('/kniha/wiki/'+quote('Podchlazení')); telo=next(x for x in r if isinstance(x,bytes)); self.assertNotIn(b'skin-theme-clientpref-os',telo)
        for q,cil in(('jak vyčistit vodu','Čištění vody'),('krvácení','Krvácení'),('rozdělat oheň','Rozdělávání ohně'),('otrava oxidem uhelnatým','Otrava oxidem uhelnatým')): self.assertEqual(knihovna.hledej('wiki',q,3)[0]['titul'],cil)
    def test_ifixit_cesky(self):
        if not knihovna.kniha('ifixit') or not knihovna.index('ifixit').is_file(): self.skipTest('Archiv iFixit není stažený')
        for q,cil in(('iPhone 13 displej','iPhone 13 '),('iPhone 15 baterie','iPhone 15 Battery'),('myčka nevypouští','Dishwasher'),('pračka čerpadlo','Washing Machine'),('kávovar','Coffee'),('brzdové destičky','Brake Pad'),('Samsung Galaxy S23 baterie','Samsung Galaxy S23 Battery')):
            r=knihovna.hledej('ifixit',q,3); self.assertTrue(r,q); self.assertIn(cil,r[0]['titul'],q); self.assertNotIn('Go to step',r[0]['uryvek'])
    @unittest.skipUnless(PLNE or 'cz' in mapy.zeme(),'mapa není stažená')
    def test_trasa(self):
        r=self.j('/api/trasa?x1=14.42139&y1=50.08747&x2=14.41948&y2=50.07599&rezim=pesky')
        self.assertTrue(900<r['metry']<2500); self.assertGreater(len(r['cara']),5); self.assertTrue(r['kroky'])
        r=self.j('/api/trasa?x1=14.42139&y1=50.08747&x2=16.608&y2=49.195&rezim=auto'); self.assertTrue(190e3<r['metry']<240e3)
    def test_nejblizsi_serazene(self):
        for v in self.j('/api/nejblizsi?x=15.8&y=49.4&k=8,9,6,13').values(): self.assertEqual([b['m'] for b in v],sorted(b['m'] for b in v))
    def test_radio(self):
        for x,y,m in((14.42,50.09,'94,6'),(16.6,49.2,None),(18.26,49.83,None),(14.47,48.97,None)):
            r=self.j(f'/api/radio?x={x}&y={y}'); a=[v for v in r if v['stanice']=='Radiožurnál']; self.assertTrue(a)
            self.assertLess(a[0]['km'],80)
            if m: self.assertEqual(a[0]['f'],m)
    def test_mista(self):
        self.assertEqual(self.j('/api/mista?q='+quote('Tábor'))[0]['n'],'Tábor')
        if 'cz' in mapy.zeme(): self.assertTrue(self.j('/api/mista?q='+quote('Karlovo náměstí Praha')))
    @unittest.skipUnless(PLNE or (mapy.KOREN/'mapy.nosync/cesko.pmtiles').is_file(),'mapa není stažená')
    def test_dlazdice(self):
        for p in('/dlazdice/evropa/6/34/21','/dlazdice/cesko/14/8849/5550'):
            s,h,t=self.g(p); self.assertEqual(s,200,p); self.assertEqual(h.get('Content-Encoding'),'gzip')
        self.assertEqual(self.g('/dlazdice/cesko/14/0/0')[0],204)
class BezMap(unittest.TestCase):
    """Kdo ještě nemá stažené mapy, musí aspoň naladit rádio a zvolit svoje město."""
    def setUp(self):
        self.zeme=mapy.zeme; mapy.zeme=lambda:[]; portal._vys.clear()
    def tearDown(self): mapy.zeme=self.zeme; portal._vys.clear()
    def test_radio_a_mesto(self):
        r=portal.radio({'x':['16.6'],'y':['49.2']}); a=[v for v in r if v['stanice']=='Radiožurnál']; self.assertLess(a[0]['km'],80)
        self.assertEqual(portal.mista({'q':['tabor']})[0]['n'],'Tábor')
class Obsah(unittest.TestCase):
    @classmethod
    def setUpClass(c):
        c.p=json.loads((Z/'data/plany.json').read_text()); c.o=json.loads((Z/'data/opravy.json').read_text()); c.z=json.loads((Z/'data/zarizeni.json').read_text())
    def test_plany(self):
        self.assertEqual(len({p['id'] for p in self.p}),len(self.p))
        for p in self.p:
            with self.subTest(p['id']):
                self.assertIn(p['skupina'],('valka','blackout','preziti','zdravi','spojeni')); self.assertTrue(p['zdroje'] and p['faze'] and p['kdy'])
                for z in p['zdroje']: self.assertTrue(z['url'].startswith('https://'),z)
                for f in p['faze']: self.assertTrue(f['cas'] and f['kroky'])
    def test_opravy(self):
        for o in self.o:
            with self.subTest(o['id']):
                self.assertTrue(o['autor'] and o['url'].startswith('https://www.ifixit.com/') and 'BY-NC-SA' in o['licence'])
                for k in o['kroky']:
                    self.assertTrue(k['nadpis'])
                    for s in k['obrazky']: self.assertGreater((Z/'data/opravy'/s).stat().st_size,1500,s)
    def test_odkazy_do_knih(self):
        w=knihovna.kniha('wiki'); f=knihovna.kniha('ifixit')
        if not w or not f: self.skipTest('Archiv Wikipedie nebo iFixit ještě není stažený')
        js=(Z/'web/app.js').read_text(); t=[x for b in re.findall(r"',\[((?:'[^']+',?)+)\]\]",js) for x in re.findall(r"'([^']+)'",b)]
        self.assertGreater(len(t),25)
        chybi=[x for x in t+[x for p in self.p for x in p['wiki']] if not w.get(x.replace(' ','_'))]
        self.assertEqual(chybi,[]); self.assertEqual([c for s in self.z for _,c in s['polozky'] if not f.get(c)],[])
class Cisla(unittest.TestCase):
    """Změněné tísňové číslo může stát život. Povolená čísla jsou vyjmenovaná, nic jiného neprojde."""
    def test_tisnova_cisla(self):
        SLUZBY={'112':'tísň','155':'záchran','150':'hasič','158':'polic','1239':'plyn'}
        app=(Z/'web/app.js').read_text('utf8'); C=dict(re.findall(r"\['([+\d ]+)','([^']+)'\]",app.split('const CISLA=',1)[1].split('\n',1)[0]))
        for c,s in SLUZBY.items(): self.assertIn(s,C[c].lower())
        self.assertEqual(set(C),{*SLUZBY,'156','+420 1210'})
        volat=set(); texty=[]
        def projdi(x,k=''):
            if isinstance(x,dict): [projdi(v,q) for q,v in x.items()]
            elif isinstance(x,list): [projdi(v,k) for v in x]
            elif isinstance(x,str) and k not in('nazev','url','datum','zdroj','id','kam'): (volat.add(x) if k=='volat' else texty.append(x))
        for f in [*(Z/'data/pomoc').glob('*.json'),Z/'data/plany.json',portal.APP/'guides.json']: projdi(json.loads(f.read_text('utf8')))
        POVOLENA=POVOLENA_CISLA; self.assertEqual({v.replace(' ','') for v in volat}-POVOLENA,set())
        # Každé číslo hned za „volejte, linka, záchranka …“ musí být ze seznamu.
        nalez=set()
        for t in texty: nalez|={m.replace(' ','').replace('\xa0','') for m in re.findall(r'(?:[Vv]ol\w*|[Ll]ink\w*|[Zz]áchran\w*|[Hh]asič\w*|[Pp]olici\w*|[Tt]ísňov\w*|[Vv]ytoč\w*|čísl\w*)[^\d.!?]{0,25}(\d{3,4}(?:[ \xa0]\d{3}){0,3})(?![ \xa0]?\d)(?!\s*(?:m\b|km|Kč|let|MHz|litr))',t)}
        self.assertEqual(nalez-POVOLENA,set())
        spatne=[t for t in texty for s,c in(('záchrank|záchrann','155'),('hasič','150'),('polici','158')) for m in re.findall(r'(?:'+s+r')\w*\s*\(?(\d{3})\b',t.lower()) if m!=c]
        self.assertEqual(spatne,[])
        self.assertGreater(sum('155' in t for t in texty),40)
    def test_data_nejsou_prazdna(self):
        self.assertEqual([p.name for p in (Z/'web/zvuk').glob('*.m4a') if p.stat().st_size<700],[])
        self.assertEqual([o['id'] for o in json.loads((Z/'data/opravy.json').read_text('utf8')) if len(o['kroky'])<2],[])
        self.assertGreater((Z/'web/style.css').stat().st_size,20000)
        d=json.loads(next(p for p in(Z.parent/'verejne/nastroje/data.json',Z.parent.parent/'nastroje/data.json') if p.is_file()).read_text('utf8'))
        for s in d['soubory']: self.assertRegex(s['sha256'],r'^[0-9a-f]{64}$'); self.assertTrue(s['url'].startswith('https://')); self.assertGreater(s['velikost'],1000)
# Linky pomoci: toxikologie, oběti trestných činů, psychická pomoc, děti, senioři, pečující. Ověřeno na webech linek 25. 12. 2026.
POVOLENA_CISLA={'112','155','150','158','156','1239','1210','224919293','224915402','116006','116123','116111','800157157','800022833'}
if __name__=='__main__': unittest.main()
