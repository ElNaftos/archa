// Offline mapa: vektorový podklad, nejbližší pomoc, trasy, vlastní body.
import {$,$$,esc,ik,cti,uloz,api,rekni,delka,smer,seznam,naseptavac,domov,MOBIL} from '/web/app.js'
import * as ML from '/web/vendor/maplibre-gl.mjs'
ML.setWorkerUrl('/web/vendor/maplibre-gl-worker.mjs')
await new Promise((ok,ne)=>{const s=document.createElement('script');s.src='/web/vendor/basemaps.js';s.onload=ok;s.onerror=ne;document.head.append(s)})

export const DRUHY={8:['Nemocnice','#c8321f','Nemocnice'],9:['Lékárny','#187a4b','Lékárna'],14:['Defibrilátory','#d1467a','Defibrilátor (AED)'],6:['Prameny a studny','#1c6fb8','Pramen nebo studna'],5:['Pítka','#3b9fd8','Pítko'],
 13:['Hasiči','#d9691e','Hasičská zbrojnice'],12:['Policie','#3b4bb0','Policie'],7:['Kryty','#6b4a1f','Objekt s krytem'],10:['Přístřešky','#8a6a3a','Přístřešek'],11:['Čerpací stanice','#7a3f94','Čerpací stanice'],15:['Nádraží','#4a5560','Nádraží'],99:['Místa z Wikipedie','#5b3fa0','Článek ve Wikipedii']}
const POZN={6:'Pitnost není zaručená. Vodu upravte.',5:'Pitnost ani provoz nejsou ověřené.',7:'Údaj jen o objektu. Vstup a stav ověřte u obce.',10:'Chrání před deštěm, ne před výbuchem.',11:'Bez proudu většina stojanů nečerpá.',13:'Dobrovolní hasiči tam nemusí být trvale.'}
const DEN={background:'#dfe4dc',earth:'#eff0ea',water:'#9cc9e6',wood_a:'#c3dcb8',wood_b:'#b4d3a7',park_a:'#d3e6c8',park_b:'#c4dfb6',scrub_a:'#d5e2c4',scrub_b:'#c9dab4',buildings:'#d6cfc4',industrial:'#e3e0de',hospital:'#f6d9d4',school:'#ece5d2',pedestrian:'#ebe6d9',
 other:'#ffffff',minor_service:'#ffffff',minor_a:'#ffffff',minor_b:'#ffffff',minor_casing:'#b9b4a8',minor_service_casing:'#cbc6ba',link:'#f7c66f',link_casing:'#b98323',major:'#fbdc86',major_casing_early:'#c29a3a',major_casing_late:'#c29a3a',highway:'#ee8a4a',highway_casing_early:'#a9501c',highway_casing_late:'#a9501c',
 bridges_other:'#ffffff',bridges_minor:'#ffffff',bridges_minor_casing:'#a59f92',bridges_link:'#f7c66f',bridges_link_casing:'#b98323',bridges_major:'#fbdc86',bridges_major_casing:'#a88430',bridges_highway:'#ee8a4a',bridges_highway_casing:'#a9501c',tunnel_major:'#f3e6c0',tunnel_highway:'#f0c4a4',tunnel_minor:'#eeeeea',
 railway:'#5c6468',boundaries:'#8b4a86',pois:{blue:'#1b6c99',green:'#2c6e40',lapis:'#3452a8',pink:'#8a4a76',red:'#a83f3f',slategray:'#5a5470',tangerine:'#94520c',turquoise:'#1f7a80'},roads_label_minor:'#33363a',roads_label_major:'#33260a',roads_label_major_halo:'#fff6df',city_label:'#15181a',city_label_halo:'#ffffff',subplace_label:'#4a5258',subplace_label_halo:'#ffffff',address_label:'#4b4640',state_label:'#7b8288',country_label:'#5b6268',ocean_label:'#2c5f86',
 landcover:{grassland:'#e2ebd4',barren:'#efe9d8',urban_area:'#e4e2dc',farmland:'#eff0e2',glacier:'#ffffff',scrub:'#dbe5c8',forest:'#c3dcb8'}}
