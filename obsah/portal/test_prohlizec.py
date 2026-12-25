#!/usr/bin/env python3
"""Zkouška v opravdovém prohlížeči (Chrome, Edge nebo Chromium), bez dalších programů: python3 -B test_prohlizec.py
Otevře hlavní stránky a hlídá, že se vykreslily. Chyba ve skriptu nebo vzhledu by jinak prošla všemi ostatními testy."""
import sys; sys.dont_write_bytecode=True
import html,os,re,shutil,subprocess,tempfile,threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import mapy,portal
KDE=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',*(os.path.join(os.environ.get(p,''),c) for p in('ProgramFiles','ProgramFiles(x86)') for c in(r'Google\Chrome\Application\chrome.exe',r'Microsoft\Edge\Application\msedge.exe'))]
P=next((x for x in KDE if os.path.isfile(x)),None) or next(filter(None,map(shutil.which,('google-chrome','google-chrome-stable','chromium','chromium-browser','microsoft-edge'))),None)
# stránka: co na ní musí být
STRANKY={'domu':['Co se děje?','class="dlazdice','Zdroje a licence','class="kmitocet"'],'pomoc/zdravi':['class="volba"'],'pomoc/zdravi-krvaceni/1':['Hotovo, dál','tel:155'],'cisla':['tel:112','tel:155'],'plany':['class="radek"'],
 'plan/blackout-prvni-hodina':['type="checkbox"','data-cti'],'radio':['MHz'],'opravy':['#oprava/'],'mapa':['id="mapa"','data-z="nejblizsi"'],'moje':['<textarea|<input'],'znalosti':['Wikipedie'],'licence':['ODbL'],'neexistuje':['Tahle stránka tu není']}
def main():
    for f in(sys.stdout,sys.stderr): f.reconfigure(encoding='utf-8',errors='replace')
    if not P:
        print('Prohlížeč tu není, zkouška se přeskočila.'); return 1 if os.environ.get('ARCHA_PLNE') else 0
    s=portal.spust('127.0.0.1',0); threading.Thread(target=s.serve_forever,daemon=True).start(); u=f'http://127.0.0.1:{s.server_port}/#'; ch=[]
    def zkus(x):
        k,musi=x
        for pokus in(1,2):          # první start prohlížeče bývá na pomalém stroji líný
            with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
                try: r=subprocess.run([P,'--headless=new','--user-data-dir='+t,'--no-first-run','--disable-extensions','--disable-background-networking','--no-sandbox','--enable-unsafe-swiftshader','--virtual-time-budget=9000','--enable-logging=stderr','--dump-dom',u+k],capture_output=True,timeout=60)
                except subprocess.TimeoutExpired: r=None
            d=html.unescape(r.stdout.decode('utf8','replace')) if r else ''; telo=d.split('<main',1)[-1].split('</main>')[0]
            zle=[m for m in musi if not re.search(m,telo)]+(['hlásí chybu'] if re.search('nepodařilo|Archa neběží|Otevírám Archu',telo) else [])
            zle+=re.findall(r'CONSOLE[^\n]*(?:Uncaught|SyntaxError|TypeError|ReferenceError)[^\n]{0,160}',r.stderr.decode('utf8','replace')) if r else ['prohlížeč neodpověděl']
            if not zle: return
        ch.append((k,zle))
    stranky=[x for x in STRANKY.items()]
    zkus(stranky[0])
    with ThreadPoolExecutor(3) as e: list(e.map(zkus,stranky[1:]))
    s.shutdown(); s.server_close()
    for k,z in ch: print('VADA',k,z)
    print(f'{len(STRANKY)} stránek v prohlížeči:','VADY '+str(len(ch)) if ch else 'VŠE V POŘÁDKU'); return bool(ch)
if __name__=='__main__': sys.exit(main())
