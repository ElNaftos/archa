import argparse, gzip, sqlite3, zlib
import maps
import subprocess, ipaddress, io
from urllib.parse import parse_qs
import datetime as dt
import json
import re
import shutil
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import build_opener, ProxyHandler
from urllib.parse import urlsplit

BASE = Path(__file__).resolve().parent
REAL = BASE.parent / 'obsah' / 'balicek'
TYPES = {'.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json','.txt':'text/plain; charset=utf-8','.png':'image/png','.jpg':'image/jpeg',
         '.jpeg':'image/jpeg','.pdf':'application/pdf','.html':'text/html; charset=utf-8',
         '.js':'text/javascript; charset=utf-8','.css':'text/css'}
FIELDS = 'id sekce nazev popis jazyk zdroj url vydano ulozeno soubor licence demo'.split()

def require(ok):
    if not ok:
        raise ValueError('Neplatná data v indexu')

def timestamp(value):
    dt.datetime.strptime(value, '%Y-%m-%dT%H:%M:%SZ')

def remote(path):
    return bool(getattr(path.stat(),'st_flags',0) & 0x40000000)

def catalog(root):
    if root==REAL and any(remote(f) for base in (REAL,BASE/'zaklad') for f in base.rglob('*') if f.is_file() and not f.is_symlink()):
        data,files=catalog(BASE/'rezerva')
        data['rezerva']=True
        return data,files
    index = root / 'index.json'
    require(not root.is_symlink() and not root.parent.is_symlink() and not index.is_symlink())
    if root == REAL and not index.exists():
        return catalog(BASE / 'demo')
    raw = json.loads(index.read_text('utf8'))
    require(isinstance(raw,dict) and raw['verze']==1 and isinstance(raw['polozky'],list))
    timestamp(raw['vytvoreno'])
    items, files, seen = [], {}, set()
    for entry in raw['polozky']:
        item = {key:entry[key] for key in FIELDS}
        require(all(isinstance(v,str) or (k in ('url','vydano') and v is None)
                    or (k=='demo' and type(v)==bool) for k,v in item.items()))
        require(type(item['demo'])==bool)
        key = item['id']
        require(re.fullmatch('[a-z0-9-]+',key) and key not in seen)
        seen.add(key)
        require(item['sekce'] in ('mapy','prirucky','komunikace','zpravy'))
        timestamp(item['ulozeno'])
        if item['vydano'] is not None:
            timestamp(item['vydano'])
        if item['url'] is not None:
            url = urlsplit(item['url'])
            require(url.scheme in ('http','https') and url.hostname)
        if item['sekce']=='zpravy':
            require(item['url'] and item['vydano'])
        parts = item['soubor'].split('/')
        require(parts[0]=='data' and not set(parts).intersection({'','.','..'}))
        path = root
        for part in parts:
            path = path / part
            require(not path.is_symlink())
        suffix = path.suffix.lower()
        require(suffix in ('.txt','.png','.jpeg','.jpg','.pdf'))
        item['typ'] = suffix[1:]
        item['dostupne'] = path.is_file()
        if item['dostupne']:
            files[key] = path
        items.append(item)
    if root == REAL or root == BASE/'demo':
        core, assets = catalog(BASE/'zaklad')
        require(not seen.intersection(assets))
        items = core['polozky'] + [i for i in items if i['id'] != 'mapa-cr-schema' and (root != REAL or not i['demo'])]
        files = {i['id']:files[i['id']] for i in items if i['id'] in files}
        files.update(assets)
    return dict(polozky=items,vytvoreno=raw['vytvoreno'],ukazka=root==BASE/'demo'),files

STATIC={f.name:f for f in (BASE/'web').iterdir() if f.is_file() and not f.is_symlink() and f.suffix in TYPES}
# Required IDs and default reading order. UI links use only the IDs.
GUIDE_IDS="""sifon wc okno uzaver plyn blackout bez-vody zasoby zavazadlo rodina evakuace
zima ztraceni pristresipriroda pocasi podchlazeni voda sirena lednice generator
radio kour omrzliny vybava resuscitace krvaceni ukryti nalez soubeh spojeni pristroj zkouska""".split()

def ordered_guides(rows):
    def label(s):
        return isinstance(s,str) and bool(s.strip())
    def source(v):
        return (isinstance(v,dict) and label(v.get('source')) and
                label(v.get('url')) and v['url'].startswith('https://'))
    indexed={}
    if not isinstance(rows,list):
        raise ValueError('Expected guide list')
    for g in rows:
        if not (source(g) and label(g.get('id')) and g['id'] in GUIDE_IDS
                and g['id'] not in indexed and label(g.get('title')) and label(g.get('intro'))
                and g.get('group') in ('Doma','Příprava','Venku','První pomoc')
                and all(isinstance(g.get(k),list) and g[k] and all(map(label,g[k])) for k in ('steps','avoid'))
                and isinstance(g.get('refs',[]),list) and all(map(source,g.get('refs',[])))
                and isinstance(g.get('options',False),bool)):
            raise ValueError('Invalid or duplicate guide')
        indexed[g['id']]=g
    if len(indexed)!=len(GUIDE_IDS):
        raise ValueError('Missing guide')
    return [indexed[key] for key in GUIDE_IDS]

