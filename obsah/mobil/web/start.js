// Spuštění Archy v telefonu: nejdřív strážce offline dat, potom teprve aplikace.
const R=document.documentElement;R.dataset.mobil=''
addEventListener('beforeinstallprompt',e=>{e.preventDefault();globalThis.__instal=e;dispatchEvent(new Event('archa-instal'))})
addEventListener('appinstalled',()=>{globalThis.__instal=null;try{localStorage.setItem('archa:ikona','true')}catch{}dispatchEvent(new Event('archa-instal'))})
const pockej=ms=>new Promise(o=>setTimeout(o,ms))
/** Prohlížeč ukládání nedovolí (anonymní okno, starý telefon). Návody ukážeme i tak, dokud jde internet. */
async function nouzove(){
 R.dataset.neulozi=''
 await new Promise((ok,ne)=>{const s=document.createElement('script');s.src='__ZAKLAD__/sw.js';s.onload=ok;s.onerror=ne;document.head.append(s)})
 await import('/web/app.js')
}
const vlada=()=>navigator.serviceWorker.controller?Promise.resolve(true):new Promise(o=>navigator.serviceWorker.addEventListener('controllerchange',()=>o(true),{once:true}))
async function start(){
 if(!('serviceWorker' in navigator)||!globalThis.caches)return nouzove()
 let reg
 try{reg=await navigator.serviceWorker.register('__ZAKLAD__/sw.js',{scope:'__ZAKLAD__/',updateViaCache:'none'})}
 catch(e){reg=await navigator.serviceWorker.getRegistration('__ZAKLAD__/').catch(()=>null);if(!reg)return nouzove()}
 // Nová verze, která už je celá stažená, se použije hned při otevření. Nikdy ne uprostřed čtení.
 if(reg.waiting&&navigator.serviceWorker.controller){const z=new Promise(o=>navigator.serviceWorker.addEventListener('controllerchange',o,{once:true}));reg.waiting.postMessage('nova');await Promise.race([z,pockej(4000)])}
 if(!navigator.serviceWorker.controller){
  const pomalu=setTimeout(()=>{const p=document.querySelector('.nacitam');if(p)p.innerHTML='Připravuji Archu. Poprvé to může chvíli trvat.<br><b>Jde o život? Volejte 112 nebo 155.</b>'},2500)
  const ok=await Promise.race([vlada(),pockej(20000)]);clearTimeout(pomalu)
  if(!ok){if(reg.active&&!sessionStorage.getItem('znovu')){sessionStorage.setItem('znovu','1');location.reload();return}return nouzove()}
 }
 await import('/web/app.js')
}
start().catch(e=>{
 console.error(e)
 const o=document.querySelector('#obsah');if(o.querySelector('h1'))return
 o.innerHTML='<div class="hlava"><h1>Archu se nepodařilo načíst</h1><p class="uvod">Zapněte internet a zkuste to znovu.</p></div><p class="uvod"><b>V nouzi volejte 112 nebo 155.</b></p><div class="rada"><button class="tl hlavni" id="znovu">Zkusit znovu</button><a class="tl" href="__ZAKLAD__/archa-na-papir.pdf">Archa na papír (PDF)</a></div>'
 document.querySelector('#znovu').onclick=()=>location.reload()
})
