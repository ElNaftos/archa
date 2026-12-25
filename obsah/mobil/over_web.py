#!/usr/bin/env python3
"""Kontrola hotového webu před vydáním: python3 -B over_web.py <složka> [--uklid]
Zastaví vydání, když chybí balíček, nesedí otisk nebo je web moc velký. --uklid smaže balíčky, které už nikdo nepoužívá."""
import base64, hashlib, json, re, sys
from pathlib import Path
def over(C,uklid=False):
    C=Path(C); sw=(C/'sw.js').read_text('utf8'); M=json.loads((C/'data/mobil/balicky.json').read_text('utf8')); zle=[]
    if '__' in re.sub(r"'[^']*'|/\*.*?\*/",'',sw.split('// ---------- balíčky')[0]): zle.append('sw.js má nevyplněné místo')
    if f"V='{M['verze']}'" not in sw: zle.append('sw.js a balicky.json jsou z různých sestavení')
    ot=json.loads(re.search(r'^const OTISKY=(\{.*\})$',sw,re.M)[1])
    if set(ot)!={*M['jadro'],*M['zbytek']}: zle.append('seznam souborů nesedí s otisky')
    for u,h in ot.items():
        f=C/(u[1:].replace('%20',' ') or 'index.html')
        if not f.is_file(): zle.append('chybí '+u)
        elif base64.b64encode(hashlib.sha256(f.read_bytes()).digest()).decode()!=h: zle.append('jiný obsah '+u)
    dobre=set()
    for slozka,D in (('mapa',M['mapa']),('balik',M['balik'])):
        for k,(h,n) in D.items():
            f=C/slozka/f'{k}.{h}.bin'; dobre.add(f)
            if not f.is_file(): zle.append(f'chybí {slozka}/{f.name}')
            elif f.stat().st_size!=n: zle.append(f'jiná velikost {slozka}/{f.name}')
            elif slozka=='balik' and hashlib.sha256(f.read_bytes()).hexdigest()[:10]!=h: zle.append('jiný otisk '+f.name)
    for jm,(k,o,n) in M['soubory'].items():
        if not n or o+n>M['balik'][k][1]: zle.append('nahrávka nebo fotka mimo balíček: '+jm)
    if len([x for x in M['soubory'] if x[0]=='z'])<2500 or len(M['mapa'])<900: zle.append('je tu podezřele málo hlasu nebo mapy')
    if uklid:
        for s in('mapa','balik'):
            for f in (C/s).iterdir():
                if f not in dobre: f.unlink()
    for f in('archa-na-papir.pdf','archa-cela-na-papir.pdf'):
        if (C/f).stat().st_size<100000 or (C/f).read_bytes()[:4]!=b'%PDF': zle.append('vadné '+f)
    mb=sum(f.stat().st_size for f in C.rglob('*') if f.is_file())/1e6
    if mb>980: zle.append(f'web má {mb:.0f} MB, GitHub Pages dovolí 1000')
    if zle: sys.exit('NELZE VYDAT:\n '+'\n '.join(zle[:20])+(f'\n a dalších {len(zle)-20}' if len(zle)>20 else ''))
    print('web je v pořádku, verze',M['verze'],round(mb),'MB'); return M['verze']
if __name__=='__main__': over(sys.argv[1],'--uklid' in sys.argv)
