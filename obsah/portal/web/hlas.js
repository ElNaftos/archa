// Předčítání. Hlavní cesta jsou hotové české nahrávky v /web/zvuk, zálohou je český hlas v počítači.
import {$,$$,ik,cti,uloz,rekni} from '/web/app.js'
const zv=new Audio;zv.preload='none'
// Stejný výpočet je v obsah/hlas/cteni.py, podle něj se nahrávka najde.
export function klic(t){
 let a=0xdeadbeef,b=0x41c6ce57
 for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
 a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909)
 b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909)
 return(4294967296*(2097151&b)+(a>>>0)).toString(16)
}
let beh=0,cil=null,mluvi=false
// Hlasy počítače zjišťujeme, až když chybí nahrávka. Při startu by to na pomalém počítači zdrželo celou stránku.
const mistni=()=>globalThis.speechSynthesis?.getVoices().find(v=>/^cs/i.test(v.lang)&&v.localService)
const uklid=()=>{
 $$('.cte').forEach(e=>e.classList.remove('cte'))
 $$('[data-cti]').forEach(b=>{b.innerHTML=ik('volume-2')+(b.dataset.cti||'Přečíst nahlas');b.setAttribute('aria-pressed','false')})
}
export function ticho(){beh++;zv.pause();if(mluvi)speechSynthesis.cancel();mluvi=false;cil=null;uklid()}
/** iPhone neumí zvuk z uloženého balíčku pustit přímo, proto se nahrávka nejdřív načte celá. */
let minuly='';const adresa=async u=>{if(!('mobil' in document.documentElement.dataset))return u;const r=await fetch(u);if(!r.ok)throw 0;if(minuly)URL.revokeObjectURL(minuly);return minuly=URL.createObjectURL(await r.blob())}
const nahravka=async t=>{const ja=beh,u=await adresa('/web/zvuk/'+klic(t)+'.m4a');if(ja!==beh)return;return new Promise((ok,ne)=>{
 zv.onended=ok;zv.onerror=ne;zv.onpause=()=>{if(!zv.ended)ok()}
 zv.src=u;zv.preservesPitch=true;zv.defaultPlaybackRate=zv.playbackRate=cti('tempo',1);zv.play().catch(ne)
})}
const rec=t=>new Promise((ok,ne)=>{
 const h=mistni();if(!h)return ne()
 const u=new SpeechSynthesisUtterance(t);u.voice=h;u.lang='cs-CZ';u.rate=.88*cti('tempo',1);u.onend=ok;u.onerror=ok;mluvi=true;speechSynthesis.speak(u)
})
/** Přečte postupně všechny viditelné prvky s atributem data-hlas uvnitř zadaného místa. */
/** iPhone pustí zvuk jen hned po klepnutí. Kousek ticha přehrávač odemkne, než se nahrávka načte. */
let odemceno=false
function odemkni(){
 if(odemceno||!('mobil' in document.documentElement.dataset))return;odemceno=true
 const d=new DataView(new ArrayBuffer(46)),p=(o,t)=>[...t].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)))
 p(0,'RIFF');d.setUint32(4,38,true);p(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,8000,true);d.setUint32(28,16000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);p(36,'data');d.setUint32(40,2,true)
 zv.onended=zv.onerror=zv.onpause=null;zv.src=URL.createObjectURL(new Blob([d.buffer],{type:'audio/wav'}));zv.play().catch(()=>{odemceno=false})
}
export async function precti(kde,tl){
 if(tl&&cil===tl){ticho();return}
 ticho();odemkni();const ja=beh;cil=tl
 const E=$$('[data-hlas]',kde).filter(e=>e.offsetParent!==null)
 if(tl){tl.innerHTML=ik('square')+'Zastavit čtení';tl.setAttribute('aria-pressed','true')}
 let bez=0
 for(const e of E){
  if(ja!==beh)return
  const t=(e.dataset.hlas||e.textContent).trim();if(!t)continue
  $$('.cte').forEach(x=>x.classList.remove('cte'));e.classList.add('cte')
  const r=e.getBoundingClientRect()
  if(r.bottom>innerHeight-90||r.top<70)e.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
  try{await nahravka(t)}catch{if(ja!==beh)return;try{await rec(t)}catch{bez++}}
  if(ja===beh)await new Promise(o=>setTimeout(o,280))
 }
 if(ja!==beh)return
 ticho();if(bez&&bez===E.length)rekni('Tohle zatím nahlas přečíst neumíme. Text je na obrazovce.')
}
export const tlacitko=(n='')=>`<button class="tl cteci" type="button" data-cti="${n}" aria-pressed="false">${ik('volume-2')}${n||'Přečíst nahlas'}</button>`
export const pomaleji=()=>`<button class="tl" type="button" data-tempo aria-pressed="${cti('tempo',1)!==1}">Číst pomaleji</button>`
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-cti]');if(b)precti(b.closest('[data-cteno]')||$('#obsah'),b)
 if(!e.target.closest('[data-tempo]'))return
 const n=cti('tempo',1)===1?.82:1;uloz('tempo',n);zv.playbackRate=n
 $$('[data-tempo]').forEach(x=>x.setAttribute('aria-pressed',n!==1));rekni(n===1?'Čtu běžně rychle.':'Čtu pomaleji.')
})
addEventListener('hashchange',ticho)
