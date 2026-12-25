// ARCHA – hlavní aplikace. Vše běží z místního počítače, bez internetu.
import {pomoc,nacti,rozdelane,proHledani,zdravotni,DLAZDICE} from '/web/pomoc.js'
import {tlacitko as cteci,pomaleji} from '/web/hlas.js'
import {slozit,hledejMistni,proKnihovnu} from '/web/hledani.js'
import {roztrid,takePise} from '/web/zpravy.js'
export const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)]
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
export const ik=n=>`<svg aria-hidden="true"><use href="/web/ikony.svg#${n}"/></svg>`
/** Uložená hodnota. Když má jiný tvar, než čekáme (poškozené úložiště), platí výchozí. */
export const cti=(k,d)=>{try{const v=JSON.parse(localStorage.getItem('archa:'+k))??d;return d==null||Array.isArray(v)===Array.isArray(d)&&typeof v===typeof d?v:d}catch{return d}}
let receno=false
export const uloz=(k,v)=>{try{localStorage.setItem('archa:'+k,JSON.stringify(v));return true}catch{if(!receno&&k!=='rozdelano'){receno=true;rekni('Prohlížeč nepovolil uložení. Změna se po zavření ztratí.')}return false}}
export const api=async(p,o)=>{const r=await fetch(p,o);if(!r.ok)throw Error(p+' '+r.status);return r.json()}
const cislo=n=>Number(n).toLocaleString('cs-CZ'), datum=s=>new Date(s).toLocaleDateString('cs-CZ',{day:'numeric',month:'numeric',year:'numeric'})
export const delka=m=>m<950?Math.round(m/10)*10+' m':(m/1000).toLocaleString('cs-CZ',{maximumFractionDigits:m<20000?1:0})+' km'
export const smer=a=>['sever','severovýchod','východ','jihovýchod','jih','jihozápad','západ','severozápad'][Math.round(a/45)%8]
let casOzn;export function rekni(t){$('#oznameni').textContent=t;clearTimeout(casOzn);casOzn=setTimeout(()=>$('#oznameni').textContent='',4500)}
const koren=$('#obsah')
/** Verze uložená v telefonu nebo prohlížeči (obsah/mobil). Nemá server, celou Wikipedii ani trasy. */
export const MOBIL='mobil' in document.documentElement.dataset
const ulozeni=()=>import('/web/ulozeni.js')
export const DOMOV={n:'Praha',o:'výchozí',x:14.42139,y:50.08747}
export const domov=()=>cti('domov',null)||DOMOV
const radek=(ico,b,s,at)=>`<${/href=/.test(at)?'a':'button'} class="radek" ${at}>${ik(ico)}<span><b>${esc(b)}</b>${s?`<small>${esc(s)}</small>`:''}</span>${ik('chevron-right')}</${/href=/.test(at)?'a':'button'}>`
export const seznam=r=>`<ul class="seznam">${r.map(x=>`<li>${x}</li>`).join('')}</ul>`
const hlava=(t,p)=>`<div class="hlava"><h1>${esc(t)}</h1>${p?`<p class="uvod">${esc(p)}</p>`:''}</div>`
const clanek=(k,c)=>'#clanek/'+k+'/'+encodeURIComponent(c)
const wiki=t=>clanek('wiki',t.replaceAll(' ','_'))

const NAV=[['domu','Začátek','house'],['radio','Rádio','radio'],['plany','Plány','shield'],['mapa','Mapa','map'],['znalosti','Knihy a návody','library'],['moje','Moje rodina','users']]
const KNIHA={wiki:['Wikipedie','book-open'],zdravi:['WikiSkripta: zdraví','heart-pulse'],ifixit:['iFixit: opravy','wrench'],knihy:['Wikiknihy','book-open']}
const SKUPINY={blackout:'Nejde proud',zdravi:'Zranění a nemoc',preziti:'Voda, jídlo, počasí',valka:'Válka a útok',spojeni:'Zprávy a spojení'}
const IKONY={valka:'siren',blackout:'zap-off',preziti:'droplet',zdravi:'bandage',spojeni:'radio-tower'}
let fraze=[],stav,plany=[],navody=[],opravy=[],zarizeni=[],uklid=()=>{}
// Kratší postupy z původní Archy, které nejsou samozřejmost
const KRATKE=['resuscitace','krvaceni','pocasi','ukryti','podchlazeni','omrzliny','kour','plyn','generator','sirena','ztraceni','pristresipriroda','lednice','nalez','pristroj','uzaver','sifon','wc','okno']

