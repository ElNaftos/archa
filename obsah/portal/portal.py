#!/usr/bin/env python3
"""ARCHA portál: místní web bez internetu. Spuštění: python3 -B portal.py [--lan] [--port 8765]"""
import sys; sys.dont_write_bytecode=True
import unicodedata, argparse, gzip, ipaddress, json, re, socket, sqlite3, subprocess, threading, webbrowser, zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
import knihovna, mapy
try: import resource
except ImportError: resource=None          # Windows

TADY=Path(__file__).resolve().parent; WEB=TADY/'web'; DATA=TADY/'data'
APP=TADY.parent.parent/'aplikace'; sys.path.append(str(APP))
import server as puvodni, maps as puvodni_mapy          # jen čtení: katalog, návody, obce, QR kód
MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
      '.json':'application/json; charset=utf-8','.woff2':'font/woff2','.pbf':'application/x-protobuf','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.pdf':'application/pdf','.m4a':'audio/mp4'}
CSP="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; media-src 'self' https://rozhlas.stream https://*.rozhlas.stream; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"
CSP_KNIHA="default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; media-src 'self'; frame-ancestors 'self'"
_zpravy=threading.Lock()

def cislo(q,k,a,b):
    v=float(q[k][0])
    if not a<=v<=b: raise ValueError(k)
    return v
def bod(q,s=''): return round(cislo(q,'x'+s,4,26)*1e5),round(cislo(q,'y'+s,45,57)*1e5)
def mista(q):
    if len(q['q'][0].strip())<2: return []
    if 'cz' in mapy.zeme():
        try: return mista_z_mapy(q)
        except sqlite3.Error: pass          # vadná mapová data nesmí vzít i volbu města a rádio
    return mista_bez_mapy(q)
def mista_bez_mapy(q):
    t=q['q'][0][:80]; h=lambda x:unicodedata.normalize('NFD',x.lower()).encode('ascii','ignore'); q1=h(t.strip())
    return [{'n':n,'o':'město','x':x,'y':y,'z':13} for n,(x,y) in mesta().items() if h(n).startswith(q1)][:6]
def mista_z_mapy(q):
    t=q['q'][0][:80]; out=[]
    for k,x,y,n,z in puvodni_mapy.search({'q':[t]})[:6]: out.append({'n':n,'o':{1:'velké město',2:'město',3:'obec',4:'část obce'}.get(k,'')+('' if z=='CZ' else ' · '+z),'x':x/1e5,'y':y/1e5,'z':{1:12,2:13,3:14}.get(k,15)})
    for n,o,x,y in mapy.ulice(t,7): out.append({'n':n,'o':'ulice · '+o,'x':x/1e5,'y':y/1e5,'z':16})
    return out

# Silné vysílače na kopcích (přibližná poloha), dosah desítky kilometrů. Ostatní se berou podle města.
KOPCE={'Cukrák':(14.355,49.934),'Krásné':(15.766,49.819),'Krašov':(13.087,49.996),'Kleť':(14.284,48.867),'Ještěd':(14.985,50.733),'Buková hora':(14.229,50.669),
 'Trutnov|Černá hora':(15.743,50.652),'Kojál':(16.806,49.371),'Javořice':(15.337,49.221),'Praděd':(17.231,50.083),'Klínovec':(12.968,50.396),'Radíkov':(17.34,49.638),
 'Hošťálkovice':(18.205,49.866),'Tlustá hora':(17.64,49.207),'Radhošť':(18.222,49.492),'Javorový':(18.63,49.64),'Dyleň':(12.503,49.967),'Svatobor':(13.49,49.232)}
ZKRATKY={'Bystřice n. Pernšt.':'Bystřice nad Pernštejnem','Rychnov n.Kněžnou':'Rychnov nad Kněžnou','Vrbno p. Pradědem':'Vrbno pod Pradědem'}
_vys=[]
def mesta():
    """Města s vysílačem. Díky nim jde naladit rádio a zvolit domov i bez stažené mapy."""
    return json.loads((TADY/'data/mesta.json').read_text('utf-8'))
