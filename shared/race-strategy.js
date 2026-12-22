// Race-day arithmetic from an athlete's independently declared race/target.
// No activity history, Strava/API payloads, athlete profile or AI is used.
export const RACE_CHECKLIST = [
  {id:'logistics',label:'Controlla orario, griglia, percorso e luogo di partenza'},
  {id:'bib',label:'Pettorale, documenti e materiale richiesto dall’organizzazione'},
  {id:'kit',label:'Scarpe, abbigliamento e accessori già provati'},
  {id:'watch',label:'Carica l’orologio e controlla le impostazioni del passo'},
  {id:'stations',label:'Controlla i ristori e prepara ciò che hai già provato in allenamento'},
  {id:'weather',label:'Verifica il meteo e adegua le aspettative alle condizioni'},
  {id:'travel',label:'Organizza arrivo, deposito borse e rientro'}
];
const TRAIL_ITEM={id:'trail-kit',label:'Verifica dislivello, fondo, cancelli orari e materiale obbligatorio'};
export function strategyDistance(value){
  const v=String(value||'').trim().toLowerCase();
  if(/^(?:5\s*k(?:m)?)$/.test(v))return 5;
  if(/^(?:10\s*k(?:m)?)$/.test(v))return 10;
  if(v==='mezza maratona')return 21.0975;
  if(v==='maratona')return 42.195;
  return null;
}
export function raceChecklist(distance){return strategyDistance(distance)?RACE_CHECKLIST:[...RACE_CHECKLIST,TRAIL_ITEM];}
const validMode=v=>v==='pace'?'pace':'time';
const validTarget=(seconds,mode,distance)=>Number.isInteger(seconds)&&distance>0&&seconds>0&&(mode==='pace'?seconds:seconds/distance)>=150&&(mode==='pace'?seconds:seconds/distance)<=1200;
export function clockText(seconds){
  if(!Number.isFinite(seconds)||seconds<0)return '—';
  const rounded=Math.round(seconds),h=Math.floor(rounded/3600),m=Math.floor(rounded%3600/60),s=String(rounded%60).padStart(2,'0');
  return h?`${h}:${String(m).padStart(2,'0')}:${s}`:`${m}:${s}`;
}
export function racePaceText(seconds){
  if(!Number.isFinite(seconds)||seconds<=0)return '—';
  const n=Math.round(seconds);return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;
}
export const kmText=km=>km.toLocaleString('it-IT',{maximumFractionDigits:4});
function parseTime(value){
  const v=value.trim().toLowerCase();
  let m=v.match(/^(\d{1,2})\s*h\s*(\d{1,2})?\s*(?:m|min|')?\s*$/);
  if(m&&Number(m[2]||0)<60)return Number(m[1])*3600+Number(m[2]||0)*60;
  m=v.match(/^(\d{1,3}):([0-5]\d):([0-5]\d)$/);
  if(m)return Number(m[1])*3600+Number(m[2])*60+Number(m[3]);
  m=v.match(/^(\d{1,3}):([0-5]\d)$/);
  if(m)return Number(m[1])*60+Number(m[2]);
  m=v.match(/^(\d{1,3})\s*(?:minuti|min|m)$/);
  return m?Number(m[1])*60:null;
}
export function parseStrategyTarget(value,mode,distance){
  if(typeof value!=='string'||value.length>60||!['time','pace'].includes(mode))return null;
  let seconds=null;
  if(mode==='pace'){
    const m=value.trim().match(/^(\d{1,2}):([0-5]\d)\s*(?:(?:min\s*)?\/\s*km)?$/i);
    if(m)seconds=Number(m[1])*60+Number(m[2]);
  }else seconds=parseTime(value);
  return validTarget(seconds,mode,distance)?seconds:null;
}
// Prefill only when the old free-text race goal is clear. Two-part times like
// "4:45" may mean 4h45 or 4:45/km; do not silently guess.
export function inferRaceTarget(value,distance){
  if(typeof value!=='string')return null;
  const text=value.trim().replace(/^sotto\s*(?:i\s+|le\s+)?/i,'');
  const mode=/\/\s*km$/i.test(text)?'pace':'time';
  let seconds=parseStrategyTarget(text,mode,distance);
  if(seconds!==null)return {mode,target:seconds};
  if(mode==='time'){
    const m=text.match(/^(\d{1,2}):([0-5]\d)$/);
    // A plausible h:mm value can be inferred only if the other plausible
    // reading (min:sec pace) is outside the calculator's range.
    if(m&&distance>=21&&parseStrategyTarget(text,'pace',distance)===null){
      seconds=Number(m[1])*3600+Number(m[2])*60;
      if(validTarget(seconds,'time',distance))return {mode:'time',target:seconds};
    }
  }
  return null;
}
export function cleanRaceStrategy(value,distanceLabel){
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const distance=strategyDistance(distanceLabel),mode=validMode(value.mode);
  const target=validTarget(value.target,mode,distance)?value.target:null;
  const allowed=new Set(raceChecklist(distanceLabel).map(item=>item.id));
  const checked=Array.isArray(value.checked)?[...new Set(value.checked.slice(0,30).filter(x=>allowed.has(x)))]:[];
  return {mode:distance?mode:'time',target,pacing:distance&&value.pacing==='controlled'?'controlled':'even',checked};
}
export function initialRaceStrategy(race){
  const saved=cleanRaceStrategy(race.strategy,race.distance);
  if(saved)return saved;
  return {...(inferRaceTarget(race.target,strategyDistance(race.distance))||{mode:'time',target:null}),pacing:'even',checked:[]};
}
// Piecewise constant pacing. Controlled start: 20% of race ~2% slower,
// middle 60% at average, final 20% ~2% quicker. This is a simulation, not
// a recommendation to accelerate when fatigued. Exact integrated time.
export function computeRaceStrategy(distanceLabel,settings){
  const km=strategyDistance(distanceLabel);
  const config=cleanRaceStrategy(settings,distanceLabel);
  if(!km||!config||config.target===null)return null;
  const total=config.mode==='time'?config.target:Math.round(config.target*km);
  const average=total/km;
  const multipliers=config.pacing==='controlled'?[1.02,1,.98]:[1,1,1];
  const boundaries=[0,km*.2,km*.8,km];
  const phases=multipliers.map((m,i)=>({from:boundaries[i],to:boundaries[i+1],pace:average*m}));
  const timeAt=point=>phases.reduce((sum,p)=>sum+Math.max(0,Math.min(point,p.to)-p.from)*p.pace,0);
  const points=Array.from({length:Math.floor(km)},(_,i)=>i+1).filter(x=>x<km);
  const rows=[...points,km].map((point,i,all)=>{
    const previous=all[i-1]??0;
    return {km:point,seconds:Math.round(timeAt(point)),segmentPace:(timeAt(point)-timeAt(previous))/(point-previous),finish:point===km};
  });
  const keyRows=rows.filter(r=>r.finish||km<=5||(km<=10?(r.km===1||r.km===5||r.km%2===0):(r.km===1||r.km%5===0)));
  return {km,total,average,phases,rows,keyRows,firstHalf:Math.round(timeAt(km/2)),secondHalf:total-Math.round(timeAt(km/2))};
}
export const RACE_STRATEGY_SOURCES=[
  {label:'NYRR · gestione del ritmo',url:'https://testcache.nyrr.org/run/photos-and-stories/2025/runners-body-proper-pacing-on-race-day'},
  {label:'NYRR · riscaldamento e defaticamento',url:'https://prod.nyrr.org/news/2021/09/02/new-runner-resource-training-terms'},
  {label:'World Athletics · allenamento e caldo',url:'https://worldathletics.org/competitions/world-athletics-road-running-championships/world-athletics-road-running-championships-7204187/summertraining'}
];
export function raceDayGuidance(distanceLabel){
  const km=strategyDistance(distanceLabel);
  return {
    before:km&&km<=10?'Arriva in anticipo e fai il tuo abituale riscaldamento leggero, con qualche accelerazione solo se già provata.':'Arriva in anticipo. Riscaldamento breve e facile, adeguato alla distanza, alle condizioni e alle tue abitudini.',
    start:km?'Parti in controllo, senza farti trascinare dagli altri. Non cercare di recuperare subito i secondi persi alla partenza.':'Parti per sforzo, non per passo: considera fondo, salita e affollamento.',
    middle:km?'Cerca regolarità sul percorso, orientandoti con i cartelli chilometrici. Adatta il ritmo a salite, vento, caldo e sensazioni.':'Gestisci salite e discese senza inseguire la media al km; tieni conto dei ristori e dei cancelli orari.',
    finish:'Se ti senti ancora in controllo, mantieni il ritmo o aumenta gradualmente solo se sostenibile. Se non ti senti bene, lascia perdere il tempo e chiedi assistenza se necessario.',
    after:'Dopo l’arrivo, cammina in tranquillità se te la senti, ristora e riposa. Non programmare un recupero rigido: riprendi gradualmente in base a come ti senti.'
  };
}
