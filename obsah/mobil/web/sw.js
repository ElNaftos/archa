// Archa bez internetu: odpovídá místo serveru z dat uložených v telefonu nebo počítači.
const V='__VERZE__',B='__ZAKLAD__',JADRO=__JADRO__,ZBYTEK=__ZBYTEK__
const SC='archa-slupka-'+V,DC='archa-data',VSE=new Set([...JADRO,...ZBYTEK])
// Vlastní odkaz na síť: v nouzovém režimu běží tenhle soubor přímo ve stránce a fetch vede sem.
const sit=self.fetch.bind(self),sklad=async n=>{try{return await caches.open(n)}catch{return{match:async()=>undefined,put:async()=>{}}}}
const cerstve=u=>new Request(B+u,{cache:'no-cache'})
self.addEventListener('install',e=>e.waitUntil((async()=>{
 // První uložení musí být rychlé. Při aktualizaci se naopak nejdřív stáhne všechno, aby stará verze zůstala, dokud není nová celá.
 const uzMa=(await caches.keys()).some(k=>k.startsWith('archa-slupka-')&&k!==SC),c=await caches.open(SC)
 await c.addAll((uzMa?[...VSE]:JADRO).map(cerstve))
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('archa-slupka-')&&k!==SC)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('message',e=>{if(e.data==='nova')self.skipWaiting()})

// ---------- balíčky ----------
const pam=new Map,bezi=new Map;let pamB=0
async function slupka(u){
 const c=await sklad(SC),h=await c.match(B+u);if(h)return h
 const r=await sit(cerstve(u));if(r.ok&&VSE.has(u))await c.put(B+u,r.clone());return r
}
const jsony=new Map
const json=u=>{if(!jsony.has(u))jsony.set(u,slupka(u).then(r=>{if(!r.ok)throw Error(u);return r.json()}).catch(e=>{jsony.delete(u);throw e}));return jsony.get(u)}
async function balik(slozka,k,h){
 const u=`${B}/${slozka}/${k}.${h}.bin`
 if(pam.has(u)){const b=pam.get(u);pam.delete(u);pam.set(u,b);return b}
 if(bezi.has(u))return bezi.get(u)
 const p=(async()=>{
  const c=await sklad(DC);let r=await c.match(u)
  if(!r){r=await sit(u);if(!r.ok)throw Error('balík '+r.status);await c.put(u,r.clone()).catch(()=>{})}
  const b=await r.arrayBuffer();pam.set(u,b);pamB+=b.byteLength
  for(const [x,y] of pam){if(pamB<24e6||pam.size<2)break;pam.delete(x);pamB-=y.byteLength}
  return b
 })().finally(()=>bezi.delete(u))
 bezi.set(u,p);return p
}
function cisloDlazdice(z,x,y){
 let a=0;for(let i=0;i<z;i++)a+=4**i
 let n=2**z,d=0
 for(let s=n/2;s>=1;s/=2){const rx=x&s?1:0,ry=y&s?1:0;d+=s*s*((3*rx)^ry);if(!ry){if(rx){x=n-1-x;y=n-1-y}[x,y]=[y,x]}}
 return a+d
}
const nic=(kod=404)=>new Response('',{status:kod})
async function dlazdice(j,z,x,y){
 const k=j==='evropa'?z<8?'e0':`e-${x>>z-8}-${y>>z-8}`:z<13?`p-${x>>z-9}-${y>>z-9}`:`d-${x>>z-11}-${y>>z-11}`
 const M=await json('/data/mobil/balicky.json'),m=M.mapa[k];if(!m)return nic()
 const b=await balik('mapa',k,m[0]),d=new DataView(b),id=cisloDlazdice(z,x,y);let l=0,h=d.getUint32(0,true)-1
 while(l<=h){const s=l+h>>1,v=d.getUint32(4+12*s,true)
  if(v===id){const o=d.getUint32(8+12*s,true),n=d.getUint32(12+12*s,true);return new Response(new Response(b.slice(o,o+n)).body.pipeThrough(new DecompressionStream('gzip')),{headers:{'Content-Type':'application/x-protobuf'}})}
  v<id?l=s+1:h=s-1}
 return nic()
}
async function soubor(cesta,typ,rozsah){
 const M=await json('/data/mobil/balicky.json'),s=M.soubory[cesta];if(!s)return nic()
 const [k,o,n]=s,b=(await balik('balik',k,M.balik[k][0])).slice(o,o+n),h={'Content-Type':typ,'Accept-Ranges':'bytes'},m=/^bytes=(\d*)-(\d*)$/.exec(rozsah||'')
 if(!m||!m[1]&&!m[2])return new Response(b,{headers:h})
 const a=m[1]?+m[1]:Math.max(0,n-m[2]),c=m[1]&&m[2]?Math.min(+m[2],n-1):n-1
 return a>c?nic(416):new Response(b.slice(a,c+1),{status:206,headers:{...h,'Content-Range':`bytes ${a}-${c}/${n}`}})
}

// ---------- místa ----------
const slozit=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
const vzdal=(a,b,c,d)=>Math.hypot((a-c)*Math.cos((b+d)/2e5*Math.PI/180),b-d)*1.11195
const mista=async()=>{const M=await json('/data/mobil/mista.json');M.obce.s??=M.obce.n.map(slozit);return M}
const ulice=async()=>{const U=await json('/data/mobil/ulice.json');U.s??=U.n.map(slozit);return U}
async function hledejMista(q){
 const f=slozit(q),out=[];if(f.length<2)return out
 const {obce:O}=await mista(),r=[];for(let i=0;i<O.n.length;i++)if(O.s[i].startsWith(f))r.push(i)
 r.sort((a,b)=>(O.s[a]!==f)-(O.s[b]!==f)||O.k[a]-O.k[b]||O.n[a].length-O.n[b].length)
 for(const i of r.slice(0,6))out.push({n:O.n[i],o:{1:'velké město',2:'město',3:'obec',4:'část obce'}[O.k[i]],x:O.x[i]/1e5,y:O.y[i]/1e5,z:{1:12,2:13,3:14}[O.k[i]]||15})
 const [a,b='']=f.split(',').map(s=>s.trim()),U=await ulice().catch(()=>null)
 if(U){
  const hledej=(u,o)=>{const v=[];u=u.replace(/[\d/ ]+$/,'');if(u.length<3)return v;for(let i=0;i<U.n.length&&v.length<3000;i++)if(U.s[i].startsWith(u)&&(!o||slozit(U.obce[U.o[i]]).startsWith(o)))v.push(i);return v.sort((x,y)=>(U.s[x]!==u)-(U.s[y]!==u)||U.v[U.o[x]]-U.v[U.o[y]]||U.n[x].length-U.n[y].length)}
  let v=hledej(a,b);if(!v.length&&!b&&a.includes(' ')){const j=a.lastIndexOf(' ');v=hledej(a.slice(0,j),a.slice(j+1))}
  for(const i of v.slice(0,7))out.push({n:U.n[i],o:'ulice · '+U.obce[U.o[i]],x:U.x[i]/1e5,y:U.y[i]/1e5,z:16})
 }
 return out
}
async function nejblizsi(x,y,druhy){
 const {body:P}=await mista(),out={}
 for(const k of druhy){
  const b=P[k],v=[];if(b)for(let i=0;i<b.x.length;i++){const m=vzdal(x,y,b.x[i],b.y[i]);if(m<1e5)v.push([m,i])}
  out[k]=v.sort((a,c)=>a[0]-c[0]).slice(0,3).map(([m,i])=>({m:Math.round(m),x:b.x[i]/1e5,y:b.y[i]/1e5,n:b.n[i],d:b.d[i]||'',smer:(Math.round(Math.atan2((b.x[i]-x)*Math.cos(y/1e5*Math.PI/180),b.y[i]-y)*180/Math.PI)+360)%360}))
 }
 return out
}
async function body(k){
 const b=(await mista()).body[k];return{type:'FeatureCollection',features:b?b.x.map((x,i)=>({type:'Feature',geometry:{type:'Point',coordinates:[x/1e5,b.y[i]/1e5]},properties:{k:+k,n:b.n[i],d:b.d[i]||''}})):[]}
}
async function radio(x,y){
 return(await json('/data/mobil/vysilace.json')).filter(v=>v.b).map(v=>{const km=vzdal(x,y,v.b[0]*1e5,v.b[1]*1e5)/1e3;return[km/(v.silny?2.2:1),{...v,km:Math.round(km)}]}).sort((a,b)=>a[0]-b[0]).map(v=>v[1])
}
async function clanky(q){
 const W=await json('/data/mobil/clanky.json'),s=slozit(q).split(/\s+/).filter(x=>x.length>2).map(x=>x.slice(0,Math.max(4,x.length-2)));if(!s.length)return[]
 return Object.entries(W).map(([c,a])=>{const t=slozit(a.t),b=slozit(a.u);return[s.reduce((n,x)=>n+(t.includes(x)?5:b.includes(x)?1:-9),0),{kniha:'wiki',cesta:c,titul:a.t,cs:'',uryvek:a.u}]}).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]).slice(0,8).map(x=>x[1])
}
const API={
 stav:()=>json('/data/mobil/stav.json'),navody:()=>json('/data/mobil/navody.json'),archiv:()=>json('/data/mobil/archiv.json'),zdroje:()=>[],clanky:()=>[],
 mista:q=>hledejMista(q.get('q')||''),body:q=>q.get('zeme')===(q.get('k')==='7'?'ochrana':'cz')?body(q.get('k')):{type:'FeatureCollection',features:[]},
 nejblizsi:q=>nejblizsi(q.get('x')*1e5,q.get('y')*1e5,q.get('k').split(',')),radio:q=>radio(q.get('x')*1e5,q.get('y')*1e5),
 trasa:()=>({chyba:'Trasu po silnicích umí jen velká Archa v počítači.'}),
 hledat:async q=>{const k=q.getAll('k'),t=q.get('q')||'';return{mista:(await hledejMista(t).catch(()=>[])).slice(0,4),knihy:!k.length||k.includes('wiki')?{wiki:await clanky(t).catch(()=>[])}:{}}}
}
const odpoved=(d,kod=200)=>new Response(JSON.stringify(d),{status:kod,headers:{'Content-Type':'application/json; charset=utf-8'}})
async function odbav(r,url){
 const p=url.pathname.slice(B.length)
 if(r.mode==='navigate'&&(p==='/'||p==='/index.html'))return slupka('/')
 let m
 if(m=/^\/api\/([a-z]+)$/.exec(p)){
  if(r.method!=='GET'||!API[m[1]])return odpoved({chyba:404},404)
  try{return odpoved(await API[m[1]](url.searchParams))}catch(e){return odpoved({chyba:String(e)},503)}
 }
 if(r.method!=='GET')return sit(r)
 if(m=/^\/dlazdice\/(cesko|evropa)\/(\d+)\/(\d+)\/(\d+)$/.exec(p))return dlazdice(m[1],+m[2],+m[3],+m[4]).catch(()=>nic(504))
 if(m=/^\/web\/zvuk\/([\da-f]+)\.m4a$/.exec(p))return soubor('z/'+m[1],'audio/mp4',r.headers.get('Range')).catch(()=>nic(504))
 if(m=/^\/data\/opravy\/(.+)$/.exec(p))return soubor('o/'+decodeURIComponent(m[1]),/\.png$/.test(p)?'image/png':/\.webp$/.test(p)?'image/webp':'image/jpeg').catch(()=>nic(504))
 if(m=/^\/kniha\/wiki\/(.+)$/.exec(p)){
  const c=decodeURIComponent(m[1]),a=(await json('/data/mobil/clanky.json'))[c];if(!a)return odpoved({chyba:404},404)
  const e=s=>s.replace(/[&<>"]/g,x=>'&#'+x.charCodeAt(0)+';')
  return new Response(`<!doctype html><html lang="cs"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(a.t)}</title><body><h1>${e(a.t)}</h1>${a.h}<hr><p>Zkrácený článek z české Wikipedie bez obrázků, stav 29. 9. 2026. Autoři: přispěvatelé Wikipedie, licence CC BY-SA 4.0. Celý článek a historie: cs.wikipedia.org/wiki/${e(c)}</p></body></html>`,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'"}})
 }
 return slupka(p).catch(()=>nic(504))
}
const moje=u=>u.origin===location.origin&&u.pathname.startsWith(B+'/')&&!/^\/(sw\.js|mapa\/|balik\/|archa-[\w-]+\.pdf)/.test(u.pathname.slice(B.length))
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(moje(u))e.respondWith(odbav(e.request,u))})
if(self.document)self.fetch=(p,o)=>{const r=new Request(p,o),u=new URL(r.url);return moje(u)?odbav(r,u):sit(p,o)}