def vysilace():
    if not _vys:
        m=mesta()
        if 'cz' in mapy.zeme():
            try:
                with mapy.db('cz') as d: m={n:(x/1e5,y/1e5) for k,x,y,n in d.execute('select k,x,y,n from p where k<5 order by k desc')} or m
            except sqlite3.Error: pass
        for mesto,misto,st,f in json.loads((APP/'web'/'radio.json').read_text('utf8')):
            kop=KOPCE.get(misto) or KOPCE.get(mesto+'|'+misto); b=kop or m.get(ZKRATKY.get(mesto,mesto))
            _vys.append(dict(mesto=ZKRATKY.get(mesto,mesto),misto=misto,stanice=st,f=f,b=b,silny=bool(kop)))
    return _vys
def radio(q):
    x,y=bod(q); out=[]
    for v in vysilace():
        if v['b']:
            km=mapy.vzdal(x,y,v['b'][0]*1e5,v['b'][1]*1e5)/1000; out.append((km/(2.2 if v['silny'] else 1),{**v,'km':round(km)}))
    return [v for _,v in sorted(out,key=lambda r:r[0])]

class Obsluha(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    timeout=60          # telefon, který usnul nebo odešel z dosahu, nesmí držet spojení navždy
    odeslano=False
    def log_message(self,*a): pass
    def finish(self):
        try: super().finish()
        finally: knihovna.zavri()
    def povoleno(self):
        h=(self.headers.get('Host') or '').rsplit(':',1)[0]
        return h in ('127.0.0.1','localhost') or bool(self.server.sdileni and h==urlsplit(self.server.sdileni).hostname)
    def do_GET(self):
        self.odeslano=False
        try:
            if not self.povoleno(): return self.chyba(403)
            cesta,_,dotaz=self.path.partition('?'); c=unquote(cesta); q=parse_qs(dotaz,max_num_fields=12)
            if c=='/': return self.soubor(WEB/'index.html')
            if c.startswith('/web/'): return self.uvnitr(WEB,c[5:],'max-age=3600' if '/vendor/' in c else 'no-cache')
            if c.startswith('/data/'): return self.uvnitr(DATA,c[6:])
            if c.startswith('/dlazdice/'):
                m=re.fullmatch(r'/dlazdice/(cesko|evropa)/(\d+)/(\d+)/(\d+)',c)
                if not m: return self.chyba(404)
                t=mapy.dlazdice(m[1],int(m[2]),int(m[3]),int(m[4]))
                return self.posli(b'',MIME['.pbf'],kod=204) if not t else self.posli(t,MIME['.pbf'],kod=200,hlav={'Content-Encoding':'gzip','Cache-Control':'max-age=86400'},komprimuj=False)
            if c.startswith('/kniha/'):
                _,_,k,cl=c.split('/',3); z=knihovna.kniha(k)
                r=z and z.get(cl)
                if not r: return self.chyba(404)
                mime,data,real=r
                if real!=cl and mime.startswith('text/html'):
                    from urllib.parse import quote
                    return self.posli(b'','text/plain',kod=302,hlav={'Location':'/kniha/'+k+'/'+quote(real,safe='/:+,()')})
                if k!='ifixit' and mime.startswith('text/html'):
                    # Vzhled řídí Archa, ne tmavý režim systému (jinak jsou světlé nadpisy na světlém pozadí).
                    data=data.replace(b'skin-theme-clientpref-os',b'skin-theme-clientpref-day',1)
                    # Přesměrování na oddíl je uložené jako <meta refresh>; v rámu bez skriptů ho prohlížeč nespustí.
                    pr=re.search(rb"http-equiv=\"refresh\" content=\"0;\s*URL='\./([^'\"]+)'",data) if len(data)<4000 else None
                    if pr:
                        import html
                        from urllib.parse import quote
                        cil,_,kot=html.unescape(unquote(pr[1].decode())).partition('#')
                        return self.posli(b'','text/plain',kod=302,hlav={'Location':'/kniha/'+k+'/'+quote(cil,safe='/:+,()')+('#'+quote(kot) if kot else '')})
                return self.posli(data,mime+('; charset=utf-8' if mime in('text/html','text/css') else ''),csp=CSP_KNIHA,hlav={'Cache-Control':'max-age=86400'})
            if c.startswith('/soubor/'):
                _,files=puvodni.catalog(puvodni.REAL); p=files.get(c[8:])
                return self.soubor(p) if p else self.chyba(404)
            if c=='/qr.png' and self.server.sdileni: return self.posli(puvodni.qr_png(self.server.sdileni),'image/png')
            f={'/api/stav':self.a_stav,'/api/hledat':lambda q:{'mista':mista(q)[:4],'knihy':{k:knihovna.hledej(k,q['q'][0][:100],int(cislo(q,'n',1,30)) if 'n' in q else 5) for k in (q['k'] if 'k' in q else knihovna.KNIHY) if k in knihovna.KNIHY}},
               '/api/mista':mista,'/api/radio':radio,'/api/navody':lambda q:puvodni.guides(),'/api/zdroje':lambda q:json.loads((TADY.parent/'zdroje.json').read_text('utf-8'))['zdroje'],'/api/archiv':lambda q:puvodni.catalog(puvodni.REAL)[0],
               '/api/body':lambda q:mapy.body(q['zeme'][0],int(q['k'][0])),
               '/api/nejblizsi':lambda q:mapy.nejblizsi(*bod(q),[int(k) for k in q['k'][0].split(',')][:11]),
               '/api/clanky':lambda q:knihovna.na_mape(*(cislo(q,k,a,b) for k,a,b in(('x0',4,26),('y0',45,57),('x1',4,26),('y1',45,57)))),
               '/api/trasa':lambda q:mapy.trasa(*bod(q,'1'),*bod(q,'2'),q['rezim'][0])}.get(c)
            if not f: return self.chyba(404)
            self.posli(json.dumps(f(q),ensure_ascii=False,separators=(',',':')).encode(),MIME['.json'])
        except (ConnectionError,TimeoutError): self.close_connection=True
        except Exception as e:          # vadný soubor smí pokazit jednu odpověď, ne spojení
            if self.odeslano: self.close_connection=True
            else: self.chyba(422,type(e).__name__)
    do_HEAD=do_GET
    def do_POST(self):
        """Stažení nových zpráv na výslovné kliknutí, jen z tohoto počítače."""
        self.close_connection=True
        o=self.headers.get('Origin',''); h=self.headers.get('Host','')
        if self.path!='/api/zpravy' or self.client_address[0]!='127.0.0.1' or o!='http://'+h or not self.povoleno(): return self.chyba(403)
        if not _zpravy.acquire(blocking=False): return self.chyba(409)
        try:
            r=subprocess.run([sys.executable,'-X','utf8','-B',str(TADY.parent/'archa.py'),'aktualizace'],capture_output=True,timeout=90)
            self.posli(json.dumps({'ok':r.returncode==0}).encode(),MIME['.json'])
        except subprocess.TimeoutExpired: self.posli(b'{"ok":false}',MIME['.json'])
        finally: _zpravy.release()
    def a_stav(self,q):
        return {'archa':2,'verze':json.loads((DATA/'verze.json').read_text('utf-8')),'knihy':knihovna.stav(),'mapy':{k:(mapy.KOREN/'mapy.nosync'/(k+'.pmtiles')).is_file() for k in('cesko','evropa')},'zeme':mapy.zeme(),'sdileni':self.server.sdileni}
    def uvnitr(self,koren,rel,cache='no-cache'):
        # Ve Windows by „//server/x“ sáhlo na cizí síťovou složku dřív, než se cesta zkontroluje.
        if rel.startswith('/') or any(z in rel for z in '\\:\0'): return self.chyba(404)
        p=(koren/rel).resolve()
        if not p.is_relative_to(koren) or not p.is_file() or p.suffix not in MIME: return self.chyba(404)
        if p.suffix=='.m4a': return self.zvuk(p)
        self.soubor(p,cache)
    def zvuk(self,p):
        """Nahrávky hlasu. iPhone si zvuk žádá po částech (hlavička Range), jinak ho nepřehraje."""
        d=p.read_bytes(); h={'Accept-Ranges':'bytes','Cache-Control':'max-age=86400'}; m=re.fullmatch(r'bytes=(\d*)-(\d*)',self.headers.get('Range','').strip())
        if not m or not(m[1] or m[2]): return self.posli(d,MIME['.m4a'],hlav=h)
        a=int(m[1]) if m[1] else max(0,len(d)-int(m[2])); b=min(int(m[2]),len(d)-1) if m[1] and m[2] else len(d)-1
        if a>b: return self.posli(b'',MIME['.m4a'],kod=416,hlav={**h,'Content-Range':f'bytes */{len(d)}'})
        self.posli(d[a:b+1],MIME['.m4a'],kod=206,hlav={**h,'Content-Range':f'bytes {a}-{b}/{len(d)}'})
    def soubor(self,p,cache='no-cache'): self.posli(p.read_bytes(),MIME[p.suffix.lower()],hlav={'Cache-Control':cache})
    def chyba(self,kod,t=''): self.posli(json.dumps({'chyba':t or kod}).encode(),MIME['.json'],kod=kod)
    def posli(self,data,mime,kod=200,hlav=None,csp=CSP,komprimuj=True):
        h={'Content-Type':mime,'X-Content-Type-Options':'nosniff','Content-Security-Policy':csp,'Referrer-Policy':'no-referrer','Cache-Control':'no-cache',**(hlav or {})}
        if komprimuj and len(data)>2048 and re.match('text|application/j|image/svg',mime) and 'gzip' in self.headers.get('Accept-Encoding',''):
            data=gzip.compress(data,1); h['Content-Encoding']='gzip'
        self.odeslano=True; self.send_response(kod)
        for k,v in h.items(): self.send_header(k,v)
        self.send_header('Content-Length',str(len(data))); self.end_headers()
        if self.command!='HEAD' and kod!=204: self.wfile.write(data)

def adresa_v_siti():
    """Adresa počítače v domácí síti. Nic se neposílá, systém jen řekne, kterou kartou by šel provoz ven."""
    kand=[]
    for cil in ('192.168.255.254','10.255.255.254','172.31.255.254','8.8.8.8'):
        try:
            with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as s: s.connect((cil,9)); kand.append(s.getsockname()[0])
        except OSError: pass
    for a in kand:
        if any(ipaddress.ip_address(a) in ipaddress.ip_network(n) for n in('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')): return a
    raise OSError('počítač nemá adresu v domácí síti')

class Server(ThreadingHTTPServer):
    daemon_threads=True
    request_queue_size=128      # výchozích 5 nestačí, když se připojí víc telefonů naráz
    allow_reuse_address=sys.platform!='win32'      # na Windows by jinak šly spustit dvě Archy na jednom portu
    def handle_error(self,*a):  # zavřená karta prohlížeče není chyba, ať nestraší v okně Archy
        if not isinstance(sys.exc_info()[1],(ConnectionError,TimeoutError)): super().handle_error(*a)
def vic_souboru():
    """macOS dovolí programu jen 256 otevřených souborů, několik telefonů by je vyčerpalo."""
    if not resource: return
    m,t=resource.getrlimit(resource.RLIMIT_NOFILE)
    try: resource.setrlimit(resource.RLIMIT_NOFILE,(max(m,4096 if t==resource.RLIM_INFINITY else min(t,4096)),t))
    except (ValueError,OSError): pass
def spust(host='127.0.0.1',port=0):
    s=Server((host,port),Obsluha); s.sdileni=None if host=='127.0.0.1' else f'http://{host}:{s.server_port}/'; return s

if __name__=='__main__':
    for f in(sys.stdout,sys.stderr):
        if f: f.reconfigure(encoding='utf-8',errors='replace')
    a=argparse.ArgumentParser(); a.add_argument('--lan',action='store_true'); a.add_argument('--port',type=int,default=8765); a.add_argument('--otevri',action='store_true'); v=a.parse_args()
    vic_souboru()
    try: s=spust('127.0.0.1',v.port)
    except OSError: raise SystemExit(f'Port {v.port} je obsazený. Archa už nejspíš běží, zavřete její staré okno a zkuste to znovu.')
    adresa=f'http://127.0.0.1:{s.server_port}/'
    print('Archa běží. Toto okno nechte otevřené.\n'+adresa,flush=True)
    if v.lan:
        # Počítač dál používá svou adresu (a uložené údaje), telefony dostanou druhý server na adrese v domácí síti.
        try: l=spust(adresa_v_siti(),v.port)
        except (OSError,SystemExit) as e: print('Sdílení do telefonů nejde zapnout, počítač není v místní síti.',e,flush=True)
        else: s.sdileni=l.sdileni; threading.Thread(target=l.serve_forever,daemon=True).start(); print('Pro telefony na stejné Wi-Fi: '+l.sdileni,flush=True)
    if v.otevri: webbrowser.open(adresa)
    try: s.serve_forever()
    except KeyboardInterrupt: pass
