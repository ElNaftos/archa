// Hledání ve vlastních radách Archy. Bez prohlížeče, aby šlo zkoušet i testem (viz test_hledani.mjs).
export const slozit=s=>String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
const VATA=new Set('a aby ale ani asi az bych by byl byla ci co do ho i ja jak jaky jake je jeste jen jestli ji jsem jsi jsme jsou k kam kde kdy kdyz kdo ke ma mam mame me mi mne mnou moc moje muj muze muzu my na nad nam nas nebo neco nekdo o od on ona po pod pro proc prosim s sam se si sve svuj ta tady tak taky tam te ten to tom toto tu u uz v ve vsechno vubec z za ze potrebuju potrebuji chci delat mit'.split(' '))
export const slova=q=>slozit(q).split(/[^a-z0-9]+/).filter(w=>w.length>1&&!VATA.has(w))
const kmen=w=>w.length>7?w.slice(0,-3):w.length>5?w.slice(0,-2):w.length>4?w.slice(0,-1):w
/** Fráze: „nejde elektr|zhasl“ = varianty, v každé začátky slov, která musí být v dotazu všechna. */
export function zFrazi(q,fraze){
 const S=slozit(q).split(/[^a-z0-9]+/).filter(Boolean),r=new Map
 for(const [varianty,kam] of fraze)for(const v of varianty.split('|')){
  const C=v.trim().split(' ');if(C.every(c=>S.some(s=>s.startsWith(c)))){const b=100+C.length*10+v.length/10+(kam.startsWith('#pomoc/zdravi')?3:0);if(b>(r.get(kam)||0))r.set(kam,b)}
 }
 return r
}
/** polozky: [{n:nadpis, t:text, kam, plus}] → seřazené shody. Nemusí sedět každé slovo, ale aspoň polovina. */
export function hledejMistni(q,polozky,fraze=[]){
 const s=slova(q).map(kmen),F=zFrazi(q,fraze),r=[]
 for(const p of polozky){
  const a=' '+slozit(p.n),b=slozit(p.t||'');let v=0,sedi=0
  for(const w of s){if(a.includes(' '+w)){v+=6;sedi++}else if(a.includes(w)){v+=3;sedi++}else if(b.includes(w)){v+=1;sedi++}}
  const f=F.get(p.kam)||0
  if(f||(s.length&&sedi>=Math.ceil(s.length/2)))r.push([v*(sedi/Math.max(1,s.length))+(v?p.plus||0:0)+f,p])
 }
 return r.sort((x,y)=>y[0]-x[0]).map(([b,p])=>({...p,body:b}))
}
/** Dotaz pro velkou knihovnu: jen významová slova, nejvýš čtyři. Dlouhé věty by hledala vteřiny. */
export const proKnihovnu=q=>{const w=q.split(/[\s,.;!?]+/).filter(x=>x.length>1&&!VATA.has(slozit(x)));return(w.length?w:q.split(/\s+/)).slice(0,4).join(' ')}
