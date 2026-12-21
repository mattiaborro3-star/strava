// Feedback is entered directly by the athlete. No activities or external API data.
// The reviewer produces a reversible proposal; saving feedback alone never changes a plan.
import {cleanCoachProfile,coachRecoveryPolicy} from './coach-profile.js';
const DAY=86400000;
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const shift=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const round=n=>Math.round(n*10)/10;
const down=n=>Math.floor((n+1e-8)*2)/2;
const bounded=(x,min,max)=>x!==null&&x!==''&&typeof x!=='boolean'&&Number.isFinite(Number(x))&&Number(x)>=min&&Number(x)<=max?Number(x):null;
const allowedStatus=['completed','partial','skipped'];
const allowedRecovery=['good','tired','poor','stop'];
const modes=['reduce','pause'];
export function cleanWorkoutFeedback(value){
  if(!value||typeof value!=='object'||!allowedStatus.includes(value.status)||!allowedRecovery.includes(value.recovery)||!validDate(value.recordedOn))return null;
  const rpe=value.status==='skipped'?null:bounded(value.rpe,1,10);
  const actualKm=value.status==='skipped'?0:bounded(value.actualKm,0,100);
  if(value.status!=='skipped'&&(rpe===null||!Number.isInteger(rpe)))return null;
  return {status:value.status,recovery:value.recovery,rpe,actualKm,recordedOn:value.recordedOn};
}
export function cleanCoachAdaptation(value){
  if(!value||!modes.includes(value.mode)||!validDate(value.appliedOn)||!validDate(value.reviewOn)||value.reviewOn<value.appliedOn||typeof value.key!=='string')return null;
  return {mode:value.mode,appliedOn:value.appliedOn,reviewOn:value.reviewOn,key:value.key.slice(0,1500)};
}
const isRun=w=>w.type!=='Riposo'&&w.type!=='Gara'&&Number.isFinite(w.distanceKm)&&w.distanceKm>0;
const workouts=plan=>(plan?.weeks||[]).flatMap(w=>w.workouts||[]);
const feedbackFor=(w,today)=>{
  const f=cleanWorkoutFeedback(w.feedback);
  return f&&w.date<=today&&f.recordedOn<=today&&f.recordedOn>=w.date?f:null;
};
export function recordCoachFeedback(plan,workoutId,value,today){
  if(plan?.inputSource!=='profile'||!validDate(today))throw new Error('Feedback disponibile solo per il nuovo coach.');
  const workout=workouts(plan).find(w=>w.id===workoutId);
  if(!workout||!isRun(workout)||workout.date>today)throw new Error('Puoi dare feedback solo su una seduta già programmata fino a oggi.');
  const feedback=cleanWorkoutFeedback({...value,recordedOn:today});
  if(!feedback)throw new Error('Completa esito, recupero e sforzo percepito; la distanza effettiva è facoltativa.');
  return {...plan,weeks:plan.weeks.map(week=>({...week,workouts:week.workouts.map(w=>w.id===workoutId?{...w,feedback,completed:feedback.status==='completed'}:w)}))};
}
export function reviewCoachPlan(plan,today){
  if(plan?.inputSource!=='profile'||!validDate(today))return {mode:'none',message:'Feedback non disponibile per questo piano.'};
  const from=shift(today,-6);
  const all=workouts(plan);
  const reports=all.filter(w=>isRun(w)&&w.date>=from&&w.date<=today).map(w=>({w,f:feedbackFor(w,today)})).filter(x=>x.f);
  // A stop report remains a red flag until an athlete explicitly changes that report after re-evaluation.
  // Never infer clearance just because seven days passed.
  const unresolvedStop=all.filter(w=>isRun(w)&&w.date<=today).map(w=>({w,f:feedbackFor(w,today)})).find(x=>x.f?.recovery==='stop');
  const key=JSON.stringify([...reports,...(unresolvedStop&&!reports.some(x=>x.w.id===unresolvedStop.w.id)?[unresolvedStop]:[])].map(({w,f})=>[w.id,f.status,f.recovery,f.rpe,f.actualKm,f.recordedOn]));
  const applied=cleanCoachAdaptation(plan.adaptation);
  if(unresolvedStop) {
    return {mode:'pause',key,canApply:!applied||applied.key!==key,
      message:'Hai segnalato di dover interrompere. Sospendi le sedute e valuta il problema con un professionista prima di riprendere. Il piano non può stabilire quando sei pronto. Anche un’apparente normalizzazione del carico non equivale a un via libera.'};
  }
  if(!reports.length) return {mode:'insufficient',message:'Nessun feedback recente. Il coach non presume che il carico sia stato tollerato.'};
  const severe=reports.some(({w,f})=>f.recovery==='poor'||f.rpe>=9||((w.type==='Lento'||w.type==='Lungo')&&f.rpe>=7));
  const signals=reports.filter(({w,f})=>f.status!=='completed'||f.recovery==='tired'||((w.type==='Lento'||w.type==='Lungo')&&f.rpe>=6)||f.rpe>=8||(
    f.actualKm!==null&&f.actualKm<w.distanceKm*.75)).length;
  const personalProfile=cleanCoachProfile(plan.goal?.coachProfile);
  const cautiousProfile=personalProfile!==null&&coachRecoveryPolicy(personalProfile).cautious;
  if(severe||signals>=2||(cautiousProfile&&signals>=1)) return {mode:'reduce',key,canApply:!applied||applied.key!==key,
    message:'I feedback suggeriscono di ridurre il carico temporaneamente: meno chilometri, solo corsa facile. Nessun recupero delle sedute perse. Rivaluta prima di tornare al blocco originale.'};
  if(signals===1) return {mode:'caution',message:'Una seduta è stata più difficile o non completata. Non aggiungere chilometri e verifica il recupero prima del prossimo lavoro di qualità.'};
  if(reports.length<2)return {mode:'insufficient',message:'Un solo feedback positivo non basta per aumentare il carico. Mantieni la progressione proposta, se recuperato.'};
  return {mode:'maintain',message:'Le sedute riferite risultano gestibili. Mantieni la progressione già prevista; nessun incremento extra automatico.'};
}
export function proposeCoachAdaptation(plan,today){
  const review=reviewCoachPlan(plan,today);
  if(!modes.includes(review.mode)||!review.canApply)return null;
  const through=shift(today,7);
  const future=workouts(plan).filter(w=>isRun(w)&&w.date>today&&w.date<=through&&!w.completed&&!w.feedback);
  if(!future.length)return null;
  const previousKm=round(future.reduce((n,w)=>n+w.distanceKm,0));
  const ids=new Set(future.map(w=>w.id));
  const weeks=plan.weeks.map(week=>{
    const changed=week.workouts.map(w=>{
      if(!ids.has(w.id))return w;
      const km=review.mode==='pause'?0:down(w.distanceKm*.7);
      if(km<1)return {...w,type:'Riposo',title:'Recupero · piano adattato',distanceKm:0,distanceOrDuration:'—',targetPace:'—',hrZone:'—',description:'Recupero senza corsa. Prima di riprendere, rivaluta come ti senti; non recuperare la seduta saltata.',completed:false};
      return {...w,type:'Lento',title:'Corsa facile · carico ridotto',distanceKm:km,distanceOrDuration:`${km.toLocaleString('it-IT')} km`,targetPace:'Conversazionale · RPE 3–4/10',hrZone:'Facile',description:'Seduta ridotta in base al feedback dichiarato. Solo se recuperato; accorciala o saltala se non ti senti bene. Nessun lavoro di qualità.',completed:false};
    });
    return {...week,workouts:changed,totalKm:round(changed.reduce((n,w)=>n+(w.distanceKm||0),0))};
  });
  const adapted={...plan,weeks,adaptation:{mode:review.mode,appliedOn:today,reviewOn:through,key:review.key}};
  return {plan:adapted,beforeKm:previousKm,afterKm:round(workouts(adapted).filter(w=>ids.has(w.id)).reduce((n,w)=>n+w.distanceKm,0)),through,mode:review.mode,affected:ids.size};
}
