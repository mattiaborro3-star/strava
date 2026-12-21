// Pace bands are deliberately broad coaching heuristics, not lab-measured thresholds.
// Only a self-declared recent hard race/test is eligible for a Riegel equivalence.
// A normal workout is never treated as maximal performance.
export const paceText = seconds => {
  const s=Math.round(seconds);
  return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
};
export const paceSeconds = value => {
  const m=String(value||'').trim().match(/^(\d{1,2}):([0-5]\d)$/);
  if(!m)return null;
  const s=Number(m[1])*60+Number(m[2]);
  return s>=150&&s<=1200?s:null;
};
const round5=n=>Math.round(n/5)*5;
const range=(min,max)=>`${paceText(min)}–${paceText(max)} min/km`;
const equivalent=(minutes,d1,d2)=>minutes*60*Math.pow(d2/d1,1.07);
export function formatRaceTime(seconds) {
  const s=Math.round(seconds);
  return `${Math.floor(s/3600)}h ${String(Math.floor(s%3600/60)).padStart(2,'0')}m`;
}
export function parseGoalPace(value,distance) {
  if(!(distance>0))return null;
  const v=String(value||'').trim().toLowerCase().replace(/^sotto\s*(i|le)?\s*/,'').trim();
  let m=v.match(/^(\d{1,2}:[0-5]\d)\s*(?:min\s*)?\/\s*km$/);
  if(m)return paceSeconds(m[1]);
  m=v.match(/^(\d{1,3}(?:[.,]\d+)?)\s*(?:min|m|minuti)$/);
  let seconds=m?Number(m[1].replace(',','.'))*60:null;
  if(seconds===null) {
    m=v.match(/^(\d{1,2})\s*h\s*([0-5]?\d)?\s*m?$/);
    if(m)seconds=Number(m[1])*3600+Number(m[2]||0)*60;
  }
  if(seconds===null) {
    m=v.match(/^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/);
    if(m)seconds=m[3]!==undefined?Number(m[1])*3600+Number(m[2])*60+Number(m[3])
      :Number(m[1])<10&&distance>=10?Number(m[1])*3600+Number(m[2])*60:Number(m[1])*60+Number(m[2]);
  }
  const pace=seconds===null?null:seconds/distance;
  return pace!==null&&pace>=150&&pace<=1200?pace:null;
}
export function coachPaces(p, distance, goalText='', today) {
  const benchmark=p.referenceDistance===5
    ?(p.recent5kMinutes?{distance:5,minutes:p.recent5kMinutes}:null)
    :(p.recent10kMinutes?{distance:10,minutes:p.recent10kMinutes}:null);
  const elapsed=p.referenceDate&&today?(Date.parse(today+'T00:00:00Z')-Date.parse(p.referenceDate+'T00:00:00Z'))/86400000:null;
  const fresh=elapsed===null||elapsed>=0&&elapsed<=56;
  const verified=Boolean(benchmark&&p.referenceEffort==='race'&&fresh);
  const reference10=verified?equivalent(benchmark.minutes,benchmark.distance,10)/10:null;
  const equivalentTime=verified?equivalent(benchmark.minutes,benchmark.distance,distance):null;
  const equivalentPace=equivalentTime===null?null:equivalentTime/distance;
  const target=parseGoalPace(goalText,distance);
  const easyDeclared=paceSeconds(p.easyPace);
  // Respect the declared conversational pace. Without it, use a broad estimate only from a race.
  const easyMin=easyDeclared!==null?round5(Math.max(easyDeclared-15,reference10===null?0:reference10+35)):reference10===null?null:round5(reference10+55);
  const easyMax=easyMin===null?null:Math.max(easyMin+25,easyDeclared!==null?round5(easyDeclared+30):round5(reference10+105));
  const moderate=reference10===null?null:range(round5(reference10+20),round5(reference10+40));
  // No rep faster than a validated current 10k reference in this early road-coach prototype.
  const interval=reference10===null?null:range(Math.ceil(reference10/5)*5,round5(reference10+20));
  const equivalentTraining=equivalentPace===null?null:Math.max(equivalentPace,reference10+5);
  const requestedSlower=target!==null&&equivalentTraining!==null?Math.min(easyMax??equivalentTraining+45,Math.max(equivalentTraining,target)):equivalentTraining;
  const specific=requestedSlower===null?null:range(Math.ceil(requestedSlower/5)*5,Math.ceil(requestedSlower/5)*5+15);
  const goalStatus=target===null?'none':equivalentPace===null?'unverified':target<equivalentPace-8?'ambitious':'plausible';
  const note=verified
    ?`Equivalenza teorica su ${distance} km: circa ${formatRaceTime(equivalentTime)} (${paceText(equivalentPace)} min/km), da un test/gara dichiarato sui ${benchmark.distance} km. Non è una previsione né una garanzia: continuità, resistenza e condizioni di gara possono cambiare il risultato.`
    :benchmark&&!fresh?'Riferimento prestativo non recente: aggiorna il profilo prima di stimare un ritmo gara.'
    :benchmark?'Il riferimento è un allenamento o non è qualificato come gara/test tirato: non lo trasformo in una previsione di gara. Uso lo sforzo percepito.'
    :'Nessuna prestazione recente confermata: ritmi per sforzo percepito, non inventati.';
  return {verified,equivalentTime,equivalentPace,target,goalStatus,note,
    easy:easyMin===null?null:range(easyMin,easyMax),
    long:easyMin===null?null:range(easyMin+5,easyMax+15),
    moderate,interval,specific,
    estimatedRacePace:equivalentPace===null?'Non stimato · serve un test/gara recente':`${paceText(equivalentPace)} min/km · equivalenza teorica`};
}