// ---------- hledání ----------
const CISLA=[['112','Tísňová linka EU, i bez SIM karty'],['155','Záchranná služba'],['150','Hasiči'],['158','Policie ČR'],['1239','Únik plynu'],['+420 1210','Horská služba'],['156','Městská policie']]
function mistni(q){
 const P=[
  {n:'Nejbližší nemocnice, hasiči a lékárna na mapě',t:'',kam:'#mapa/nejblizsi',plus:0,r:()=>radek('map-pin','Nejbližší pomoc na mapě','Nemocnice, hasiči, policie, lékárna','href="#mapa/nejblizsi"')},
  ...proHledani().map(([n,t,kam])=>({n,t,kam,plus:5,r:()=>radek('shield-check',n,'Provedeme vás krok za krokem',`href="${kam}"`)})),
  ...plany.map(p=>({n:p.nazev,t:p.popis+' '+p.kdy+' '+JSON.stringify(p.faze)+JSON.stringify(p.cisla),kam:'#plan/'+p.id,plus:3,r:()=>radek(IKONY[p.skupina],p.nazev,'Krizový plán. '+p.popis,`href="#plan/${p.id}"`)})),
  ...opravy.map(o=>({n:o.nazev+' '+o.zarizeni,t:o.skupina+' '+o.uvod,kam:'#oprava/'+o.id,plus:2,r:()=>radek('wrench',o.nazev,'Česky, '+o.kroky.length+' kroků s fotkami',`href="#oprava/${o.id}"`)})),
  ...navody.filter(g=>KRATKE.includes(g.id)).map(g=>({n:g.title,t:g.intro+' '+g.steps.join(' '),kam:'#postup/'+g.id,plus:1,r:()=>radek('clipboard-list',g.title,'Krátký postup',`href="#postup/${g.id}"`)}))
 ]
 const c=CISLA.filter(c=>q.length>1&&(c[0].includes(q)||slozit(c[1]).includes(slozit(q)))).map(c=>radek('phone',c[0],c[1],'href="#cisla"'))
 return [...c,...hledejMistni(q,P,fraze).slice(0,6).map(x=>x.r())].slice(0,7)
}
/** Hledání se může splést. Tohle nad výsledky platí vždycky. */
const SPECHA='<p class="specha">Jde o život? Volejte <a href="tel:155">155</a> nebo <a href="tel:112">112</a>. <a href="#pomoc/zdravi">Ukázat první pomoc</a></p>'
/** Nic se nenašlo: člověk nesmí skončit na prázdné stránce. */
const dlazdice=()=>`<h3>Vyberte, co se děje</h3>${seznam(DLAZDICE.map(([k,i,n,p])=>radek(i,n,p,`href="#pomoc/${k}"`)))}`
const titulek=r=>r.cs&&r.cs!=='→'?r.cs:r.titul
const zkrat=t=>!t||/[.!?]$/.test(t)?t:t.replace(/\s+\S*$/,'')+'…'
const vysledek=r=>`<a class="radek" href="${clanek(r.kniha,r.cesta)}">${ik(KNIHA[r.kniha][1])}<span><b>${esc(titulek(r))}</b><small>${esc(zkrat(r.uryvek)||(r.cs?r.titul:''))}</small></span>${ik('chevron-right')}</a>`
function hledani(kam,{knihy,kde,text='Co potřebujete zjistit?',ph='Napište vlastními slovy, třeba: nejde proud'}={}){
 kam.innerHTML=`<div class="hledani">${ik('search')}<input class="pole" type="search" autocomplete="off" aria-label="${esc(text)}" placeholder="${esc(ph)}"></div><p class="skryty" role="status"></p><div class="vysledky"></div>`
 const i=$('input',kam),v=$('.vysledky',kam);let t,poradi=0
 const hledej=async()=>{
  const q=i.value.trim(),ja=++poradi;if(q.length<2){v.innerHTML='';return}
  const mi=knihy?[]:mistni(q);let h=(knihy?'':SPECHA)+(knihy?'':mi.length?`<h3>Rady Archy</h3><p>Není to ono? <a href="#domu">Vyberte, co se děje</a></p>${seznam(mi)}`:dlazdice())
  v.innerHTML=h
  try{
   const d=await api('/api/hledat?q='+encodeURIComponent(knihy?q:proKnihovnu(q))+(knihy?knihy.map(k=>'&k='+k).join('')+'&n=20':'&n=5'));if(ja!==poradi)return;if(!knihy&&proKnihovnu(q)!==q)d.mista=await api('/api/mista?q='+encodeURIComponent(q)).catch(()=>[])
   if(!knihy&&d.mista.length)h+=`<h3>Na mapě</h3>${seznam(d.mista.map(m=>radek('map-pin',m.n,m.o,`href="#mapa/${m.y.toFixed(5)},${m.x.toFixed(5)},${m.z}"`)))}`
   for(const k of Object.keys(d.knihy))if(d.knihy[k].length)h+=`<h3>${KNIHA[k][0]}</h3>${seznam((k==='knihy'&&!knihy?d.knihy[k].slice(0,2):d.knihy[k]).map(vysledek))}`
   v.innerHTML=h||'<p class="prazdno">Nic jsme nenašli. Zkuste jedno slovo.</p>';const n=$$('.radek',v).length;$('[role=status]',kam).textContent=h&&n?'Nalezeno: '+n:'Nic jsme nenašli.'
  }catch{v.innerHTML=h+'<p class="prazdno">'+(MOBIL?'Hledání míst teď nejde.':'Hledání v knihovně neodpovídá. Zkontrolujte, že je na počítači otevřené okno Archy.')+'</p>'}
 }
 i.oninput=()=>{clearTimeout(t);t=setTimeout(hledej,350)}
 i.onkeydown=e=>{if(e.key==='Enter'){clearTimeout(t);hledej()}}
 return i
}
// Našeptávač obcí a ulic
export function naseptavac(kam,vyber,{ph='Obec nebo ulice, obec',hodnota='',popis='Místo'}={}){
 kam.classList.add('misto');kam.innerHTML=`<input class="pole" type="search" autocomplete="off" aria-label="${esc(popis)}" placeholder="${esc(ph)}" value="${esc(hodnota)}"><div class="naseptavac"></div>`
 const i=$('input',kam),s=$('.naseptavac',kam);let t,data=[]
 const zvol=m=>{if(!m)return;i.value=m.n;s.innerHTML='';vyber(m)}
 i.oninput=()=>{clearTimeout(t);const q=i.value.trim(),g=q.match(/^(\d{2}[.,]\d+)[\s,;]+(\d{1,2}[.,]\d+)$/)
  if(g)data=[{n:q,o:'souřadnice',y:+g[1].replace(',','.'),x:+g[2].replace(',','.'),z:15}],s.innerHTML=polozky()
  else if(q.length<2)s.innerHTML='';else t=setTimeout(async()=>{data=await api('/api/mista?q='+encodeURIComponent(q)).catch(()=>[]);if(i.value.trim()===q)s.innerHTML=polozky()||'<p class="poz" style="padding:.2rem .9rem">Takové místo v mapě není.</p>'},140)}
 const polozky=()=>data.map((m,j)=>`<button class="radek" type="button" data-j="${j}">${ik('map-pin')}<span><b>${esc(m.n)}</b><small>${esc(m.o)}</small></span></button>`).join('')
 s.onclick=e=>zvol(data[e.target.closest('button')?.dataset.j]);i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();zvol(data[0])}if(e.key==='Escape')s.innerHTML=''}
 s.onpointerdown=e=>e.preventDefault();kam.addEventListener('focusout',e=>{if(!kam.contains(e.relatedTarget))setTimeout(()=>{if(!kam.contains(document.activeElement))s.innerHTML=''},250)});return i
}

// ---------- rádio ----------
const PROUDY={'Radiožurnál':'radiozurnal','Plus':'plus','Dvojka':'dvojka'}
const nejlepsi=(r,st)=>r.find(v=>v.stanice===st)
const zvuk=$('#zvuk')
function hraj(st){
 if(!zvuk.paused&&zvuk.dataset.st===st){zvuk.pause();zvuk.removeAttribute('src');stavZvuku();return}
 zvuk.dataset.st=st;zvuk.src='https://rozhlas.stream/'+PROUDY[st]+'_mp3_128.mp3';rekni('Připojuji '+st+' přes internet…')
 zvuk.play().then(()=>rekni('Hraje '+st)).catch(()=>rekni('Internetové vysílání nejde. Nalaďte frekvenci na rádiu na baterie nebo v autě.'))
 stavZvuku()
}
function stavZvuku(){$$('[data-hraj]').forEach(b=>{const h=!zvuk.paused&&zvuk.dataset.st===b.dataset.hraj;b.innerHTML=ik(h?'square':'play')+(h?'Zastavit':'Pustit přes internet')})}
zvuk.onplay=zvuk.onpause=stavZvuku
zvuk.onerror=()=>{if(zvuk.getAttribute('src'))rekni('Internetové vysílání nejde. Nalaďte frekvenci na rádiu na baterie nebo v autě.')}
const kmit=f=>esc(f)+'<small>MHz</small>'
function nastavDomov(kam,pak){naseptavac(kam,m=>{uloz('domov',{n:m.n+(m.o.startsWith('ulice')?', '+m.o.slice(8):''),x:m.x,y:m.y});rekni('Domov nastaven: '+m.n);pak()},{ph:'Vaše obec, např. Tábor',popis:'Vaše obec'})}