def guides():
    p=BASE/'guides.json'
    if p.is_symlink() or not p.is_file():
        raise ValueError('Missing guide file')
    return ordered_guides(json.loads(p.read_text('utf8')))

def lan_ip():
    for device in ('en0','en1','en2','en3','en4','en5','en6','en7'):
        try:
            ip=ipaddress.IPv4Address(subprocess.check_output(
                ['/usr/sbin/ipconfig','getifaddr',device],timeout=2,stderr=subprocess.DEVNULL,text=True).strip())
            if any(ip in ipaddress.ip_network(net) for net in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16')):
                return str(ip)
        except (ValueError,OSError,subprocess.SubprocessError):
            continue
    raise SystemExit('Připojte Mac k domácí síti s místní adresou IPv4.')

def qr_png(url):
    from vendor import segno
    output=io.BytesIO()
    segno.make_qr(url).save(output,kind='png',scale=8,border=4)
    return output.getvalue()

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            route,_,query=self.path.partition('?')
            if route=='/sharing':
                return self.respond('application/json',json.dumps({'url':self.server.shared}).encode())
            if route=='/qr.png' and self.server.shared:
                return self.respond('image/png',qr_png(self.server.shared))
            if route=='/' or route[1:] in STATIC:
                path=STATIC['index.html' if route=='/' else route[1:]]
            elif route in ('/atlas','/search','/guides','/regions'):
                args=parse_qs(query,max_num_fields=10)
                if route=='/atlas': data=maps.getmap(args)
                elif route=='/search': data=maps.search(args)
                elif route=='/regions': data=maps.available()
                else: data=guides()
                return self.respond('application/json',json.dumps(data,ensure_ascii=False,separators=(',',':')).encode())
            elif self.path=='/api' or self.path.startswith('/file/'):
                data,files = catalog(self.server.root)
                if self.path=='/api':
                    return self.respond('application/json',json.dumps(data).encode())
                path = files.get(self.path[6:])
                if not path:
                    return self.send_error(404)
            else:
                return self.send_error(404)
            with path.open('rb') as f:
                self.respond(TYPES[path.suffix.lower()],f)
        except (BrokenPipeError,ConnectionResetError):
            return
        except (sqlite3.Error,zlib.error,ValueError,OSError,KeyError,TypeError,OverflowError):
            self.send_error(422,'Invalid or unreadable package')

    def respond(self,mime,body):
        self.send_response(200)
        self.send_header('Content-Type',mime)
        if isinstance(body,bytes) and len(body)>4096 and 'gzip' in self.headers.get('Accept-Encoding',''):
            body=gzip.compress(body,compresslevel=1)
            self.send_header('Content-Encoding','gzip')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        if isinstance(body,bytes):
            self.wfile.write(body)
        else:
            shutil.copyfileobj(body,self.wfile)

def serve(root=REAL,host='127.0.0.1',port=0):
    server = ThreadingHTTPServer((host,port),Handler)
    server.root = root
    server.shared = None if host=='127.0.0.1' else f'http://{host}:{server.server_port}/'
    return server

def check():
    with serve() as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        base = 'http://127.0.0.1:%s'%server.server_port
        client = build_opener(ProxyHandler({}))
        data = json.loads(client.open(base+'/api').read())
        require(not data['ukazka'] and data['polozky'])
        for item in data['polozky']:
            with client.open(base+'/file/'+item['id']) as response:
                require(response.read(1))
        server.shutdown()
        print('Ověřeno přes HTTP:',len(data['polozky']))

if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--lan',action='store_true')
    parser.add_argument('--check',action='store_true')
    parser.add_argument('--port',type=int,default=8765)
    parser.add_argument('--address',action='store_true')
    args = parser.parse_args()
    if args.address:
        print(lan_ip())
        raise SystemExit
    if args.check:
        check()
    else:
        with serve(REAL,lan_ip() if args.lan else '127.0.0.1',args.port) as http:
            print('Archa běží. Toto okno nezavírejte. Pro ukončení stiskněte Ctrl+C.',flush=True)
            print(http.shared or f'http://127.0.0.1:{http.server_port}/',flush=True)
            try:
                http.serve_forever()
            except KeyboardInterrupt:
                pass
