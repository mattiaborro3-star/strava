// Confirmed manual performances, independent of connected Strava data.
// Records are a private history of declared results, not an automatic PB
// detector; only recent 5k/10k results can supply the existing coach input.
const ranges={5:[780,5400],10:[1500,9000],21.1:[3400,21600],42.2:[6900,43200]};
const recordKey=r=>`${r.date}_${r.distance}_${r.timeSeconds}`;
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
export const PERFORMANCE_DISTANCES=[5,10,21.1,42.2];
export const performanceLabel=d=>d===21.1?'Mezza maratona':d===42.2?'Maratona':`${d} km`;
export function parsePerformanceTime(value){
  const v=String(value||'').trim();
  if(!/^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(v))return null;
  const n=v.split(':').map(Number);
  return n.length===3?n[0]*3600+n[1]*60+n[2]:n[0]*60+n[1];
}
export function formatPerformanceTime(seconds){
  if(!Number.isFinite(seconds)||seconds<=0)return '—';
  const rounded=Math.round(seconds),h=Math.floor(rounded/3600),m=Math.floor(rounded%3600/60),s=rounded%60;
  return h?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`;
}
function cleanRecord(record){
  if(!record||record.source!=='declared'||!validDate(record.date)||!['race','test','reference'].includes(record.kind))return null;
  const distance=Number(record.distance),timeSeconds=Number(record.timeSeconds),limit=ranges[distance];
  if(!limit||!Number.isInteger(timeSeconds)||timeSeconds<limit[0]||timeSeconds>limit[1])return null;
  return {id:`perf_${record.date}_${distance}_${timeSeconds}_${record.kind}`,source:'declared',distance,timeSeconds,date:record.date,kind:record.kind};
}
export function cleanPerformanceRecords(records){
  const clean=(Array.isArray(records)?records.slice(0,500):[]).map(cleanRecord).filter(Boolean);
  return [...new Map(clean.map(r=>[recordKey(r),r])).values()].sort((a,b)=>b.date.localeCompare(a.date)||a.timeSeconds-b.timeSeconds).slice(0,100);
}
export function addPerformanceRecord(records,value,today){
  const record=cleanRecord({...value,source:'declared'});
  if(!record||!validDate(today)||record.date>today)throw new Error('Verifica distanza, tempo (mm:ss o h:mm:ss) e data della prestazione già svolta.');
  if((records||[]).some(r=>recordKey(r)===recordKey(record)))throw new Error('Questa prestazione è già nello storico.');
  return cleanPerformanceRecords([record,...(records||[])]);
}
export function bestDeclaredRecords(records,today){
  const history=cleanPerformanceRecords(records).filter(r=>r.date<=today);
  return PERFORMANCE_DISTANCES.map(distance=>({distance,record:history.filter(r=>r.distance===distance).sort((a,b)=>a.timeSeconds-b.timeSeconds||b.date.localeCompare(a.date))[0]||null}));
}
export function profileFromPerformance(profile,record,today){
  const safe=cleanRecord(record);
  if(!safe||![5,10].includes(safe.distance)||!validDate(today)||safe.date>today||
     (Date.parse(today+'T00:00:00Z')-Date.parse(safe.date+'T00:00:00Z'))/86400000>56)
    throw new Error('Per il coach serve un test o una gara da 5 o 10 km degli ultimi 56 giorni.');
  return {...profile,referenceDistance:safe.distance,referenceEffort:'race',referenceDate:safe.date,
    ...(safe.distance===5?{recent5kMinutes:safe.timeSeconds/60}:{recent10kMinutes:safe.timeSeconds/60})};
}
export function recordFromProfile(profile,today){
  if(profile?.referenceEffort!=='race'||!validDate(profile.referenceDate)||profile.referenceDate>today)return null;
  const distance=Number(profile.referenceDistance)===5?5:10;
  return cleanRecord({source:'declared',distance,timeSeconds:Math.round((distance===5?profile.recent5kMinutes:profile.recent10kMinutes)*60),date:profile.referenceDate,kind:'reference'});
}