// Stáří zprávy slovy. Datum samo o sobě člověk ve stresu přehlédne.
function stari(d){
 const h=(Date.now()-new Date(d))/36e5,n=Math.floor(h/24)
 return (h<1?'méně než hodinu stará':h<24?`stará ${Math.round(h)} h`:n===1?'stará jeden den':n<5?`stará ${n} dny`:`stará ${n} dní`)+' ('+datum(d)+')'
}
async function radio(){
 const d=domov(),r=await api(`/api/radio?x=${d.x}&y=${d.y}`),R=nejlepsi(r,'Radiožurnál'),stanice=['Plus','Dvojka','Vltava'],reg=r.find(v=>!['Radiožurnál','Plus','Dvojka','Vltava','Rádio Praha'].includes(v.stanice))
 const [arch,zdr]=await Promise.all([api('/api/archiv').catch(()=>({polozky:[]})),api('/api/zdroje').catch(()=>[])]),zpravy=arch.polozky.filter(p=>p.sekce==='zpravy'&&p.dostupne),T=roztrid(zpravy,zdr)
 const zpr=z=>{const i=takePise(z,zpravy);return radek(z.nazev.startsWith('Výstraha:')?'triangle-alert':'newspaper',(z.konec?'Už skončila. ':'')+z.nazev,z.zdroj+', '+stari(z.vydano)+(i.length?'. Píše o tom i '+i.join(', '):''),`href="#dokument/${z.id}"`)}
 const oddilZprav=(n,uv,l,kolik)=>{const d=l.filter(z=>z.dulezita),o=l.filter(z=>!z.dulezita),v=d.slice(0,kolik),zb=[...d.slice(kolik),...o].slice(0,30);return l.length?`<h3 class="druh">${n}</h3><p class="poz">${uv}</p>${seznam(v.map(zpr))}${zb.length?`<details class="dalsi-zpravy"><summary>${v.length?'Ostatní':'Ukázat'} (${zb.length})</summary>${seznam(zb.map(zpr))}</details>`:''}`:''}
 koren.innerHTML=hlava('Rádio','Když nejde internet ani televize, oficiální informace uslyšíte na Českém rozhlase. Stačí rádio na baterie nebo autorádio.')+
 `<section class="ladeni"><div><p class="kde">Radiožurnál, ${esc(d.n)}</p><p class="kmitocet">${kmit(R.f)}</p><p class="kde">Vysílač ${esc(R.misto)} (${esc(R.mesto)}), ${R.km} km</p><div class="rada" style="margin-top:1.3rem"><button class="tl" data-hraj="Radiožurnál"></button><button class="tl tichy" id="jinam">Změnit místo</button></div><div id="kde" hidden style="margin-top:.8rem;color:var(--ink)"></div></div>
 <div class="dalsi">${[...stanice.map(s=>nejlepsi(r,s)),reg].filter(Boolean).map(v=>`<div><span>${esc(v.stanice)}<br><small class="kde">${esc(v.misto)}, ${v.km} km</small></span><b class="mono">${esc(v.f)}</b></div>`).join('')}</div></section>
 <section class="oddil"><h2>Když na frekvenci nic není</h2><ol class="body"><li>Zkuste další řádek v tabulce níže. Silné vysílače na kopcích pokryjí i sto kilometrů, menší městské jen okolí.</li><li>Vytáhněte anténu naplno a postavte se k oknu nebo ven. V paneláku pomůže i metr vedle.</li><li>Autorádio má lepší příjem než přenosné. Poslouchejte se zapnutým příslušenstvím, ne s motorem v garáži.</li><li>Poslouchejte v celou hodinu, kdy začínají zprávy. Mezitím rádio vypněte a šetřete baterie.</li></ol></section>
 <section class="oddil"><h2>Všechny vysílače od nejbližšího</h2><input class="pole" type="search" id="fm" aria-label="Filtrovat vysílače" placeholder="Stanice nebo město" style="max-width:26rem"><div class="posun" style="margin-top:.8rem"><table><thead><tr><th>MHz</th><th>Stanice</th><th>Vysílač</th><th>Vzdálenost</th></tr></thead><tbody id="tab"></tbody></table></div><button class="tl" id="vic" style="margin-top:1rem">Ukázat všechny</button></section>
 <section class="oddil"><h2>Vysílačky PMR446</h2><p class="uvod">Kapesní vysílačky bez licence. V zástavbě počítejte se stovkami metrů, z kopce na kopec s jednotkami kilometrů. Domluvte si kanál a čas předem. Hovor slyší každý.</p><div class="posun"><table style="max-width:40rem"><thead><tr><th>Kanál</th><th>MHz</th><th>Kanál</th><th>MHz</th></tr></thead><tbody>${[1,2,3,4,5,6,7,8].map(k=>`<tr><td>${k}</td><td class="mono">${(446.00625+.0125*(k-1)).toFixed(5).replace('.',',')}</td><td>${k+8}</td><td class="mono">${(446.00625+.0125*(k+7)).toFixed(5).replace('.',',')}</td></tr>`).join('')}</tbody></table></div></section>
 ${plany.some(p=>p.skupina==='spojeni')?`<section class="oddil"><h2>Spojení bez sítí</h2>${seznam(plany.filter(p=>p.skupina==='spojeni').map(planRadek))}</section>`:''}
 ${MOBIL?'<section class="oddil"><h2>Zápisník</h2><a class="tl" href="#list/radio">List „Co hlásí rádio“ k vytištění</a></section>':`<section class="oddil"><h2>Uložené zprávy</h2><p class="uvod"><b>Co platí teď, řekne jen rádio.</b> Tohle jsou starší zprávy, které se stihly stáhnout. U každé vidíte, kdo ji vydal a jak je stará. Zpráva starší než jeden den už nemusí platit.</p><div class="rada" style="margin:.9rem 0"><button class="tl" id="stahni">${ik('download')}Stáhnout nové, dokud jde internet</button><a class="tl" href="#list/radio">${ik('printer')}List „Co hlásí rádio“</a></div>${oddilZprav('Píšou to přímo úřady','Nejspolehlivější, co tu je. I tak se dívejte, jak je zpráva stará.',T.urad,6)}${oddilZprav('Píšou to redakce','Český rozhlas, Česká televize a ČTK. Když totéž píše víc redakcí, mohly to převzít z jednoho místa. Není to dvojí potvrzení.',T.redakce,6)}${oddilZprav('Co prověřili ověřovatelé','Kolovalo to po internetu a někdo to prověřil. Čtěte i shrnutí, samotný nadpis může lež jen opakovat.',T.overeni,5)}</section>`}`
 stavZvuku();let vse=false
 const kresli=()=>{const q=slozit($('#fm').value),f=r.filter(v=>slozit(v.stanice+' '+v.mesto+' '+v.misto).includes(q));$('#tab').innerHTML=f.slice(0,vse||q?999:12).map(v=>`<tr><td class="mono"><b>${esc(v.f)}</b></td><td>${esc(v.stanice)}</td><td>${esc(v.mesto)}, ${esc(v.misto)}</td><td class="mono">${v.km} km</td></tr>`).join('')||'<tr><td colspan="4">Nic neodpovídá.</td></tr>';$('#vic').hidden=vse||!!q}
 $('#fm').oninput=kresli;$('#vic').onclick=()=>{vse=true;kresli()};kresli()
 $('#jinam').onclick=()=>{const k=$('#kde');k.hidden=false;nastavDomov(k,radio);$('input',k).focus()}
 if($('#stahni'))$('#stahni').onclick=async e=>{const b=e.currentTarget;b.disabled=true;rekni('Stahuji zprávy…');const o=await api('/api/zpravy',{method:'POST'}).catch(()=>null);if(o?.ok){rekni('Zprávy jsou uložené.');radio()}else{rekni('Zprávy se nestáhly. Internet nejspíš nejde, starší zůstaly.');b.disabled=false}}
}

