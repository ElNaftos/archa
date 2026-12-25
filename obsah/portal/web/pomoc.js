// Průvodce „Co se děje?“: jedna obrazovka, jedna otázka, jeden krok. Texty jsou v /data/pomoc/*.json.
import {$,esc,ik,api,uloz,cti} from '/web/app.js'
import {tlacitko,pomaleji} from '/web/hlas.js'

// Hlavní rozcestník: kam, ikona, nadpis, vysvětlení. Pořadí odpovídá tomu, co se v Česku opravdu stává.
export const DLAZDICE=[
 ['zdravi','heart-pulse','Je mi zle nebo je zle někomu','Zranění, bolest, nedýchá, nereaguje','c'],
 ['ohen','flame','Hoří, je tu kouř nebo plyn','Kudy ven a koho volat','c'],
 ['proud','zap-off','Nejde proud','Co udělat hned a co potom'],
 ['voda','droplets','Neteče voda nebo netopí','Pití, záchod, teplo'],
 ['odejit','siren','Houká siréna nebo musím pryč','Povodeň, únik látek, výbuchy, odchod'],
 ['podvod','phone','Volá nebo klepe někdo cizí','Chce peníze, kód nebo dovnitř'],
 ['blizci','users','Hledám nebo chci pomoct','Rodina, soused, celý dům'],
 ['nevim','info','Nevím, co se děje','Pomůžeme vám to zjistit']
]
const SOUBORY=['zdravi','ohen','odejit','proud','voda','lide']
let uzly=null
export async function nacti(){
 if(uzly)return uzly
 const d=await Promise.all(SOUBORY.map(s=>api('/data/pomoc/'+s+'.json').catch(()=>({}))))
 return uzly=Object.assign({},...d)
}
const cesta=k=>k==='domu'?'#domu':k[0]==='#'?k:'#pomoc/'+k
const H=t=>`data-hlas="${esc(t)}"`
const tel=c=>`<a class="volat" href="tel:${esc(c.replace(/ /g,''))}">${ik('phone')}<span><small>Vytočte</small><b>${esc(c)}</b></span></a>`
const nikdy=n=>n?.length?`<section class="nikdy"><h2 ${H('Tohle nedělejte.')}>${ik('triangle-alert')}Tohle nedělejte</h2><ul>${n.map(t=>`<li ${H(t)}>${esc(t)}</li>`).join('')}</ul></section>`:''
const rekni=r=>r?.length?`<section class="rekni"><h2 ${H('Řekněte:')}>Řekněte:</h2><ul>${r.map(t=>`<li ${H(t)}>${esc(t)}</li>`).join('')}</ul></section>`:''
const volby=(u,h='h2')=>u.volby?.length?`<section class="volby">${u.otazka?`<${h} class="otazka" ${H(u.otazka)}>${esc(u.otazka)}</${h}>`:''}<div>${u.volby.map(v=>`<a class="volba" href="${esc(cesta(v.kam))}"><span><b ${H(v.t+'.')}>${esc(v.t)}</b>${v.p?`<small>${esc(v.p)}</small>`:''}</span>${ik('chevron-right')}</a>`).join('')}</div></section>`:''
const NESCHVALENO='Rady jsou podle záchranky, Červeného kříže a lékařů. Tenhle text ale český záchranář zatím nezkontroloval. Co řeknou na lince 155, má vždy přednost.'
export const zdravotni=t=>t?`<p class="poz">${NESCHVALENO}</p>`:''
const zdroje=u=>u.zdroje?.length?`<details class="odkud"><summary>Odkud to víme</summary><ul>${u.zdroje.map(z=>`<li>${esc(z.nazev)}${z.datum?', '+esc(z.datum):''}<br><span class="mono">${esc(z.url)}</span></li>`).join('')}</ul></details>`:''

// Tyhle volby nesmí čekat až na konec: stav se zhorší, nikdo to nebere, člověk je na to sám.
const HNED=new Set(['zdravi-porod-ja','zdravi-dite','zdravi-krvaceni-ja','zdravi-alergie-ja','zdravi-cukr-ja','zdravi-na-bok','zdravi-nereaguje','zdravi-ozivovani','zdravi-ozivovani-dite','zdravi-ozivovani-kojenec','zdravi-duseni-kojenec','odejit-nechce','ohen-co','vytah','pomoc-nejde','zdravi-sam-ja','zdravi-duseni-ja','zdravi-pad-lezim','zdravi-sam-pomaham','ohen-nemuzu','ohen-plyn-nejde','odejit-nezvladnu','odejit-voda-uveznen','odejit-vybuchy-nestihnu'])
const zkratky=u=>{const v=(u.volby||[]).filter(v=>HNED.has(v.kam));return v.length?`<nav class="zkratky bezTisku" aria-label="Když se to změní">${v.map(v=>`<a href="${esc(cesta(v.kam))}">${esc(v.t)}</a>`).join('')}</nav>`:''}
/** Někdy se první nevolá: u krvácení se nejdřív tlačí, u dušení nejdřív bije do zad. Čísla pak patří až pod tlačítko Začít. */
const nejdrivRuce=u=>!!(u.volat?.length&&u.kroky?.length&&![u.nadpis,u.kroky[0].t,u.veta.split(/[.?!]/)[0]].some(t=>/vol(ej|at)|vytoč/i.test(t)))

