import {isIndependentActivity} from './account-state.js';
import {cleanCoachProfile} from './coach-profile.js';
import {SHOE_CATALOG} from './shoe-catalog.js';
import {SHOE_MARKET} from './shoe-market.js';
import {SHOE_USES,SHOE_FEEL,SHOE_SUPPORT} from './shoe-advisor.js';

// Market snapshot includes observed offer/list price bounds, not live stock.
const additions=[
{id:'nike-vomero-18',brand:'Nike',model:'Vomero 18',surface:'road',uses:['long','daily','easy'],feel:'soft',support:'neutral',wide:false,drop:null,plate:'none',note:'Ammortizzazione generosa con schiume ZoomX e ReactX, orientata al comfort nelle corse quotidiane e lunghe.',source:'https://www.nike.com/it/t/scarpa-da-running-su-strada-nike-vomero-18-uomo-SMtmxlKz/HM6803-114'},
{id:'puma-velocity-nitro-4',brand:'PUMA',model:'Velocity NITRO 4',surface:'road',uses:['daily','easy','speed'],feel:'balanced',support:'neutral',wide:false,drop:null,plate:'none',note:'Trainer versatile con schiuma NITROFOAM a tutta lunghezza e suola PUMAGRIP.',source:'https://eu.puma.com/it/it/pd/scarpe-da-running-velocity-nitro-4-da-uomo/311140?swatch=06'},
{id:'on-cloudmonster-2',brand:'On',model:'Cloudmonster 2',surface:'road',uses:['long','daily','easy'],feel:'responsive',support:'neutral',wide:false,drop:null,plate:null,note:'Scarpa da strada ammortizzata e orientata alla propulsione, per lunghe distanze e corse abituali.',source:'https://www.on.com/it-it/products/cloudmonster-2-m-3me1012/mens'},

{id:'new-balance-1080-v15',brand:'New Balance',model:'1080v15',surface:'road',uses:['long','daily','easy'],feel:'soft',support:'neutral',wide:false,drop:6,plate:'none',note:'Ammortizzazione generosa con schiuma Infinion, orientata al comfort anche sulle distanze lunghe.',source:'https://www.runningemotion.com/it/categoria/scarpe-da-running/scarpe-running-new-balance/1080'},
{id:'asics-gel-nimbus-28',brand:'ASICS',model:'GEL-NIMBUS 28',surface:'road',uses:['long','easy','daily'],feel:'soft',support:'neutral',wide:false,drop:8,plate:'none',note:'Ammortizzazione generosa FF BLAST PLUS e PureGEL per corse comode.',source:'https://www.bikesportadventure.com/it/strada/68567-48114-asics-gel-nimbus-28-scarpe-running-uomo-black-neon-blue.html'},
{id:'mizuno-wave-rider-29',brand:'Mizuno',model:'Wave Rider 29',surface:'road',uses:['daily','long','easy'],feel:'balanced',support:'neutral',wide:false,drop:null,plate:null,note:'Trainer da strada con equilibrio di ammortizzazione e risposta.',source:'https://www.passsport.it/mizuno-wave-rider-29-21368'},
{id:'nike-pegasus-41',brand:'Nike',model:'Pegasus 41',surface:'road',uses:['daily','easy','speed'],feel:'balanced',support:'neutral',wide:false,drop:10,plate:'none',note:'Versatile da strada, con ReactX e unità Air Zoom per alternare ritmi.',source:'https://www.passsport.it/nike-pegasus-41-21361'},
{id:'saucony-ride-18',brand:'Saucony',model:'Ride 18',surface:'road',uses:['daily','easy','long'],feel:'balanced',support:'neutral',wide:false,drop:null,plate:'none',note:'Trainer neutra e versatile per allenamenti quotidiani.',source:'https://www.sportsshoes.com/it-it/product/sau5095/saucony-ride-18-scarpe-da-running-da-uomo'},
{id:'hoka-speedgoat-6',brand:'HOKA',model:'Speedgoat 6',surface:'trail',uses:['long','daily','race'],feel:'soft',support:'neutral',wide:false,drop:null,plate:'none',note:'Trail con ammortizzazione e battistrada orientato alla trazione.',source:'https://www.aw-lab.com/uomo/scarpe/hoka-speedgoat--6-AW_080HQFHQFA_8017166.html'},
{id:'saucony-peregrine-15',brand:'Saucony',model:'Peregrine 15',surface:'trail',uses:['daily','speed','race'],feel:'balanced',support:'neutral',wide:false,drop:null,plate:'none',note:'Trail versatile, con battistrada aggressivo per fondi irregolari.',source:'https://www.saucony.com/IT/it_IT/peregrine-15/59976M.html?dwvar_59976M_color=S20990-240'},
{id:'adidas-adios-pro-4',brand:'adidas',model:'Adizero Adios Pro 4',surface:'road',uses:['race'],feel:'responsive',support:'neutral',wide:false,drop:null,plate:'carbon-rods',note:'Specialistica da gara con struttura propulsiva in carbonio.',source:'https://www.adidas.it/scarpe-adizero-adios-pro-4/JR1269.html'},
{id:'salomon-sense-ride-5',brand:'Salomon',model:'Sense Ride 5',surface:'trail',uses:['daily','easy','speed'],feel:'balanced',support:'neutral',wide:false,drop:null,plate:'none',note:'Trail versatile per terreni misti e percorsi di media distanza.',source:'https://www.passsport.it/salomon-sense-ride-5-19797'}
];
export const REPLACEMENT_CATALOG=[...SHOE_CATALOG,...additions].map(s=>({...s,uses:s.id==='adidas-boston-13'?[...s.uses,'race']:s.uses,market:SHOE_MARKET[s.id]})).filter(s=>s.market);
const num=(v,min,max)=>v!==''&&v!=null&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max?Number(v):null;
const pick=(v,allowed,fallback)=>allowed.includes(v)?v:fallback;
const bounded=(v,max=100)=>typeof v==='string'?v.trim().slice(0,max):'';
const normalize=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
const asLongGoal=g=>['half','marathon'].includes(g);
export const GOALS={none:'Nessuna gara specifica','5k':'5 km','10k':'10 km',half:'Mezza maratona',marathon:'Maratona',trail:'Trail'};
export function goalCategory(distance){
 const d=String(distance||'').toLowerCase();
 return /trail/.test(d)?'trail':/mezza|^21/.test(d)?'half':/maratona|^42/.test(d)?'marathon':/^10/.test(d)?'10k':/^5/.test(d)?'5k':'none';
}
export function independentRaceOptions(races,today){
 // Local user-entered race objects, no activities, gear or external events.
 return (Array.isArray(races)?races:[]).filter(r=>r&&/^race_/.test(r.id||'')&&!r.stravaId&&r.source!=='strava'&&typeof r.date==='string'&&r.date>=today&&goalCategory(r.distance)!=='none').map(r=>({id:r.id,name:bounded(r.name),date:r.date,category:goalCategory(r.distance)})).sort((a,b)=>a.date.localeCompare(b.date));
}
// Require evidence across all four weekly buckets. Otherwise prefer the
// athlete's manually declared usual load; do not treat incomplete imports as rest.
export function recentIndependentTraining(activities,today){
 const end=Date.parse(today+'T00:00:00Z');if(!Number.isFinite(end))return null;
 const bins=[0,0,0,0],seen=new Set();let km=0,count=0,longest=0;
 for(const a of Array.isArray(activities)?activities:[]){
  if(!isIndependentActivity(a)||seen.has(a.id))continue;
  const d=Date.parse(a.start_date), days=Math.floor((end+86400000-1-d)/86400000);
  const dist=Number(a.distance)/1000;
  if(!Number.isFinite(d)||d>=end+86400000||d<end-27*86400000||!Number.isFinite(dist)||dist<=0||dist>150||!(Number(a.moving_time)>0))continue;
  const bucket=Math.min(3,Math.max(0,Math.floor(days/7)));bins[bucket]++;seen.add(a.id);km+=dist;longest=Math.max(longest,dist);count++;
 }
 if(bins.some(n=>!n)||count<4)return null;
 return {weeklyKm:Math.min(250,Math.round(km/4*10)/10),usualRuns:Math.min(7,Math.round(count/4*10)/10),longestKm:Math.round(longest*10)/10,count};
}
// Only pairs declared independently by the athlete. Filter provenance before
// reading model names; never offer the catalog itself or Strava gear as owned.
export function ownedReplacementOptions(shoes){
 const seen=new Set(), own=[];
 for(const shoe of Array.isArray(shoes)?shoes:[]){
  if(!shoe||typeof shoe.id!=='string'||!/^shoe_/.test(shoe.id)||shoe.stravaGearId||shoe.stravaId||shoe.gear_id||shoe.stravaAthleteId||(shoe.source&&shoe.source!=='manual')||seen.has(shoe.id))continue;
  const title=bounded([bounded(shoe.brand),bounded(shoe.model)].filter(Boolean).join(' '));
  if(!title)continue;
  const firstUse=typeof shoe.firstUse==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(shoe.firstUse)?shoe.firstUse:'';
  seen.add(shoe.id);own.push({id:shoe.id,title,firstUse});
 }
 const counts=own.reduce((m,p)=>(m[p.title]=(m[p.title]||0)+1,m),Object.create(null)), sequence=Object.create(null);
 return own.map(p=>{
   const n=sequence[p.title]=(sequence[p.title]||0)+1;
   return {...p,label:counts[p.title]>1?`${p.title} · paio ${n}${p.firstUse?' ('+p.firstUse.split('-').reverse().join('/')+')':''}`:p.title};
 });
}
export function initialReplacementProfile(profile={},raceOptions=[],manualShoes=[],today){
 const p=profile&&profile.source!=='strava'&&!profile.stravaId&&!profile.stravaAthleteId?profile:{};
 const own=ownedReplacementOptions(manualShoes);
 const current=own.length===1?own[0].title:'';
 return {current,weeklyKm:p.weeklyKm??'',usualRuns:p.usualRuns??'',longestKm:p.longestKm??'',ageYears:cleanCoachProfile(p,today)?.ageYears??'',weightKg:p.weightKg??'',heightCm:p.heightCm??'',goal:raceOptions[0]?.category||'none',
  surface:raceOptions[0]?.category==='trail'?'trail':'road',use:'daily',feel:'any',support:'any',width:'any',budget:0,experience:'unknown',load:p.massLoadContext==='changed_more_demanding'||p.recoveryPattern==='slow'||p.recoveryPattern==='returning'?'comfort':'unknown'};
}
export function cleanReplacementProfile(raw={}){
 const q=raw||{};
 return {current:bounded(q.current),weeklyKm:num(q.weeklyKm,0,250),usualRuns:num(q.usualRuns,1,7),longestKm:num(q.longestKm,0,150),
 ageYears:num(q.ageYears,18,120),weightKg:num(q.weightKg,25,300),heightCm:num(q.heightCm,100,250),goal:pick(q.goal,Object.keys(GOALS),'none'),
 surface:pick(q.surface,['road','trail'],'road'),use:pick(q.use,Object.keys(SHOE_USES),'daily'),
 feel:pick(q.feel,Object.keys(SHOE_FEEL),'any'),support:pick(q.support,Object.keys(SHOE_SUPPORT),'any'),width:pick(q.width,['any','wide'],'any'),
 budget:num(q.budget,0,350)||0,experience:pick(q.experience,['unknown','like','softer','responsive'],'unknown'),load:pick(q.load,['unknown','comfortable','comfort'],'unknown')};
}
function matchesCurrent(s,current){
 const v=normalize(String(current||'').replace(/\s+(?:wide|2e|4e)$/i,''));
 return Boolean(v&&(v===normalize(s.id)||v===normalize(s.model)||v===normalize(s.brand+s.model)||v===normalize(s.model.replace(/ wide$/i,''))||v===normalize(s.brand+s.model.replace(/ wide$/i,''))));
}
function diversityRank(ranked,limit){
 const pool=[...ranked],out=[],counts={};
 while(pool.length&&out.length<limit){
  pool.sort((a,b)=>b.score-a.score||(counts[a.brand]||0)-(counts[b.brand]||0)||a.market.max-b.market.max||a.id.localeCompare(b.id));
  const s=pool.shift();out.push(s);counts[s.brand]=(counts[s.brand]||0)+1;
 }
 return out;
}
export function recommendReplacement(input,catalog=REPLACEMENT_CATALOG){
 const q=cleanReplacementProfile(input),current=catalog.find(s=>matchesCurrent(s,q.current));
 const longFocus=(q.longestKm!==null&&q.longestKm>=14)||asLongGoal(q.goal);
 const regular=q.weeklyKm!==null&&q.weeklyKm>=30||q.usualRuns!==null&&q.usualRuns>=4;
 const prefer=q.feel!=='any'?q.feel:q.experience==='softer'?'soft':q.experience==='responsive'?'responsive':q.experience==='like'&&current?current.feel:q.load==='comfort'?'soft':null;
 const ranked=catalog.filter(s=>s.market&&s.surface===q.surface&&s.uses.includes(q.use)&&!matchesCurrent(s,q.current)
   &&(q.support==='any'||s.support===q.support)&&(q.width==='any'||s.wide===true)&&(q.budget===0||s.market.max<=q.budget))
   .map(s=>{
    let score=s.uses[0]===q.use?5:3;
    const reasons=[SHOE_USES[q.use]];
    if(longFocus&&s.uses.includes('long')){score+=4;reasons.push('Lunghi / obiettivo di distanza');}
    if(regular&&s.uses.includes('daily')){score+=2;reasons.push('Uscite regolari');}
    if(q.goal!=='none'&&q.goal!=='trail'&&q.surface==='road'&&s.uses.includes('speed')&&q.use!=='easy'){score+=1;reasons.push('Versatilità per ritmi di gara');}
    if(prefer&&s.feel===prefer){score+=4;reasons.push('Sensazione preferita');}
    if(q.experience==='like'&&current&&s.support===current.support){score+=1;reasons.push('Supporto simile al paio attuale');}
    if(q.support!=='any')reasons.push('Supporto richiesto');
    else if(s.support==='guided'&&!(q.experience==='like'&&current?.support==='guided'))score-=3;
    if(q.width==='wide')reasons.push('Variante larga verificata');
    if(q.budget)reasons.push('Fascia entro budget');
    // Avoid pushing plated/race models on a runner looking for ordinary shoes.
    if(q.use==='race'&&(s.plate==='carbon'||s.plate==='carbon-rods'))score-=1;
    return {...s,score,reasons};
   });
 const choices=diversityRank(ranked,5);
 const context=[];
 if(q.weeklyKm!==null)context.push(`${q.weeklyKm} km/settimana`);
 if(q.usualRuns!==null)context.push(`${q.usualRuns} uscite/settimana`);
 if(q.longestKm!==null)context.push(`lungo abituale ${q.longestKm} km`);
 if(q.goal!=='none')context.push(GOALS[q.goal]);
 if(q.ageYears!==null)context.push(`${q.ageYears} anni`);
 if(q.heightCm!==null)context.push(`${q.heightCm} cm`);
 if(q.weightKg!==null)context.push(`${q.weightKg} kg`);
 let advice=q.surface==='trail'?'Dai priorità a grip, protezione e calzata sul terreno che frequenti.':q.use==='race'?'Per una gara scegli la scarpa già provata sul tuo percorso e sulla distanza prevista; una piastra non è indispensabile.':longFocus?'Dai priorità a modelli versatili e confortevoli anche nei lunghi.':'Cerca una scarpa versatile che copra le tue normali uscite.';
 if(q.current)advice+=current?' Ho escluso il modello attuale dal confronto.':' Ho considerato il modello indicato come riferimento, senza attribuirgli caratteristiche non verificate.';
 if(prefer)advice+=` Preferenza: ${SHOE_FEEL[prefer].toLowerCase()}.`;
 if(q.ageYears!==null||q.weightKg!==null||q.heightCm!==null)advice+=' Età e peso, come l’altezza, sono contesto: valuta comfort e risposta al carico provandole, non determiniamo supporto o rischio da questi soli valori.';
 if(q.load==='comfort')advice+=' Hai chiesto più comfort: privilegio la sensazione morbida se compatibile con le altre preferenze.';
 return {query:q,choices,context,advice,matchingCount:ranked.length,warning:choices.length<5?(choices.length?'Ho trovato meno di cinque alternative verificate che rispettano i tuoi criteri.':'Nessuna alternativa verificata rispetta tutti i criteri. Puoi modificare una preferenza o ampliare il budget.'):'',currentRecognized:Boolean(current)};
}