// ---------- plány ----------
const planRadek=p=>radek(IKONY[p.skupina],p.nazev,p.popis,`href="#plan/${p.id}"`)
function planyStranka(f){
 koren.innerHTML=hlava('Krizové plány','Co udělat a v jakém pořadí. Každý plán funguje bez internetu, dá se odškrtávat i vytisknout.')+
 `<div class="rada" role="group" aria-label="Téma"><a class="tl" href="#plany" ${f?'':'aria-current="true"'}>Vše</a>${Object.entries(SKUPINY).map(([k,v])=>`<a class="tl" href="#plany/${k}" ${f===k?'aria-current="true"':''}>${v}</a>`).join('')}</div>`+
 Object.entries(SKUPINY).filter(([k])=>!f||f===k).map(([k,v])=>`<section class="oddil"><h2>${v}</h2><div class="sloupce">${plany.filter(p=>p.skupina===k).map(p=>`<div style="border-top:1px solid var(--linka)">${planRadek(p)}</div>`).join('')}</div></section>`).join('')+
 (f?'':`<section class="oddil"><h2>Krátké postupy</h2><div class="sloupce">${navody.filter(g=>KRATKE.includes(g.id)).map(g=>`<div style="border-top:1px solid var(--linka)">${radek('clipboard-list',g.title,'',`href="#postup/${g.id}"`)}</div>`).join('')}</div></section>`)
}
function planDetail(id){
 const p=plany.find(x=>x.id===id);if(!p)return nenalezeno()
 const hot=new Set(cti('postup-'+id,[]));let n=0
 koren.innerHTML=`<article class="plan" data-cteno><p class="bezTisku"><a href="#plany/${p.skupina}">${SKUPINY[p.skupina]}</a></p><h1 style="margin-top:.5rem" data-hlas="${esc(p.nazev)}.">${esc(p.nazev)}</h1><p class="uvod">${esc(p.popis)}</p><p class="kdy" data-hlas>${esc(p.kdy)}</p>
 <div class="rada" style="margin-top:1.1rem">${cteci()}${pomaleji()}<button class="tl" data-tisk>${ik('printer')}Vytisknout</button><button class="tl" id="znovu">Začít znovu</button></div>
 <ol class="faze">${p.faze.map(f=>`<li data-cteno><div><h2 data-hlas="${esc(f.cas)}.">${esc(f.cas)}</h2><div class="bezTisku" style="margin-top:.7rem">${cteci('Přečíst tuto část')}</div></div><ul class="kroky">${f.kroky.map(k=>{const i=n++;return `<li><label><input type="checkbox" value="${i}" ${hot.has(i)?'checked':''}><span data-hlas>${esc(k)}</span></label></li>`}).join('')}</ul></li>`).join('')}</ol>
 ${p.cisla?.length?`<section class="oddil"><h2>Čísla, která se hodí</h2><dl class="hodnoty">${p.cisla.map(c=>`<div><dt>${esc(c.hodnota)}</dt><dd>${esc(c.popis)}</dd></div>`).join('')}</dl></section>`:''}
 ${p.chyby?.length?`<section class="oddil"><h2>Kde lidé chybují</h2><ul class="body">${p.chyby.map(c=>`<li>${esc(c)}</li>`).join('')}</ul></section>`:''}
 ${p.vybaveni?.length?`<section class="oddil"><h2>Co k tomu potřebujete</h2><ul class="body">${p.vybaveni.map(c=>`<li>${esc(c)}</li>`).join('')}</ul></section>`:''}
 ${p.wiki?.length&&stav?.knihy.find(k=>k.id==='wiki')?.clanku?`<section class="oddil bezTisku"><h2>Víc v offline Wikipedii</h2><div class="rada">${p.wiki.map(w=>`<a class="tl" href="${esc(wiki(w))}">${esc(w)}</a>`).join('')}</div></section>`:''}
 ${zdravotni(p.skupina==='zdravi'||p.id==='velke-horko')}<ul class="zdroje"><li>Z čeho plán vychází:</li>${p.zdroje.map(z=>`<li>${esc(z.nazev)}, ${esc(z.url)}</li>`).join('')}</ul></article>`
 $('.faze').onchange=e=>{const i=+e.target.value;e.target.checked?hot.add(i):hot.delete(i);uloz('postup-'+id,[...hot])}
 $('#znovu').onclick=()=>{uloz('postup-'+id,[]);planDetail(id)}
}
function postup(id){
 const g=navody.find(x=>x.id===id);if(!g)return nenalezeno()
 koren.innerHTML=`<article class="plan" data-cteno><p class="bezTisku"><a href="#plany">Krizové plány</a></p><h1 style="margin-top:.5rem" data-hlas="${esc(g.title)}.">${esc(g.title)}</h1><p class="uvod" data-hlas>${esc(g.intro)}</p>
 <div class="rada" style="margin-top:1.1rem">${cteci()}${pomaleji()}<button class="tl" data-tisk>${ik('printer')}Vytisknout</button></div>
 ${g.avoid?.length?`<section class="nikdy"><h2 data-hlas="Tohle nedělejte.">${ik('triangle-alert')}Tohle nedělejte</h2><ul>${g.avoid.map(t=>`<li data-hlas>${esc(t)}</li>`).join('')}</ul></section>`:''}
 <ol class="body" style="margin-top:1.5rem;font-size:1.08rem">${g.steps.map(s=>`<li data-hlas>${esc(s)}</li>`).join('')}</ol><ul class="zdroje"><li>Zdroj: ${esc(g.source)}, ${esc(g.url)}</li></ul></article>`
}

// ---------- znalosti ----------
const RUBRIKY=[['Voda a hygiena',['Pitná voda','Studna','Čištění vody','Chlorování vody','Latrína','Úplavice','Cholera']],['Jídlo',['Konzervace potravin','Zavařování','Uzení','Kvašení','Brambor','Jedlé houby','Muchomůrka zelená']],['Energie',['Elektrocentrála','Fotovoltaický článek','Olověný akumulátor','Lithium-iontový akumulátor','Střídač','Kamna','Dřevoplyn']],['Ochrana',['Improvizovaný úkryt','Ionizující záření','Jaderný výbuch','Sarin','Yperit','Chlor','Ochranná maska']],['Orientace a spojení',['Azimut','Buzola','Polárka','Univerzální transverzální Mercatorův systém souřadnic','Morseova abeceda','Hláskovací abeceda','Krátké vlny']],['Řemeslo',['Uzel','Pájení','Svařování','Truhlářství','Elektrický obvod','Mýdlo','Dřevěné uhlí']]]
function znalosti(){
 const s=Object.fromEntries(stav.knihy.map(k=>[k.id,k]))
 koren.innerHTML=hlava('Knihy a návody',MOBIL?'Opravy s fotkami a vybrané články z Wikipedie.':'Encyklopedie, lékařské učebnice a návody na opravy uložené v tomto počítači.')+`<div id="h"></div>
 <div class="znalosti oddil">${[['#opravy','wrench','Opravy',s.ifixit.clanku?`${cislo(s.ifixit.clanku)} návodů a stránek iFixit s fotkami. Nejdůležitější jsou v češtině.`:'Nejdůležitější opravy v češtině.'],['#kniha/wiki','book-open','Wikipedie',MOBIL?`${cislo(s.wiki.clanku)} vybraných článků pro těžké časy.`:s.wiki.clanku?`Celá česká Wikipedie, ${cislo(s.wiki.clanku)} článků. Stav ${datum(s.wiki.datum)}.`:'Ještě není stažená. Přidáte ji přes „Stahnout dalsi data“ ve složce Archy.'],['#kniha/zdravi','heart-pulse','WikiSkripta',`${cislo(s.zdravi.clanku)} stránek z lékařských fakult. Pro toho, kdo musí pomoct a není po ruce lékař.`]].filter(x=>!MOBIL||x[0]!=='#kniha/zdravi').map(([h,i,n,p])=>`<a href="${h}">${ik(i)}<h3>${n}</h3><p>${p}</p></a>`).join('')}</div>
 ${s.wiki.clanku?`<section class="oddil"><h2>Wikipedie pro těžké časy</h2>${RUBRIKY.map(([n,t])=>`<h3 style="margin:1.3rem 0 .6rem">${n}</h3><div class="rada">${t.map(w=>`<a class="tl" href="${wiki(w)}">${w}</a>`).join('')}</div>`).join('')}</section>`:''}
 <section class="oddil"><h2>Dokumenty a mapy k vytištění</h2><div id="dok"></div></section>`
 hledani($('#h'),{ph:MOBIL?'Hledat v Arše':'Hledat ve všem, co je v počítači'})
 api('/api/archiv').then(a=>$('#dok').innerHTML=seznam(a.polozky.filter(p=>p.sekce!=='zpravy'&&p.dostupne).map(p=>radek('file-text',p.nazev,p.popis,`href="#dokument/${p.id}"`)))).catch(()=>{})
}
function knihaStranka(k){
 const s=stav.knihy.find(x=>x.id===k);if(!s)return nenalezeno()
 koren.innerHTML=hlava(s.nazev,s.popis+(s.clanku?`. ${cislo(s.clanku)} článků, stav ${datum(s.datum)}.`:'. Ještě není stažená. Dokud jde internet, spusťte ve složce Archy „Stahnout dalsi data“.'))+'<div id="h"></div>'+(k==='zdravi'?`<section class="oddil"><h2>Rychlá volba</h2><div class="rada">${['Crush syndrom','Popáleninový úraz','Šok','Hypotermie','Tetanus','Sepse','Dehydratace','Zlomenina','Pneumotorax','Kardiopulmonální resuscitace'].map(t=>`<button class="tl" data-q="${t}">${t}</button>`).join('')}</div></section>`:'')
 const i=hledani($('#h'),{knihy:[k],text:'Hledat: '+s.nazev,ph:k==='zdravi'?'nemoc, příznak nebo zranění':'hledaný výraz'})
 $$('[data-q]').forEach(b=>b.onclick=()=>{i.value=b.dataset.q;i.dispatchEvent(new Event('input'));scrollTo(0,0)})
}
const SLOVNICEK='adhesive=lepidlo;assembly=sestava;battery=baterie;bezel=rámeček;bit=nástavec;board=deska;bracket=držák;cable=kabel;clip=úchytka;connector=konektor;cover=kryt;flex cable=plochý kabel;gasket=těsnění;hinge=pant;hose=hadice;latch=západka;lid=víko;opening pick=otvírací trsátko;opening tool=otvírací nástroj;peel=odlepit;plug=zástrčka;port=konektor;pry=páčit;pull tab=vytahovací páska;screw=šroub;screwdriver=šroubovák;seal=těsnění;shield=stínění;socket=objímka, zdířka;spring=pružina;spudger=plastová špachtle;standoff=distanční sloupek;suction cup=přísavka;tweezers=pinzeta;washer=podložka;wire=vodič'.split(';').map(x=>x.split('='))
async function ctecka(k,cesta){
 const [c,kotva]=cesta.split('\u0001');koren.className='cela'
 koren.innerHTML=`<div class="ctecka"><div class="pruh"><button class="tl" id="zpet">${ik('arrow-left')}Zpět</button><h1>Otevírám…</h1>${k==='ifixit'?'<button class="tl" id="slov" aria-expanded="false">Slovníček</button>':''}<a class="tl" id="namapu" hidden>${ik('map-pin')}Na mapě</a><button class="ikona" id="tiskni" aria-label="Vytisknout článek">${ik('printer')}</button></div><div id="slovnik" hidden style="padding:1rem var(--px);max-height:40dvh;overflow:auto"><dl style="columns:15rem">${SLOVNICEK.map(([a,b])=>`<div style="break-inside:avoid;padding:.15rem 0"><dt style="display:inline"><b>${a}</b></dt> <dd style="display:inline">${b}</dd></div>`).join('')}</dl></div><iframe title="Článek" sandbox="allow-same-origin allow-modals"></iframe></div>`
 const f=$('iframe'),h=$('.pruh h1'),zdroj=`/kniha/${k}/${c.split('/').map(encodeURIComponent).join('/')}`,baze=new URL(zdroj,location.href)
 $('#zpet').onclick=()=>zpet('#znalosti');$('#tiskni').onclick=()=>f.contentWindow.print()
 if($('#slov'))$('#slov').onclick=e=>{const s=$('#slovnik');s.hidden=!s.hidden;e.currentTarget.setAttribute('aria-expanded',!s.hidden)}
 const neni=()=>{h.textContent='Článek tu není';f.replaceWith(Object.assign(document.createElement('p'),{className:'prazdno',style:'padding:2rem var(--px)',textContent:'Tenhle odkaz vede mimo uložený archiv nebo článek ještě není stažený.'}))}
 f.onload=()=>{
  const d=f.contentDocument;if(!d||!d.body||!d.body.childElementCount&&d.location.href==='about:blank')return
  if(d.contentType==='application/json')return neni()
  h.textContent=d.title.replace(/ [-–] iFixit.*$/,'');document.title=h.textContent+' | Archa'
  const g=d.querySelector('meta[name="geo.position"]')?.content.split(';').map(Number)
  if(g&&isFinite(g[0])&&g[0]>45&&g[0]<57&&g[1]>4&&g[1]<26){$('#namapu').href=`#mapa/${g[0]},${g[1]},15,99,${encodeURIComponent(c)}`;$('#namapu').hidden=false}
  if(!MOBIL){const st=d.createElement('link');st.rel='stylesheet';st.href='/web/clanek.css';d.head.append(st)}
  d.documentElement.dataset.tema=document.documentElement.dataset.tema;d.documentElement.dataset.kniha=k;if('velke' in document.documentElement.dataset)d.documentElement.dataset.velke=''
  d.querySelectorAll('details').forEach(x=>x.open=true);d.querySelectorAll('img[loading]').forEach(x=>x.removeAttribute('loading'))
  if(kotva)d.getElementById(kotva)?.scrollIntoView()
  d.addEventListener('click',e=>{
   const a=e.target.closest('a[href]');if(!a)return;const u=new URL(a.getAttribute('href'),MOBIL?baze:d.baseURI);e.preventDefault()
   if(u.origin!==location.origin){rekni('Tenhle odkaz vede na internet, v archivu není.');return}
   const m=u.pathname.match(/\/kniha\/([a-z]+)\/(.*)$/);if(!m)return
   const cil=decodeURIComponent(m[2]),kot=decodeURIComponent(u.hash.slice(1))
   if(u.pathname===baze.pathname&&kot){d.getElementById(kot)?.scrollIntoView();return}
   if(/\.(webp|png|jpe?g|svg|full|large|huge|standard|medium)$/i.test(cil))return
   location.hash=clanek(m[1],cil+(kot?'\u0001'+kot:'')).slice(1)
  })
 }
 // Safari nepouští offline úložiště do vnořeného okna, proto článek v telefonu načte stránka sama.
 if(MOBIL){
  try{const[r,st]=await Promise.all([fetch(zdroj),fetch('/web/clanek.css')]);if(!r.ok)return neni()
   const styl=await st.text(),t=await r.text();f.srcdoc=t.replace('<body>',()=>'<style>'+styl+'</style><body>')}catch{neni()}
 }else f.src=zdroj
}