export async function pomoc(koren,z){
 const [id,s]=z.split('/'),U=await nacti(),u=U[id]
 if(!u)return false
 const n=u.kroky?.length||0,vse=s==='vse',i=vse?0:Math.min(Math.max(parseInt(s||'0',10)||0,0),n+1)
 const lista=`<div class="pruvodce-lista bezTisku"><button class="tl" type="button" id="zpatky">${ik('arrow-left')}Zpět</button><a class="tl" href="#domu">${ik('house')}Začátek</a>${tlacitko()}${pomaleji()}</div>`
 const cisla=u.volat?.length?`<div class="cisla-volat">${u.volat.map(tel).join('')}</div><p class="sama">Archa sama nevolá. Vezměte telefon a číslo vytočte.</p>`:'',ruce=nejdrivRuce(u)
 let h
 if(vse||!i){
  // Úvod obrazovky. Kroky se spouští velkým tlačítkem, volby jsou vidět hned.
  h=`<h1 ${H(u.nadpis+'.')}>${esc(u.nadpis)}</h1><p class="hlavni-veta" ${H(u.veta)}>${esc(u.veta)}</p>
  ${ruce?'':cisla+rekni(u.rekni)+nikdy(u.nikdy)}
  ${n&&!vse?`<div class="dalsi-krok bezTisku"><a class="tl hlavni obri" href="#pomoc/${id}/1">Začít: krok 1 z ${n}${ik('arrow-right')}</a><a class="tl" href="#pomoc/${id}/vse">Ukázat všechny kroky najednou</a></div>`:''}
  ${vse?`<ol class="vse">${u.kroky.map(k=>`<li><b ${H(k.t)}>${esc(k.t)}</b>${k.proc?`<span ${H(k.proc)}>${esc(k.proc)}</span>`:''}${k.jinak?`<span ${H(k.jinak)}><i>Nejde to?</i> ${esc(k.jinak)}</span>`:''}</li>`).join('')}</ol><div class="rada bezTisku"><button class="tl" data-tisk>${ik('printer')}Vytisknout</button></div>`:''}
  ${ruce?cisla+rekni(u.rekni)+nikdy(u.nikdy):''}${!n||vse?volby(u):zkratky(u)}${zdravotni(n&&/^zdravi|^vedro/.test(id))}${zdroje(u)}`
 }else if(i<=n){
  const k=u.kroky[i-1]
  h=`<p class="kolikaty">${esc(u.nadpis)}: krok ${i} z ${n}</p><div class="postup-cara" aria-hidden="true"><i style="width:${Math.round(i/n*100)}%"></i></div>
  <h1 class="krok-text" ${H(k.t)}>${esc(k.t)}</h1>${k.proc?`<p class="hlavni-veta" ${H(k.proc)}>${esc(k.proc)}</p>`:''}
  <div class="dalsi-krok bezTisku"><a class="tl hlavni obri" href="#pomoc/${id}/${i+1}">${ik('check')}Hotovo, dál</a><button class="tl obri" type="button" id="nejde" aria-expanded="false" aria-controls="jinak">Nejde mi to</button></div>
  <div id="jinak" class="jinak" hidden><p ${H(k.jinak||'Nedělejte to násilím a pokračujte dalším krokem. Je někdo v ohrožení? Volejte 155 nebo 112.')}>${esc(k.jinak||'Nedělejte to násilím a pokračujte dalším krokem. Je někdo v ohrožení? Volejte 155 nebo 112.')}</p><a class="tl" href="#pomoc/pomoc-volat">Potřebuji pomoc druhého člověka</a></div>
  ${zkratky(u)}${i===1?nikdy(u.nikdy):''}${u.volat?.length?`<div class="cisla-volat male">${u.volat.map(tel).join('')}</div>`:''}`
 }else{
  h=`<p class="kolikaty">${esc(u.nadpis)}</p><h1 ${H('Máte hotovo.')}>Máte hotovo.</h1>${u.volby?.length?volby(u):`<div class="dalsi-krok"><a class="tl hlavni obri" href="#pomoc/nevim">Co teď? Podívat se dál</a><a class="tl obri" href="#domu">Zpět na začátek</a></div>`}
  <p class="bezTisku" style="margin-top:1.5rem"><a href="#pomoc/${id}/vse">Ukázat všechny kroky znovu</a></p>${zdroje(u)}`
 }
 koren.innerHTML=`<article class="pruvodce" data-cteno>${lista}${h}</article>`
 $('#zpatky').onclick=()=>{if(i>0||vse){location.hash=i>1?`pomoc/${id}/${i-1}`:'pomoc/'+id}else if(pomoc.kolik>0)history.back();else location.hash='domu'}
 pomoc.kolik=(pomoc.kolik||0)+1
 const b=$('#nejde');if(b)b.onclick=()=>{const j=$('#jinak');j.hidden=!j.hidden;b.setAttribute('aria-expanded',!j.hidden);if(!j.hidden)j.scrollIntoView({block:'nearest'})}
 // Kam se vrátit, kdyby se stránka zavřela.
 uloz('rozdelano',i>0&&i<=n?{id,i,nadpis:u.nadpis,kdy:Date.now()}:cti('rozdelano',null)?.id===id?null:cti('rozdelano',null))
 return true
}
/** Nabídka pokračovat tam, kde člověk skončil. Po dvanácti hodinách už ji neukazujeme. */
export function rozdelane(){
 const r=cti('rozdelano',null);if(!r||Date.now()-r.kdy>432e5)return ''
 return `<a class="pokracovat" href="#pomoc/${esc(r.id)}/${r.i}">${ik('rotate-cw')}<span>Pokračovat: <b style="display:inline">${esc(r.nadpis)}, krok ${r.i}</b></span>${ik('chevron-right')}</a>`
}
/** Obrazovky průvodce pro hledání: [nadpis, text, odkaz]. */
export const proHledani=()=>Object.entries(uzly||{}).map(([id,u])=>[u.nadpis,[u.veta,...(u.kroky||[]).map(k=>k.t),...(u.nikdy||[])].join(' '),'#pomoc/'+id])
