// Archa bez internetu: odpovídá místo serveru z dat uložených v telefonu nebo počítači.
const V='__VERZE__',B='__ZAKLAD__',JADRO=__JADRO__,ZBYTEK=__ZBYTEK__
// Otisk každého souboru. Kdyby web při výměně verze poslal směs starých a nových souborů, nová verze se neuloží a stará běží dál.
const OTISKY=__OTISKY__
const SC='archa-slupka-'+V,DC='archa-data',STARE=B+'/stare.json',VSE=new Set([...JADRO,...ZBYTEK])
// Vlastní odkaz na síť: v nouzovém režimu běží tenhle soubor přímo ve stránce a fetch vede sem.
const sit=self.fetch.bind(self),sklad=async n=>{try{return await caches.open(n)}catch{return{match:async()=>undefined,put:async()=>{}}}}
const cerstve=u=>new Request(B+u,{cache:'no-cache',...(OTISKY[u]?{integrity:'sha256-'+OTISKY[u]}:{})})
/** Stáhne celý soubor. Když 30 s nepřijde ani bajt, spojení ukončí, aby Archa nečekala donekonečna. */
async function cele(co,ms=30000){
 const a=new AbortController;let t;const hlidej=()=>{clearTimeout(t);t=setTimeout(()=>a.abort(),ms)};hlidej()
 try{
  const r=await sit(co,{signal:a.signal});if(!r.ok||!r.body)return r
  const c=r.body.getReader(),k=[];for(;;){const {done,value}=await c.read();if(done)break;k.push(value);hlidej()}
  return new Response(new Blob(k),{status:r.status,headers:{'Content-Type':r.headers.get('Content-Type')||''}})
 }finally{clearTimeout(t)}
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 // První uložení musí být rychlé. Při aktualizaci se naopak nejdřív stáhne všechno, aby stará verze zůstala, dokud není nová celá.
 const uzMa=(await caches.keys()).some(k=>k.startsWith('archa-slupka-')&&k!==SC),c=await caches.open(SC)
 await c.addAll((uzMa?[...VSE]:JADRO).map(cerstve))
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('archa-slupka-')&&k!==SC){
  // Starý seznam balíčků zůstane, dokud se nestáhnou nové. Hlas a mapa tak po aktualizaci nezmizí.
  const d=await caches.open(DC),s=await(await caches.open(k)).match(B+'/data/mobil/balicky.json');if(s&&!await d.match(STARE)&&(await d.keys()).length)await d.put(STARE,s)
  await caches.delete(k)
 }
 await self.clients.claim()
})()))
self.addEventListener('message',e=>{if(e.data==='nova')self.skipWaiting()})