// ---------- opravy ----------
function opravyStranka(){
 const sk=[...new Set(opravy.map(o=>o.skupina))]
 koren.innerHTML=hlava('Opravy','Hledejte česky, třeba „baterie iPhone 16“ nebo „čerpadlo pračka“. Návody z iFixit jsou anglicky s fotkou u každého kroku, vybrané jsou přeložené.')+(MOBIL?'':'<div id="h"></div>')+
 (opravy.length?`<section class="oddil"><h2>Česky krok za krokem</h2><div class="sloupce">${sk.flatMap(s=>opravy.filter(o=>o.skupina===s)).map(o=>`<div style="border-top:1px solid var(--linka)">${radek({Apple:'smartphone',Android:'smartphone','Domácnost':'washing-machine'}[o.skupina]||'wrench',o.nazev,`${o.kroky.length} kroků, ${o.cas||'čas neuveden'}, ${o.obtiznost}`,`href="#oprava/${o.id}"`)}</div>`).join('')}</div></section>`:'')+
 (MOBIL?[]:zarizeni).map(z=>`<section class="oddil"><h2>${esc(z.nazev)}</h2><div class="dlazky">${z.polozky.map(([n,c])=>`<a class="tl" href="${esc(clanek('ifixit',c))}">${esc(n)}</a>`).join('')}</div></section>`).join('')
 if(!MOBIL)hledani($('#h'),{knihy:['ifixit'],text:'Hledat opravu',ph:'zařízení a co je rozbité'})
}
function oprava(id){
 const o=opravy.find(x=>x.id===id);if(!o)return nenalezeno()
 const obr=(s,a)=>`<img loading="lazy" src="/data/opravy/${esc(s)}" alt="${esc(a)}">`
 koren.innerHTML=`<article class="plan"><p class="bezTisku"><a href="#opravy">Opravy</a></p><h1 style="margin-top:.5rem">${esc(o.nazev)}</h1><p class="uvod">${esc(o.uvod)}</p><p class="kdy">${esc([o.obtiznost&&'Obtížnost: '+o.obtiznost,o.cas&&'Čas přibližně: '+o.cas].filter(Boolean).join('. '))}</p>
 <div class="sloupce" style="margin-top:1.4rem"><div><h3>Nářadí</h3><ul class="body">${(o.naradi.length?o.naradi:['Neuvedeno']).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>${o.dily.length?`<div><h3>Díly</h3><ul class="body">${o.dily.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}</div><div class="rada" style="margin:1.3rem 0"><button class="tl" data-tisk>${ik('printer')}Vytisknout</button></div>
 ${o.kroky.map((k,i)=>`<section class="krok"><div>${k.obrazky.length?obr(k.obrazky[0],'Krok '+(i+1)+': '+k.nadpis)+(k.obrazky.length>1?`<div class="male">${k.obrazky.slice(1).map(s=>obr(s,'Detail ke kroku '+(i+1))).join('')}</div>`:''):''}</div><div><h3>${i+1}. ${esc(k.nadpis)}</h3><ul>${k.radky.map(r=>`<li class="${esc(r.typ)}">${esc(r.text)}</li>`).join('')}</ul></div></section>`).join('')}
 ${o.zaver?`<p class="uvod">${esc(o.zaver)}</p>`:''}<ul class="zdroje"><li>Český překlad návodu iFixit, autor ${esc(o.autor)}, ${esc(o.licence)}. Verze ${esc(o.upraveno)}.</li><li>${esc(o.url)}</li></ul></article>`
}

// ---------- moje ----------
const POLE=[['adresa','Naše adresa, patro a jméno na zvonku. Tohle čtěte záchrance'],['klic','Kdo má druhý klíč od bytu'],['leky','Léky: název, síla, kolikrát denně. A u koho'],['m0','Hlavní místo setkání'],['m1','Náhradní místo setkání'],['away0','Kontakt mimo naši oblast a telefon'],['pace0','Kdo se komu ozve a do kdy'],['pace1','Druhý způsob spojení'],['pace2','Když nejde síť: přes koho předáme vzkaz'],['pace3','Kdy se sejdeme a co když cesta není bezpečná'],['m2','Kdo vyzvedne děti a pomůže blízkým'],['away1','Soused, který pomůže, a kdo ho zastoupí'],['m3','Naše frekvence rozhlasu'],['m4','Kde je hlavní uzávěr vody, plynu a jistič']]
function moje(){
 const p=cti('plan',{}),k=cti('contacts',[]),b=cti('pins',[])
 koren.innerHTML=hlava('Moje rodina','Vyplňte teď a vytiskněte. Údaje zůstávají jen v tomto prohlížeči.')+
 `<div class="jenTisk"><p>Při ohrožení života volejte 112. Na místo setkání jen bezpečnou cestou.</p></div>
 <div class="rada"><button class="tl hlavni" data-tisk>${ik('printer')}Vytisknout kartu pro každého</button><button class="tl" id="zaloha">${ik('download')}Uložit zálohu</button><button class="tl" id="obnova">Načíst zálohu</button><input type="file" accept=".json" hidden id="soub"></div>
 <section class="oddil"><h2>Když se nedovoláme</h2><form class="formular" id="plan">${POLE.map(([a,n])=>`<label>${n}<textarea class="pole" rows="2" maxlength="240" name="${a}">${esc(p[a])}</textarea></label>`).join('')}</form></section>
 <section class="oddil"><h2>Telefony na papír</h2><div id="lide"></div><form class="formular bezTisku" id="novy" style="grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));align-items:end;margin-top:1rem"><label>Jméno<input class="pole" name="j" required maxlength="70"></label><label>Telefon<input class="pole" name="t" type="tel" required maxlength="24" pattern="[+0-9 ()/.\\-]{3,24}"></label><button class="tl hlavni" style="min-height:50px">Přidat</button></form></section>
 <section class="oddil bezTisku"><h2>Domov</h2><p class="uvod" style="margin-bottom:.8rem">Podle něj Archa vybírá frekvence a nejbližší pomoc. Teď: <b>${esc(domov().n)}</b>.</p><div id="dom" style="max-width:30rem"></div></section>
 <section class="oddil bezTisku"><h2>Archa v telefonu</h2><div id="sdileni"></div></section>`
 $('#plan').oninput=e=>{p[e.target.name]=e.target.value;uloz('plan',p)}
 const lide=()=>$('#lide').innerHTML=k.length?seznam(k.map(([n,t],i)=>`<div class="radek">${ik('user')}<span><b>${esc(n)}</b></span><a class="mono" href="tel:${esc(t)}">${esc(t)}</a><button class="ikona bezTisku" data-smaz="${i}" aria-label="Smazat ${esc(n)}">${ik('trash-2')}</button></div>`)):'<p class="uvod">Když se vybije telefon, čísla z hlavy nedáte. Přidejte rodinu, souseda a lékaře.</p>'
 lide();$('#lide').onclick=e=>{const x=e.target.closest('[data-smaz]');if(x&&confirm('Smazat tento kontakt?')){k.splice(+x.dataset.smaz,1);uloz('contacts',k);lide()}}
 $('#novy').onsubmit=e=>{e.preventDefault();const f=e.target;k.push([f.j.value.trim(),f.t.value.replace(/[\s()./-]/g,'')]);uloz('contacts',k);f.reset();lide();f.j.focus()}
 nastavDomov($('#dom'),moje)
 $('#sdileni').innerHTML=MOBIL?'<p class="uvod">Archu si může uložit každý z rodiny.</p><a class="tl" style="margin-top:.8rem" href="#ulozit">Uložit nebo poslat Archu</a>':stav.sdileni?`<p class="uvod">Telefon připojte ke stejné Wi-Fi a namiřte fotoaparát na kód.</p><p class="mono" style="margin:.8rem 0">${esc(stav.sdileni)}</p><img src="/qr.png" alt="QR kód s adresou Archy" width="210" height="210">`:'<p class="uvod">Na počítači zavřete Archu a spusťte soubor „Spustit ARCHU i pro telefony“. Tady se pak objeví QR kód. Router i počítač musí mít proud, internet potřeba není.</p>'
 $('#zaloha').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({archa:2,plan:p,contacts:k,pins:b,domov:cti('domov',null)},null,1)],{type:'application/json'}));a.download='Archa-zaloha.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}
 $('#obnova').onclick=()=>$('#soub').click()
 $('#soub').onchange=async e=>{try{const f=e.target.files[0];if(!f||f.size>2e6)throw 0;let d=JSON.parse(await f.text());if(d.archa===1)d={archa:2,[d.key]:d.data}
  const dobre=d.archa===2&&(d.plan===undefined||d.plan&&typeof d.plan==='object'&&!Array.isArray(d.plan))&&(d.contacts===undefined||Array.isArray(d.contacts)&&d.contacts.every(c=>Array.isArray(c)&&c.length===2&&c.every(x=>typeof x==='string')))&&(d.pins===undefined||Array.isArray(d.pins)&&d.pins.every(c=>Array.isArray(c)&&typeof c[0]==='string'&&isFinite(c[1])&&isFinite(c[2])))&&(d.domov==null||isFinite(d.domov.x)&&isFinite(d.domov.y))
  if(!dobre)throw 0;if(!confirm('Nahradit současné údaje údaji ze zálohy?'))return;for(const x of['plan','contacts','pins','domov'])if(d[x]!=null)uloz(x,d[x]);rekni('Záloha načtena.');moje()}catch{rekni('Tenhle soubor není záloha Archy. Nic se nezměnilo.')}}
}
const cisla=()=>{koren.innerHTML=hlava('Tísňová čísla','Archa sama nevolá. Vezměte telefon a číslo vytočte. Řekněte, co se stalo, kde jste a kdo volá. Nezavěšujte první.')+`<dl class="hodnoty" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))">${CISLA.map(([c,p])=>`<div><dt class="mono" style="font-size:2.6rem"><a style="color:inherit;text-decoration:none" href="tel:${c.replace(/ /g,'')}">${c}</a></dt><dd>${p}</dd></div>`).join('')}</dl><a class="tl hlavni obri" style="margin-top:1.5rem" href="#pomoc/pomoc-volat">Co přesně říct do telefonu</a><section class="oddil"><h2>Když se nejde dovolat</h2><ul class="body"><li>112 se spojí přes síť kteréhokoli operátora, i když ten váš nejede.</li><li>Přetížená síť často pustí SMS dřív než hovor. Pro neslyšící funguje SMS na 150, 155 a 158.</li><li>Nejde nic: dojděte na nejbližší hasičskou zbrojnici, obecní úřad nebo policii. <a href="#mapa">Najdete je v mapě</a>.</li></ul></section>`}
async function dokument(id){
 const a=await api('/api/archiv'),d=a.polozky.find(p=>p.id===id);if(!d?.dostupne)return nenalezeno()
 const u='/soubor/'+encodeURIComponent(id),t=d.typ==='txt'?`<pre style="white-space:pre-wrap;font:inherit;max-width:68ch">${esc(await(await fetch(u)).text())}</pre>`:d.typ==='pdf'?`<a class="tl hlavni" href="${u}" target="_blank">Otevřít PDF</a>`:`<img src="${u}" alt="${esc(d.nazev)}" style="max-width:100%;border-radius:10px">`
 koren.innerHTML=`<article class="plan"><h1>${esc(d.nazev)}</h1><p class="uvod" style="margin-bottom:1.4rem">${esc(d.popis)}</p>${t}<ul class="zdroje"><li>${esc(d.zdroj)}. ${esc(d.licence)}. Uloženo ${datum(d.ulozeno)}.</li></ul></article>`
}
// Prázdné listy na papír. Papír nepotřebuje proud a přečte ho i soused.
const LISTY={
 obchuzka:['Kontrola domu','Prázdné políčko znamená NEVÍME, ne „v pořádku“. Nejdřív výtah, pak lidé s přístrojem a ležící, pak ti, které nikdo dlouho neviděl.',['Byt a patro','Ráno','Večer','Co potřebuje'],16],
 radio:['Co hlásí rádio','Pište jen to, co jste slyšeli sami. Druhou zprávu ověřte, než ji řeknete dál.',['Den a čas','Kdo to řekl','Co řekl a pro koho to platí'],14]
}
function list(id){
 const l=LISTY[id];if(!l)return nenalezeno()
 koren.innerHTML=`<article class="plan">${hlava(l[0],l[1])}<div class="rada" style="margin-bottom:1rem"><button class="tl hlavni" data-tisk>${ik('printer')}Vytisknout</button></div><p class="bezTisku">Nejde tiskárna? Překreslete si řádky na papír.</p><div class="posun"><table class="prazdny"><thead><tr>${l[2].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${('<tr>'+l[2].map(()=>'<td></td>').join('')+'</tr>').repeat(l[3])}</tbody></table></div></article>`
}
const nenalezeno=()=>{koren.innerHTML=hlava('Tahle stránka tu není','Zkuste hledání na úvodní stránce.')+'<a class="tl hlavni" href="#domu">Na úvod</a>'}

