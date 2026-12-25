"""Převod textu z obrazovky na text, který hlas přečte správně. Hlavní riziko jsou čísla: „2–8 °C“ nesmí zaznít jako 28."""
import re
JEDN=['nula','jedna','dva','tři','čtyři','pět','šest','sedm','osm','devět','deset','jedenáct','dvanáct','třináct','čtrnáct','patnáct','šestnáct','sedmnáct','osmnáct','devatenáct']
DES=['','','dvacet','třicet','čtyřicet','padesát','šedesát','sedmdesát','osmdesát','devadesát']
def cislo(n,rod='m'):
    n=int(n)
    if n<20: return {('1','m'):'jeden',('1','n'):'jedno',('2','z'):'dvě',('2','n'):'dvě'}.get((str(n),rod),JEDN[n])
    if n<100: return DES[n//10]+(' '+cislo(n%10,rod) if n%10 else '')
    if n<1000:
        s=n//100; return ({1:'sto',2:'dvě stě',3:'tři sta',4:'čtyři sta'}.get(s) or JEDN[s]+' set')+(' '+cislo(n%100,rod) if n%100 else '')
    if n<10**6:
        t=n//1000; return ('tisíc' if t==1 else cislo(t)+(' tisíce' if t%10 in(2,3,4) and t%100 not in(12,13,14) else ' tisíc'))+(' '+cislo(n%1000,rod) if n%1000 else '')
    return ' '.join(JEDN[int(c)] for c in str(n))
# jednotka: (rod, 1, 2-4, 5+, desetinné)
J={'°C':('m','stupeň Celsia','stupně Celsia','stupňů Celsia','stupně Celsia'),'ml':('m','mililitr','mililitry','mililitrů','mililitru'),'l':('m','litr','litry','litrů','litru'),'dl':('m','decilitr','decilitry','decilitrů','decilitru'),
 'kg':('m','kilogram','kilogramy','kilogramů','kilogramu'),'g':('m','gram','gramy','gramů','gramu'),'mg':('m','miligram','miligramy','miligramů','miligramu'),'km':('m','kilometr','kilometry','kilometrů','kilometru'),'m':('m','metr','metry','metrů','metru'),
 'cm':('m','centimetr','centimetry','centimetrů','centimetru'),'mm':('m','milimetr','milimetry','milimetrů','milimetru'),'µm':('m','mikrometr','mikrometry','mikrometrů','mikrometru'),'m²':('m','metr čtvereční','metry čtvereční','metrů čtverečních','metru čtverečního'),
 'h':('z','hodina','hodiny','hodin','hodiny'),'min':('z','minuta','minuty','minut','minuty'),'s':('z','sekunda','sekundy','sekund','sekundy'),'%':('n','procento','procenta','procent','procenta'),'V':('m','volt','volty','voltů','voltu'),'W':('m','watt','watty','wattů','wattu'),
 'kW':('m','kilowatt','kilowatty','kilowattů','kilowattu'),'Wh':('z','watthodina','watthodiny','watthodin','watthodiny'),'kWh':('z','kilowatthodina','kilowatthodiny','kilowatthodin','kilowatthodiny'),'mAh':('z','miliampérhodina','miliampérhodiny','miliampérhodin','miliampérhodiny'),'Ah':('z','ampérhodina','ampérhodiny','ampérhodin','ampérhodiny'),
 'MHz':('m','megahertz','megahertze','megahertzů','megahertzu'),'mmol/l':('m','milimol na litr','milimoly na litr','milimolů na litr','milimolu na litr'),'Kč':('z','koruna','koruny','korun','koruny')}
Z_RODU=re.compile(r'(hodin|minut|sekund|vteřin|láhv|lahv|kap[ek]|osob|deky|dek[ay]|dávk|lžič|lžíc|tablet|stěn|tras|svíč|baterk|vrstv|noc)',re.I); N_RODU=re.compile(r'(míst|patr|čísl|slov|procent|okn|stlačen)',re.I)
def des(c,rod):
    a,_,b=c.partition(',')
    if not b: return cislo(a,rod)
    nul=len(b)-len(b.lstrip('0')); r=('nula '*nul)+(cislo(b,'z') if b.strip('0') else '')
    return cislo(a,'z')+(' celá ' if int(a) in(0,1) else ' celé ' if int(a)<5 else ' celých ')+r.strip()
def tvar(c,j):
    r=J[j]
    if ',' in c: return des(c,r[0])+' '+r[4]
    n=int(c); return cislo(n,r[0])+' '+(r[1] if n==1 else r[2] if n in(2,3,4) else r[3])
JV='|'.join(sorted(map(re.escape,J),key=len,reverse=True))
C=r'\d+(?:,\d+)?'
RAD=['nultý','první','druhý','třetí','čtvrtý','pátý','šestý','sedmý','osmý','devátý','desátý','jedenáctý','dvanáctý','třináctý','čtrnáctý']
G={'jeden':'jednoho','jedna':'jedné','dva':'dvou','dvě':'dvou','tři':'tří','čtyři':'čtyř','pět':'pěti','šest':'šesti','sedm':'sedmi','osm':'osmi','devět':'devíti','deset':'deseti','dvacet':'dvaceti','třicet':'třiceti','čtyřicet':'čtyřiceti','sto':'sta','set':'set'}
def druhy_pad(t):
    """„do dva až osm stupňů“ -> „do dvou až osmi stupňů“"""
    def gen(w): return G.get(w) or (w+'i' if w.endswith(('náct','desát')) else w)
    slova=set(G)|set(JEDN)|set(DES[2:])
    def f(m):
        w=m[2].split(' '); return m[1]+' '+' '.join(gen(x) for x in w)
    c='(?:'+'|'.join(sorted(slova,key=len,reverse=True))+')'
    t=re.sub(rf'\b([Dd]o|[Oo]d|[Kk]olem|[Oo]kolo|[Bb]ěhem|[Zz]|[Bb]ez) ({c}(?: (?:až )?{c})*)\b(?! (?:celá|celé|celých|tisíc|tisíce))',f,t)
    return re.sub(r'(dvou|tří|čtyř) (litry|metry|stupně|dny|gramy|kilogramy|kilometry|centimetry|hodiny|minuty|měsíce|týdny|vteřiny|sekundy|wattů)\b',lambda m:m[1]+' '+{'litry':'litrů','metry':'metrů','stupně':'stupňů','dny':'dnů','gramy':'gramů','kilogramy':'kilogramů','kilometry':'kilometrů','centimetry':'centimetrů','hodiny':'hodin','minuty':'minut','měsíce':'měsíců','týdny':'týdnů','vteřiny':'vteřin','sekundy':'sekund'}.get(m[2],m[2]),t)
def linky(m):
    t=re.sub(r'\D','',m[0])
    if len(t)==3: return cislo(t)
    if t=='1239': return 'dvanáct třicet devět'
    if t=='4201210': return 'plus čtyři sta dvacet, dvanáct deset'
    return ', '.join(' '.join(JEDN[int(c)] for c in t[i:i+3]) for i in range(0,len(t),3))
def cti(t):
    t=t.replace('\u00a0',' ').replace('\u202f',' ')
    t=re.sub(r'/l\b',' na litr',t); t=re.sub(r'/(den|osobu|hod)\b',r' na \1',t)
    t=re.sub(r'\+420 1210|\b1239\b|\b116 1(?:11|23)\b|\b800 157 157\b|\b\+?\d{3} \d{3} \d{3}\b',linky,t)
    t=re.sub(r'\b(\d{1,3}) (\d{3})\b',lambda m:m[1]+m[2],t)
    t=re.sub(r'\b([Pp]odle|[Oo]d|[Zz]|[Dd]le) MV ČR\b',r'\1 ministerstva vnitra',t)
    t=re.sub(r'\b([Vv]) ČR\b',r'\1 Česku',t)
    # samohláska s čárkou nesmí stát sama, hlas by ji četl jako „dlouhé á“
    for a,b in {'SMS':'esemeska','MV ČR':'ministerstvo vnitra','AED':'áédé','CO₂':'oxid uhličitý','DAB+':'dab plus','PMR446':'pé em er','PMR':'pé em er','USB-C':'úesbé cé','USB':'úesbé','PET':'pet','QR':'kjú ár','WC':'vé cé','HZS':'hasiči','ČHMÚ':'meteorologové','SZÚ':'Státní zdravotní ústav','CDC':'americké středisko CDC','ČR':'České republiky','EU':'éú','FFP2':'ef ef pé dva','CAT':'cat','LED':'led','kbelík':'kbelík'}.items(): t=re.sub(r'(?<!\w)'+re.escape(a)+r'(?!\w)',b,t)
    t=re.sub(r'\bCO\b','oxid uhelnatý',t); t=re.sub(r'\b[Nn]apř\.','například',t); t=re.sub(r'\btzv\.','takzvaný',t); t=re.sub(r'\batd\.','a tak dále',t)
    t=re.sub(r'\b(\d{1,2}):(\d{2})\b',lambda m:cislo(m[1],'z')+' hodin '+(cislo(m[2],'z') if int(m[2]) else ''),t)
    t=re.sub(r'\b(\d{1,2})\. (?=(?:až|pat|typu|stupn|den|dn|hodin|týd|led|úno|bře|dub|kvě|červ|srp|zář|říj|lis|pro)\w*)',lambda m:{'patř':'','typu':''}.get('','')+poradi(m,t)+' ',t)
    t=re.sub(rf'({C})\s*[–-]\s*({C})krát',lambda m:cislo(m[1])+' až '+cislo(m[2])+'krát',t)
    t=re.sub(rf'({C})\s?×',lambda m:des(m[1],'m').replace('jeden','jednou')+('' if m[1]=='1' else 'krát'),t)
    t=re.sub(rf'({C})\s*(?:[–-]|až)\s*({C})\s?({JV})(?![\w²])',lambda m:des(m[1],J[m[3]][0])+' až '+tvar(m[2],m[3]),t)
    t=re.sub(rf'({C})\s*/\s*({C})\s?({JV})(?![\w²])',lambda m:des(m[1],J[m[3]][0])+' nebo '+tvar(m[2],m[3]),t)
    t=re.sub(rf'({C})\s?({JV})(?![\w²])',lambda m:tvar(m[1],m[2]),t)
    def hole(m):
        za=t2[m.end():m.end()+14]; rod='z' if Z_RODU.match(za.strip()) else 'n' if N_RODU.match(za.strip()) else 'm'; return des(m[0],rod)
    t2=re.sub(rf'({C})\s*[–-]\s*(?={C})',r'\1 až ',t); t=re.sub(C,hole,t2)
    t=t.replace(' × ',' krát ').replace('≥','nejméně ').replace('≤','nejvýš ').replace('<','méně než ').replace('>','více než ').replace(' = ',' je ').replace(' + ',' plus ').replace('%',' procent')
    t=re.sub(r'\s*[/]\s*',' nebo ',t); t=re.sub(r'\s*[(]\s*',', ',t); t=re.sub(r'\s*[)]',',',t); t=re.sub(r'\s[–—]\s',', ',t); t=re.sub(r'[„“"_*•]',' ',t)
    t=re.sub(r',\s*([.,;:!?])',r'\1',t); t=re.sub(r'\bV (?=čtrnáct|čtyři|dva|dvě|dvan|tři)','Ve ',t); return druhy_pad(re.sub(r'\s+',' ',t).strip(' ,'))
def poradi(m,t):
    n=int(m[1]); za=t[m.end():m.end()+6]; s=RAD[n] if n<len(RAD) else cislo(n)
    if za.startswith(('patra','typu','stup','dne','týdne')): return s[:-1]+'ého' if s.endswith('ý') else s+'ho'
    if za.startswith(('patř','dni')): return s[:-1]+'ém' if s.endswith('ý') else s+'m'
    if za.startswith('hodin'): return (s[:-1]+'é' if s.endswith('ý') else s)
    return s
def klic(t):
    """Stejný výpočet je v web/hlas.js (cyrb53). Podle něj prohlížeč najde nahrávku."""
    a,b=0xdeadbeef,0x41c6ce57; M=0xffffffff; im=lambda x,y:(x*y)&M
    d=t.encode('utf-16-le')
    for i in range(0,len(d),2):
        c=d[i]|d[i+1]<<8; a=im(a^c,2654435761); b=im(b^c,1597334677)
    a=im(a^(a>>16),2246822507)^im(b^(b>>13),3266489909); b=im(b^(b>>16),2246822507)^im(a^(a>>13),3266489909)
    return format(4294967296*(2097151&b)+a,'x')
if __name__=='__main__':
    for x in ['Inzulin uložte do 2–8 °C. Přes 30 °C vydrží nejdéle 28 dní.','Na pití 2–3 l na osobu.','Volejte 112, 155 nebo +420 1210. Únik plynu 1239.','Přidejte 2 kapky/l a čekejte 30 min.','Každých 7–10 m změňte směr.','Blackout: 1. až 3. den','0,5 kWh/den','116–121 °C','Do 1. patra, v 1. patře, diabetik 1. typu','2 100 ml','869,40–869,65 MHz','Linka 116 123','100–120krát za minutu','CO zabíjí bez zápachu.','V 14:35.','9/12 V','3× denně 1 l','21 minut','2 stěny a 2 lidé']: print(x,'→',cti(x))
