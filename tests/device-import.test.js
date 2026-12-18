import test from 'node:test';
import assert from 'node:assert/strict';
import {fitCRC,parseFit,importDeviceFile,mergeIndependentImports} from '../shared/device-import.js';
import {cleanAccountState,isIndependentActivity} from '../shared/account-state.js';
import {buildFreePlan} from '../shared/race-plan.js';

function fitFixture({sport=1,bigEndian=false}={}){
  const fields=[[2,4,0x86],[5,1,0],[7,4,0x86],[8,4,0x86],[9,4,0x86],[16,1,2],[17,1,2],[18,1,2],[22,2,0x84]];
  const definition=Buffer.from([0x40,0,bigEndian?1:0,...(bigEndian?[0,18]:[18,0]),fields.length,...fields.flat()]);
  const values=Buffer.alloc(23);let at=1;
  const u32=v=>{bigEndian?values.writeUInt32BE(v,at):values.writeUInt32LE(v,at);at+=4;};
  u32((Date.UTC(2025,5,1,9)-Date.UTC(1989,11,31))/1000);values[at++]=sport;
  u32(1900000);u32(1800000);u32(600000);
  values[at++]=145;values[at++]=170;values[at++]=84;
  bigEndian?values.writeUInt16BE(75,at):values.writeUInt16LE(75,at);
  const payload=Buffer.concat([definition,values]);
  const header=Buffer.alloc(14);header[0]=14;header[1]=0x20;header.writeUInt32LE(payload.length,4);header.write('.FIT',8);header.writeUInt16LE(fitCRC(header.subarray(0,12)),12);
  const body=Buffer.concat([header,payload]);const crc=Buffer.alloc(2);crc.writeUInt16LE(fitCRC(body));
  return Buffer.concat([body,crc]);
}
test('FIT summaries decode distances, times, heart rate and altitude in either byte order',()=>{
  for(const bigEndian of [false,true]){
    const [run]=parseFit(fitFixture({bigEndian}));
    assert.equal(run.distance,6000);assert.equal(run.moving_time,1800);assert.equal(run.average_heartrate,145);assert.equal(run.total_elevation_gain,75);
    assert.equal(run.source,'device');assert.equal(run.fileFormat,'fit');assert.equal(run.durationBasis,'recorded');assert.equal(isIndependentActivity(run),true);
  }
});
test('FIT parser rejects bad CRC, truncated data and nonrunning sessions',()=>{
  const broken=fitFixture();broken[20]^=1;
  assert.throws(()=>parseFit(broken),/non valido/);assert.throws(()=>parseFit(fitFixture().subarray(0,-4)),/non valido/);
  assert.throws(()=>parseFit(fitFixture({sport:2})),/Nessuna sessione/);
});
test('file import deduplicates device activity and persists source fields, while Strava stays excluded',async()=>{
  const file=new File([fitFixture()],'activity.fit');
  const [run]=await importDeviceFile(file);
  const strava={...run,id:'strava_1',stravaId:'1'};
  const forged={...run,stravaId:'2'};
  const {activities,added,duplicates}=mergeIndependentImports([strava],[run,run]);
  assert.equal(added,1);assert.equal(duplicates,1);assert.equal(activities.length,2);
  const state=cleanAccountState({activities:[...activities,forged]});
  assert.equal(state.activities.length,1);assert.equal(state.activities[0].fileFormat,'fit');assert.equal(state.activities[0].source,'device');
  const plan=buildFreePlan({raceDate:'2025-06-15',targetDistance:'10K',daysPerWeek:3},state.activities,'2025-06-02');
  assert.equal(plan.inputSource,'independent');assert.ok(cleanAccountState({trainingPlan:plan}).trainingPlan);
});

// Browser-style DOM fixture helpers exercise namespace-independent XML summaries
// without requiring browser binaries in the Node test suite.
import {parseXmlDocument} from '../shared/device-import.js';
const node=(localName,content='',attrs={},children=[])=>({
  localName,textContent:content,children,getAttribute:k=>attrs[k]??null,
  getElementsByTagNameNS:(_,name)=>children.flatMap(c=>[...(c.localName===name?[c]:[]),...c.getElementsByTagNameNS('*',name)])
});
test('GPX summaries use timestamps, estimated elapsed time and no GPS persistence',()=>{
  const pt=(lat,time,ele)=>node('trkpt','',{lat,lon:'9'},[node('time',time),node('ele',ele)]);
  const seg=node('trkseg','',{},[pt('45','2025-06-02T09:00:00Z','100'),pt('45.01','2025-06-02T09:06:00Z','115')]);
  const doc={documentElement:node('gpx','',{},[node('trk','',{},[node('name','Corsa GPX'),node('type','running'),seg])])};
  const [a]=parseXmlDocument(doc,'gpx');assert.ok(a.distance>1110&&a.distance<1120);assert.equal(a.moving_time,360);
  assert.equal(a.durationBasis,'elapsed');assert.equal(a.total_elevation_gain,15);assert.equal(a.average_heartrate,0);assert.equal(a.lat,undefined);
});
test('TCX summaries use lap data and reject nonrunning files',()=>{
  const lap=node('Lap','',{StartTime:'2025-06-03T09:00:00Z'},[node('DistanceMeters','6000'),node('TotalTimeSeconds','1800'),node('AverageHeartRateBpm','',{},[node('Value','145')]),node('MaximumHeartRateBpm','',{},[node('Value','165')])]);
  const activity=sport=>({documentElement:node('TrainingCenterDatabase','',{},[node('Activities','',{},[node('Activity','',{Sport:sport},[lap])])])});
  const [a]=parseXmlDocument(activity('Running'),'tcx');assert.equal(a.distance,6000);assert.equal(a.moving_time,1800);assert.equal(a.average_heartrate,145);
  assert.throws(()=>parseXmlDocument(activity('Biking'),'tcx'),/diverse dalla corsa/);
});