const verze=()=>stav?.verze?`Archa ${esc(stav.verze.cislo)} z ${esc(stav.verze.datum)}${stav.verze.otisk?' ('+esc(stav.verze.otisk)+')':''}. `:''
async function licence(){
 const L=await api('/data/licence.json')
 koren.innerHTML=hlava('Zdroje a licence','Odkud Archa čerpá a za jakých podmínek se smí šířit dál. Odkazy potřebují internet.')+`<p>${verze()}</p>${seznam(L.casti.map(c=>`<div style="padding:.8rem .35rem"><b>${esc(c.cast)}</b><p>${esc(c.autor)}. Licence: ${esc(c.licence)}.</p>${c.odkazy.map(o=>`<a class="mono" style="font-size:.85rem;overflow-wrap:anywhere;margin-right:1rem" href="${esc(o)}" target="_blank" rel="noopener">${esc(o.replace(/^https?:\/\//,''))}</a>`).join(' ')}</div>`))}<p class="uvod">${esc(L.programy)}</p>`
}

// ---------- domů ----------
async function domu(){
 const d=domov(),mam=!!cti('domov',null),vyber=k=>plany.filter(p=>p.skupina===k).slice(0,4)
 koren.innerHTML=`<div class="domu">${MOBIL?'<div id="karta"></div>':''}<div data-cteno><h1 data-hlas="Co se děje?">Co se děje?</h1><p class="hlavni-veta" data-hlas>Vyberte, co nejlépe sedí. Nemůžete nic pokazit, tlačítko Začátek vás vždy vrátí sem.</p>${rozdelane()}
 <nav class="rozcestnik" aria-label="Co se děje">${DLAZDICE.map(([k,i,n,p,c])=>`<a class="dlazdice ${c||''}" href="#pomoc/${k}">${ik(i)}<span><b data-hlas="${esc(n)}.">${esc(n)}</b><small>${esc(p)}</small></span></a>`).join('')}</nav>
 <div class="rada">${cteci('Přečíst nabídku nahlas')}<a class="tl" href="#pomoc/pripravit">${ik('shield-check')}Nic se neděje, chci se připravit</a></div></div>
 <h2 class="hledat-nadpis">Nebo to napište vlastními slovy</h2><div id="h"></div>
 <div class="trojice">
 <section class="panel radio"><header><h2>Rádio</h2><a href="#radio">Všechny stanice</a></header><div id="r"><p class="kde">Hledám nejbližší vysílač…</p></div></section>
 <section class="panel"><header><h2>Krizové plány</h2><a href="#plany">Všechny plány</a></header><div class="dvoje">${['blackout','valka'].map(k=>`<div><h3>${SKUPINY[k]}</h3>${seznam(vyber(k).map(p=>radek(IKONY[k],p.nazev,'',`href="#plan/${p.id}"`)))}</div>`).join('')}</div><div class="rada" style="margin-top:1rem">${['preziti','zdravi','spojeni'].map(k=>`<a class="tl" href="#plany/${k}">${ik(IKONY[k])}${SKUPINY[k]}</a>`).join('')}</div></section>
 <section class="panel mapka"><div class="vyrez"><div id="mini" style="position:absolute;inset:0"></div><a href="#mapa/${d.y},${d.x},14" aria-label="Otevřít offline mapu"></a></div><div class="vedle"><header style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:.2rem 1rem"><h2>Mapa bez internetu</h2><a href="#mapa">Otevřít mapu</a></header><p style="color:var(--ink2)">${mam?'Nejblíž od místa '+esc(d.n):'Zatím počítáme od centra Prahy. Zadejte svou obec a uvidíte, co je nejblíž vám.'}</p>${mam?'':'<div id="obec"></div>'}<div id="bliz"></div><div class="rada">${MOBIL?'':`<a class="tl hlavni" href="#mapa/trasa">${ik('route')}Naplánovat trasu</a>`}<a class="tl" href="#mapa/nejblizsi">${ik('crosshair')}Nejbližší pomoc</a></div></div></section>
 </div>
 <section class="oddil"><h2>${MOBIL?'Opravy a články':'Knihy a návody v počítači'}</h2><div class="znalosti">${[['#opravy','wrench','Opravy',MOBIL?'Telefony a spotřebiče, česky krok za krokem.':'Telefony, počítače, spotřebiče, auto. Fotonávody iFixit.'],['#kniha/wiki','book-open','Wikipedie',MOBIL?'Vybrané články pro těžké časy.':stav?.knihy.find(k=>k.id==='wiki')?.clanku?'Celá česká encyklopedie bez internetu.':'Ještě není stažená. Přidáte ji přes „Stahnout dalsi data“ ve složce Archy.'],['#kniha/zdravi','heart-pulse','Zdraví','Učebnice lékařských fakult, když není po ruce lékař.']].filter(x=>!MOBIL||x[0]!=='#kniha/zdravi').map(([h,i,n,p])=>`<a href="${h}">${ik(i)}<h3>${n}</h3><p>${p}</p></a>`).join('')}</div></section><p class="paticka">${verze()}<a href="#licence">Zdroje a licence</a></p></div>`
 if(MOBIL)ulozeni().then(U=>{U.karta($('#karta'));U.tise().then(()=>$('#karta')&&U.karta($('#karta')))}).catch(()=>{})
 hledani($('#h'));if(!mam)nastavDomov($('#obec'),domu)
 let zive=true,m;uklid=()=>{zive=false;m?.remove()}
 api(`/api/radio?x=${d.x}&y=${d.y}`).then(r=>{if(!zive)return;const R=nejlepsi(r,'Radiožurnál');$('#r').innerHTML=`<p class="kde">Radiožurnál, ${esc(d.n)}</p><p class="kmitocet">${kmit(R.f)}</p><div class="dalsi">${['Plus','Dvojka'].map(s=>nejlepsi(r,s)).map(v=>`<div><span>${esc(v.stanice)}</span><b class="mono">${esc(v.f)}</b></div>`).join('')}</div><div class="rada"><button class="tl" data-hraj="Radiožurnál"></button></div>`;$('#r').style.cssText='display:flex;flex-direction:column;flex:1';stavZvuku()}).catch(()=>{})
 const M=await import('/web/mapa.js');if(!zive)return
 api(`/api/nejblizsi?x=${d.x}&y=${d.y}&k=8,9,6,13`).then(n=>{if(zive)$('#bliz').innerHTML=seznam(Object.entries(n).filter(([,v])=>v[0]).map(([k,[b]])=>`<a class="radek" href="#mapa/${b.y},${b.x},16,${k}"><i class="tecka" style="--b:${M.DRUHY[k][1]}"></i><span><b>${esc(b.n||M.DRUHY[k][2])}</b><small>${b.n?M.DRUHY[k][2]+', ':''}${smer(b.smer)}</small></span><span class="smer" style="flex:none">${delka(b.m)}</span></a>`))}).catch(()=>{})
 if(MOBIL&&!(await(await ulozeni()).stav().catch(()=>({}))).mapa){if(zive&&$('#mini'))$('#mini').innerHTML='<p style="padding:1.2rem">Náhled mapy se ukáže, až Archu uložíte.</p>';return}
 if(zive)m=M.mini($('#mini'),d)
}

