// Zkouška hledání běžnou řečí: node test_hledani.mjs   (jen při vývoji, Archa sama Node nepotřebuje)
import {readFileSync,readdirSync} from 'node:fs'
import {hledejMistni,proKnihovnu} from './web/hledani.js'
const J=f=>JSON.parse(readFileSync(new URL(f,import.meta.url),'utf8'))
const P=[]
for(const f of readdirSync(new URL('data/pomoc/',import.meta.url)))for(const[id,u]of Object.entries(J('data/pomoc/'+f)))P.push({n:u.nadpis,t:[u.veta,...(u.kroky||[]).map(k=>k.t),...(u.nikdy||[])].join(' '),kam:'#pomoc/'+id,plus:5})
for(const p of J('data/plany.json'))P.push({n:p.nazev,t:p.popis+' '+p.kdy+' '+JSON.stringify(p.faze)+JSON.stringify(p.cisla),kam:'#plan/'+p.id,plus:3})
for(const o of J('data/opravy.json'))P.push({n:o.nazev+' '+o.zarizeni,t:o.skupina+' '+o.uvod,kam:'#oprava/'+o.id,plus:2})
P.push({n:'Nejbližší nemocnice, hasiči a lékárna na mapě',t:'',kam:'#mapa/nejblizsi',plus:0})
const app=readFileSync(new URL('web/app.js',import.meta.url),'utf8'),kr=app.match(/const KRATKE=\[(.*?)\]/)[1]
const g=J('../../aplikace/guides.json');for(const n of Array.isArray(g)?g:g.guides||Object.values(g)[0])if(kr.includes("'"+n.id+"'"))P.push({n:n.title,t:n.intro+' '+n.steps.join(' '),kam:'#postup/'+n.id,plus:1})
const fraze=J('data/fraze.json')
// [co člověk napíše, co musí být mezi prvními třemi]
const V=[
// věty, které nikdo předem neladil (druhá a třetí sada)
['tatínek má modrý obličej a chrčí',/nereaguje/],['holčička strčila prst do zásuvky',/elektrina/],['malej se zakuckal rohlíkem',/zdravi-dus/],['po medu mi nateklo celý obličej',/alergie/],['odešla jí voda',/porod/],['visí kabely ze sloupu',/draty/],['smrdí to jako zkažená vejce',/ohen-plyn/],['nechce se mi žít',/strach-krize/],['muž mě uhodil',/nasili/],['zmrzly mi prsty',/podchlazeni/],['kde je nejbližší nemocnice',/mapa/],['děda neví kde je',/zmateny/],['babička nemluví',/mrtvice/],['auto na mě spadlo',/zavaleni/],['nabít telefon',/nouzova-elektrina/],['vnuk boural',/podvod-telefon/],
// slova zkušebních postav
['dítě spolklo prášky',/zdravi-otrava/],['napila se sava',/zdravi-otrava/],['spolkl baterku',/zdravi-otrava/],['včela mě píchla otíká mi krk',/zdravi-alergie/],['otekl mi jazyk po oříškách',/zdravi-alergie/],['má křeče a pěna u pusy',/zdravi-krece/],['epilepsie záchvat',/zdravi-krece/],['dítě křeče horečka',/krece-dite/],['rodím doma',/zdravi-porod/],['praskla mi voda',/zdravi-porod/],['krvácím těhotná',/zdravi-porod/],['táta se složil',/nereaguje/],['soused zkolaboval',/nereaguje/],['soused se zhroutil lapá po dechu',/nereaguje|ozivovani/],['masáž srdce',/ozivovani/],['resuscitace',/ozivovani|resuscitace/],['chcu se zabít',/strach-krize/],['nechci žít',/strach-krize/],['manžel mě bije',/nasili/],['někdo se dobývá do bytu',/podvod-dvere/],['píská detektor co',/ohen-co/],['našel jsem granát',/miny/],['je atomovka',/radiace/],['bouří z letadel',/vybuchy/],['rozbitá hlava',/krvaceni/],['spálil jsem si ruku',/popalenina/],['zlomená noha',/zlomenina/],['uštkla mě zmije',/ustknuti/],['mám zimu v bytě',/teplo/],['nejde internet',/zprav|mesh/],['co s kočkou při evakuaci',/odejit-zvire/],['střep v ruce',/krvaceni/],['sklo v ruce',/krvaceni/],['bouchlo to a mám střep v ruce',/krvaceni/],['dráty na plotě',/draty/],['spadlo elektrické vedení',/draty/],['spadly dráty',/draty/],['kopla mě elektrika',/elektrina/],['manželka kopla elektřina',/elektrina/],['proud ji kopnul',/elektrina/],['otrávená voda',/voda-pitna/],['prý otrávili vodu',/voda-pitna/],['mobilizace',/dezinformace|zpravy/],['hoax telegram',/zpravy/],['pálí mě na prsou',/zdravi-hrud/],['bolí mě kyčel',/pad/],['dala jsem kód z esemesky',/podvod-stalo/],['řekla jsem pin',/podvod-stalo/],['pískání',/ohen-co|pristroj/],['píská kyslík',/pristroj/],['kojenec se dusí',/duseni-kojenec/],['miminko modrá',/kojenec/],['dusím se a jsem sám',/duseni-ja/],['generátor',/centrala|ohen-co/],['agregát',/centrala|ohen-co/],['jsem na vozíku hoří',/ohen/],['tlačí mě na hrudi',/hrud/],['telefon nejde dovolat',/pomoc-nejde/],['pečovatelka nepřišla',/pecujici/],
['nejde elektřina',/proud/],['nejde proud a nevím co dělat',/proud/],['zhaslo světlo v celém domě',/proud/],['nesvítí',/proud/],['cítím plyn',/ohen|plyn/],['smrdí tu plyn',/ohen|plyn/],['bolí nás všechny hlava',/ohen|kour|plyn/],
['je mi zima',/teplo|zima/],['netopí topení',/teplo/],['došly mi léky',/lek/],['kde vezmu vodu',/voda/],['neteče voda',/voda/],['nejde spláchnout záchod',/zachod|wc/],
['babička upadla a nemůže vstát',/zdravi/],['spadla jsem',/zdravi/],['bolí mě na hrudi',/hrud|zdravi/],['nedýchá',/zdravi|resus/],['teče mu krev z ruky',/krv|zdravi/],['dusí se jídlem',/zdravi|dus/],
['soused neotvírá',/soused/],['máma nezvedá telefon',/nezveda|blizci/],['uvízl jsem ve výtahu',/vytah/],['houká siréna',/siren|odejit/],['stoupá voda v řece',/povod|odejit|voda/],['musím opustit byt',/odejit|evaku/],
['volal mi někdo z banky',/podvod/],['zvoní cizí člověk u dveří',/podvod/],['bojím se, jsem sama',/strach/],['nemůžu se dovolat na 155',/pomoc-nejde|volat/],['mám maso v mrazáku, je dobré?',/lednice|dny|jidlo/],['co je pravda ve zprávách',/zpravy|dezinf/],['padají bomby',/letecky/],['jak se připravit na blackout',/pripravit|proud|blackout/],['babičce je horko a je zmatená',/vedro|horko|zdravi/]
]
let zle=0;for(const[q,r]of V){const h=hledejMistni(q,P,fraze).slice(0,3).map(x=>x.kam),ok=h.some(k=>r.test(k)),prvni=r.test(h[0]||'');if(!ok)zle++;console.log(ok?(prvni?'ok ':'2.-3.'):'CHYBA',q,'→',h.join('  '),'| kniha:',proKnihovnu(q))}
const ids=new Set(P.map(p=>p.kam)),mrtve=fraze.filter(([,k])=>!ids.has(k)).map(x=>x[1]);console.log(V.length-zle+'/'+V.length,'fráze bez cíle:',[...new Set(mrtve)].join(' '))
// Zprávy: konec výstrahy, důležitost, stejná událost u dvou redakcí
import assert from 'node:assert'
import {skoncila,dulezita,takePise,roztrid} from './web/zpravy.js'
const zp=(nazev,zdroj,vydano='2026-12-23T09:00:00Z',popis='')=>({nazev,zdroj,vydano,popis}),v=zp('Výstraha: Silný vítr, od 24. 12. 03:00 do 24. 12. 12:00','ČHMÚ')
assert.equal(skoncila(v,Date.parse('2026-12-24T06:00:00Z')),false);assert.equal(skoncila(v,Date.parse('2026-12-24T14:00:00Z')),true)
assert.equal(skoncila(zp('Výstraha: Mráz, od 31. 12. 18:00 do 1. 1. 09:00','ČHMÚ','2026-12-31T09:00:00Z'),Date.parse('2026-12-31T20:00:00Z')),false)
assert(dulezita(zp('V kuřecích řízcích se našla salmonela','ČT24')));assert(!dulezita(zp('Bramborový salát známe už ze 17. století','iROZHLAS')))
assert.deepEqual(takePise(zp('Mezi Ruskem a Ukrajinou začalo příměří','ČT24 (Česká televize)'),[zp('Příměří mezi Ruskem a Ukrajinou začalo platit','České noviny (ČTK)')]),['České noviny'])
assert.equal(roztrid([v],[{nazev:'ČHMÚ',druh:'urad'}],0).urad.length,1);console.log('zprávy OK')
process.exit(zle||mrtve.length?1:0)
