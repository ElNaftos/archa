#!/usr/bin/env python3
"""Zkouška průvodce „Co se děje?“: python3 -B test_pomoc.py
Hlídá, že žádné tlačítko nevede do prázdna, texty jsou krátké, mají zdroj a první rada je nejvýš tři klepnutí od začátku."""
import json, re, sys
from collections import deque
from pathlib import Path
P=Path(__file__).resolve().parent; J=lambda f:json.loads(f.read_text('utf-8')); ch=[]; U={}; kde={}
for f in sorted((P/'data/pomoc').glob('*.json')):
    for k,u in J(f).items():
        if k in U: ch.append(f'{k}: dvakrát ({kde[k]}, {f.name})')
        U[k]=u; kde[k]=f.name
plany={p['id'] for p in J(P/'data/plany.json')}; g=J(P.parent.parent/'aplikace/guides.json')
g=g if isinstance(g,list) else g.get('guides') or list(g.values())[0]; navody={n['id'] for n in g}
js=(P/'web/pomoc.js').read_text('utf-8'); DL=re.findall(r"^ \['(\w+)','[\w-]+','",js,re.M)
slov=lambda t:len(re.findall(r'\w+',t))
def cil(k):
    if k=='domu' or k.split('/')[0] in U or k in('#mapa','#radio','#cisla','#moje','#plany','#list/obchuzka','#list/radio','#mapa/nejblizsi','#navody'): return True
    m=re.fullmatch(r'#(plan|postup|pomoc|plany)/([\w-]+)',k)
    return bool(m) and m[2] in {'plan':plany,'postup':navody,'pomoc':U,'plany':{'valka','blackout','preziti','zdravi','spojeni'}}[m[1]]
for k,u in U.items():
    c=lambda t:ch.append(f'{kde[k]} {k}: {t}')
    if slov(u['nadpis'])>8: c('dlouhý nadpis')
    if slov(u['veta'])>30: c(f"dlouhá věta ({slov(u['veta'])})")
    if len(u.get('nikdy',[]))>3: c('víc než 3 zákazy')
    if len(u.get('kroky',[]))>8: c('víc než 8 kroků')
    if len(u.get('volby',[]))>7: c('moc voleb')
    if not u.get('kroky') and not u.get('volby'): c('slepá ulička')
    if u.get('kroky') and not u.get('zdroje'): c('kroky bez zdroje')
    for z in u.get('zdroje',[]):
        if not re.match(r'https?://',z.get('url','')) or not z.get('nazev'): c('neúplný zdroj')
    for x in u.get('kroky',[]):
        if slov(x['t'])>22: c('dlouhý krok: '+x['t'])
    for v in u.get('volby',[]):
        if slov(v['t'])>7: c('dlouhá volba: '+v['t'])
        if not cil(v['kam']): c('odkaz do prázdna: '+v['kam'])
    t=json.dumps(u,ensure_ascii=False)
    for zle in ('nepanikař','uklidněte se','bez obav'):
        if zle in t.lower(): c('fráze, která nepomáhá: '+zle)
    if '—' in t: c('dlouhá pomlčka')
hl={}; q=deque((d,1) for d in DL)
while q:
    k,n=q.popleft()
    if k in hl or k not in U: continue
    hl[k]=n; q.extend((v['kam'],n+1) for v in U[k].get('volby',[]))
for d in DL:
    if d not in U: ch.append('dlaždice bez obrazovky: '+d)
for k in U:
    if k not in hl: ch.append('nedostupné z rozcestníku: '+k)
def rada(k,n=0,vid=()):
    """Kolik klepnutí nejhůř zbývá k první radě (kroky, číslo, zákaz nebo věta, co udělat)."""
    u=U.get(k)
    if not u or k in vid or u.get('kroky') or u.get('volat') or u.get('nikdy') or not re.match('Vyberte|Stačí',u['veta']): return n
    return max((rada(v['kam'],n+1,vid+(k,)) for v in u['volby'] if v['kam']!='domu'),default=n)
for d in DL:
    if d in U and rada(d,1)>3: ch.append(f'{d}: rada až po {rada(d,1)} klepnutích')
print(len(U),'obrazovek,',sum(len(u.get('kroky',[])) for u in U.values()),'kroků, nejdál',max(hl.values()),'klepnutí'); print('\n'.join(ch) or 'VŠE V POŘÁDKU'); sys.exit(bool(ch))
