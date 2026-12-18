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