// ---------- směrování ----------
const nadpisy={domu:'Archa',radio:'Rádio',plany:'Krizové plány',mapa:'Mapa',znalosti:'Knihy a návody',opravy:'Opravy',licence:'Zdroje a licence',moje:'Moje rodina',cisla:'Tísňová čísla',ulozit:'Uložit Archu'}
const rodic={pomoc:'domu',list:'plany',plan:'plany',postup:'plany',kniha:'znalosti',clanek:'znalosti',opravy:'znalosti',oprava:'znalosti',dokument:'znalosti'}
// Stránky se kreslí jedna po druhé. Při rychlém klikání se přeskočí na poslední zvolenou.
let radaKresleni=Promise.resolve(),posledni=0,odejdi=()=>{};const ODCHOD=Symbol()
/** Čeká na něco, co se může zaseknout. Když člověk mezitím klepne jinam, čekání skončí. */
const nebo=p=>Promise.race([p,new Promise((_,ne)=>{odejdi=()=>ne(ODCHOD)})])
function kresli(){const ja=++posledni;odejdi();return radaKresleni=radaKresleni.then(()=>ja===posledni?kresliTed():null)}
async function kresliTed(){
 uklid();uklid=()=>{};koren.className='';koren.removeAttribute('data-str')
 const h=location.hash.slice(1)||'domu',i=h.indexOf('/'),s=i<0?h:h.slice(0,i),z=i<0?'':h.slice(i+1)
 document.body.dataset.kde=s;$$('#nav a').forEach(a=>a.hash.slice(1)===(rodic[s]||s)?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))
 document.title=(nadpisy[s]||'Archa')+(s==='domu'?'':' | Archa')
 try{
  // Na náhled mapy se nečeká: návody se musí otevřít i na pomalém nebo visícím spojení.
  if(s==='domu')domu().catch(e=>{console.error(e);const b=$('#mini');if(b)b.innerHTML='<p style="padding:1.2rem">Náhled mapy teď není k dispozici.</p>'});else if(s==='radio')await radio();else if(s==='plany')planyStranka(SKUPINY[z]?z:'');else if(s==='plan')planDetail(z);else if(s==='postup')postup(z);else if(s==='list')list(z)
  else if(s==='pomoc'){if(!await pomoc(koren,z))nenalezeno()}
  else if(s==='mapa'){koren.className='cela';koren.innerHTML='<p class="nacitam" style="padding:2rem">Otevírám mapu…</p>';const M=await nebo(import('/web/mapa.js'));uklid=M.mapa(koren,z)||(()=>{})}
  else if(s==='znalosti')znalosti();else if(s==='kniha')knihaStranka(z);else if(s==='clanek'){const j=z.indexOf('/');await ctecka(z.slice(0,j),decodeURIComponent(z.slice(j+1)))}
  else if(s==='opravy')opravyStranka();else if(s==='oprava')oprava(z);else if(s==='moje')moje();else if(s==='cisla')cisla();else if(s==='ulozit'&&MOBIL)await(await nebo(ulozeni())).stranka(koren);else if(s==='licence')await licence();else if(s==='dokument')await dokument(decodeURIComponent(z));else nenalezeno()
 }catch(e){if(e===ODCHOD)return;console.error(e);koren.className='';koren.innerHTML=hlava('Tohle se nepodařilo načíst',MOBIL?'Tahle část ještě není uložená. Až půjde internet, otevřete Archu a stáhněte ji celou.':'Zkontrolujte, že je na počítači otevřené okno „Archa běží“. Pokud ne, spusťte Archu znovu.')+'<div class="rada"><button class="tl hlavni" id="znovu">Zkusit znovu</button><a class="tl" href="#domu">Začátek</a><a class="tl" href="#cisla">Tísňová čísla</a></div>';$('#znovu').onclick=()=>location.reload()}
 const n=$('h1',koren);if(n&&!nadpisy[s]&&s!=='clanek')document.title=n.textContent+' | Archa'
 if(n&&kresli.podruhe){n.tabIndex=-1;n.focus({preventScroll:true})}kresli.podruhe=true
}
const mista=new Map;let minule=location.hash
addEventListener('scroll',()=>mista.set(minule,scrollY),{passive:true})
// Každá stránka v historii má číslo. Nové číslo nemá = člověk klepnul na odkaz a začíná nahoře, jinak se vrací.
let hloubka=history.state?.a;if(hloubka==null)history.replaceState({a:hloubka=0},'')
addEventListener('hashchange',async()=>{
 const zpet=history.state?.a!=null;if(zpet)hloubka=history.state.a;else history.replaceState({a:++hloubka},'')
 const kam=zpet&&mista.get(location.hash)||0;minule=location.hash;scrollTo(0,0);await kresli();if(kam&&location.hash===minule)scrollTo(0,kam)
})
/** Zpět o jednu stránku. Kdo přišel přímo odkazem, skončí na stránce `kam`, nikdy mimo Archu. */
export function zpet(kam='#domu'){if(hloubka>0)return history.back();mista.delete(kam);history.replaceState({a:0},'',kam);dispatchEvent(new HashChangeEvent('hashchange'))}
$('#nav').innerHTML=NAV.map(([k,n,i])=>`<a href="#${k}">${ik(i)}${n}</a>`).join('')
$('#zpet-vse').onclick=()=>zpet()
$('#preskoc').onclick=e=>{e.preventDefault();koren.focus()}
$('#hledej').onclick=()=>{const f=()=>$('.hledani input')?.focus();if(location.hash&&location.hash!=='#domu'){addEventListener('hashchange',()=>setTimeout(f,60),{once:true});location.hash='domu'}else f()}
const R=document.documentElement
const tema=()=>{$('#tema').setAttribute('aria-pressed',R.dataset.tema==='tma');$('#tema').innerHTML=ik(R.dataset.tema==='tma'?'sun':'moon')+`<span>${R.dataset.tema==='tma'?'Světlý':'Tmavý'}</span>`;$('#pismo').setAttribute('aria-pressed','velke' in R.dataset)}
$('#tema').onclick=()=>{R.dataset.tema=R.dataset.tema==='tma'?'den':'tma';uloz('tema',R.dataset.tema);tema();if(/^#?(domu|mapa|clanek)?(\/|$)/.test(location.hash))kresli()}
$('#pismo').onclick=()=>{const z=!('velke' in R.dataset);z?R.dataset.velke='':delete R.dataset.velke;uloz('velke',z);tema()}
document.addEventListener('click',e=>{if(e.target.closest('[data-tisk]'))print();const h=e.target.closest('[data-hraj]');if(h)hraj(h.dataset.hraj)})
tema()
const nic=()=>[]
;[fraze,,stav,plany,navody,opravy,zarizeni]=await Promise.all([api('/data/fraze.json').catch(nic),nacti(),api('/api/stav').catch(()=>null),api('/data/plany.json').catch(nic),api('/api/navody').catch(nic),api('/data/opravy.json').catch(nic),api('/data/zarizeni.json').catch(nic)])
if(!stav)koren.innerHTML=MOBIL?hlava('Archu se nepodařilo načíst','Zapněte internet a otevřete ji znovu. V nouzi volejte 112 nebo 155.'):hlava('Archa neběží','Na počítači otevřete soubor „Spustit ARCHU“ a stránku načtěte znovu.')
else{
 if(MOBIL&&!location.hash&&navigator.onLine&&!cti('uvitani',false)&&(navigator.standalone||matchMedia('(display-mode: standalone)').matches)){uloz('uvitani',true);history.replaceState({a:0},'','#ulozit');minule='#ulozit'}
 kresli()
}
