// One explicit, bounded API page for the requested period. No backfill or archive.
export function activityQuery(after,before){
  const params=new URLSearchParams({per_page:'100',page:'1'});
  if(after==null&&before==null)return {params,rangeOnly:false};
  if(typeof after!=='string'||typeof before!=='string'||!/^\d{1,12}$/.test(after)||!/^\d{1,12}$/.test(before))return null;
  const start=Number(after),end=Number(before);
  if(start>=end||end>Math.floor(Date.now()/1000)+172800)return null;
  params.set('after',String(start));params.set('before',String(end));
  return {params,rangeOnly:true};
}
export function displayActivities(activities){
  return activities.map(a=>Object.fromEntries(['id','name','start_date','distance','moving_time','average_speed','total_elevation_gain','average_heartrate','max_heartrate','average_cadence','type','sport_type','gear_id'].map(k=>[k,a[k]])));
}