const NOC={background:'#0b0f0d',earth:'#161c19',water:'#143a52',wood_a:'#1a2c20',wood_b:'#1c3023',park_a:'#1b2b20',park_b:'#1d3024',buildings:'#262d29',minor_a:'#3d4641',minor_b:'#46504a',other:'#38413c',minor_service:'#333b37',link:'#a5742c',major:'#a08032',highway:'#c06428',bridges_minor:'#46504a',bridges_major:'#a08032',bridges_highway:'#c06428',bridges_link:'#a5742c',
 roads_label_minor:'#d3dbd5',roads_label_minor_halo:'#111613',roads_label_major:'#f3e7c6',roads_label_major_halo:'#111613',city_label:'#ffffff',city_label_halo:'#0b0f0d',subplace_label:'#aab6ae',subplace_label_halo:'#0b0f0d',railway:'#7f8a84',boundaries:'#b184ad',pois:{blue:'#7cc4ee',green:'#8fce9f',lapis:'#a9bdf5',pink:'#e3a5cf',red:'#f0a39b',slategray:'#b9b6cc',tangerine:'#eab27a',turquoise:'#86d4d6'}}
function styl(){
 const tma=document.documentElement.dataset.tema==='tma',fl={...basemaps.namedFlavor(tma?'dark':'light'),...(tma?NOC:DEN)},u=location.origin
 const L=(z,f)=>basemaps.layers(z,fl,{lang:'cs'}).filter(f)
 // Přehled Evropy do přiblížení 10, detail Česka od 11 výš.
 const pre=L('evropa',l=>true).map(l=>({...l,id:l.id==='background'?l.id:'e-'+l.id,...(l.type==='symbol'?{maxzoom:Math.min(l.maxzoom||24,11)}:{})})).filter(l=>!(l.minzoom>=11&&l.type==='symbol'))
 const det=L('cesko',l=>l.type!=='background'&&!(l.maxzoom<=11)).map(l=>({...l,id:'c-'+l.id,minzoom:Math.max(l.minzoom||0,11)}))
 const v=[...pre.filter(l=>l.type!=='symbol'),...det.filter(l=>l.type!=='symbol'),...pre.filter(l=>l.type==='symbol'),...det.filter(l=>l.type==='symbol')]
 const zdroj=(n,a,b,bounds)=>({type:'vector',tiles:[u+'/dlazdice/'+n+'/{z}/{x}/{y}'],minzoom:a,maxzoom:b,bounds,attribution:'<a href="#licence">© přispěvatelé OpenStreetMap (ODbL), Protomaps</a>'})
 return{version:8,glyphs:u+'/web/vendor/fonts/{fontstack}/{range}.pbf',sprite:u+'/web/vendor/sprites/'+(tma?'dark':'light'),sources:{evropa:zdroj('evropa',0,10,[5.5,45.5,25,55.5]),cesko:zdroj('cesko',11,MOBIL?14:15,[12.05,48.5,18.9,51.1])},layers:v}
}
const CS={'NavigationControl.ZoomIn':'Přiblížit','NavigationControl.ZoomOut':'Oddálit','NavigationControl.ResetBearing':'Natočit na sever','Popup.Close':'Zavřít','ScaleControl.Meters':'m','ScaleControl.Kilometers':'km','Map.Title':'Mapa','AttributionControl.ToggleAttribution':'Zdroje mapy','GeolocateControl.FindMyLocation':'Kde jsem','GeolocateControl.LocationNotAvailable':'Poloha není dostupná'}
// V Safari se pomocné vlákno mapy k offline úložišti nedostane, dlaždice proto v telefonu načítá stránka.
if(MOBIL)ML.addProtocol('archa',async(p,ac)=>{const r=await fetch(p.url.replace(/^archa:/,location.protocol),{signal:ac.signal});if(!r.ok)throw Object.assign(new Error('Chybí '+r.status),{status:r.status});return{data:p.type==='json'?await r.json():await r.arrayBuffer()}})
const pres=(url,typ)=>typ==='Tile'||typ==='Source'?{url:new URL(url,location.href).href.replace(/^https?:/,'archa:')}:undefined
const nova=(el,o)=>new ML.Map({container:el,...(MOBIL?{transformRequest:pres}:{}),style:styl(),locale:CS,attributionControl:{compact:true},maxZoom:18.5,minZoom:4.5,maxBounds:[[2,43.5],[28,57.5]],fadeDuration:0,...o})
const znacka=b=>{const e=document.createElement('div');e.style.cssText=`width:22px;height:22px;border-radius:50%;background:${b};border:4px solid #fff;box-shadow:0 1px 6px #0007`;return e}
export function mini(el,d){
 try{const m=nova(el,{center:[d.x,d.y],zoom:12.6,interactive:false,attributionControl:false});new ML.Marker({element:znacka('#a83f2c')}).setLngLat([d.x,d.y]).addTo(m);return m}catch{el.innerHTML='<p style="padding:1.2rem">Náhled mapy tento prohlížeč nezobrazí.</p>';return null}
}
const vzd=(a,b)=>{const r=Math.PI/180,x=(b[0]-a[0])*Math.cos((a[1]+b[1])/2*r),y=b[1]-a[1];return Math.hypot(x,y)*111195}
const cas=m=>m<60?m+' min':Math.floor(m/60)+' h '+(m%60?m%60+' min':'')