// ---------- balíčky ----------
const pam=new Map,bezi=new Map;let pamB=0
const hex=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')
async function slupka(u){
 const c=await sklad(SC),h=await c.match(B+u);if(h)return h
 const r=await cele(cerstve(u));if(r.ok&&VSE.has(u))await c.put(B+u,r.clone()).catch(()=>{});return r          // plný disk nesmí zahodit, co už přišlo
}
const jsony=new Map
const json=u=>{if(!jsony.has(u))jsony.set(u,slupka(u).then(r=>{if(!r.ok)throw Error(u);return r.json()}).catch(e=>{jsony.delete(u);throw e}));return jsony.get(u)}
async function balik(slozka,k,h){
 const u=`${B}/${slozka}/${k}.${h}.bin`
 if(pam.has(u)){const b=pam.get(u);pam.delete(u);pam.set(u,b);return b}
 if(bezi.has(u))return bezi.get(u)
 const p=(async()=>{
  const c=await sklad(DC),r=await c.match(u);let b
  if(r)b=await r.arrayBuffer()
  else{const n=await cele(u);if(!n.ok)throw Error('balík '+n.status);b=await n.arrayBuffer();if(!(await hex(b)).startsWith(h))throw Error('balík je poškozený');await c.put(u,new Response(b)).catch(()=>{})}
  pam.set(u,b);pamB+=b.byteLength
  for(const [x,y] of pam){if(pamB<24e6||pam.size<2)break;pam.delete(x);pamB-=y.byteLength}
  return b
 })().finally(()=>bezi.delete(u))
 bezi.set(u,p);return p
}
let stareM;const stare=()=>stareM??=(async()=>{const r=await(await sklad(DC)).match(STARE);if(!r)throw Error('není');return r.json()})().catch(e=>{stareM=null;throw e})
/** Balíček podle nového seznamu, a když ještě není stažený, podle minulého. */
const najdi=async f=>f(await json('/data/mobil/balicky.json')).catch(async e=>f(await stare()).catch(()=>{throw e}))
/** iPhony před iOS 16.4 neumějí rozbalit gzip samy. */
function rozbal(b){
 let i=10;const f=b[3];if(f&4)i+=2+(b[i]|b[i+1]<<8);if(f&8)while(b[i++]);if(f&16)while(b[i++]);if(f&2)i+=2
 const o=new Uint8Array(new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(b.length-4,true));let p=0,bity=0,ma=0
 const ber=k=>{while(ma<k){if(i>=b.length)throw Error('gzip');bity|=b[i++]<<ma;ma+=8}const v=bity&(1<<k)-1;bity>>>=k;ma-=k;return v}
 const strom=d=>{const c=new Uint16Array(16),s=new Uint16Array(d.length),z=new Uint16Array(16);for(const x of d)c[x]++;c[0]=0;for(let x=1;x<16;x++)z[x]=z[x-1]+c[x-1];d.forEach((x,j)=>{if(x)s[z[x]++]=j});return[c,s]}
 const znak=([c,s])=>{let k=0,a=0,j=0;for(let l=1;l<16;l++){k|=ber(1);const n=c[l];if(k-n<a)return s[j+k-a];j+=n;a=a+n<<1;k<<=1}throw Error('gzip')}
 const LD=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LB=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0]
 const DD=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],DB=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13]
 for(let konec=0;!konec;){
  konec=ber(1);const typ=ber(2);let L,D
  if(typ===0){bity=ma=0;const n=b[i]|b[i+1]<<8;i+=4;o.set(b.subarray(i,i+n),p);p+=n;i+=n;continue}
  if(typ===1){L=strom(Array.from({length:288},(_,x)=>x<144?8:x<256?9:x<280?7:8));D=strom(Array(30).fill(5))}
  else if(typ===2){
   const hl=ber(5)+257,hd=ber(5)+1,hc=ber(4)+4,c=Array(19).fill(0),v=[];for(let x=0;x<hc;x++)c[[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15][x]]=ber(3)
   const C=strom(c);while(v.length<hl+hd){const x=znak(C);if(x<16)v.push(x);else{const q=x===16?v[v.length-1]:0;for(let n=x===16?3+ber(2):x===17?3+ber(3):11+ber(7);n--;)v.push(q)}}
   L=strom(v.slice(0,hl));D=strom(v.slice(hl,hl+hd))
  }else throw Error('gzip')
  for(let x;(x=znak(L))!==256;){if(x<256){o[p++]=x;continue}const n=LD[x-257]+ber(LB[x-257]),q=znak(D),d=DD[q]+ber(DB[q]);for(let j=0;j<n;j++,p++)o[p]=o[p-d]}
 }
 return o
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
 if(!(await json('/data/mobil/balicky.json')).mapa[k])return nic()
 const b=await najdi(M=>balik('mapa',k,M.mapa[k][0])),d=new DataView(b),id=cisloDlazdice(z,x,y);let l=0,h=d.getUint32(0,true)-1
 while(l<=h){const s=l+h>>1,v=d.getUint32(4+12*s,true)
  if(v===id){const o=d.getUint32(8+12*s,true),n=d.getUint32(12+12*s,true);const g=b.slice(o,o+n);return new Response(self.DecompressionStream?new Response(g).body.pipeThrough(new DecompressionStream('gzip')):rozbal(new Uint8Array(g)),{headers:{'Content-Type':'application/x-protobuf'}})}
  v<id?l=s+1:h=s-1}
 return nic()
}
async function soubor(cesta,typ,rozsah){
 if(!(await json('/data/mobil/balicky.json')).soubory[cesta])return nic()
 const b=await najdi(async M=>{const [k,o,n]=M.soubory[cesta];return(await balik('balik',k,M.balik[k][0])).slice(o,o+n)}),n=b.byteLength,h={'Content-Type':typ,'Accept-Ranges':'bytes'},m=/^bytes=(\d*)-(\d*)$/.exec(rozsah||'')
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
 stav:async()=>{const s=await json('/data/mobil/stav.json');return{...s,verze:{...s.verze,otisk:V.slice(0,8)}}},navody:()=>json('/data/mobil/navody.json'),archiv:()=>json('/data/mobil/archiv.json'),zdroje:()=>[],clanky:()=>[],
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
const moje=u=>u.origin===location.origin&&u.pathname.startsWith(B+'/')&&!/^\/(sw\.js|mapa\/|balik\/|stare\.json|archa-cela[\w-]*\.pdf)/.test(u.pathname.slice(B.length))
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(moje(u))e.respondWith(odbav(e.request,u))})
if(self.document)self.fetch=(p,o)=>{const r=new Request(p,o),u=new URL(r.url);return moje(u)?odbav(r,u):sit(p,o)}
