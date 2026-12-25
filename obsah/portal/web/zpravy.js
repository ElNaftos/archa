// Třídění uložených zpráv. Bez prohlížeče, aby šlo zkoušet i testem (test_hledani.mjs).
import {slozit} from './hledani.js'
// Co se člověka v krizi týká. Ostatní zprávy nemizí, jen jsou až pod tlačítkem.
const DULEZITE=/vystrah|varov|upozor|stazen|pozastaven|zavad|salmonel|listeri|chripk|covid|epidemi|nakaz|onemocnen|horeck|evakua|povod|zaplav|vichric|silny vitr|silne foukat|vedr|mraz|ledovk|vypad|elektrin|blackout|plynu|pitn|otrav|unik |vybuch|sestrel|raket|dron|valk|primeri|mobiliz|kybernet|smishing|podvod|falesn|utok|pozar|havari|kryt[yu] /
// V textu zprávy hledáme jen slova, která sama o sobě znamenají nebezpečí.
const V_TEXTU=/salmonel|evakua|nepitn|vystrahu vydal|vypadek proudu|blackout|smishing/
const PLANE=/webinar|dotac|vyzev|vyzvy|seznam cen|prejem|partnerstvi|stanovisko reditele|personal|velen/
export const dulezita=z=>{const t=slozit(z.nazev)+' ';return(DULEZITE.test(t)||V_TEXTU.test(slozit(z.popis)))&&!PLANE.test(slozit(z.nazev))}
/** Výstraha má v nadpisu konec platnosti: „do 24. 12. 12:00“. Rok bereme z data vydání. */
export function skoncila(z,ted=Date.now()){
 const m=z.nazev.match(/ do (\d+)\. (\d+)\. (\d+):(\d+)$/);if(!m||!z.nazev.startsWith('Výstraha:'))return false
 const v=new Date(z.vydano);let d=new Date(v.getFullYear(),m[2]-1,+m[1],+m[3],+m[4]);if(d<v-864e5)d=new Date(v.getFullYear()+1,m[2]-1,+m[1],+m[3],+m[4]);return d.getTime()<ted
}
const koreny=t=>new Set(slozit(t).split(/[^a-z0-9]+/).filter(w=>w.length>4).map(w=>w.slice(0,6)))
/** Kdo další píše o tomtéž. Aspoň tři společná slova s nadpisem, nejvýš tři dny od sebe. */
export function takePise(z,vse){
 const a=koreny(z.nazev.replace(/ do \d.*$/,'')),r=new Set
 for(const o of vse)if(o.zdroj!==z.zdroj&&Math.abs(new Date(o.vydano)-new Date(z.vydano))<2592e5){let n=0;const b=koreny(o.nazev+' '+o.popis);for(const w of a)if(b.has(w))n++;if(n>=3)r.add(o.zdroj.replace(/ [–(].*$/,''))}
 return [...r]
}
export function roztrid(zpravy,zdroje,ted=Date.now()){
 const druh=Object.fromEntries(zdroje.map(z=>[z.nazev,z.druh])),o={urad:[],redakce:[],overeni:[]}
 for(const z of [...zpravy].sort((a,b)=>b.vydano.localeCompare(a.vydano)))(o[druh[z.zdroj]]||o.redakce).push({...z,dulezita:dulezita(z),konec:skoncila(z,ted)})
 return o
}
