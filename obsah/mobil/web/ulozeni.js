// Uložení Archy do telefonu nebo počítače: ikona na ploše, stažení dat a kontrola, že je všechno uvnitř.
import {$,$$,esc,ik,cti,uloz,rekni,naseptavac} from '/web/app.js'
const UA=navigator.userAgent,IOS=/iPhone|iPad|iPod/.test(UA)||/Macintosh/.test(UA)&&navigator.maxTouchPoints>1,ANDROID=/Android/.test(UA)
const VAPCE=/FBAN|FBAV|FB_IAB|Instagram|Messenger|WhatsApp|Line\/|Snapchat|TikTok|musical_ly|; wv\)/.test(UA)
const FIREFOX=/Firefox|FxiOS/.test(UA),SAFARI=/Safari/.test(UA)&&!/Chrome|Chromium|CriOS|FxiOS|Edg/.test(UA)
export const ikona=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true
const kde=IOS?/iPad|Macintosh/.test(UA)?'iPadu':'iPhonu':ANDROID?'telefonu':'počítače',vcem=IOS?/iPad|Macintosh/.test(UA)?'iPadu':'iPhonu':ANDROID?'telefonu':'počítači'
const ADRESA=location.origin+'__ZAKLAD__/'
let B=null;const balicky=async()=>B??=await(await fetch('/data/mobil/balicky.json')).json()
const bunka=(z,x,y)=>{const n=2**z;return[Math.floor((x+180)/360*n),Math.floor((1-Math.asinh(Math.tan(y*Math.PI/180))/Math.PI)/2*n)]}
/** Bez zadané obce se podrobná mapa nestahuje, ať nikdo nemá omylem Prahu. */
const doma=()=>cti('domov',null)
const okoli=(M,m)=>{if(!m)return[];const K=[],[a,b]=bunka(9,m.x,m.y),[c,d]=bunka(11,m.x,m.y)
 for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)K.push(`p-${a+i}-${b+j}`);for(let i=-2;i<3;i++)for(let j=-2;j<3;j++)K.push(`d-${c+i}-${d+j}`);return K.filter(k=>M.mapa[k])}