export function mapa(koren,par){
 const cis=par.split(',').map(Number),bodP=cis.length>=3&&cis.slice(0,3).every(isFinite)?cis:null,d=domov(),pohled=cti('pohled',null)
 let zal=par==='trasa'&&!MOBIL?'trasa':par==='nejblizsi'||!bodP?'nejblizsi':'nejblizsi'
 const od={misto:{n:d.n,x:d.x,y:d.y},kam:null},vrstvy=new Set(cti('vrstvy2',[8]).map(Number)),body=cti('pins',[])
 koren.innerHTML=`<div class="mapa"><aside class="bok" aria-label="Ovládání mapy"><h1 class="skryty">Mapa</h1><div id="najdi" class="bezTisku"></div>
 <div class="zalozky" role="group" aria-label="Co ukázat">${[['nejblizsi','Nejbližší'],['trasa','Trasa'],['vrstvy','Vrstvy'],['body','Body']].filter(x=>!MOBIL||x[0]!=='trasa').map(([k,n])=>`<button type="button" data-z="${k}">${n}</button>`).join('')}</div><div id="obsahBoku"></div></aside>
 <div class="plocha"><div id="mapa"></div><div class="naMape"><button class="tl" id="kde">${ik('locate-fixed')}Kde jsem</button><button class="tl" data-tisk aria-label="Vytisknout mapu">${ik('printer')}</button></div></div></div>`
 let m;try{m=nova('mapa',{center:bodP?[bodP[1],bodP[0]]:pohled?.slice(0,2)||[d.x,d.y],zoom:bodP?.[2]||pohled?.[2]||13,canvasContextAttributes:{preserveDrawingBuffer:true}})}
 catch{$('#mapa').innerHTML='<p style="padding:2rem;max-width:34rem">Tento prohlížeč neumí vykreslit mapu (chybí WebGL). Trasy a nejbližší místa vlevo fungují i bez ní. Zkuste novější Chrome, Safari nebo Firefox.</p>';m=null}
 const bok=$('#obsahBoku');let zive=true,stred=bodP?[bodP[1],bodP[0]]:[d.x,d.y],stredN=bodP?'zvolené místo':d.n,trasaD=null,rezim=cti('rezim','pesky'),zn=[],pop,okoli=0
 if(m){
  window.__mapa=m
  m.addControl(new ML.NavigationControl({visualizePitch:false}),'top-right');m.addControl(new ML.ScaleControl({maxWidth:130}),'bottom-left')
  m.touchPitch.disable();m.dragRotate.disable()
  m.on('moveend',()=>{const c=m.getCenter();uloz('pohled',[c.lng,c.lat,m.getZoom()]);nactiVrstvy()})
  m.on('load',()=>{nactiVrstvy();kresliTrasu();if(!bodP)return;if(cis[3]!==99){otevri({lng:bodP[1],lat:bodP[0]},cis[3]?{k:cis[3]}:null);return}
   vrstvy.add(99);nactiClanky(m.getBounds()).then(r=>{const cl=decodeURIComponent(par.split(',').slice(4).join(',')),c=r?.find(x=>x.cesta===cl)||r?.sort((a,b)=>vzd([a.x,a.y],stred)-vzd([b.x,b.y],stred))[0];if(c&&zive)otevri({lng:c.x,lat:c.y},{k:99,n:c.titul,d:'',cesta:c.cesta})})})
  m.on('click',e=>{const f=m.queryRenderedFeatures([[e.point.x-9,e.point.y-9],[e.point.x+9,e.point.y+9]]).find(f=>f.source.startsWith('b-'));
   if(f?.properties.cluster){m.getSource(f.source).getClusterExpansionZoom(f.properties.cluster_id).then(z=>m.easeTo({center:f.geometry.coordinates,zoom:z+.3}));return}
   f?otevri({lng:f.geometry.coordinates[0],lat:f.geometry.coordinates[1]},f.properties):otevri(e.lngLat)})
 }
 // --- bublina ---
 function otevri(p,f){
  pop?.remove();const druh=f?.k&&DRUHY[f.k],el=document.createElement('div')
  el.innerHTML=`<h3>${esc(f?.n||druh?.[2]||'Zvolené místo')}</h3>${f?.n&&druh?`<div>${f.cesta?esc(f.d||druh[2]):esc(druh[2])+(f.d?', '+esc(f.d):'')}</div>`:''}${POZN[f?.k]?`<div style="color:var(--ink2);margin-top:.3rem">${POZN[f.k]}</div>`:''}<div class="mono" style="color:var(--ink2);margin-top:.3rem">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</div><div class="rada">${f?.cesta?`<a class="tl hlavni" href="#clanek/wiki/${esc(encodeURIComponent(f.cesta))}">${ik('book-open')}Přečíst článek</a>`:''}${MOBIL?'':`<button class="tl ${f?.cesta?'':'hlavni'}" data-a="sem">Trasa sem</button><button class="tl" data-a="odtud">Odtud</button>`}<button class="tl" data-a="okoli">Co je blízko</button><button class="tl" data-a="uloz">Uložit bod</button></div>`
  const misto={n:f?.n||druh?.[2]||p.lat.toFixed(4)+', '+p.lng.toFixed(4),x:p.lng,y:p.lat}
  el.onclick=e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return
   if(a==='sem'){od.kam=misto;prepni('trasa');spocti()}if(a==='odtud'){od.misto=misto;prepni('trasa');if(od.kam)spocti()}
   if(a==='okoli'){stred=[p.lng,p.lat];stredN=misto.n;prepni('nejblizsi')}
   if(a==='uloz'){const n=prompt('Jak se má bod jmenovat?',f?.n||'');if(!n?.trim())return;body.push([n.trim().slice(0,80),Math.round(p.lng*1e5),Math.round(p.lat*1e5)]);uloz('pins',body);prepni('body');rekni('Bod uložen.')}
   pop?.remove()}
  pop=new ML.Popup({maxWidth:'320px',offset:8}).setLngLat(p).setDOMContent(el).addTo(m)
 }
 // --- vrstvy bodů ---
 const HRAN={cz:[11.9,48.4,18.95,51.2],sk:[16.7,47.6,22.7,49.7],at:[9.4,46.3,17.3,49.1],pl:[14,48.9,24.3,55.1],de:[5.7,47.1,15.2,55.2]}
 async function nactiVrstvy(){
  if(!m||!m.isStyleLoaded()&&!m.loaded()&&!m.getStyle())return
  const b=m.getBounds()
  nactiClanky(b)
  for(const k of Object.keys(DRUHY)){
   if(k==='99')continue
   for(const z of k==='7'?['ochrana']:Object.keys(HRAN)){
    const id='b-'+z+'-'+k,h=HRAN[z],vidi=vrstvy.has(+k)&&(!h||z==='cz'||(m.getZoom()>8.5&&b.getWest()<h[2]&&b.getEast()>h[0]&&b.getSouth()<h[3]&&b.getNorth()>h[1]))
    if(m.getSource(id)){for(const s of['','-s','-t','-n'])m.setLayoutProperty(id+s,'visibility',vrstvy.has(+k)?'visible':'none');continue}
    if(!vidi)continue
    m.addSource(id,{type:'geojson',data:`/api/body?zeme=${z}&k=${k}`,cluster:true,clusterRadius:46,clusterMaxZoom:12})
    const c=DRUHY[k][1],font=['Noto Sans Medium']
    m.addLayer({id:id+'-s',type:'circle',source:id,filter:['has','point_count'],paint:{'circle-color':c,'circle-radius':['step',['get','point_count'],14,20,18,100,23],'circle-stroke-width':2.5,'circle-stroke-color':'#fff'}})
    m.addLayer({id:id+'-t',type:'symbol',source:id,filter:['has','point_count'],layout:{'text-field':['get','point_count_abbreviated'],'text-font':font,'text-size':13,'text-allow-overlap':true},paint:{'text-color':'#fff'}})
    m.addLayer({id,type:'circle',source:id,filter:['!',['has','point_count']],paint:{'circle-color':c,'circle-radius':['interpolate',['linear'],['zoom'],10,6,16,10],'circle-stroke-width':2.5,'circle-stroke-color':'#fff'}})
    m.addLayer({id:id+'-n',type:'symbol',source:id,minzoom:13.5,filter:['!',['has','point_count']],layout:{'text-field':['get','n'],'text-font':font,'text-size':13,'text-offset':[0,1.2],'text-anchor':'top','text-max-width':9},paint:{'text-color':c,'text-halo-color':'#fff','text-halo-width':1.8}})
   }
  }
 }
 // Články Wikipedie ve výřezu, nejdřív ty nejdelší. Načítají se až při větším přiblížení.
 let clk=0
 async function nactiClanky(b){
  const id='b-wiki',zap=vrstvy.has(99)&&m.getZoom()>9.5,ja=++clk
  const r=zap?await api(`/api/clanky?x0=${Math.max(4,b.getWest())}&x1=${Math.min(26,b.getEast())}&y0=${Math.max(45,b.getSouth())}&y1=${Math.min(57,b.getNorth())}`).catch(()=>[]):[]
  if(!zive||ja!==clk)return
  const g={type:'FeatureCollection',features:r.map(c=>({type:'Feature',properties:{k:99,n:c.titul,d:c.uryvek,cesta:c.cesta},geometry:{type:'Point',coordinates:[c.x,c.y]}}))}
  if(m.getSource(id)){m.getSource(id).setData(g);return r}
  if(!zap)return r
  m.addSource(id,{type:'geojson',data:g})
  m.addLayer({id,type:'circle',source:id,paint:{'circle-color':'#5b3fa0','circle-radius':7,'circle-stroke-width':2.5,'circle-stroke-color':'#fff'}})
  m.addLayer({id:id+'-n',type:'symbol',source:id,minzoom:12,layout:{'text-field':['get','n'],'text-font':['Noto Sans Medium'],'text-size':13,'text-offset':[0,1],'text-anchor':'top','text-max-width':9},paint:{'text-color':'#4a2f8c','text-halo-color':'#fff','text-halo-width':1.8}})
  return r
 }
 // --- trasa ---
 const FC=(g)=>({type:'Feature',properties:{},geometry:g})
 function kresliTrasu(){
  zn.forEach(z=>z.remove());zn=[];if(!m||!m.getStyle())return
  const cara=FC({type:'LineString',coordinates:trasaD?.cara||[]})
  if(m.getSource('trasa'))m.getSource('trasa').setData(cara);else{m.addSource('trasa',{type:'geojson',data:cara});const l={layout:{'line-cap':'round','line-join':'round'},type:'line',source:'trasa'};m.addLayer({...l,id:'trasa-o',paint:{'line-color':'#fff','line-width':9}});m.addLayer({...l,id:'trasa',paint:{'line-color':'#1f4fd1','line-width':5}})}
  if(!trasaD)return
  zn=[[od.misto,'#187a4b'],[od.kam,'#c8321f']].map(([p,b])=>new ML.Marker({element:znacka(b)}).setLngLat([p.x,p.y]).addTo(m))
  const c=trasaD.cara,bb=c.reduce((a,p)=>[Math.min(a[0],p[0]),Math.min(a[1],p[1]),Math.max(a[2],p[0]),Math.max(a[3],p[1])],[99,99,0,0]);m.fitBounds(bb,{padding:60,maxZoom:16,duration:0})
 }
 async function spocti(){
  if(!od.misto||!od.kam)return;const v=$('#vysl');if(v)v.innerHTML='<p class="poz">Počítám trasu…</p>';const ja=++okoli
  const r=await api(`/api/trasa?x1=${od.misto.x}&y1=${od.misto.y}&x2=${od.kam.x}&y2=${od.kam.y}&rezim=${rezim}`).catch(()=>({chyba:'Trasu se nepodařilo spočítat. Místo může být mimo pokrytou oblast.'}))
  if(!zive||ja!==okoli)return;trasaD=r.chyba?null:r;kresliTrasu();const w=$('#vysl');if(!w)return
  if(r.chyba){w.innerHTML=`<p class="poz">${esc(r.chyba)}</p>`;return}
  w.innerHTML=`<div class="souhrn"><div><b>${delka(r.metry)}</b><span>délka</span></div><div><b>${cas(r.minuty)}</b><span>${{auto:'bez provozu',pesky:'chůze bez zátěže',kolo:'na kole'}[rezim]}</span></div></div>
  <div class="rada bezTisku"><button class="tl" data-tisk>${ik('printer')}Vytisknout itinerář</button></div><h2 style="font-size:1.1rem;margin:1.2rem 0 .4rem">Itinerář</h2><ol class="seznam">${r.kroky.map((k,i)=>`<li><button class="radek" data-i="${i}" style="min-height:46px"><span><b>${esc(k.ulice)}</b></span><span class="smer" style="flex:none">${delka(k.m)}</span></button></li>`).join('')}</ol>
  <p class="poz">Jen pro orientaci. Mapa nezná jednosměrky, zákazy, uzavírky ani poškozené mosty.</p>`
  $('ol',w).onclick=e=>{const i=e.target.closest('[data-i]')?.dataset.i;if(i&&m)m.easeTo({center:r.kroky[i].bod,zoom:15})}
 }
 // --- záložky ---
 const Z={
  nejblizsi(){
   bok.innerHTML=`<p style="margin-bottom:.6rem">Nejblíž od: <b>${esc(stredN)}</b></p><div class="rada bezTisku" style="margin-bottom:.8rem"><button class="tl" id="zde">Od středu mapy</button><button class="tl" id="doma">Od domova</button></div><div id="nej"><p class="poz">Hledám…</p></div>`
   $('#zde').onclick=()=>{if(!m)return;const c=m.getCenter();stred=[c.lng,c.lat];stredN='střed mapy';Z.nejblizsi()};$('#doma').onclick=()=>{const h=domov();stred=[h.x,h.y];stredN=h.n;m?.jumpTo({center:stred,zoom:13});Z.nejblizsi()}
   const ja=++okoli
   api(`/api/nejblizsi?x=${stred[0]}&y=${stred[1]}&k=8,9,14,6,5,13,12,11,15,7`).then(n=>{if(!zive||zal!=='nejblizsi'||ja!==okoli)return
    const poradi=[8,9,14,6,5,13,12,11,15,7].filter(k=>n[k]?.length)
    if(!poradi.length){$('#nej').innerHTML='<p><b>Mapa v tomto počítači ještě není.</b></p><p>Dokud jde internet, otevřete ve složce Archy „Stahnout dalsi data“. Než se stáhne, použijte papírovou mapu nebo <a href="#znalosti">mapu Česka k vytištění</a>.</p>';return}
    $('#nej').innerHTML=poradi.map(k=>`<section style="margin-top:1.1rem"><h2 style="font-size:1rem;display:flex;gap:.55rem;align-items:center"><i class="tecka" style="--b:${DRUHY[k][1]}"></i>${DRUHY[k][0]}</h2><ul class="seznam" style="margin-top:.4rem">${n[k].slice(0,2).map((b,i)=>`<li><button class="radek" data-b="${k},${i}" style="min-height:50px"><span><b>${esc(b.n||DRUHY[k][2])}</b><small>${smer(b.smer)}${b.d?', '+esc(b.d):''}</small></span><span class="smer" style="flex:none">${delka(b.m)}</span></button></li>`).join('')}</ul></section>`).join('')+'<p class="poz">Vzdálenosti jsou vzdušnou čarou. Data OpenStreetMap, 20. 12. 2026. Otevření a stav nikdo neověřil.</p>'
    $('#nej').onclick=e=>{const b=e.target.closest('[data-b]')?.dataset.b.split(',');if(!b)return;const p=n[b[0]][b[1]];vrstvy.add(+b[0]);uloz('vrstvy2',[...vrstvy]);if(m){m.jumpTo({center:[p.x,p.y],zoom:16});nactiVrstvy();otevri({lng:p.x,lat:p.y},{k:b[0],n:p.n,d:p.d});if(innerWidth<861)$('.plocha').scrollIntoView()}}
   }).catch(()=>{if(zive&&$('#nej'))$('#nej').innerHTML='<p class="poz">Místa se nepodařilo načíst.</p>'})
  },
  trasa(){
   bok.innerHTML=`<span class="popisek" style="margin-top:0">Odkud</span><div id="odk"></div><span class="popisek">Kam</span><div id="kam"></div><div class="rada" style="margin-top:.8rem" role="group" aria-label="Způsob">${[['pesky','Pěšky','footprints'],['kolo','Kolo','bike'],['auto','Auto','car']].map(([k,n,i])=>`<button class="tl" data-r="${k}" aria-pressed="${k===rezim}" style="flex:1">${ik(i)}${n}</button>`).join('')}</div><div id="vysl"><p class="poz">Cíl zadejte, nebo klepněte do mapy a zvolte „Trasa sem“.</p></div>`
   naseptavac($('#odk'),p=>{od.misto=p;spocti()},{hodnota:od.misto?.n||'',popis:'Odkud'});naseptavac($('#kam'),p=>{od.kam=p;spocti()},{hodnota:od.kam?.n||'',popis:'Kam'})
   $$('[data-r]',bok).forEach(b=>b.onclick=()=>{rezim=b.dataset.r;uloz('rezim',rezim);$$('[data-r]',bok).forEach(x=>x.setAttribute('aria-pressed',x===b));spocti()});if(od.kam)spocti()
  },
  vrstvy(){
   bok.innerHTML=`<p class="poz" style="margin:0 0 .4rem">Co se má na mapě ukazovat.</p>`+Object.entries(DRUHY).filter(([k])=>!MOBIL||k!=='99').map(([k,[n,b]])=>`<label class="vrstva zaskrt"><i style="--b:${b}"></i><span>${n}</span><input type="checkbox" value="${k}" ${vrstvy.has(+k)?'checked':''}></label>`).join('')+'<p class="poz">Kryty: ověřené seznamy máme jen pro části Prahy, Bratislavu a Polsko. Jinde se ptejte obecního úřadu, nejbližší ochranu dá sklep nebo podzemní garáž.</p><p class="poz">'+(MOBIL?'Uložená je podrobná mapa kolem vaší obce a přehled zbytku Česka. Další místo přidáte v nabídce <a href="#ulozit">Uložit Archu</a>.':'Podrobný podklad pokrývá Česko a pohraničí. Zbytek střední Evropy je přehledový.')+'</p>'
   bok.onchange=e=>{if(e.target.type!=='checkbox')return;const k=+e.target.value;e.target.checked?vrstvy.add(k):vrstvy.delete(k);uloz('vrstvy2',[...vrstvy]);nactiVrstvy()}
  },
  body(){
   bok.innerHTML=body.length?seznam(body.map(([n,x,y],i)=>`<div class="radek"><button class="radek" data-b="${i}" style="padding:0;min-height:44px">${ik('map-pin')}<span><b>${esc(n)}</b><small class="mono">${(y/1e5).toFixed(5)}, ${(x/1e5).toFixed(5)}</small></span></button><button class="ikona" data-s="${i}" aria-label="Smazat ${esc(n)}">${ik('trash-2')}</button></div>`)):'<p class="poz">Klepněte do mapy a zvolte „Uložit bod“. Hodí se místo setkání, studna nebo chata příbuzných.</p>'
   bok.onclick=e=>{const b=e.target.closest('[data-b]')?.dataset.b,s=e.target.closest('[data-s]')?.dataset.s;if(b&&zal==='body')m?.jumpTo({center:[body[b][1]/1e5,body[b][2]/1e5],zoom:15.5});if(s&&confirm('Smazat bod?')){body.splice(+s,1);uloz('pins',body);prepni('body')}}
  }}
 let zb=[];function prepni(z){zal=z;bok.onclick=bok.onchange=null;$$('.zalozky button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.z===z));Z[z]();zb.forEach(x=>x.remove());zb=[];if(m)zb=body.map(([n,x,y])=>{const e=znacka('#171a18');e.title=n;return new ML.Marker({element:e}).setLngLat([x/1e5,y/1e5]).addTo(m)})}
 $('.zalozky').onclick=e=>{const z=e.target.closest('[data-z]')?.dataset.z;if(z)prepni(z)}
 naseptavac($('#najdi'),p=>{stred=[p.x,p.y];stredN=p.n;if(m){m.jumpTo({center:stred,zoom:p.z||15});otevri({lng:p.x,lat:p.y},{n:p.n})}if(zal==='nejblizsi')Z.nejblizsi()},{ph:'Obec, ulice nebo 50.087, 14.421',popis:'Hledat v mapě'})
 let ja;$('#kde').onclick=()=>{
  if(!navigator.geolocation||!isSecureContext){rekni('Prohlížeč polohu nedá. Najděte se podle ulice, nebo opište souřadnice z telefonu.');return}
  rekni('Zjišťuji polohu…');navigator.geolocation.getCurrentPosition(({coords:c})=>{if(!zive)return;stred=[c.longitude,c.latitude];stredN='moje poloha';od.misto={n:'Moje poloha',x:c.longitude,y:c.latitude};ja?.remove();if(m){ja=new ML.Marker({element:znacka('#1f4fd1')}).setLngLat(stred).addTo(m);m.jumpTo({center:stred,zoom:15})}rekni('Přesnost asi '+Math.round(c.accuracy)+' m.');prepni(zal==='trasa'?'trasa':'nejblizsi')},()=>rekni('Poloha není k dispozici. Bez internetu ji počítač často neurčí, telefon s GPS ano.'),{enableHighAccuracy:true,timeout:15000})}
 prepni(zal)
 return()=>{zive=false;m?.remove()}
}
