// Display already-provided Strava values only. No summing, averaging,
// cross-source joins, training load calculation or persistence.
export const readMetric=(v)=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
export function cleanStravaRunTotals(raw){
  if(!raw||typeof raw!=='object')return null;
  const result={};
  for(const period of ['recent_run_totals','ytd_run_totals','all_run_totals']){
    const source=raw[period];
    if(!source||typeof source!=='object'||Array.isArray(source))continue;
    const metrics=Object.fromEntries(['count','distance','moving_time','elevation_gain'].map(key=>[key,readMetric(source[key])]));
    if(Object.values(metrics).some(value=>value!==null))result[period]=metrics;
  }
  return Object.keys(result).length?result:null;
}
export function activityDisplayPoints(activities,limit=20){
  // Each plotted row corresponds to a single activity. Unit conversion only.
  return activities.filter(a=>a&&typeof a.stravaId==='string'&&Number.isFinite(Date.parse(a.start_date)))
    .sort((a,b)=>Date.parse(b.start_date)-Date.parse(a.start_date))
    .slice(0,Math.max(1,Math.min(100,limit))).reverse().map(a=>{
      const distance=readMetric(a.distance),speed=readMetric(a.average_speed);
      const hr=readMetric(a.average_heartrate);
      return {id:a.stravaId,name:String(a.name||'Corsa'),date:a.start_date,
        km:distance===null?null:distance/1000,pace:speed>0?1000/speed/60:null,
        hr:hr>0?hr:null,elevation:readMetric(a.total_elevation_gain),
        seconds:readMetric(a.moving_time)};
    });
}
export function paceLabel(minutes){
  if(typeof minutes!=='number'||!Number.isFinite(minutes)||minutes<=0)return '—';
  const rounded=Math.round(minutes*60);
  return Math.floor(rounded/60)+':'+String(rounded%60).padStart(2,'0');
}

// Unit expression of the official period summary, not an aggregation of runs.
// min/km = seconds / meters * 1000 / 60.
export function officialPeriodPace(total){
  const distance=readMetric(total?.distance),seconds=readMetric(total?.moving_time);
  return distance>0&&seconds>0?seconds*1000/(distance*60):null;
}
const localDay=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export function officialPeriodRange(period,now=new Date()){
  if(period==='all_run_totals')return null;
  const start=new Date(now);
  if(period==='recent_run_totals')start.setDate(start.getDate()-27);
  else if(period==='ytd_run_totals')start.setMonth(0,1);
  else return null;
  return {from:localDay(start),to:localDay(now)};
}
// End date is inclusive; local-calendar boundaries also work across DST.
export function dateRangeBounds(from,to){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(to||'')||from>to)return null;
  const start=new Date(from+'T00:00:00'),last=new Date(to+'T00:00:00');
  if(!Number.isFinite(+start)||!Number.isFinite(+last)||localDay(start)!==from||localDay(last)!==to||start.getFullYear()<1970)return null;
  const end=new Date(last);end.setDate(end.getDate()+1);
  return {start:+start,end:+end,after:Math.floor(+start/1000)-1,before:Math.floor(+end/1000)};
}
export function filterActivitiesInRange(activities,range){
  if(!range)return activities;
  const bounds=dateRangeBounds(range.from,range.to);
  if(!bounds)return [];
  return activities.filter(a=>{const time=Date.parse(a?.start_date);return time>=bounds.start&&time<bounds.end;});
}
