#!/usr/bin/env python3
"""První spuštění Archy: stáhne mapy a knihovnu, ověří je a připraví hledání.
Přerušené stahování příště naváže. Bez internetu se nic neděje a Archa běží s tím, co už má."""
import hashlib, json, os, shutil, subprocess, sys, time, urllib.error, urllib.request
from pathlib import Path

KOREN=Path(__file__).resolve().parent.parent
DATA=json.loads((Path(__file__).with_name('data.json')).read_text('utf8'))
VOLBA=KOREN/'nastroje'/'volba.txt'
SADY=['zaklad','doporucene','vse','obrazky']
POPIS={'zaklad':'Základ: krizové plány, rádio, podrobná mapa Česka, přehledová mapa Evropy, lékařská WikiSkripta',
       'doporucene':'Doporučené: navíc celá česká Wikipedie',
       'vse':'Vše: navíc tisíce návodů iFixit (anglicky) a okolní země',
       'obrazky':'Vše s obrázky: Wikipedie i s fotkami a schématy'}
def gb(b): return f'{b/1e9:.1f} GB'.replace('.',',')
def soubory(sada):
    S=[s for s in DATA['soubory'] if SADY.index(s['sada'])<=SADY.index(sada)]; pryc={s.get('misto') for s in S}
    return [s for s in S if s['nazev'] not in pryc]          # Wikipedie s obrázky nahrazuje tu bez obrázků
def hotovo(s): p=KOREN/s['kam']; return p.is_file() and p.stat().st_size==s['velikost']
def otisk(p):
    with open(p,'rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()

def stahni(s):
    cil=KOREN/s['kam']; cil.parent.mkdir(parents=True,exist_ok=True); part=cil.with_name(cil.name+'.part'); chyb=0; posl=0
    while True:
        ma=part.stat().st_size if part.is_file() else 0
        if ma>s['velikost']: part.unlink(); ma=0
        if ma==s['velikost']: break
        try:
            r=urllib.request.Request(s['url'],headers={'User-Agent':'Archa','Range':f'bytes={ma}-'})
            with urllib.request.urlopen(r,timeout=30) as f:
                if f.status!=206 and ma: part.unlink(); ma=0
                with open(part,'ab') as o:
                    t0=time.time(); start=ma
                    while b:=f.read(1<<18):
                        o.write(b); ma+=len(b); chyb=0
                        if time.time()-posl>1:
                            posl=time.time(); v=(ma-start)/max(posl-t0,.1); zbyva=(s['velikost']-ma)/max(v,1)/60
                            print(f"\r  {s['nazev']}: {ma*100//s['velikost']} %, zbývá asi {zbyva:.0f} min      ",end='',flush=True)
        except (OSError,urllib.error.URLError) as e:
            if isinstance(e,urllib.error.HTTPError) and e.code in(403,404,410): print(f"\n  {s['nazev']}: soubor na adrese není ({e.code})."); return False
            chyb+=1
            if chyb>20: print(f"\n  {s['nazev']}: spojení nefunguje. Příště to naváže."); return False
            time.sleep(min(3*chyb,30))
    print(f"\r  {s['nazev']}: ověřuji…                              ",end='',flush=True)
    if otisk(part)!=s['sha256']: part.unlink(); print(f"\r  {s['nazev']}: soubor se stáhl poškozený, příště se stáhne znovu."); return False
    os.replace(part,cil); print(f"\r  {s['nazev']}: hotovo.                              "); return True

def prirucky():
    """Příručky Ministerstva vnitra se nepřikládají, každý si je stáhne z oficiálního webu."""
    for p in DATA['prirucky']:
        cil=KOREN/p['kam']
        if cil.is_file(): continue
        try:
            with urllib.request.urlopen(urllib.request.Request(p['url'],headers={'User-Agent':'Archa'}),timeout=30) as f: b=f.read(20<<20)
            if b[:4]==b'%PDF': cil.parent.mkdir(parents=True,exist_ok=True); cil.write_bytes(b); print('  '+p['nazev']+': hotovo.')
        except OSError: print('  '+p['nazev']+': teď se nepodařilo stáhnout.')

def indexy():
    k=KOREN/'obsah'/'knihovna.nosync'
    for kniha,vzor in DATA['knihy'].items():
        if any(k.glob(vzor)) and not (k/(kniha+'.idx')).is_file():
            print('Připravuji hledání…'+(' U Wikipedie to trvá několik minut.' if kniha=='wiki' else ''),flush=True)
            subprocess.run([sys.executable,'-X','utf8','-B',str(KOREN/'obsah'/'portal'/'knihovna.py'),kniha],check=False)
    if (k/'wiki.idx').is_file() and not (k/'wiki-poloha.db').is_file():
        print('Připravuji články na mapu…',flush=True)
        subprocess.run([sys.executable,'-X','utf8','-B',str(KOREN/'obsah'/'portal'/'knihovna.py'),'poloha'],check=False)

def main():
    for f in(sys.stdout,sys.stderr):
        if f: f.reconfigure(encoding='utf-8',errors='replace')
    znovu='--volba' in sys.argv; sada=next((a for a in sys.argv[1:] if a in SADY),None)
    if not sada and VOLBA.is_file() and not znovu: sada=VOLBA.read_text('utf8').strip()
    if sada not in SADY:
        print('\nCo má Archa umět bez internetu? Stahuje se jen jednou.\n')
        for i,x in enumerate(SADY,1): print(f"  {i}  {POPIS[x]}  ({gb(sum(s['velikost'] for s in soubory(x)))})")
        try: v=input('\nNapište 1, 2, 3 nebo 4 a stiskněte Enter (samotný Enter = 2): ').strip()
        except EOFError: v=''
        sada=SADY[int(v)-1] if v in('1','2','3','4') else 'doporucene'
    chybi=[s for s in soubory(sada) if not hotovo(s)]
    if chybi:
        # Navíc místo na hledání (index Wikipedie má skoro 1 GB) a rezerva.
        potreba=sum(s['velikost'] for s in chybi)+2_000_000_000; volno=shutil.disk_usage(KOREN).free
        potreba-=sum((KOREN/(s['kam']+'.part')).stat().st_size for s in chybi if (KOREN/(s['kam']+'.part')).is_file())
        if volno<potreba: print(f'Na disku je málo místa: potřeba je {gb(potreba)}, volno {gb(volno)}. Uvolněte místo, nebo zvolte menší sadu.'); return 2
        VOLBA.write_text(sada,'utf8')
        print(f"\nStahuji {gb(sum(s['velikost'] for s in chybi))}. Okno nechte otevřené, přerušené stahování příště naváže.")
        for s in chybi:
            if not stahni(s) and s['sada']=='zaklad': print('\nBez tohoto souboru nebude Archa úplná. Spusťte ji znovu, až pojede internet.')
    else: VOLBA.write_text(sada,'utf8')
    prirucky(); indexy(); return 0
if __name__=='__main__':
    try: sys.exit(main())
    except KeyboardInterrupt: print('\nPřerušeno. Příště to naváže.'); sys.exit(1)