/** Co všechno má být uložené: [adresa, velikost, otisk]. */
async function seznamBalicku(co){
 const M=await balicky(),m=k=>[`__ZAKLAD__/mapa/${k}.${M.mapa[k][0]}.bin`,M.mapa[k][1],M.mapa[k][0]],b=k=>[`__ZAKLAD__/balik/${k}.${M.balik[k][0]}.bin`,M.balik[k][1],M.balik[k][0]]
 const S={hlas:()=>Object.keys(M.balik).filter(k=>k[0]==='z').map(b),opravy:()=>Object.keys(M.balik).filter(k=>k[0]==='o').map(b),prehled:()=>Object.keys(M.mapa).filter(k=>k[0]==='e').map(m),
  okoli:()=>[...new Set([doma(),...cti('okoli',[])].flatMap(x=>okoli(M,x)))].map(m),cesko:()=>Object.keys(M.mapa).map(m)}
 const o=new Map;for(const c of co)for(const x of S[c]())o.set(x[0],x);return[...o.values()]
}
const ZAKLAD=['hlas','prehled','okoli']
const ulozene=async()=>new Set((await(await caches.open('archa-data')).keys()).map(r=>new URL(r.url).pathname))
const chybi=async co=>{const [S,U]=await Promise.all([seznamBalicku(co),ulozene()]);return S.filter(x=>!U.has(x[0]))}
const mb=S=>Math.max(1,Math.round(S.reduce((a,x)=>a+x[1],0)/1e6))
async function zbytek(){
 const M=await balicky(),S=new Set((await(await caches.open('archa-slupka-'+M.verze)).keys()).map(r=>new URL(r.url).pathname));return[...M.jadro,...M.zbytek].filter(u=>!S.has('__ZAKLAD__'+u))
}
/** Texty, čísla, rádio a seznam míst se uloží samy hned po otevření, bez ptaní. */
let zb;const texty=()=>zb??=(async()=>{for(const u of await zbytek()){const r=await fetch('__ZAKLAD__'+u);if(!r.ok)throw Error('sit');await r.arrayBuffer()}if((await zbytek()).length)throw Error('misto')})().catch(e=>{zb=null;throw e})
export const tise=async()=>{
 try{await texty()}catch{return false}
 const s=await stav().catch(()=>null);if(!s)return false
 // Uložená Archa: požádat prohlížeč, ať ji nemaže. Firefox by se na to ptal okénkem, tam jen po klepnutí.
 if(s.vse&&!FIREFOX&&!await navigator.storage?.persisted?.().catch(()=>true))navigator.storage?.persist?.().catch(()=>{})
 // Po aktualizaci se malý kousek dotáhne sám, velký nabídne tlačítko.
 if(s.stara&&!s.vse&&s.zbyva<=8&&navigator.onLine&&!navigator.connection?.saveData)await stahni(ZAKLAD,()=>{}).catch(()=>{})
 return true
}
export async function stav(){
 const [z,ch]=await Promise.all([zbytek(),chybi(ZAKLAD)]),U=await ulozene(),M=await balicky(),mapa=!!doma()&&okoli(M,doma()).every(k=>U.has(`__ZAKLAD__/mapa/${k}.${M.mapa[k][0]}.bin`))
 return{texty:!z.length,vse:!z.length&&!ch.length,zbyva:mb(ch),mapa,stara:U.has('__ZAKLAD__/stare.json')}
}
const otisk=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,10)
/** Stáhne balíček. Když 30 s nepřijde ani bajt, spojení ukončí a zkusí se to znovu. */
async function bajty(u){
 const a=new AbortController;let t;const hlidej=()=>{clearTimeout(t);t=setTimeout(()=>a.abort(),30000)};hlidej()
 try{
  const r=await fetch(u,{cache:'no-store',signal:a.signal});if(r.status===404)throw Error('verze');if(!r.ok)throw Error('sit')
  const c=r.body.getReader(),k=[];for(;;){const {done,value}=await c.read();if(done)break;k.push(value);hlidej()}
  return await new Blob(k).arrayBuffer()
 }finally{clearTimeout(t)}
}
let bezi=null
async function stahni(co,hlas){
 if(bezi)return bezi
 return bezi=(async()=>{
  let zamek=null;const drz=async()=>{try{if(document.visibilityState==='visible')zamek=await navigator.wakeLock?.request('screen')}catch{}};drz();document.addEventListener('visibilitychange',drz)
  navigator.storage?.persist?.().catch(()=>{})
  try{
   hlas(0,'Ukládám návody…');await texty()
   const S=await chybi(co),c=await caches.open('archa-data'),celkem=S.reduce((a,x)=>a+x[1],0)||1,m=await navigator.storage?.estimate?.().catch(()=>null)
   if(m?.quota&&m.quota-m.usage<celkem*1.1)throw Error('misto')
   let hot=0,i=0,chyba=null
   const pracuj=async()=>{while(i<S.length&&!chyba){const [u,n,h]=S[i++]
    for(let p=0;;p++)try{
     const b=await bajty(u)
     if(b.byteLength!==n||await otisk(b)!==h)throw Error('sit')
     await c.put(u,new Response(b,{headers:{'Content-Type':'application/octet-stream'}}));hot+=n;hlas(hot/celkem,`Uloženo ${Math.round(hot/1e6)} z ${Math.round(celkem/1e6)} MB`);break
    }catch(e){if(e.name==='QuotaExceededError'){chyba=Error('misto');break}if(e.message==='verze'){chyba=e;break}if(p>=4||chyba){chyba??=Error('sit');break}hlas(hot/celkem,'Spojení vypadlo, zkouším to znovu…');await new Promise(o=>setTimeout(o,800*2**p))}}}
   await Promise.all([1,2,3,4].map(pracuj));if(chyba)throw chyba
   // Staré balíčky z minulé verze se smažou, až když je nová celá.
   const M=await balicky(),dobre=new Set([...Object.entries(M.mapa).map(([k,v])=>`__ZAKLAD__/mapa/${k}.${v[0]}.bin`),...Object.entries(M.balik).map(([k,v])=>`__ZAKLAD__/balik/${k}.${v[0]}.bin`)])
   for(const r of await c.keys())if(!dobre.has(new URL(r.url).pathname))await c.delete(r)
   return true
  }finally{document.removeEventListener('visibilitychange',drz);zamek?.release?.().catch(()=>{});bezi=null}
 })()
}
/** Proužek na úvodní stránce: jednou větou, jestli je Archa opravdu uložená. */
const NEJDE=document.documentElement.dataset.neulozi
export async function karta(el){
 if(NEJDE==='ted'){el.innerHTML=`<a class="ulozeno" href="#ulozit">${ik('info')}<span><b>Archa se teď neuložila.</b> Zatím funguje jen s internetem. Zkusit znovu</span></a>`;return}
 if(NEJDE){el.innerHTML=`<a class="ulozeno" href="#ulozit">${ik('info')}<span><b>Tady se Archa uložit nedá.</b> Funguje jen s internetem. Co s tím?</span></a>`;return}
 const s=await stav().catch(()=>null);if(!s||!el?.isConnected)return
 el.innerHTML=s.vse?`<a class="ulozeno ano" href="#ulozit">${ik('shield-check')}<span><b>Archa je uložená.</b> Funguje i bez internetu.</span></a>`
  :s.stara?`<a class="ulozeno ano" href="#ulozit">${ik('download')}<span><b>Archa je uložená, máte novou verzi.</b><small>Až budete na Wi-Fi, dotáhněte ${s.zbyva} MB. Do té doby platí to, co máte.</small></span>${ik('chevron-right')}</a>`
  :!navigator.onLine?`<a class="ulozeno" href="#ulozit">${ik('info')}<span><b>Jste bez internetu.</b> Návody fungují. Podrobná mapa nebo hlas mohou chybět.</span></a>`
  :`<a class="ulozeno ne" href="#ulozit">${ik('download')}<span><b>${ikona()?'Ještě jeden krok: stáhněte si obsah Archy':'Uložte si Archu do '+kde}</b><small>Pak ji otevřete i bez internetu. Zdarma, bez přihlášení.</small></span>${ik('chevron-right')}</a>`
}
const SDILET='<svg class="znacka-sdilet" viewBox="0 0 24 24" role="img" aria-label="čtvereček se šipkou nahoru"><path d="M12 15V3m0 0L8 7m4-4 4 4M7 10H5v11h14V10h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const kroky=K=>`<ol class="postup-ulozit">${K.map(k=>`<li data-hlas="${esc(k.replace(/<[^>]+>/g,''))}"><span>${k}</span></li>`).join('')}</ol>`
function navodIkona(){
 if(IOS)return kroky([`Klepněte na tlačítko <b>Sdílet</b> ${SDILET}. Bývá dole. Když ho nevidíte, klepněte nejdřív na tři tečky.`,'Sjeďte v nabídce níž a vyberte <b>Přidat na plochu</b>.','Klepněte na <b>Přidat</b>.','Teď Archu otevřete <b>z nové ikony na ploše</b>. Tam dokončíte stažení.'])
 if(ANDROID)return kroky(['Klepněte na <b>tři tečky</b> nebo <b>tři čárky</b> v rohu prohlížeče.','Vyberte <b>Přidat na plochu</b> nebo <b>Instalovat aplikaci</b>.','Potvrďte. Na ploše se objeví ikona Archa.'])
 if(SAFARI)return kroky(['Nahoře v liště klikněte na <b>Soubor</b>.','Vyberte <b>Přidat do Docku</b> a potvrďte.','Teď Archu otevřete <b>z nové ikony v Docku</b>. Tam dokončíte stažení.'])
 if(FIREFOX)return kroky(['Stiskněte <b>Ctrl a D</b> (na Macu Cmd a D) a uložte záložku <b>Archa</b>.','Archu pak otevřete ze záložek, i bez internetu.','Chcete ikonu na ploše? Otevřete tento odkaz v Chromu nebo Edgi.'])
 return kroky(['Vpravo nahoře v prohlížeči otevřete nabídku <b>tři tečky</b>.','Vyberte <b>Instalovat Archu</b>. Někdy je to pod položkou <b>Aplikace</b> nebo <b>Odeslat, uložit a sdílet</b>.','Potvrďte. Na ploše nebo v nabídce Start se objeví ikona Archa.'])
}
export async function stranka(koren){
 if(NEJDE==='ted'){koren.innerHTML=`<div class="hlava"><h1>Archa se teď neuložila</h1><p class="uvod">Nejspíš vypadlo spojení, nebo v ${vcem} není místo. Návody zatím fungují s internetem.</p></div><div class="rada"><button class="tl hlavni obri" id="znovu">Zkusit znovu</button><a class="tl" href="__ZAKLAD__/archa-na-papir.pdf">Archa na papír (PDF)</a></div>`;$('#znovu').onclick=()=>{sessionStorage.removeItem('znovu');location.reload()};return}
 if(NEJDE){koren.innerHTML=`<div class="hlava"><h1>Otevřete Archu v běžném okně</h1><p class="uvod">Tohle okno ukládání nedovolí. Nejspíš je soukromé (anonymní), uvnitř jiné aplikace, nebo je prohlížeč starý.</p></div>`+kroky([`Zkopírujte si odkaz.`,`Otevřete ${IOS?'<b>Safari</b>':'<b>Chrome</b>'} a běžné okno.`,'Vložte odkaz nahoru do řádku s adresou a otevřete ho.'])+`<div class="rada"><button class="tl hlavni obri" id="kopie">Zkopírovat odkaz</button><a class="tl" href="__ZAKLAD__/archa-na-papir.pdf">Archa na papír (PDF)</a></div>`;$('#kopie').onclick=kopie;return}
 if(ikona())uloz('uvitani',true)
 const vic=ikona(),s=await stav().catch(()=>({})),maIkonu=vic||cti('ikona',false),jinde=!vic&&(IOS||SAFARI)
 const hl=(h,p)=>`<div class="hlava"><h1>${h}</h1><p class="uvod">${p}</p></div>`
 const dalsi=`<section class="oddil"><h2>Pošlete ji rodině</h2><p class="uvod">Každý si ji uloží sám do svého telefonu.</p><div class="rada" style="margin:.9rem 0"><button class="tl hlavni" id="poslat">${ik('users')}Poslat odkaz</button></div><p class="mono odkaz">${esc(ADRESA.replace(/^https?:\/\//,''))}</p><img class="qr" src="/web/qr.png" width="190" height="190" alt="QR kód s odkazem na Archu"><p class="poz">Druhý telefon stačí namířit fotoaparátem na tento kód.</p></section>
 <section class="oddil"><h2>Pojistka: Archa na papír</h2><p class="uvod">Vybitý telefon nepomůže. Nejdůležitější návody si vytiskněte, je to asi 17 stran.</p><a class="tl" style="margin-top:.8rem" href="__ZAKLAD__/archa-na-papir.pdf" target="_blank" rel="noopener">${ik('printer')}Otevřít k tisku (PDF)</a> <a class="tl" style="margin-top:.8rem" href="__ZAKLAD__/archa-cela-na-papir.pdf" target="_blank" rel="noopener">Všechny návody (62 stran)</a></section>
 <section class="oddil"><h2>Chcete i celou Wikipedii?</h2><p class="uvod">Do telefonu se s Archou nevejde. Existuje na ni bezplatná aplikace <b>Kiwix</b> z App Storu nebo Google Play: v ní si stáhněte českou Wikipedii. Velká Archa s Wikipedií je i <a href="https://github.com/ElNaftos/archa/releases" target="_blank" rel="noopener">pro počítač</a>, její spuštění je ale složitější.</p></section>`
 if(VAPCE&&!vic){
  koren.innerHTML=hl('Nejdřív otevřete Archu v prohlížeči','Teď jste uvnitř jiné aplikace, třeba Messengeru. Odtud se Archa uložit nedá.')+kroky([`Klepněte na <b>tři tečky</b> nebo ${SDILET} v rohu obrazovky.`,`Vyberte <b>Otevřít v ${IOS?'Safari':'prohlížeči'}</b>.`])+`<div class="rada"><button class="tl hlavni obri" id="kopie">Zkopírovat odkaz</button></div><p class="poz">Nejde to? Zkopírujte odkaz, otevřete ${IOS?'Safari':'Chrome'} a vložte ho nahoru do řádku s adresou.</p>`
  $('#kopie').onclick=kopie;return
 }
 if(jinde&&!s.vse&&!stranka.jenSem){
  koren.innerHTML=`<div data-cteno>${hl('Uložte si Archu do '+kde,'Zabere to pár minut. Je to zdarma a bez přihlášení.')}${navodIkona()}</div><details><summary>Ikona nejde přidat?</summary><p class="uvod">Můžete Archu stáhnout jen do tohoto prohlížeče. ${IOS?'iPhone ji ale může po týdnu bez otevření smazat, ikona je jistější.':''}</p><button class="tl" id="sem" style="margin-top:.7rem">Stáhnout jen sem</button></details>${dalsi}`
  $('#sem').onclick=()=>{stranka.jenSem=true;stranka(koren)}
 }else{
  koren.innerHTML=(s.vse?hl(`Archa je v ${vcem} uložená`,'Všechno důležité je uvnitř. Internet už nepotřebuje.'):hl('Stáhněte si Archu do '+kde,'Potom funguje i bez internetu a bez signálu.'))+
  `<section class="stahovani">${s.vse&&doma()?`<p>Podrobná mapa je uložená pro okolí: <b>${esc(doma().n)}</b></p>`:`<h2>${s.vse?'Chybí jen podrobná mapa. ':''}Kde bydlíte?</h2><p class="uvod">${doma()?`<b>${esc(doma().n)}</b>. Uložíme podrobnou mapu okolí.`:'Podle toho uložíme podrobnou mapu, nejbližší nemocnici a rádio. Nikam se to neposílá.'}</p>`}<div id="obec"></div>
   ${s.vse?'':`<button class="tl hlavni obri" id="stahnout">${ik('download')}${globalThis.__instal?'Uložit Archu':'Stáhnout Archu'} (${s.zbyva} MB)</button><p class="poz">Připojte se k Wi-Fi a nechte Archu otevřenou. Když se to přeruší, příště to naváže.</p>`}
   <div id="prubeh" hidden><progress max="1" value="0"></progress><p id="kolik" role="status"></p></div></section>
  ${s.vse?`<section class="oddil"><h2>Vyzkoušejte to hned</h2>${kroky([IOS||ANDROID?'Zapněte v telefonu <b>režim Letadlo</b>.':'Vypněte <b>Wi-Fi</b>.',`Zavřete Archu a otevřete ji ${maIkonu?'z ikony na ploše':'znovu'}.`,'Zkuste nějaký návod a mapu. Pak internet zase zapněte.'])}</section>`:''}
  ${maIkonu||!s.vse?'':`<section class="oddil"><h2>Ikona na ploše</h2><p class="uvod">Ať Archu najdete i ve stresu.</p><div id="instal"></div></section>`}
  <section class="oddil"><h2>Přidat další</h2><div class="rada"><button class="tl" id="dalsi-misto">${ik('map-pin')}Mapa dalšího místa</button><button class="tl" data-co="opravy" hidden></button><button class="tl" data-co="cesko" hidden></button></div><div id="chata" hidden style="margin-top:.8rem"></div></section>${dalsi}`
  const inst=()=>{const e=$('#instal');if(!e)return;e.innerHTML=globalThis.__instal?`<button class="tl hlavni obri" id="ikonka" style="margin-top:.8rem">Přidat ikonu Archa</button>`:navodIkona();if($('#ikonka'))$('#ikonka').onclick=async()=>{const p=globalThis.__instal;if(!p)return;p.prompt();const v=await p.userChoice.catch(()=>null);globalThis.__instal=null;if(v?.outcome==='accepted'){uloz('ikona',true);rekni('Ikona Archa je na ploše.');e.closest('section').remove()}else inst()}}
  inst();removeEventListener('archa-instal',stranka.inst);addEventListener('archa-instal',stranka.inst=inst)
  const spust=async co=>{
   $('#prubeh').hidden=false;$$('.stahovani button,[data-co]').forEach(b=>b.disabled=true);$('#prubeh').scrollIntoView({block:'center'})
   try{await stahni(co,(p,t)=>{const g=$('#prubeh progress');if(g){g.value=p;$('#kolik').textContent=t}});if($('#prubeh')){await stranka(koren);scrollTo(0,0);rekni('Hotovo. Archa je uložená.')}}
   catch(e){if(!$('#kolik'))return;$$('.stahovani button,[data-co]').forEach(b=>b.disabled=false);$('#kolik').innerHTML=e.message==='misto'?`<b>V ${vcem} není dost místa.</b> Smažte třeba stará videa a zkuste to znovu. Co se už uložilo, zůstává.`:e.message==='verze'?'<b>Mezitím vyšla nová verze Archy.</b> Co se už uložilo, zůstává. <button class="tl hlavni" id="nova" style="margin-top:.6rem">Pokračovat s novou verzí</button>':'<b>Stahování se přerušilo.</b> Zkontrolujte Wi-Fi a stiskněte tlačítko znovu. Naváže to tam, kde to skončilo.'
    if($('#nova'))$('#nova').onclick=async()=>{const r=await navigator.serviceWorker.getRegistration();await r?.update().catch(()=>{});const w=r?.installing;if(w){$('#kolik').textContent='Připravuji novou verzi…';await new Promise(o=>{w.addEventListener('statechange',()=>w.state!=='installing'&&o());setTimeout(o,60000)})}location.reload()}}
  }
  naseptavac($('#obec'),m=>{uloz('domov',{n:m.n+(m.o.startsWith('ulice')?', '+m.o.slice(8):''),x:m.x,y:m.y});if(s.vse)spust(ZAKLAD);else stranka(koren)},{ph:doma()?'Změnit obec':'Napište svou obec',popis:'Vaše obec'})
  if($('#stahnout'))$('#stahnout').onclick=async()=>{
   // Jedno tlačítko: prohlížeč se zeptá na ikonu a obsah se mezitím stahuje.
   const p=globalThis.__instal;if(p){globalThis.__instal=null;p.prompt();p.userChoice.then(v=>{if(v?.outcome==='accepted')uloz('ikona',true)}).catch(()=>{})}
   spust(ZAKLAD)
  }
  $('#dalsi-misto').onclick=()=>{const c=$('#chata');c.hidden=false;naseptavac(c,m=>{uloz('okoli',[...cti('okoli',[]),{n:m.n,x:m.x,y:m.y}].slice(-6));spust(ZAKLAD)},{ph:'Třeba chata nebo rodiče',popis:'Další místo'}).focus()}
  for(const [co,n] of[['opravy','Fotky k opravám'],['cesko','Podrobná mapa celého Česka']]){const ch=await chybi([co]),b=$(`[data-co=${co}]`);if(b&&ch.length){b.hidden=false;b.textContent=`${n} (${mb(ch)} MB)`;b.onclick=()=>spust([...ZAKLAD,co])}}
 }
 if($('#poslat'))$('#poslat').onclick=async()=>{const d={title:'Archa',text:'Ulož si Archu do telefonu. Poradí v nouzi, i když nejde internet.',url:ADRESA};if(navigator.share)await navigator.share(d).catch(()=>{});else kopie()}
}
async function kopie(){try{await navigator.clipboard.writeText(ADRESA);rekni('Odkaz je zkopírovaný.')}catch{prompt('Zkopírujte odkaz:',ADRESA)}}
