// Weekday preferences are availability constraints, not a medical prescription.
export const cleanPreferredDays = raw => Array.isArray(raw)
  ? [...new Set(raw.filter(n=>Number.isInteger(n)&&n>=0&&n<=6))].sort((a,b)=>a-b) : [];
export const cleanPreferredLongDay = (raw,days) => Number.isInteger(raw)&&days.includes(raw)?raw:null;
export const weekday = date=>new Date(date+'T00:00:00Z').getUTCDay();
export const circularGap = (a,b)=>Math.min(Math.abs(a-b),7-Math.abs(a-b));
export function chooseCoachSlots(dates, n, remaining, preferred, longDay, fallback, taper, isRace) {
  const max = Math.min(n, remaining<=6&&isRace?Math.max(0,n-1):n);
  const eligible = (preferred.length?dates.map((_,j)=>j).filter(j=>preferred.includes(weekday(dates[j]))):fallback)
    .filter(j=>j<dates.length&&remaining-j>=2);
  if(!max)return [];
  if(!preferred.length||eligible.length<=max)return eligible.slice(0,max);
  // A small exhaustive search picks the most evenly spaced subset, reserving
  // the preferred long day where practical. Seven dates => at most 128 subsets.
  let best=[],bestScore=-Infinity;
  for(let mask=1;mask<(1<<eligible.length);mask++){
    const subset=eligible.filter((_,k)=>mask&(1<<k));
    if(subset.length!==max)continue;
    const gaps=subset.flatMap((a,k)=>subset.slice(k+1).map(b=>circularGap(a,b)));
    const bonus=!taper&&longDay!==null&&subset.some(j=>weekday(dates[j])===longDay)?100:0;
    const score=bonus+(gaps.length?Math.min(...gaps)*10+gaps.reduce((s,g)=>s+g,0):0);
    if(score>bestScore){bestScore=score;best=subset;}
  }
  return best;
}
