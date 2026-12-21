import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanAccountState} from '../shared/account-state.js';
import {addPerformanceRecord,bestDeclaredRecords,cleanPerformanceRecords,parsePerformanceTime,formatPerformanceTime,profileFromPerformance,recordFromProfile} from '../shared/coach-records.js';
const today='2026-12-21';
test('exact time parsing for 5k, half and marathon; reject malformed inputs',()=>{
 assert.equal(parsePerformanceTime('49:27'),2967);
 assert.equal(parsePerformanceTime('1:50:00'),6600);
 assert.equal(parsePerformanceTime('02:59:30'),10770);
 assert.equal(parsePerformanceTime('1:60:00'),null);
 assert.equal(formatPerformanceTime(6600),'1:50:00');
 assert.equal(formatPerformanceTime(2967),'49:27');
});
test('records are private declared performances, validated, deduplicated and best per distance',()=>{
 let records=addPerformanceRecord([],{distance:10,timeSeconds:3000,date:'2026-11-11',kind:'race'},today);
 records=addPerformanceRecord(records,{distance:10,timeSeconds:2967,date:'2026-12-10',kind:'test'},today);
 records=addPerformanceRecord(records,{distance:21.1,timeSeconds:6600,date:'2026-10-10',kind:'race'},today);
 assert.equal(bestDeclaredRecords(records,today).find(r=>r.distance===10).record.timeSeconds,2967);
 assert.equal(bestDeclaredRecords(records,today).find(r=>r.distance===21.1).record.timeSeconds,6600);
 assert.equal(bestDeclaredRecords(records,today).find(r=>r.distance===5).record,null);
 assert.throws(()=>addPerformanceRecord(records,records[0],today),/già/);
 assert.throws(()=>addPerformanceRecord(records,{...records[0],kind:'reference'},today),/già/);
 assert.throws(()=>addPerformanceRecord(records,{distance:5,timeSeconds:100,date:today,kind:'race'},today),/Verifica/);
 assert.throws(()=>addPerformanceRecord(records,{distance:10,timeSeconds:2967,date:'2026-12-22',kind:'race'},today),/Verifica/);
 const saved=cleanAccountState({performanceRecords:[...records.map(r=>({...r,token:'secret'})),{...records[0],source:'strava'}]});
 assert.equal(saved.performanceRecords.length,3);assert.ok(saved.performanceRecords.every(r=>!('token' in r)&&r.source==='declared'));
 assert.deepEqual(cleanPerformanceRecords(saved.performanceRecords),saved.performanceRecords);
});
test('only explicit fresh 5k/10k results update the coach reference; existing profile fields are kept',()=>{
 const record=addPerformanceRecord([],{distance:10,timeSeconds:2967,date:'2026-12-11',kind:'race'},today)[0];
 const next=profileFromPerformance({weeklyKm:24,usualRuns:3},record,today);
 assert.equal(next.weeklyKm,24);
 assert.equal(next.recent10kMinutes,49.45);assert.equal(next.referenceEffort,'race');assert.equal(next.referenceDate,'2026-12-11');
 assert.equal(recordFromProfile(next,today).timeSeconds,2967);
 assert.equal(recordFromProfile(next,today).kind,'reference');
 assert.throws(()=>profileFromPerformance(next,{...record,date:'2026-08-11'},today),/ultimi 56 giorni/);
 assert.throws(()=>profileFromPerformance(next,{...record,distance:21.1,timeSeconds:6600},today),/5 o 10 km/);
 assert.equal(recordFromProfile({...next,referenceEffort:'controlled'},today),null);
});
