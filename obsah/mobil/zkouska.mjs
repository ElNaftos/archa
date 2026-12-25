import {webkit,chromium,devices} from 'playwright-core'
import {spawn} from 'node:child_process'
import {mkdtempSync,mkdirSync,symlinkSync} from 'node:fs'
import {tmpdir} from 'node:os'
// Zkouška telefonní verze bez internetu: node zkouska.mjs iphone|android   (jen při vývoji; potřebuje playwright-core a pro iphone jeho WebKit)
// Stáhne Archu, vypne server a projde úvod, hledání, návody, hlas, mapu, články a opravy. Snímky dá do dočasné složky.
const T=mkdtempSync(tmpdir()+'/archa-'),S=T+'/';mkdirSync(S+'web');symlinkSync(new URL('../mobil.nosync/web',import.meta.url).pathname,S+'web/archa')
const kdo=process.argv[2],port=kdo==='iphone'?8793:8794,U=`http://127.0.0.1:${port}/archa/`
const PY=`import http.server,functools
class H(http.server.SimpleHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.mjs':'text/javascript','.js':'text/javascript'}
    def end_headers(s): s.send_header('Cache-Control','no-store'); super().end_headers()
    def log_message(s,*a): pass
http.server.ThreadingHTTPServer(('127.0.0.1',${port}),functools.partial(H,directory='${S}web')).serve_forever()`
const srv=()=>spawn('python3',['-B','-c',PY],{stdio:'ignore'})
let s=srv();await new Promise(r=>setTimeout(r,900))
const E=kdo==='iphone'?webkit:chromium,d=devices[kdo==='iphone'?'iPhone 13':'Pixel 7'];const {defaultBrowserType,...dev}=d
const opt={...dev,headless:true};if(kdo!=='iphone')opt.executablePath='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const c=await E.launchPersistentContext(mkdtempSync(S+'prof-'),opt),p=c.pages()[0]||await c.newPage(),o={kdo},log=[]
p.on('pageerror',e=>log.push('PAGEERR '+e.message.slice(0,200)));p.on('console',m=>m.type()==='error'&&log.push(m.text().slice(0,160)))
const jdi=async(h,sel,ms=600)=>{await p.goto('about:blank');await p.goto(U+h);await p.waitForSelector(sel,{timeout:15000});await p.waitForTimeout(ms)}
const krok=async(n,f)=>{try{o[n]=await f()}catch(e){o[n]='CHYBA '+e.message.slice(0,200)}}
try{
 await jdi('','.dlazdice',1500);o.neulozi=await p.evaluate(()=>'neulozi' in document.documentElement.dataset);o.sw=await p.evaluate(()=>!!navigator.serviceWorker?.controller);o.karta=await p.locator('#karta').innerText()
 await jdi('#ulozit','#obsah h1');o.navod=(await p.locator('#obsah').innerText()).slice(0,420);await p.screenshot({path:S+kdo+'1.png'})
 if(kdo==='iphone'){await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));await jdi('','#obsah h1',1500);o.prvniSpusteni=p.url().split('/').pop()}
 await jdi('#ulozit','#stahnout');await p.fill('#obec input','Tábor');await p.waitForTimeout(900);await p.locator('#obec .naseptavac button').first().click();await p.waitForTimeout(900)
 o.tlacitko=await p.locator('#stahnout').innerText();await p.screenshot({path:S+kdo+'2.png'})
 const t=Date.now();await p.click('#stahnout');await p.waitForFunction(()=>/uložená/.test(document.querySelector('#obsah h1')?.textContent||''),null,{timeout:70000});o.stahovani_s=(Date.now()-t)/1e3;await p.screenshot({path:S+kdo+'3.png'})
 s.kill();await new Promise(r=>setTimeout(r,600));o.server=await fetch(U).then(()=>'BĚŽÍ',()=>'vypnutý')
 await krok('domu',async()=>{await jdi('','.dlazdice',2500);return[await p.locator('#karta').innerText(),(await p.locator('#bliz').innerText()).slice(0,90),(await p.locator('#r').innerText()).slice(0,40)]})
 await krok('hledani',async()=>{await p.fill('.hledani input','spadla babička');await p.waitForTimeout(1500);return(await p.locator('.vysledky').innerText()).slice(0,120)})
 await krok('navod_offline',async()=>{await jdi('#pomoc/zdravi','.volba');return await p.locator('.volba').count()})
 await krok('hlas',async()=>{await jdi('#plan/blackout-prvni-hodina','[data-cti]');await p.evaluate(()=>{window.__a=[];const P=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__a.push(this);return P.call(this)}});await p.locator('[data-cti]').first().click();await p.waitForTimeout(2500);return p.evaluate(()=>({n:__a.length,cas:__a.map(a=>a.currentTime),chyba:__a.map(a=>a.error?.message||null),cte:document.querySelector('.cte')?.textContent.slice(0,40),hlaska:document.querySelector('#oznameni').textContent}))})
 await krok('mapa',async()=>{await jdi('#mapa','#mapa canvas',4000);await p.screenshot({path:S+kdo+'4.png'});return(await p.locator('#nej').innerText()).slice(0,60)})
 await krok('clanek',async()=>{await jdi('#clanek/wiki/Crush_syndrom','iframe',1200);return(await p.frameLocator('iframe').locator('body').innerText()).slice(0,60)})
 await krok('mapa_ulice',async()=>{await jdi('#mapa','#mapa canvas',2500);await p.evaluate(()=>window.__mapa.jumpTo({center:[14.6578,49.4144],zoom:15.6}));await p.waitForTimeout(2000);return p.evaluate(()=>({budov:window.__mapa.queryRenderedFeatures().length,nacteno:window.__mapa.areTilesLoaded()}))})
 await krok('odkaz_clanku',async()=>{await jdi('#clanek/wiki/Crush_syndrom','iframe',1200);await p.screenshot({path:S+kdo+'5.png'});await p.frameLocator('iframe').locator('a').first().click();await p.waitForTimeout(1200);return[p.url().split('#')[1],(await p.frameLocator('iframe').locator('h1').innerText())]})
 await krok('opravy',async()=>{await jdi('#opravy','#obsah h1');return p.locator('a[href^="#oprava/"]').count()})
}catch(e){o.PAD=e.message.slice(0,400);await p.screenshot({path:S+kdo+'X.png'}).catch(()=>{})}
s.kill();await c.close();console.log(JSON.stringify({...o,log:log.slice(0,8),n:log.length},null,1))
if(o.PAD||JSON.stringify(o).includes('CHYBA'))process.exitCode=1
console.log('snímky:',T)
