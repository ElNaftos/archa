#!/usr/bin/env python3
"""Zkoušky odolnosti: Archa se musí otevřít i s poškozenými daty, bez internetu a s telefony, které zmizely z dosahu.
Spuštění: python3 -B test_odolnost.py  (vše v dočasné složce, skutečných dat se nedotkne)"""
import sys; sys.dont_write_bytecode=True
import contextlib,hashlib,http.client,http.server,io,json,os,shutil,socket,sqlite3,tempfile,threading,time,unittest
from pathlib import Path
from unittest import mock
import knihovna,mapy,portal
Z=Path(__file__).resolve().parent; KOREN=Z.parent.parent
for c in (Z.parent/'verejne/nastroje',KOREN/'nastroje'):
    if (c/'instalace.py').is_file(): sys.path.insert(0,str(c)); break
import instalace
sys.path.insert(0,str(Z.parent))
import archa

class Server(unittest.TestCase):
    def setUp(s): s.s=portal.spust('127.0.0.1',0); threading.Thread(target=s.s.serve_forever,daemon=True).start(); s.port=s.s.server_address[1]
    def tearDown(s): s.s.shutdown(); s.s.server_close()
    def g(s,p):
        k=http.client.HTTPConnection('127.0.0.1',s.port,timeout=20); k.request('GET',p); r=k.getresponse(); t=r.read(); k.close(); return r.status,t
    def test_vadny_index_nevypne_archu(s):
        with tempfile.TemporaryDirectory() as t, mock.patch.object(knihovna,'SLOZKA',Path(t)), mock.patch.object(knihovna,'_db',threading.local()):
            vzor=Path(t)/'x'; d=sqlite3.connect(vzor); d.execute('create table a(klic,cesta)'); d.executemany('insert into a values(?,?)',[('x'*500,'y')]*2000); d.commit(); d.close(); cely=vzor.read_bytes()
            for obsah in (b'',b'nesmysl'*2000,cely[:len(cely)//2],cely):
                for k in knihovna.KNIHY: (Path(t)/(k+'.idx')).write_bytes(obsah)
                (Path(t)/'wiki-poloha.db').write_bytes(obsah)
                kod,b=s.g('/api/stav'); s.assertEqual(kod,200); s.assertEqual(json.loads(b)['archa'],2)
                kod,b=s.g('/api/hledat?q=voda'); s.assertEqual(kod,200); s.assertTrue(all(v==[] for v in json.loads(b)['knihy'].values()))
                s.assertEqual(s.g('/api/clanky?x0=14&y0=49&x1=15&y1=50'),(200,b'[]'))
            # Po odpovědi nesmí zůstat rejstřík otevřený, jinak ho na Windows nejde vyměnit za opravený.
            for f in (*Path(t).glob('*.idx'),Path(t)/'wiki-poloha.db'):
                novy=Path(t)/'novy.tmp'; novy.write_bytes(b'novy')
                with mock.patch.object(knihovna.time,'sleep',lambda x,spi=time.sleep: spi(x/20)): knihovna.na_misto(novy,f)
                s.assertEqual(f.read_bytes(),b'novy')
    def test_rejstriky_se_zavrou(s):
        class D:
            zavreno=0
            def execute(self,*a): raise sqlite3.DatabaseError
            def close(self): D.zavreno+=1
        with mock.patch.object(knihovna.sqlite3,'connect',lambda *a,**k:D()), mock.patch.object(knihovna,'index',lambda k:Path(__file__)): knihovna.hledej('wiki','voda')
        s.assertEqual(D.zavreno,1); zavreni=threading.Event()
        puvodni=knihovna.zavri
        with mock.patch.object(knihovna,'zavri',lambda:(puvodni(),zavreni.set())): s.g('/api/stav'); s.assertTrue(zavreni.wait(5),'po konci spojení se rejstříky nezavřely')
    def test_vymena_pocka_na_otevreny_soubor(s):
        with tempfile.TemporaryDirectory() as t:
            a,b=Path(t)/'a',Path(t)/'b'; a.write_bytes(b'nova'); b.write_bytes(b'stara'); prava=os.replace; pokusy=[]
            def zamceno(x,y):
                pokusy.append(1)
                if len(pokusy)<3: raise PermissionError(13,'používá jiný program')
                prava(x,y)
            with mock.patch.object(knihovna.os,'replace',zamceno), mock.patch.object(knihovna.time,'sleep',lambda x:None): knihovna.na_misto(a,b)
            s.assertEqual((len(pokusy),b.read_bytes()),(3,b'nova'))
    def test_vadna_mapova_data_nevezmou_radio(s):
        @contextlib.contextmanager
        def vadna(z): raise sqlite3.DatabaseError('file is not a database'); yield
        with mock.patch.object(mapy,'zeme',lambda:['cz']), mock.patch.object(mapy,'db',vadna), mock.patch.object(portal.puvodni_mapy,'search',side_effect=sqlite3.DatabaseError), mock.patch.object(portal,'_vys',[]):
            kod,b=s.g('/api/radio?x=14.42&y=50.08'); s.assertEqual(kod,200); s.assertGreater(len(json.loads(b)),10)
            kod,b=s.g('/api/mista?q=Tabor'); s.assertEqual(kod,200); s.assertTrue(json.loads(b))
    def test_neocekavana_chyba_dostane_odpoved(s):
        import struct
        for e in (struct.error('x'),EOFError(),RecursionError()):
            with mock.patch.object(knihovna,'kniha',side_effect=e): s.assertEqual(s.g('/kniha/wiki/A')[0],422)
        s.assertEqual(s.g('/')[0],200)
    def test_cizi_sitova_slozka(s):
        with mock.patch.object(Path,'resolve',side_effect=AssertionError('na cestu se nesmí sáhnout')):
            for p in ('/web///evil.cz/s/x.png','/web/%5C%5Cevil.cz/s/x.png','/web/C:/x.png','/data///evil.cz/s/x.json'): s.assertEqual(s.g(p)[0],404,p)
    def test_mrtva_spojeni_se_zavrou(s):
        with mock.patch.object(portal.Obsluha,'timeout',.4):
            sp=[socket.create_connection(('127.0.0.1',s.port),timeout=5) for _ in range(40)]
            for i,x in enumerate(sp): x.sendall(b'GET / HTTP/1.1\r\nHost: 127.0.0.1\r\n' if i%2 else b'')
            s.assertEqual(s.g('/')[0],200)
            for x in sp: s.assertEqual(x.recv(9),b''); x.close()
    def test_trasa_ma_strop(s):
        # Nekonečná silnice na východ, cíl nikdy nedosažitelný
        def bunka(z,c):
            b=Nekonecna(); u=mapy.UNIT[c//10**7]; b.roh=(c%10**7//10000*u,c%10000*u); return b
        class Nekonecna(dict):
            def get(self,n,v=None): return [((n[0]+1,n[1]),1,3,('','x')),((n[0],n[1]+1),1,3,('','x'))]
            def items(self): return [(self.roh,[(self.roh,1,3,('','x'))])]
        with mock.patch.object(mapy,'bunka',bunka), mock.patch.object(mapy,'zeme',lambda:['cz']), mock.patch.object(mapy,'CAS_TRASY',.5):
            t=time.time(); r=mapy._trasa(1500000,5000000,1450000,4980000,'pesky'); s.assertLess(time.time()-t,4)
        s.assertIn('bližší cíl',r.get('chyba',''))

class Instalator(unittest.TestCase):
    """Stahování ze zkušebního serveru, který se umí chovat špatně."""
    def setUp(s):
        s.t=tempfile.TemporaryDirectory(); s.k=Path(s.t.name)/'Složka s mezerou'; s.k.mkdir(); s.data=os.urandom(300000); s.rezim='ok'; s.dotazu=0; my=s
        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self,*a): pass
            def do_GET(self):
                my.dotazu+=1; od=int((self.headers.get('Range') or 'bytes=0-')[6:].split('-')[0]); d=my.data[od:]
                if my.rezim=='nesmysl': self.wfile.write(b'<html>prihlaste se k wifi</html>'); return
                if my.rezim=='prazdno': self.send_response(206); self.send_header('Content-Length','0'); self.end_headers(); return
                if my.rezim=='trhane': d=d[:50000]
                if my.rezim=='jine': d=bytes(len(d))
                self.send_response(206); self.send_header('Content-Length',str(len(my.data)-od)); self.end_headers(); self.wfile.write(d); self.close_connection=True
        s.s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=s.s.serve_forever,daemon=True).start()
        s.f=dict(nazev='zkouška',kam='data/x.bin',url=f'http://127.0.0.1:{s.s.server_port}/x',velikost=len(s.data),sha256=hashlib.sha256(s.data).hexdigest(),sada='zaklad')
        s.p=[mock.patch.object(instalace,'KOREN',s.k),mock.patch.object(instalace,'VOLBA',s.k/'volba.txt'),mock.patch.object(instalace,'DATA',{'soubory':[s.f,{**s.f,'kam':'data/y.bin'}],'prirucky':[],'knihy':{}}),mock.patch.object(instalace.time,'sleep',lambda x:None),mock.patch.object(sys,'argv',['x','zaklad']),mock.patch.dict(os.environ)]
        for x in s.p: x.start()
        os.environ.pop('ARCHA_JEN_PRIPRAV',None)          # automat na GitHubu ji má nastavenou, člověk ne
    def tearDown(s):
        for x in s.p: x.stop()
        s.s.shutdown(); s.s.server_close(); s.t.cleanup()
    def spust(s):
        o=io.StringIO()
        with contextlib.redirect_stdout(o): r=instalace.main()
        return r,o.getvalue()
    def test_v_poradku_i_trhane(s):
        s.rezim='trhane'; r,o=s.spust(); s.assertEqual(r,0,o); s.assertEqual((s.k/'data/x.bin').read_bytes(),s.data); s.assertEqual((s.k/'data/y.bin').read_bytes(),s.data)
    def test_bez_internetu_rychle_pusti_dal(s):
        for rezim in ('nesmysl','prazdno'):
            s.rezim=rezim; s.dotazu=0; r,o=s.spust(); s.assertEqual(r,0); s.assertIn('s tím, co už má',o); s.assertLessEqual(s.dotazu,3)
        s.s.server_close(); r,o=s.spust(); s.assertEqual(r,0)
        os.environ['ARCHA_JEN_PRIPRAV']='1'; r,o=s.spust(); s.assertEqual(r,3)          # automat naopak nesmí projít bez dat
    def test_jiny_obsah_se_neprijme(s):
        s.rezim='jine'; r,o=s.spust(); s.assertFalse((s.k/'data/x.bin').exists()); s.assertIn('poškozený',o)
    def test_plny_disk(s):
        import errno
        for cislo,slovo in ((errno.ENOSPC,'plný'),(errno.EFBIG,'4 GB')):
            class O:
                def write(self,b): raise OSError(cislo,'x')
            with s.assertRaises(instalace.NeniMisto) as e: instalace.zapis(O(),b'x')
            s.assertIn(slovo,str(e.exception))
        with mock.patch.object(shutil,'disk_usage',return_value=mock.Mock(free=1000)): r,o=s.spust()
        s.assertEqual(r,2); s.assertIn('málo místa',o); s.assertEqual(s.dotazu,0)
    def test_spoustec_archu_otevre_i_po_chybe(s):
        k=next(c for c in (Z.parent/'verejne',KOREN) if (c/'spustit.sh').is_file())
        sh=(k/'spustit.sh').read_text('utf8'); bat=(k/'spustit.bat').read_bytes().decode('utf8')
        s.assertNotIn('instalace.py $VOLBA ||',sh); s.assertNotIn('chybadata',bat); s.assertEqual(bat.count('\n'),bat.count('\r\n'))

class Zpravy(unittest.TestCase):
    def test_podivne_odkazy_a_data(s):
        def it(u,d='Thu, 24 Dec 2026 14:39:34 GMT'): return f'<item><title>T {u}</title><link>{u}</link><pubDate>{d}</pubDate></item>'
        x='<rss><channel>'+''.join(map(it,('/clanek/1','123','mailto:a@b.cz','javascript:alert(1)','http://','http://[x','https://ct24.cz/ok')))+it('https://ct24.cz/2','Mon, 01 Jan 0001 00:00:00 +0200')+'</channel></rss>'
        s.assertEqual({p['url'] for p in archa._parse_feed(x.encode(),'T')}-{'https://ct24.cz/2'},{'https://ct24.cz/ok'})
if __name__=='__main__': unittest.main(verbosity=1)
