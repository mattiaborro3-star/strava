import {coachPaces,paceText} from './coach-paces.js';
import {raceDistance} from './race-plan.js';
const round=n=>Math.round(n*10)/10;
export function summarizeCoachPlan(plan) {
  const weeks=(plan?.weeks||[]).map(w=>{
    const runs=(w.workouts||[]).filter(a=>a.type!=='Gara'&&a.type!=='Riposo'&&a.distanceKm>0);
    return {week:w.weekNumber,theme:w.theme,km:round(runs.reduce((n,a)=>n+a.distanceKm,0)),runs:runs.length,
      longest:Math.max(0,...runs.map(a=>a.distanceKm)),quality:runs.filter(a=>!['Lento','Lungo'].includes(a.type)).map(a=>a.type).join(', ')||'—'};
  });
  return {weeks,totalKm:round(weeks.reduce((n,w)=>n+w.km,0)),peakKm:Math.max(0,...weeks.map(w=>w.km)),longest:Math.max(0,...weeks.map(w=>w.longest))};
}
const elapsed=s=>{const whole=Math.round(s);return [Math.floor(whole/3600),Math.floor(whole%3600/60),whole%60].map(n=>String(n).padStart(2,'0')).join(':')};
export function getRaceGuide(plan) {
  const distance=raceDistance(plan?.goal?.targetDistance);
  if(plan?.inputSource!=='profile'||!plan.raceId||![5,10,21.1].includes(distance))return null;
  const p=coachPaces(plan.goal.coachProfile||{},distance,plan.goal.targetTimeOrPace,plan.startDate);
  const checkpoint=distance===5?[1,2,3,4,5]:distance===10?[2,5,8,10]:[5,10,15,20,21.1];
  // Arithmetic aid, not a recommended or predicted pacing prescription.
  return {distance,goalStatus:p.goalStatus,pace:p.target===null?null:paceText(p.target),
    splits:p.target===null?[]:checkpoint.map(km=>({km,time:elapsed(km*p.target)})),
    note:p.goalStatus==='ambitious'?'Il target è più rapido dell’equivalenza teorica: non rincorrere questi passaggi.':p.goalStatus==='plausible'?'Passaggi aritmetici al ritmo obiettivo; non sono una previsione né una conferma di preparazione.':p.goalStatus==='unverified'?'Target non ancora valutabile: usa questi tempi solo come riferimento matematico.':'Nessun ritmo obiettivo impostato: usa uno sforzo controllato e rivaluta durante la gara.'};
}
