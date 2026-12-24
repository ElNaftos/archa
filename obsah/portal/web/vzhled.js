// Vzhled se nastaví dřív, než se stránka vykreslí.
(()=>{const r=document.documentElement,g=k=>{try{return JSON.parse(localStorage.getItem('archa:'+k))}catch{return null}}
const t=g('tema'); r.dataset.tema=t||(matchMedia('(prefers-color-scheme: dark)').matches?'tma':'den'); if(g('velke'))r.dataset.velke=''})()
