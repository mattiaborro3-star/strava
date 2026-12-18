import test from 'node:test';
import assert from 'node:assert/strict';
import { collectStravaGear } from '../server/strava-gear.js';
import { mergeStravaShoes, shoeMileage, stravaShoeId, shoeTitle } from '../shared/strava-shoes.js';
import { buildRacePlan, daysUntilRace } from '../shared/race-plan.js';

const run=(id,gear_id,distance,start_date='2026-12-15T12:00:00Z')=>({id:'s'+id,stravaId:String(id),sport_type:'Run',gear_id,distance,start_date,moving_time:distance/3,shoeId:gear_id?stravaShoeId(gear_id):null});
const first=[run(1,'g11',5000),run(2,'g11',10000),run(3,'g22',7000),{id:'bike',type:'Ride',gear_id:'b001',distance:20000},run(4,null,5000)];
const detail=[{id:'g11',brand:'Asics',model:'Novablast',name:'Novablast 1',distanceKm:321.5},{id:'g22',brand:'Asics',model:'Novablast',name:'Novablast 2',distanceKm:70}];
test('equipment retrieved once by running gear ID; failure does not lose activity data',async()=>{
  const calls=[];
  const result=await collectStravaGear([...first,first[0]],'mock-token',async (url,opts)=>{
    calls.push(url.split('/').at(-1));
    assert.equal(opts.headers.Authorization,'Bearer mock-token');
    if(url.endsWith('g11'))return Response.json({id:'g11',brand_name:'Asics',model_name:'Novablast',name:'Pair 1',distance:321500});
    return new Response('',{status:404});
  });
  assert.deepEqual(calls.sort(),['g11','g22']);
  assert.deepEqual(result.gear,[{id:'g11',brand:'Asics',model:'Novablast',name:'Pair 1',distanceKm:321.5}]);
  assert.deepEqual(result.gearUnavailable,['g22']);
});
test('sync does not double count, keeps repeated model pairs separate and preserves custom life estimate',()=>{
  let shoes=mergeStravaShoes([{id:'manual',brand:'Nike',model:'Pegasus',initialKm:'50',km:50}],first,detail,'2026-12-17T12:00:00Z');
  assert.equal(shoes.length,3);
  assert.equal(shoeMileage(shoes[1],first).totalKm,321.5);
  shoes[1].lifespanKm=850;
  shoes=mergeStravaShoes(shoes,[...first,first[0]],detail,'2026-12-18T12:00:00Z');
  assert.equal(shoes.length,3);
  assert.equal(shoes[1].lifespanKm,850);
  assert.equal(shoeMileage(shoes[1],first).totalKm,321.5);
  assert.equal(shoeTitle(shoes[1]),'Asics Novablast');
  const next=mergeStravaShoes(shoes,first,[{...detail[0],distanceKm:330}], '2026-12-19T12:00:00Z');
  assert.equal(shoeMileage(next[1],first).totalKm,330);
  assert.equal(next[2].stravaStale,true);
  assert.equal(shoeMileage(next[2],first).totalKm,70);
});
test('partial gear info uses only distinct imported runs and separately counts manual local runs',()=>{
  const shoes=mergeStravaShoes([],first,[]);
  const a=shoes[0];
  const local={id:'manual_run',distance:3000,shoeId:a.id};
  assert.deepEqual(shoeMileage(a,[...first,first[0],local]),{totalKm:18,stravaKm:15,localKm:3,partial:true});
  assert.equal(shoeMileage({id:'manual',initialKm:'30'},[{id:'1',distance:5000,shoeId:'manual'}]).totalKm,35);
});
const race={id:'race_1',name:'10K domenica',date:'2026-12-20',distance:'10K',target:'45 min'};
const goal={daysPerWeek:4};
test('nearby Sunday race plan starts today, ends exactly on race day and tapers',()=>{
  const activities=[run(1,'g11',7000),run(2,'g11',6000,'2026-12-12T12:00:00Z'),run(3,'g11',8000,'2026-12-10T12:00:00Z'),run(4,'g11',8000,'2026-12-05T12:00:00Z')];
  const independent=activities.map((a,i)=>({id:'manual_'+i,start_date:a.start_date,distance:a.distance,moving_time:a.moving_time}));
  const plan=buildRacePlan(race,independent,goal,'2026-12-17');
  const blocked=buildRacePlan(race,activities,goal,'2026-12-17');
  assert.match(blocked.coachAnalysis,/Non ci sono corse recenti/);
  const workouts=plan.weeks.flatMap(w=>w.workouts);
  assert.equal(workouts.length,4);
  assert.equal(workouts[0].date,'2026-12-17');
  assert.equal(workouts.at(-1).date,'2026-12-20');
  assert.equal(workouts.at(-1).type,'Gara');
  assert.equal(workouts.at(-2).type,'Riposo');
  assert.ok(workouts.slice(0,-1).every(w=>['Lento','Riposo'].includes(w.type)));
  assert.match(plan.coachAnalysis,/pochi giorni/);
  assert.equal(plan.source,'automatic');
  assert.equal(plan.goal.raceId,race.id);
});
test('today is a single race day, missing history remains conservative and past dates reject',()=>{
  const p=buildRacePlan({...race,date:'2026-12-17'},[],goal,'2026-12-17');
  assert.equal(p.weeks[0].workouts.length,1);
  assert.equal(p.weeks[0].workouts[0].type,'Gara');
  assert.match(p.coachAnalysis,/Non ci sono corse recenti/);
  assert.throws(()=>buildRacePlan(race,[],goal,'2026-12-21'),/già passata/);
  assert.throws(()=>daysUntilRace('2026-02-30','2026-02-01'),/non valida/);
});
test('day boundaries stay exact across DST and incomplete final week',()=>{
  const p=buildRacePlan({...race,date:'2027-03-30'},[],goal,'2027-03-24');
  assert.equal(p.weeks.flatMap(w=>w.workouts).length,7);
  assert.equal(p.weeks[0].workouts.at(-1).type,'Gara');
  const q=buildRacePlan({...race,date:'2027-04-02'},[],goal,'2027-03-24');
  assert.deepEqual(q.weeks.map(w=>w.workouts.length),[7,3]);
  assert.equal(q.weeks[1].workouts.at(-1).date,'2027-04-02');
});
