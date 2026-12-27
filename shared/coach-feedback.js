// Feedback is entered directly by the athlete. No activities or external API data.
// Feedback and bounded adaptation never read Strava. The original prescribed session remains in history.
import {cleanCoachProfile,coachRecoveryPolicy} from './coach-profile.js';
const DAY=86400000;
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const shift=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const round=n=>Math.round(n*10)/10;
const down=n=>Math.floor((n+1e-8)*2)/2;
const bounded=(x,min,max)=>x!==null&&x!==''&&typeof x!=='boolean'&&Number.isFinite(Number(x))&&Number(x)>=min&&Number(x)<=max?Number(x):null;
const allowedStatus=['completed','partial','skipped','changed'];
const allowedRecovery=['good','tired','poor','stop'];
const modes=['reduce','pause'];
export const ACTUAL_WORKOUT_TYPES=['Lento','Lungo','Medio','Intervalli','Ritmo specifico','Allunghi','Fartlek','Collinare','Altro'];
export function cleanWorkoutFeedback(value){
  if(!value||typeof value!=='object'||!allowedStatus.includes(value.status)||!allowedRecovery.includes(value.recovery)||!validDate(value.recordedOn))return null;
  const rpe=value.status==='skipped'?null:bounded(value.rpe,1,10);
  const actualKm=value.status==='skipped'?0:bounded(value.actualKm,0,100);
  if(value.status!=='skipped'&&(rpe===null||!Number.isInteger(rpe)))return null;
  const actualType=value.status==='skipped'?null:ACTUAL_WORKOUT_TYPES.includes(value.actualType)?value.actualType:null;
  if(value.status==='changed'&&!actualType)return null;
  return {status:value.status,recovery:value.recovery,rpe,actualKm,recordedOn:value.recordedOn,...(actualType?{actualType}:{})};
}
export function cleanCoachAdaptation(value){
  if(!value||!modes.includes(value.mode)||!validDate(value.appliedOn)||!validDate(value.reviewOn)||value.reviewOn<value.appliedOn||typeof value.key!=='string')return null;
  return {mode:value.mode,appliedOn:value.appliedOn,reviewOn:value.reviewOn,key:value.key.slice(0,1500)};
}
const isRun=w=>w.type!=='Riposo'&&w.type!=='Gara'&&Number.isFinite(w.distanceKm)&&w.distanceKm>0;
const reportable=w=>isRun(w)||w.type==='Riposo'&&Boolean(w.feedback);
const workouts=plan=>(plan?.weeks||[]).flatMap(w=>w.workouts||[]);
const feedbackFor=(w,today)=>{
  const f=cleanWorkoutFeedback(w.feedback);
  return f&&w.date<=today&&f.recordedOn<=today&&f.recordedOn>=w.date?f:null;
};
export function recordCoachFeedback(plan,workoutId,value,today){
  if(plan?.inputSource!=='profile'||!validDate(today))throw new Error('Feedback disponibile solo per il nuovo coach.');
  const workout=workouts(plan).find(w=>w.id===workoutId);
  if(!workout||workout.type==='Gara'||(!isRun(workout)&&workout.type!=='Riposo')||workout.date>today)throw new Error('Puoi dare feedback solo su una seduta già programmata fino a oggi.');
  const feedback=cleanWorkoutFeedback({...value,recordedOn:today});
  if(!feedback||workout.type==='Riposo'&&feedback.status!=='changed')throw new Error('Completa esito, tipo di corsa se diversa, recupero e sforzo percepito.');
  const prior=cleanWorkoutFeedback(workout.feedback);
  if(prior&&['status','recovery','rpe','actualKm','actualType'].every(k=>prior[k]===feedback[k]))return plan;
  return {...plan,weeks:plan.weeks.map(week=>({...week,workouts:week.workouts.map(w=>w.id===workoutId?{...w,feedback,completed:['completed','changed'].includes(feedback.status)}:w)}))};
}
export function reviewCoachPlan(plan,today){
  if(plan?.inputSource!=='profile'||!validDate(today))return {mode:'none',message:'Feedback non disponibile per questo piano.'};
  const from=shift(today,-6);
  const all=workouts(plan);
  const reports=all.filter(w=>reportable(w)&&w.date>=from&&w.date<=today).map(w=>({w,f:feedbackFor(w,today)})).filter(x=>x.f);
  // A stop report remains a red flag until an athlete explicitly changes that report after re-evaluation.
  // Never infer clearance just because seven days passed.
  const unresolvedStop=all.filter(w=>reportable(w)&&w.date<=today).map(w=>({w,f:feedbackFor(w,today)})).find(x=>x.f?.recovery==='stop');
  const key=JSON.stringify([...reports,...(unresolvedStop&&!reports.some(x=>x.w.id===unresolvedStop.w.id)?[unresolvedStop]:[])].map(({w,f})=>[w.id,w.date,f.status,f.recovery,f.rpe,f.actualKm,f.actualType||null,f.recordedOn]));
  const applied=cleanCoachAdaptation(plan.adaptation);
  const legacyKey=JSON.stringify([...reports,...(unresolvedStop&&!reports.some(x=>x.w.id===unresolvedStop.w.id)?[unresolvedStop]:[])].map(({w,f})=>[w.id,f.status,f.recovery,f.rpe,f.actualKm,f.recordedOn]));
  const alreadyApplied=applied&&(applied.key===key||!reports.some(({f})=>f.actualType)&&applied.key===legacyKey);
  if(unresolvedStop) {
    return {mode:'pause',key,canApply:!alreadyApplied,
      message:'Hai segnalato di dover interrompere. Sospendi le sedute e valuta il problema con un professionista prima di riprendere. Il piano non può stabilire quando sei pronto. Anche un’apparente normalizzazione del carico non equivale a un via libera.'};
  }
  if(!reports.length) return {mode:'insufficient',message:'Nessun feedback recente. Il coach non presume che il carico sia stato tollerato.'};
  const severe=reports.some(({w,f})=>f.recovery==='poor'||f.rpe>=9||((['Lento','Lungo'].includes(f.actualType||w.type))&&f.rpe>=7));
  const signals=reports.filter(({w,f})=>f.status!=='completed'||f.recovery==='tired'||((['Lento','Lungo'].includes(f.actualType||w.type))&&f.rpe>=6)||f.rpe>=8||(
    f.actualKm!==null&&(f.actualKm<w.distanceKm*.75||f.actualKm>w.distanceKm*1.25&&f.actualKm-w.distanceKm>=1))).length;
  const personalProfile=cleanCoachProfile(plan.goal?.coachProfile);
  const cautiousProfile=personalProfile!==null&&coachRecoveryPolicy(personalProfile).cautious;
  if(severe||signals>=2||(cautiousProfile&&signals>=1)) return {mode:'reduce',key,canApply:!alreadyApplied,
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
  const ids=new Set(future.map(w=>w.id));
  const changedIds=new Set();
  const weeks=plan.weeks.map(week=>{
    const changed=week.workouts.map(w=>{
      if(!ids.has(w.id))return w;
      const original=w.adjustedFromKm??w.distanceKm;
      const km=review.mode==='pause'?0:Math.min(w.distanceKm,down(original*.7));
      if(review.mode==='reduce'&&km===w.distanceKm&&w.type==='Lento')return w;
      changedIds.add(w.id);
      if(km<1)return {...w,adjustedFromKm:original,type:'Riposo',title:'Recupero · piano adattato',distanceKm:0,distanceOrDuration:'—',targetPace:'—',hrZone:'—',description:'Recupero senza corsa. Prima di riprendere, rivaluta come ti senti; non recuperare la seduta saltata.',completed:false};
      return {...w,adjustedFromKm:original,type:'Lento',title:'Corsa facile · carico ridotto',distanceKm:km,distanceOrDuration:`${km.toLocaleString('it-IT')} km`,targetPace:'Conversazionale · RPE 3–4/10',hrZone:'Facile',description:'Seduta ridotta in base al feedback dichiarato. Solo se recuperato; accorciala o saltala se non ti senti bene. Nessun lavoro di qualità.',completed:false};
    });
    return {...week,workouts:changed,totalKm:round(changed.reduce((n,w)=>n+(w.distanceKm||0),0))};
  });
  const adapted={...plan,weeks,adaptation:{mode:review.mode,appliedOn:today,reviewOn:through,key:review.key}};
  return {plan:adapted,beforeKm:round(future.filter(w=>changedIds.has(w.id)).reduce((n,w)=>n+w.distanceKm,0)),afterKm:round(workouts(adapted).filter(w=>changedIds.has(w.id)).reduce((n,w)=>n+w.distanceKm,0)),through,mode:review.mode,affected:changedIds.size};
}

// The user explicitly requests adaptation by saving the actual session. Preserve
// all history, dates and race events; never add missed kilometres or prescribe
// a harder session. Repeated edits cannot compound a reduction.
export function cleanFlexibleAdjustment(value){
  if(!value||!validDate(value.appliedOn)||!validDate(value.through)||value.through<value.appliedOn||
     !['recovery','overload','difference'].includes(value.reason)||typeof value.key!=='string')return null;
  const affected=bounded(value.affected,1,7),beforeKm=bounded(value.beforeKm,0,500),afterKm=bounded(value.afterKm,0,500);
  if(affected===null||!Number.isInteger(affected)||beforeKm===null||afterKm===null||afterKm>beforeKm)return null;
  return {appliedOn:value.appliedOn,through:value.through,reason:value.reason,key:value.key.slice(0,2000),affected,beforeKm,afterKm};
}
export function adaptRecordedPlan(plan,today,{otherPaused=false,triggerId=null}={}){
  const review=reviewCoachPlan(plan,today);
  if(otherPaused||review.mode==='pause')return {plan,affected:0,message:'Feedback salvato. Le sedute rimangono sospese: rivaluta la segnalazione di interruzione.'};
  const reports=workouts(plan).filter(w=>w.date>=shift(today,-6)&&w.date<=today&&reportable(w)).map(w=>({w,f:feedbackFor(w,today)})).filter(x=>x.f);
  const key=JSON.stringify(reports.map(({w,f})=>[w.date,w.id,f.status,f.actualType||null,f.actualKm,f.rpe,f.recovery,f.recordedOn]));
  if(!reports.length||plan.flexAdjustment?.key===key)return {plan,affected:0,message:'Feedback salvato. Non servono altre modifiche automatiche.'};
  const harder=({w,f})=>f.status!=='skipped'&&(w.type==='Riposo'||f.actualKm!==null&&f.actualKm>=w.distanceKm*1.2&&f.actualKm-w.distanceKm>=1||
    f.actualType&&f.actualType!==w.type&&!['Lento','Altro'].includes(f.actualType)||f.rpe>=8||(['Lento','Lungo'].includes(f.actualType||w.type)&&f.rpe>=6)||f.recovery==='tired'||f.recovery==='poor');
  const changed=({w,f})=>f.status!=='completed'||f.actualType&&f.actualType!==w.type||f.actualKm!==null&&Math.abs(f.actualKm-w.distanceKm)>=Math.max(1,w.distanceKm*.2)||f.recovery!=='good';
  const trigger=triggerId?reports.find(({w})=>w.id===triggerId):null;
  if(triggerId&&!trigger)return {plan,affected:0,message:'Feedback storico salvato. Il programma corrente non cambia per una seduta lontana nel tempo.'};
  if(trigger&&!harder(trigger)&&!changed(trigger))return {plan,affected:0,message:'Feedback salvato. La progressione prevista resta invariata.'};
  if(review.mode==='reduce'){
    const proposal=proposeCoachAdaptation(plan,today);
    if(!proposal)return {plan,affected:0,message:'Feedback salvato. Il recupero già programmato resta valido.'};
    if(!proposal.affected)return {plan:proposal.plan,affected:0,message:'Feedback salvato. Il recupero già programmato resta valido.'};
    const adjusted={...proposal.plan,flexAdjustment:{appliedOn:today,through:proposal.through,reason:'recovery',key,affected:proposal.affected,beforeKm:proposal.beforeKm,afterKm:proposal.afterKm}};
    return {plan:adjusted,affected:proposal.affected,message:'Feedback salvato: il coach ha ridotto il carico dei prossimi 7 giorni.'};
  }
  const excess=trigger?harder(trigger):reports.some(harder),different=trigger?changed(trigger):reports.some(changed);
  if(!excess&&!different&&review.mode!=='caution')return {plan,affected:0,message:'Feedback salvato. La progressione prevista resta invariata.'};
  const through=shift(today,7);
  const future=workouts(plan).filter(w=>w.date>today&&w.date<=through&&isRun(w)&&!w.completed&&!w.feedback);
  // Keep the remaining progression, adjust the next relevant session(s).
  // An extra or harder run calls for recovery, not compensating mileage.
  const selected=excess?future.slice(0,2):future.filter(w=>w.type!=='Lento'||reports.some(({f})=>f.status==='partial')).slice(0,1);
  const ids=new Set(selected.map(w=>w.id));
  let beforeKm=0,afterKm=0,affected=0;
  const weeks=plan.weeks.map(week=>{
    const changed=week.workouts.map(w=>{
      if(!ids.has(w.id))return w;
      const original=w.adjustedFromKm??w.distanceKm;
      const km=Math.min(w.distanceKm,down(original*(excess ? .8 : .85)));
      if(w.type==='Lento'&&km===w.distanceKm)return w;
      beforeKm+=w.distanceKm;afterKm+=km<1?0:km;affected++;
      const detail=excess?'Carico rivisto dopo la seduta effettiva: conserva il recupero.':'Piano rivisto dopo una seduta diversa o incompleta. Non recuperare i chilometri mancanti.';
      return km<1?{...w,adjustedFromKm:original,type:'Riposo',title:'Recupero · piano adattato',distanceKm:0,distanceOrDuration:'—',targetPace:'—',hrZone:'—',description:detail}:
        {...w,adjustedFromKm:original,type:'Lento',title:'Corsa facile · piano adattato',distanceKm:km,distanceOrDuration:km.toLocaleString('it-IT')+' km',targetPace:'Conversazionale · RPE 3–4/10',hrZone:'Facile',description:detail};
    });
    return changed.some((w,i)=>w!==week.workouts[i])?{...week,workouts:changed,totalKm:round(changed.reduce((n,w)=>n+(w.distanceKm||0),0))}:week;
  });
  if(!affected)return {plan,affected:0,message:'Feedback salvato. Non occorre recuperare la seduta persa o aggiungere carico.'};
  return {plan:{...plan,weeks,flexAdjustment:{appliedOn:today,through,reason:excess?'overload':'difference',key,affected,beforeKm:round(beforeKm),afterKm:round(afterKm)}},affected,message:'Feedback salvato: il coach ha adattato '+affected+' '+(affected===1?'seduta futura.':'sedute future.')};
}
export function recordAndAdaptCoachFeedback(plan,id,value,today,options){
  const recorded=recordCoachFeedback(plan,id,value,today);
  if(recorded===plan)return {plan,affected:0,message:'Feedback già salvato. Il programma resta invariato.'};
  return adaptRecordedPlan(recorded,today,{...options,triggerId:id});
}
