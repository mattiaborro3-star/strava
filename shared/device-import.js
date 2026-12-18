import {isDeviceActivity} from "./account-state.js";
// Device-origin activity summaries only. Raw tracks and file bytes stay in the browser.
const MAX_FILE=15*1024*1024;
const num=v=>v===null||v===undefined||v===''?null:Number.isFinite(Number(v))?Number(v):null;
const positive=v=>Number.isFinite(v)&&v>0;
const children=(el,name)=>Array.from(el?.children||[]).filter(n=>n.localName===name);
const child=(el,name)=>children(el,name)[0];
const value=(el,name)=>child(el,name)?.textContent?.trim()||'';
const descendants=(el,name)=>Array.from(el?.getElementsByTagNameNS('*',name)||[]);
const timestamp=v=>typeof v==='string'&&/(Z|[+-]\d\d:\d\d)$/i.test(v)&&Number.isFinite(Date.parse(v))?Date.parse(v):NaN;
const average=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
const max=values=>values.reduce((a,b)=>Math.max(a,b),0);
const validHr=v=>positive(v)&&v<=250;
const distanceBetween=(a,b)=>{
  const rad=Math.PI/180, dLat=(b.lat-a.lat)*rad,dLon=(b.lon-a.lon)*rad;
  const h=Math.sin(dLat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLon/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
};
function summary(data,format){
  if(!Number.isFinite(data.start)||data.start<Date.UTC(1989,11,31)||data.start>Date.now()+86400000||!positive(data.distance)||data.distance>500000||!positive(data.duration)||data.duration>172800)
    throw new Error('Distanza, durata o data non valida/mancante.');
  const distance=Math.round(data.distance),duration=Math.round(data.duration);
  if(!distance||!duration)throw new Error('Attività troppo breve.');
  // Stable across repeated imports; no raw route, location, or device serial retained.
  return {id:'device_'+Math.round(data.start/1000)+'_'+distance+'_'+duration,name:String(data.name||'Corsa da dispositivo').slice(0,200),
    source:'device',fileFormat:format,durationBasis:data.durationBasis==='elapsed'?'elapsed':'recorded',
    start_date:new Date(data.start).toISOString(),distance,moving_time:duration,total_elevation_gain:Math.round(Math.max(0,data.elevation||0)),
    average_heartrate:validHr(data.hr)?Math.round(data.hr):0,max_heartrate:validHr(data.maxHr)?Math.round(data.maxHr):0,
    average_cadence:positive(data.cadence)&&data.cadence<=300?Math.round(data.cadence):0,type:'Run',workout_type:'Corsa importata',shoeId:null};
}
function parseXml(xml,format){
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw new Error('DTD ed entità XML non consentite.');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.getElementsByTagNameNS('*','parsererror').length||doc.documentElement?.localName==='parsererror')throw new Error('XML non valido.');
  return parseXmlDocument(doc,format);
}
export function parseXmlDocument(doc,format){
  const root=doc.documentElement;
  if(format==='gpx'){
    if(root.localName!=='gpx')throw new Error('File GPX non valido.');
    return children(root,'trk').map(track=>{
      const sport=value(track,'type').toLowerCase();
      if(sport&&!['run','running','trail running','trailrunning','virtualrun','treadmill','corsa','9'].includes(sport))throw new Error('Il GPX non è identificato come corsa.');
      let distance=0,duration=0,elevation=0,start=Infinity;
      const hr=[],cadence=[];
      for(const seg of children(track,'trkseg')){
        let prev=null;
        for(const pt of children(seg,'trkpt')){
          const lat=num(pt.getAttribute('lat')),lon=num(pt.getAttribute('lon')),time=timestamp(value(pt,'time')),ele=num(value(pt,'ele'));
          if(lat===null||lon===null||Math.abs(lat)>90||Math.abs(lon)>180||!Number.isFinite(time))throw new Error('Il GPX richiede coordinate e orari validi.');
          const h=num(descendants(pt,'hr')[0]?.textContent),c=num(descendants(pt,'cad')[0]?.textContent);
          if(validHr(h))hr.push(h);if(positive(c))cadence.push(c);
          start=Math.min(start,time);
          if(prev){if(time<=prev.time)throw new Error('Orari GPX non crescenti.');distance+=distanceBetween(prev,{lat,lon});duration+=(time-prev.time)/1000;if(ele!==null&&prev.ele!==null)elevation+=Math.max(0,ele-prev.ele);}
          prev={lat,lon,time,ele};
        }
      }
      return summary({name:value(track,'name'),start,distance,duration,elevation,hr:average(hr),maxHr:max(hr),cadence:average(cadence),durationBasis:'elapsed'},format);
    });
  }
  if(root.localName!=='TrainingCenterDatabase')throw new Error('File TCX non valido.');
  const activities=descendants(root,'Activity');
  return activities.map(a=>{
    if(a.getAttribute('Sport')?.toLowerCase()!=='running')throw new Error('Il TCX contiene attività diverse dalla corsa.');
    const laps=children(a,'Lap');let distance=0,duration=0,elevation=0,start=Infinity,weightedHr=0,hrSeconds=0;const highs=[];
    for(const lap of laps){
      const seconds=num(value(lap,'TotalTimeSeconds')),meters=num(value(lap,'DistanceMeters')),t=timestamp(lap.getAttribute('StartTime'));
      if(!positive(seconds)||meters===null||meters<0||!Number.isFinite(t))throw new Error('Riepilogo lap TCX incompleto.');
      distance+=meters;duration+=seconds;start=Math.min(start,t);
      const h=num(value(child(lap,'AverageHeartRateBpm'),'Value')),hi=num(value(child(lap,'MaximumHeartRateBpm'),'Value'));
      if(validHr(h)){weightedHr+=h*seconds;hrSeconds+=seconds;}if(validHr(hi))highs.push(hi);
      for(const track of children(lap,'Track')){
        let previous=null;
        for(const pt of children(track,'Trackpoint')){
          const ele=num(value(pt,'AltitudeMeters'));if(ele!==null&&previous!==null)elevation+=Math.max(0,ele-previous);previous=ele;
        }
      }
    }
    return summary({start,distance,duration,elevation,hr:hrSeconds?weightedHr/hrSeconds:0,maxHr:max(highs),name:'Corsa TCX'},format);
  });
}
export function fitCRC(bytes){
  let crc=0;
  for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xa001:0);}
  return crc;
}
export function parseFit(buffer){
  const bytes=new Uint8Array(buffer),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const fail=()=>{throw new Error('File FIT non valido, incompleto o formato non supportato.');};
  if(bytes.length<14||bytes.length>MAX_FILE)fail();
  const header=bytes[0];
  if(![12,14].includes(header)||String.fromCharCode(...bytes.slice(8,12))!=='.FIT')fail();
  const end=header+view.getUint32(4,true);
  if(end+2!==bytes.length||fitCRC(bytes)!==0)fail();
  if(header===14&&view.getUint16(12,true)!==0&&fitCRC(bytes.subarray(0,14))!==0)fail();
  let at=header;const defs=new Map(),sessions=[];
  const need=n=>{if(at+n>end)fail();};
  while(at<end){
    const h=bytes[at++],compressed=Boolean(h&128),local=compressed?(h>>5)&3:h&15;
    if(!compressed&&(h&64)){
      need(5);at++;const architecture=bytes[at++];if(architecture>1)fail();
      const le=architecture===0,msg=view.getUint16(at,le);at+=2;const count=bytes[at++];need(count*3);
      const fields=[];for(let i=0;i<count;i++){fields.push({id:bytes[at],size:bytes[at+1],type:bytes[at+2]&31});at+=3;}
      let extra=0;
      if(h&32){need(1);const n=bytes[at++];need(n*3);for(let i=0;i<n;i++){extra+=bytes[at+1];at+=3;}}
      defs.set(local,{msg,le,fields,extra});continue;
    }
    const def=defs.get(local);if(!def)fail();const data={};
    for(const f of def.fields){
      if(compressed&&f.id===253){if(f.size!==4)fail();continue;}
      need(f.size);if(f.size===0)fail();
      if(def.msg===18){
        // FIT session fields used here are unsigned integer/enum types.
        let v=null;
        if(f.size===1&&[0,2].includes(f.type)&&bytes[at]!==255)v=bytes[at];
        else if(f.size===2&&f.type===4&&view.getUint16(at,def.le)!==65535)v=view.getUint16(at,def.le);
        else if(f.size===4&&f.type===6&&view.getUint32(at,def.le)!==4294967295)v=view.getUint32(at,def.le);
        if(v!==null)data[f.id]=v;
      }
      at+=f.size;
    }
    need(def.extra);at+=def.extra;
    if(def.msg===18){
      if(data[5]!==1)continue; // sport=running
      const start=Date.UTC(1989,11,31)+data[2]*1000;
      sessions.push(summary({start,distance:data[9]/100,duration:(data[8]||data[7])/1000,durationBasis:data[8]?'recorded':'elapsed',elevation:data[22],hr:data[16],maxHr:data[17],cadence:data[18],name:'Corsa FIT'},'fit'));
    }
  }
  if(!sessions.length)throw new Error('Nessuna sessione di corsa FIT con riepilogo disponibile.');
  return sessions;
}
export async function importDeviceFile(file){
  const format=file.name.split('.').at(-1)?.toLowerCase();
  if(!['fit','gpx','tcx'].includes(format)||file.size>MAX_FILE)throw new Error('Seleziona file FIT, GPX o TCX fino a 15 MB.');
  const runs=format==='fit'?parseFit(await file.arrayBuffer()):parseXml(await file.text(),format);
  if(!runs.length)throw new Error('Nessuna corsa trovata nel file.');
  return runs;
}
export function mergeIndependentImports(existing,incoming){
  const next=[...existing],ids=new Set(existing.map(a=>a.id));
  let added=0,duplicates=0;
  for(const a of incoming){
    // Compare independent records only, never Strava API activity data.
    const duplicate=ids.has(a.id)||next.some(b=>
      isDeviceActivity(b)&&isDeviceActivity(a)&&Math.abs(Date.parse(b.start_date)-Date.parse(a.start_date))<=1000&&
      Math.abs(b.distance-a.distance)<=Math.max(20,a.distance*.01)&&Math.abs(b.moving_time-a.moving_time)<=10);
    if(duplicate){duplicates++;continue;}next.push(a);ids.add(a.id);added++;
  }
  return {activities:next,added,duplicates};
}
