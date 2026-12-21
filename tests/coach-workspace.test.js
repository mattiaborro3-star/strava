import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFreePlan,buildRacePlan,dateAfter} from '../shared/race-plan.js';
import {cleanAccountState} from '../shared/account-state.js';
import {recordCoachFeedback,reviewCoachPlan} from '../shared/coach-feedback.js';
import {separateCoachPlans,raceCoachGoal,setRaceCoachGoal,setRaceCoachPlan,coachPlanProgress,overlappingCoachPlans} from '../shared/coach-workspace.js';
const today='2026-12-21';
const profile={weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,easyPace:'6:00',recoveryPattern:'normal'};
const freeGoal={daysPerWeek:3,coachProfile:profile,targetDistance:'10K',targetTimeOrPace:'50 min',raceDate:dateAfter(55,today),maxHr:190,focus:'Resistenza aerobica e lunghi'};
const races=[{id:'race_half',name:'Mezza',date:dateAfter(83,today),distance:'Mezza maratona',target:'1h50'},{id:'race_ten',name:'10 km',date:dateAfter(40,today),distance:'10K',target:'48 min'}];
const build=()=>({goalConfig:freeGoal,trainingPlan:buildFreePlan(freeGoal,[],today),races:races.map(r=>({...r,plan:buildRacePlan(r,[],freeGoal,today)}))});
const roundtrip=s=>separateCoachPlans(cleanAccountState(s),dateAfter(28,today));
test('free and two race plans survive account roundtrip with exact dates and identities',()=>{
 const state=roundtrip(build());
 assert.equal(state.trainingPlan.raceId,null);
 assert.equal(state.goalConfig.raceId,null);
 assert.equal(state.goalConfig.raceDate,freeGoal.raceDate);
 assert.equal(state.trainingPlan.raceDate,freeGoal.raceDate);
 assert.equal(state.trainingPlan.weeks.at(-1).workouts.at(-1).type,'Riposo');
 for(const race of races){
  const saved=state.races.find(r=>r.id===race.id);
  assert.equal(saved.plan.raceId,race.id);assert.equal(saved.plan.raceDate,race.date);
  assert.equal(saved.plan.weeks.at(-1).workouts.at(-1).type,'Gara');
 }
 assert.deepEqual(roundtrip(state),state);
});
test('legacy last-open race is restored independently, preserving feedback and per-race draft',()=>{
 const before=build(),r=before.races[0],w=r.plan.weeks[0].workouts.find(w=>w.distanceKm>0);
 const updated=recordCoachFeedback(r.plan,w.id,{status:'completed',rpe:4,recovery:'good',actualKm:w.distanceKm},w.date);
 const state=roundtrip({...before,trainingPlan:updated,goalConfig:{...r.plan.goal,daysPerWeek:4}});
 const saved=state.races.find(x=>x.id===r.id);
 assert.equal(state.trainingPlan,null);
 assert.equal(state.goalConfig.raceId,null);
 assert.equal(state.goalConfig.raceDate,dateAfter(28,today));
 assert.equal(saved.coachGoal.daysPerWeek,4);
 assert.equal(saved.plan.weeks[0].workouts.find(x=>x.id===w.id).feedback.recovery,'good');
 assert.equal(state.races.length,2);
 assert.equal(state.goalConfig.coachProfile.weeklyKm,24);
});
test('independent race settings, shared declared profile and immutable saved plan snapshot',()=>{
 const state=roundtrip(build());
 const original=state.races.find(r=>r.id==='race_half');
 const changed=setRaceCoachGoal(state.races,original.id,g=>({...g,daysPerWeek:2,preferredDays:[3,0],preferredLongDay:0}),state.goalConfig);
 const next=roundtrip({...state,races:changed});
 const half=next.races.find(r=>r.id===original.id),ten=next.races.find(r=>r.id==='race_ten');
 assert.equal(raceCoachGoal(half,next.goalConfig).daysPerWeek,2);
 assert.deepEqual(raceCoachGoal(half,next.goalConfig).preferredDays,[0,3]);
 assert.equal(raceCoachGoal(ten,next.goalConfig).daysPerWeek,3);
 assert.equal(next.goalConfig.daysPerWeek,3);
 assert.equal(half.plan.goal.daysPerWeek,3);
 const newProfile={...next.goalConfig,coachProfile:{...next.goalConfig.coachProfile,weeklyKm:30}};
 assert.equal(raceCoachGoal(half,newProfile).coachProfile.weeklyKm,30);
 assert.equal(raceCoachGoal(ten,newProfile).coachProfile.weeklyKm,30);
 assert.equal(half.plan.goal.coachProfile.weeklyKm,24);
});
test('feedback and replacement are scoped to one race, leaving other plans intact',()=>{
 const state=roundtrip(build()),half=state.races.find(r=>r.id==='race_half'),ten=state.races.find(r=>r.id==='race_ten');
 const w=half.plan.weeks[0].workouts.find(w=>w.distanceKm>0);
 const updated=recordCoachFeedback(half.plan,w.id,{status:'partial',rpe:9,recovery:'stop',actualKm:2},w.date);
 const next=roundtrip({...state,races:setRaceCoachPlan(state.races,half.id,updated)});
 assert.deepEqual(next.trainingPlan,state.trainingPlan);
 assert.deepEqual(next.races.find(r=>r.id===ten.id).plan,ten.plan);
 assert.equal(reviewCoachPlan(next.races.find(r=>r.id===half.id).plan,w.date).mode,'pause');
 assert.throws(()=>setRaceCoachPlan(state.races,half.id,ten.plan),/non appartiene/);
 assert.throws(()=>setRaceCoachPlan(state.races,half.id,state.trainingPlan),/non appartiene/);
 const progress=coachPlanProgress(updated);
 assert.equal(progress.completed,0);assert.ok(progress.total>0);
 const regenerated=buildRacePlan(half,[],{...raceCoachGoal(half,state.goalConfig),targetTimeOrPace:'2h'},today);
 const after=setRaceCoachPlan(state.races,half.id,regenerated);
 assert.deepEqual(after.find(r=>r.id===ten.id),ten);
});
test('overlapping plans are recognized; past or disjoint plans are not',()=>{
 const s=build(),plans=[s.trainingPlan,...s.races.map(r=>r.plan)];
 assert.equal(overlappingCoachPlans(plans,today),true);
 assert.equal(overlappingCoachPlans([plans[0]],today),false);
 assert.equal(overlappingCoachPlans(plans,dateAfter(84,today)),false);
 assert.equal(overlappingCoachPlans([{startDate:today,raceDate:dateAfter(5,today)},{startDate:dateAfter(6,today),raceDate:dateAfter(8,today)}],today),false);
});
test('missing legacy race entry can be restored from its active plan',()=>{
 const s=build(),race=s.races[0];
 const migrated=roundtrip({...s,trainingPlan:race.plan,races:[]});
 assert.equal(migrated.trainingPlan,null);
 assert.equal(migrated.races[0].id,race.id);
 assert.equal(migrated.races[0].plan.raceId,race.id);
});
