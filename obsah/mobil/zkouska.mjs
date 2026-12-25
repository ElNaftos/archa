// Zkouška telefonní verze v prohlížeči: node zkouska.mjs iphone|android [část …]   části: offline jadro visi aktualizace smes rozhrani stary
// Jen při vývoji. Potřebuje playwright-core (pro iphone i jeho WebKit) a hotové sestavení v ../mobil.nosync/web.
// ARCHA_STARA=<složka> je minulá verze webu pro zkoušku aktualizace. Skončí chybou, když cokoli nesedí.
import {webkit,chromium,devices} from 'playwright-core'
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {mkdtempSync,rmSync,readFileSync,existsSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import vm from 'node:vm'
const NOVA=new URL('../mobil.nosync/web',import.meta.url).pathname,STARA=process.env.ARCHA_STARA||'',[kdo='android',...casti]=process.argv.slice(2),IPHONE=kdo==='iphone'
const TYP={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8',webmanifest:'application/manifest+json',svg:'image/svg+xml',png:'image/png',pdf:'application/pdf',woff2:'font/woff2'}
const sw=d=>readFileSync(d+'/sw.js','utf8'),jadro=new Set(JSON.parse(/JADRO=(\[.*?\]),ZBYTEK/.exec(sw(NOVA))[1]))
const T=mkdtempSync(tmpdir()+'/archa-'),vady=[],zprava=[]
const over=(co,ok,vic='')=>{zprava.push(`${ok?' OK ':'VADA'} ${co}${ok?'':' → '+JSON.stringify(vic)}`);if(!ok)vady.push(co)}
/** Web s volitelnou poruchou: s.porucha(cesta) vrátí 'pryc' (spojení spadne), 'visi', složku s jinou verzí, nebo nic. */
async function web(koren=NOVA){
 const s={koren,porucha:()=>null,visici:new Set}
 const h=createServer((q,o)=>{
  let c=decodeURIComponent(new URL(q.url,'http://x').pathname).replace(/^\/archa/,'');if(c==='/')c='/index.html'
  const p=s.porucha(c);if(p==='pryc')return q.socket.destroy();if(p==='visi'){s.visici.add(o);return}
  let f=(p||s.koren)+c;if(!existsSync(f)&&c.startsWith('/mapa/'))f=NOVA+c
  if(!existsSync(f)||!statSync(f).isFile()){o.writeHead(404).end();return}
  const d=readFileSync(f),e='"'+createHash('sha1').update(d).digest('hex').slice(0,12)+'"',v={'Content-Type':TYP[f.split('.').pop()]||'application/octet-stream','Cache-Control':'max-age=600',ETag:e}
  if(q.headers['if-none-match']===e)o.writeHead(304,v).end();else o.writeHead(200,v).end(d)
 });await new Promise(r=>h.listen(0,'127.0.0.1',r));s.url=`http://127.0.0.1:${h.address().port}/archa/`
 s.vypni=()=>{h.closeAllConnections();return new Promise(r=>h.close(r))};return s
}
const {defaultBrowserType,...dev}=devices[IPHONE?'iPhone 13':'Pixel 7']
const opt={...dev,headless:true};if(!IPHONE)opt.executablePath='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
async function telefon(o={},pred){
 const c=await(IPHONE?webkit:chromium).launchPersistentContext(mkdtempSync(T+'/prof-'),{...opt,...o}),t={c,log:[]};if(pred)await c.addInitScript(pred)
 t.p=c.pages()[0]||await c.newPage();t.p.on('pageerror',e=>t.log.push(e.message.slice(0,160)))
 t.jdi=async(u,sel,ms=400)=>{await t.p.goto('about:blank');await t.p.goto(u,{waitUntil:'commit'});if(sel)await t.p.waitForSelector(sel,{timeout:15000});await t.p.waitForTimeout(ms)}
 t.text=(s,n=90)=>t.p.locator(s).first().innerText({timeout:4000}).then(x=>x.replace(/\s+/g,' ').slice(0,n),e=>'není')
 t.sklad=()=>t.p.evaluate(async()=>{const v={};for(const k of await caches.keys())v[k]=(await(await caches.open(k)).keys()).length;return v});return t
}
async function uloz(t,w){
 await t.jdi(w.url+'#domu','.dlazdice',800)
 await t.p.evaluate(()=>localStorage.setItem('archa:domov','{"n":"Tábor","x":14.6578,"y":49.4144}'))
 await t.jdi(w.url+'#ulozit','h1');await t.p.waitForSelector('#stahnout, #sem',{state:'attached'});if(await t.p.locator('#sem').count()){await t.p.locator('details summary').first().click();await t.p.click('#sem');await t.p.waitForSelector('#stahnout')}
 await t.p.click('#stahnout');await t.p.waitForFunction(()=>/uložená/.test(document.querySelector('#obsah h1')?.textContent||''),null,{timeout:70000});await t.p.waitForTimeout(500)
}
const stav=(t,u)=>t.p.evaluate(u=>fetch(u).then(async r=>[r.status,(await r.arrayBuffer()).byteLength],e=>[0,0]),u)
const nahravka=Object.keys(JSON.parse(readFileSync(NOVA+'/data/mobil/balicky.json')).soubory).find(k=>k.startsWith('z/')).slice(2)
const HLAS=`/archa/web/zvuk/${nahravka}.m4a`,DLAZDICE='/archa/dlazdice/cesko/14/8859/5610'
const C={
 async offline(){
  const w=await web(),t=await telefon();await uloz(t,w);over('po uložení se stránka vrátí nahoru',await t.p.evaluate(()=>scrollY)===0);await w.vypni();const {p,jdi,text}=t
  await jdi(w.url,'.dlazdice',2500);over('úvod hlásí uloženo',/je uložená/.test(await text('#karta')),await text('#karta'))
  const b=await text('#bliz',400);over('nejbližší nemocnice',/Nemocnice Tábor/.test(b),b);over('rádio má kmitočet',/\d+,\d/.test(await text('#r')),await text('#r'));over('verze na úvodu',/Archa \d.*\([0-9a-f]{8}\)/.test(await text('.paticka')),await text('.paticka'))
  await p.fill('.hledani input','spadla babička');await p.waitForTimeout(1200);over('hledání',/pad|spad/i.test(await text('.vysledky',300)),await text('.vysledky',300))
  await jdi(w.url+'#pomoc/zdravi','.volba');over('první pomoc má volby',await p.locator('.volba').count()>=6)
  await jdi(w.url+'#plan/blackout-prvni-hodina','[data-cti]');await p.evaluate(()=>{window.__a=[];const P=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){__a.push(this);return P.call(this)}});await p.locator('[data-cti]').first().click();await p.waitForTimeout(2500)
  const hl=await p.evaluate(()=>({cas:Math.max(...__a.map(a=>a.currentTime)),chyba:__a[0]?.error?.message||null,cte:!!document.querySelector('.cte')}));over('hlas čte',hl.cas>.3&&!hl.chyba&&hl.cte,hl)
  await jdi(w.url+'#mapa','#mapa canvas',2500);await p.evaluate(()=>__mapa.jumpTo({center:[14.6578,49.4144],zoom:15.6}));await p.waitForTimeout(2000);const m=await p.evaluate(()=>[__mapa.queryRenderedFeatures().length,__mapa.areTilesLoaded()]);over('mapa do úrovně ulic',m[0]>100&&m[1],m)
  await jdi(w.url+'#clanek/wiki/Crush_syndrom','iframe',1200);await p.frameLocator('iframe').locator('a').first().click();await p.waitForTimeout(1000);over('odkaz v článku',!/Crush/.test(p.url())&&(await p.frameLocator('iframe').locator('h1').innerText()).length>2,p.url())
  await jdi(w.url+'#opravy','#obsah h1');over('17 oprav',await p.locator('a[href^="#oprava/"]').count()===17);await jdi(w.url+'#licence','.seznam');over('licence offline',/ODbL/.test(await text('#obsah',3000)))
  over('papír v PDF offline',(await stav(t,'/archa/archa-na-papir.pdf'))[1]>1e5);over('žádná chyba skriptu',!t.log.length,t.log);await t.c.close()
 },
 async jadro(){
  // Člověk Archu otevře a hned ztratí signál: nic mimo jádro nedorazí.
  const w=await web();w.porucha=c=>jadro.has(c)||['/index.html','/sw.js'].includes(c)?null:'pryc'
  const t=await telefon();await t.jdi(w.url,'.dlazdice',1500);await w.vypni();await t.jdi(w.url,null,3000);over('jen jádro: rozcestník offline',await t.p.locator('.dlazdice').count()===8,await t.text('#obsah'))
  await t.p.locator('.dlazdice').first().click();await t.p.waitForTimeout(700);over('jen jádro: návod offline',await t.p.locator('.volba').count()>=6);await t.c.close()
 },
 async visi(){
  // Spojení se tváří živě, ale nic neposílá. Tlačítka musí fungovat dál.
  const w=await web();w.porucha=c=>jadro.has(c)||['/index.html','/sw.js'].includes(c)?null:'visi'
  const t=await telefon();await t.jdi(w.url,'.dlazdice',1500);for(const [k,s] of [['.dlazdice >> nth=1','.volba'],['.tisen','a[href="tel:112"]']]){await t.p.locator(k).click();await t.p.waitForTimeout(800);over('visící síť: '+k,await t.p.locator(s).count()>0,await t.text('#obsah'));await t.p.goto(w.url+'#domu');await t.p.waitForTimeout(500)}
  await t.p.goto(w.url+'#mapa');await t.p.waitForTimeout(700);await t.p.goto(w.url+'#pomoc/ohen');await t.p.waitForTimeout(800);over('visící síť: odchod z mapy, která se nenačte',await t.p.locator('.volba').count()>0,await t.text('#obsah'))
  w.porucha=()=>'visi';const t0=Date.now();await t.jdi(w.url,'.dlazdice',0);over('visící síť: nové otevření do 3 s',Date.now()-t0<3000,Date.now()-t0);await t.c.close();await w.vypni()
 },
 async aktualizace(){
  if(!STARA){zprava.push(' --  aktualizace přeskočena (ARCHA_STARA není)');return}
  const w=await web(STARA),t=await telefon();await uloz(t,w);w.koren=NOVA;const V=/V='(\w+)'/.exec(sw(NOVA))[1]
  // Nová verze se stáhne na pozadí, balíčky hlasu ale zatím ne.
  w.porucha=c=>c.startsWith('/balik/')?'pryc':null;await t.jdi(w.url,'.dlazdice',500);await t.p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();for(let i=0;i<150&&!r.waiting;i++)await new Promise(o=>setTimeout(o,100))})
  await t.jdi(w.url,'.dlazdice',2500);const k=await t.sklad();over('aktualizace převzala vládu',Object.keys(k).includes('archa-slupka-'+V)&&Object.keys(k).length===2,k)
  await w.vypni();await t.jdi(w.url,'.dlazdice',1500);over('po aktualizaci offline hlas zůstal',(await stav(t,HLAS))[0]===200,await stav(t,HLAS));over('po aktualizaci offline mapa zůstala',(await stav(t,DLAZDICE))[1]>100,await stav(t,DLAZDICE));over('karta říká pravdu',/máte novou verzi/.test(await t.text('#karta')),await t.text('#karta'));over('aktualizace bez chyb',!t.log.length,t.log);await t.c.close()
 },
 async smes(){
  // Web při výměně pošle nový sw.js a k němu starý app.js. Stará Archa musí běžet dál a oprava se dotáhnout později.
  if(!STARA)return
  const w=await web(STARA),t=await telefon();await t.jdi(w.url,'.dlazdice',2500);w.koren=NOVA;w.porucha=c=>c==='/web/app.js'?STARA:null
  const u=()=>t.p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update().catch(()=>{});for(let i=0;i<60&&(r.installing||!r.waiting&&i<25);i++)await new Promise(o=>setTimeout(o,100));return!!r.waiting})
  over('směs verzí se odmítne',!await u());await t.jdi(w.url,'.dlazdice',800);over('stará verze běží dál',await t.p.locator('.dlazdice').count()===8);w.porucha=()=>null;over('potom se aktualizace dokončí',await u());await t.jdi(w.url,'.dlazdice',1500);over('nová verze běží',/Archa \d/.test(await t.text('.paticka')),await t.text('.paticka'));await t.c.close();await w.vypni()
 },
 async rozhrani(){
  const w=await web(),t=await telefon(),{p}=t;await t.jdi(w.url,'.dlazdice',800)
  await p.locator('.dlazdice').first().click();await p.waitForSelector('.volba');const V=p.url();await p.evaluate(()=>location.hash='pomoc/zdravi-krvaceni');await p.waitForTimeout(300);await p.locator('.dalsi-krok a').first().click();await p.waitForTimeout(300);await p.locator('.dalsi-krok a').first().click();await p.waitForTimeout(300)
  const cesta=[];for(let i=0;i<4;i++){cesta.push(p.url().split('#')[1]);await p.click('#zpatky').catch(()=>{});await p.waitForTimeout(300)}
  over('Zpět v průvodci se vrací, nechodí dokola',cesta.join()==='pomoc/zdravi-krvaceni/2,pomoc/zdravi-krvaceni/1,pomoc/zdravi-krvaceni,pomoc/zdravi'&&/#domu$|archa\/$/.test(p.url()),[...cesta,p.url()])
  const q=await t.c.newPage();await q.goto(w.url+'#pomoc/zdravi-krvaceni/2');await q.waitForSelector('#zpatky');for(let i=0;i<3;i++){await q.click('#zpatky');await q.waitForTimeout(300)}over('Zpět z přímého odkazu neopustí Archu',q.url().endsWith('#domu')&&await q.locator('.dlazdice').count()===8,q.url());await q.close()
  await p.goto(w.url+'#pomoc/zdravi-krvaceni/vse');await p.waitForTimeout(400);await p.evaluate(()=>scrollTo(0,400));await p.waitForTimeout(200);await p.evaluate(()=>location.hash='domu');await p.waitForTimeout(500);await p.evaluate(()=>location.hash='pomoc/zdravi-krvaceni/vse');await p.waitForTimeout(500);over('znovu otevřený návod začíná nahoře',await p.evaluate(()=>scrollY)===0,await p.evaluate(()=>scrollY))
  let sirka=0;for(const [s,v] of [[320,568],[360,640]]){await p.setViewportSize({width:s,height:v});for(const vel of [0,1])for(const h of ['domu','pomoc/zdravi-krvaceni/1','mapa','ulozit','plan/blackout-prvni-hodina']){await p.evaluate(x=>x?document.documentElement.dataset.velke='':delete document.documentElement.dataset.velke,vel);await p.evaluate(h=>location.hash=h,h);await p.waitForTimeout(350);const r=await p.evaluate(()=>[document.documentElement.scrollWidth,Math.round(document.querySelector('.tisen').getBoundingClientRect().right),[...document.querySelectorAll('#obsah *')].filter(e=>e.getBoundingClientRect().right>document.documentElement.clientWidth+1).slice(-3).map(e=>e.tagName+'.'+e.className+' '+e.textContent.slice(0,30))]);if(r[0]>s+1||r[1]>s)sirka++,over(`šířka ${s} ${vel?'velké písmo ':''}${h}`,false,r)}}over('nic nepřetéká na 320 a 360 px',!sirka)
  await p.evaluate(()=>delete document.documentElement.dataset.velke);await p.setViewportSize({width:667,height:375});await p.evaluate(()=>location.hash='pomoc/zdravi-krvaceni/1');await p.waitForTimeout(400);const y=await p.evaluate(()=>{const r=document.querySelector('h1').getBoundingClientRect();return[r.top,innerHeight,getComputedStyle(document.querySelector('#nav')).position]});over('na šířku je 112 celé vidět',await p.evaluate(()=>{const r=document.querySelector('.tisen').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.width>50}));over('na šířku lišta nezakrývá krok',y[2]==='static'&&y[0]<y[1],y)
  await p.setViewportSize({width:390,height:760});await p.goto(w.url+'#mapa');await p.waitForSelector('#najdi input');await p.fill('#najdi input','Tábor');await p.waitForTimeout(900);await p.keyboard.press('Tab');await p.waitForTimeout(500);over('našeptávač jde i klávesnicí',IPHONE||await p.evaluate(()=>!!document.activeElement.closest('.naseptavac')))
  over('rozhraní bez chyb skriptu',!t.log.length,t.log);await t.c.close()
  // Úložiště zakázané nebo s nesmysly
  const z=await telefon({},()=>{if(location.protocol==='http:')for(const k of['domov','pins','vrstvy2','pohled','okoli','rozdelano','tempo','postup-blackout-prvni-hodina'])localStorage.setItem('archa:'+k,'"nesmysl"')});for(const h of['domu','plan/blackout-prvni-hodina','mapa']){await z.jdi(w.url+'#'+h,'h1',1200);over('nesmyslná uložená data: '+h,!/nepodařilo/.test(await z.text('#obsah')),await z.text('#obsah'))}await z.c.close();await w.vypni()
 },
 async stary(){
  // iPhone před iOS 16.4 nemá DecompressionStream. Vlastní rozbalení musí dát stejná data.
  const g={self:{fetch:()=>{},addEventListener:()=>{}},caches:{},location:{},Response,Blob,URL,crypto,console};vm.createContext(g);vm.runInContext(sw(NOVA)+';self.R=rozbal',g)
  const M=JSON.parse(readFileSync(NOVA+'/data/mobil/balicky.json')).mapa;let n=0,zle=0
  for(const k of['e0','p-276-175','d-1107-701','d-1107-702'].filter(k=>M[k])){const b=readFileSync(`${NOVA}/mapa/${k}.${M[k][0]}.bin`),x=b.readUInt32LE(0);for(let i=0;i<x;i+=Math.ceil(x/80)){const o=b.readUInt32LE(8+12*i),d=b.readUInt32LE(12+12*i),t=b.subarray(o,o+d);n++;if(Buffer.compare(Buffer.from(g.self.R(new Uint8Array(t))),gunzipSync(t)))zle++}}
  over(`vlastní rozbalení mapy (${n} dlaždic)`,n>100&&!zle,{n,zle})
 }
}
const hlidac=setTimeout(()=>{console.log(zprava.join('\n'));console.error('Zkouška se zasekla.');process.exit(2)},170000)
// Části jsou na sobě nezávislé, běží po dvou, ať počítač stíhá.
const fronta=(casti.length?casti:Object.keys(C));await Promise.all([1,2].map(async()=>{for(let k;k=fronta.shift();){const t0=Date.now();try{await C[k]()}catch(e){over(k+' spadla',false,e.message.slice(0,300))}zprava.push(`     ${k} ${((Date.now()-t0)/1e3).toFixed(1)} s`)}}))
clearTimeout(hlidac);rmSync(T,{recursive:true,force:true});console.log(kdo+'\n'+zprava.join('\n')+'\n'+(vady.length?'VADY: '+vady.length:'VŠE V POŘÁDKU'));process.exit(vady.length?1:0)
