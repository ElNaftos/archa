// Spuštění Archy v telefonu: nejdřív strážce offline dat, potom teprve aplikace.
const R=document.documentElement;R.dataset.mobil=''
addEventListener('beforeinstallprompt',e=>{e.preventDefault();globalThis.__instal=e;dispatchEvent(new Event('archa-instal'))})
addEventListener('appinstalled',()=>{globalThis.__instal=null;try{localStorage.setItem('archa:ikona','true')}catch{}dispatchEvent(new Event('archa-instal'))})
const pockej=ms=>new Promise(o=>setTimeout(o,ms))
/** Bez ukládání: prohlížeč ho nedovolí ('nejde'), nebo se teď nepovedlo ('ted'). Návody ukážeme i tak, dokud jde internet. */
async function nouzove(proc){
 R.dataset.neulozi=proc
 await new Promise((ok,ne)=>{const s=document.createElement('script');s.src='__ZAKLAD__/sw.js';s.onload=ok;s.onerror=ne;document.head.append(s)})
 await import('/web/app.js')
}
const vlada=()=>navigator.serviceWorker.controller?Promise.resolve(true):new Promise(o=>navigator.serviceWorker.addEventListener('controllerchange',()=>o(true),{once:true}))
async function start(){
 if(!('serviceWorker' in navigator)||!globalThis.caches)return nouzove('nejde')
 let reg
 try{reg=await navigator.serviceWorker.register('__ZAKLAD__/sw.js',{scope:'__ZAKLAD__/',updateViaCache:'none'})}
 catch(e){reg=await navigator.serviceWorker.getRegistration('__ZAKLAD__/').catch(()=>null);if(!reg)return nouzove(e.name==='SecurityError'||e.name==='NotSupportedError'?'nejde':'ted')}
 // Nová verze, která už je celá stažená, se použije hned při otevření. Nikdy ne uprostřed čtení.
 if(reg.waiting&&navigator.serviceWorker.controller){const z=new Promise(o=>navigator.serviceWorker.addEventListener('controllerchange',o,{once:true}));reg.waiting.postMessage('nova')
  // Stránka se znovu načte, aby se nepotkal starý vzhled s novým programem.
  if(await Promise.race([z.then(()=>true),pockej(4000)])){location.reload();return}}
 if(!navigator.serviceWorker.controller){
  const pomalu=setTimeout(()=>{const p=document.querySelector('.nacitam');if(p)p.textContent='Připravuji Archu. Poprvé to může chvíli trvat.'},2500)
  // Dokud se ukládá, čekáme i na pomalém internetu. Když uložení selže, víme to hned.
  const w=reg.installing,padlo=new Promise(o=>{if(!w)return;const z=()=>w.state==='redundant'&&o(false);z();w.addEventListener('statechange',z)})
  const ok=await Promise.race([vlada(),padlo,pockej(w?60000:15000)]);clearTimeout(pomalu)
  if(!ok){if(reg.active&&!sessionStorage.getItem('znovu')){sessionStorage.setItem('znovu','1');location.reload();return}return nouzove('ted')}
 }
 await import('/web/app.js')
}
start().catch(e=>{
 console.error(e)
 const o=document.querySelector('#obsah');if(o.querySelector('h1'))return
 const stary=e instanceof SyntaxError
 o.innerHTML='<div class="hlava"><h1>'+(stary?'Tenhle prohlížeč je na Archu starý':'Archu se nepodařilo načíst')+'</h1><p class="uvod">'+(stary?'Aktualizujte telefon nebo zkuste jiný prohlížeč. Návody si můžete otevřít a vytisknout v PDF.':'Zapněte internet a zkuste to znovu.')+'</p></div><p class="uvod"><b>V nouzi volejte 112 nebo 155.</b></p><div class="rada"><button class="tl hlavni" id="znovu">Zkusit znovu</button><a class="tl" href="__ZAKLAD__/archa-na-papir.pdf">Archa na papír (PDF)</a></div>'
 document.querySelector('#znovu').onclick=()=>location.reload()
})
