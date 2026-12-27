import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRacePlan,buildFreePlan,dateAfter} from '../shared/race-plan.js';
import {buildSeasonPlan} from '../shared/season-plan.js';
import {recordAndAdaptCoachFeedback,adaptRecordedPlan,reviewCoachPlan} from '../shared/coach-feedback.js';
import {moveCalendarWorkout,workoutOn,calendarWeekSummary,moveWorkoutIssue} from '../shared/coach-calendar.js';
import {cleanAccountState} from '../shared/account-state.js';
const start='2026-12-21';
const race={id:'race_a',name:'Mezza test',distance:'Mezza maratona',date:dateAfter(83,start),target:'1h50',priority:'A'};
const goal={targetDistance:'10K',daysPerWeek:3,preferredDays:[1,3,6],preferredLongDay:6,raceDate:dateAfter(55,start),coachProfile:{weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,recoveryPattern:'normal'}};
const build=()=>buildRacePlan(race,[],goal,start);
const flatten=p=>p.weeks.flatMap(w=>w.workouts);
const km=p=>p.weeks.reduce((n,w)=>n+w.totalKm,0);
const run=(p,id,f,today=start)=>recordAndAdaptCoachFeedback(p,id,{status:'completed',recovery:'good',rpe:4,actualKm:7,...f},today);
test('different actual training automatically adapts future prescribed sessions, keeping the race, history, dates and original goals',()=>{
 const p=build(),w=workoutOn(p,start);
 const result=run(p,w.id,{status:'changed',actualType:'Intervalli',actualKm:12,rpe:7});
 assert.ok(result.affected>0);assert.equal(result.plan.raceDate,race.date);
 const after=workoutOn(result.plan,start);
 assert.equal(after.type,w.type);assert.equal(after.distanceKm,w.distanceKm);
 assert.equal(after.feedback.actualType,'Intervalli');assert.equal(after.feedback.actualKm,12);assert.ok(after.completed);
 for(const old of flatten(p)){
  const next=workoutOn(result.plan,old.date);
  assert.equal(next.id,old.id);assert.equal(next.date,old.date);
  if(old.date>dateAfter(7,start)||old.type==='Gara')assert.deepEqual(next,old);
  if(old.date>start)assert.ok(next.distanceKm<=old.distanceKm);
 }
 assert.ok(km(result.plan)<km(p));
 assert.equal(result.plan.flexAdjustment.affected,result.affected);
 const saved=cleanAccountState({races:[{...race,plan:result.plan}]}).races[0].plan;
 assert.equal(saved.flexAdjustment.affected,result.affected);
 assert.equal(workoutOn(saved,start).feedback.actualType,'Intervalli');
 assert.ok(flatten(saved).some(x=>x.adjustedFromKm>0));
 const same=run(saved,w.id,{status:'changed',actualType:'Intervalli',actualKm:12,rpe:7},dateAfter(1,start));
 assert.equal(same.affected,0);assert.deepEqual(same.plan,saved);
});
test('positive ordinary feedback preserves the scheduled plan; a shorter, missed or modified session never schedules catch-up volume',()=>{
 const p=build(),w=workoutOn(p,start);
 const ordinary=run(p,w.id,{});assert.equal(ordinary.affected,0);
 for(const f of [{status:'skipped'},{status:'partial',actualKm:3},{status:'changed',actualType:'Lento',actualKm:4}]){
  const r=run(p,w.id,f);assert.ok(r.affected>0);assert.ok(km(r.plan)<=km(p));
  assert.deepEqual(workoutOn(r.plan,race.date),workoutOn(p,race.date));
 }
});
test('a workout on a rest day is recorded without replacing the planned rest; overload affects the next session and weekly actuals',()=>{
 const p=build(),d=dateAfter(1,start),w=workoutOn(p,d);assert.equal(w.type,'Riposo');
 const result=run(p,w.id,{status:'changed',actualType:'Lungo',actualKm:14,rpe:5},d);
 assert.ok(result.affected>0);
 const logged=workoutOn(result.plan,d);assert.equal(logged.type,'Riposo');assert.equal(logged.feedback.actualType,'Lungo');
 assert.equal(calendarWeekSummary(result.plan,d,d).reportedActualKm,14);
 assert.equal(calendarWeekSummary(result.plan,d,d).reportedPlannedKm,0);
 assert.equal(calendarWeekSummary(result.plan,d,d).sessions,calendarWeekSummary(p,d,d).sessions);
 assert.throws(()=>run(p,w.id,{status:'changed',actualType:'not-valid'},d),/Completa/);
 assert.throws(()=>run(p,w.id,{status:'completed'},d),/Completa/);
 const severe=run(p,w.id,{status:'changed',actualType:'Lento',actualKm:5,recovery:'stop'},d);
 assert.equal(reviewCoachPlan(severe.plan,dateAfter(20,start)).mode,'pause');
 const clean=cleanAccountState({races:[{...race,plan:severe.plan}]}).races[0].plan;
 assert.equal(reviewCoachPlan(clean,dateAfter(20,start)).mode,'pause');
});
test('moving an already recorded date preserves actuals; no duplicate, race or other plan is altered',()=>{
 const p=build(),w=workoutOn(p,start),d=dateAfter(1,start),today=dateAfter(4,start);
 const first=run(p,w.id,{status:'changed',actualType:'Lungo',actualKm:13},today).plan;
 const moved=moveCalendarWorkout(first,start,d,today);
 assert.equal(workoutOn(moved,d).feedback.actualKm,13);
 assert.equal(workoutOn(moved,start).feedback,undefined);
 assert.equal(flatten(moved).filter(x=>x.feedback).length,1);
 const free=buildFreePlan(goal,[],start);
 const stored=cleanAccountState({trainingPlan:free,races:[{...race,plan:moved}]});
 assert.deepEqual(stored.trainingPlan,cleanAccountState({trainingPlan:free}).trainingPlan);
 assert.equal(workoutOn(stored.races[0].plan,d).feedback.actualKm,13);
 assert.equal(workoutOn(stored.races[0].plan,race.date).type,'Gara');
});
test('fatigue changes the next seven days once; new normal feedback does not keep reducing the plan',()=>{
 const p=build(),w=workoutOn(p,start);
 const result=run(p,w.id,{recovery:'poor',rpe:9});
 assert.equal(result.plan.adaptation.mode,'reduce');assert.ok(result.affected>0);
 const again=run(result.plan,w.id,{recovery:'poor',rpe:9});
 assert.deepEqual(again.plan,result.plan);assert.equal(again.affected,0);
 const later=flatten(result.plan).find(x=>x.date>start&&x.type==='Lento');
 assert.ok(later);
 const positive=run(result.plan,later.id,{actualKm:later.distanceKm,rpe:3},later.date);
 assert.equal(positive.affected,0);
 for(const old of flatten(result.plan).filter(x=>x.date>later.date))assert.deepEqual(workoutOn(positive.plan,old.date),old);
});
test('recorded historical feedback outside the recent window cannot reset current load; globally paused plans remain paused',()=>{
 const p=build(),w=workoutOn(p,start);
 const old=run(p,w.id,{status:'changed',actualType:'Lungo',actualKm:15},dateAfter(15,start));
 assert.equal(old.affected,0);
 const blocked=recordAndAdaptCoachFeedback(p,w.id,{status:'changed',actualType:'Lungo',actualKm:15,recovery:'good',rpe:5},start,{otherPaused:true});
 assert.equal(blocked.affected,0);
 assert.equal(km(blocked.plan),km(p));
});
test('seasonal race dates and protected race slots remain intact after flexible feedback and account cleaning',()=>{
 const b={id:'race_b',name:'10K',distance:'10K',date:dateAfter(34,start),target:'50 min',priority:'B'};
 const plan=buildSeasonPlan([b,race],goal,start);
 const w=flatten(plan).find(x=>x.type!=='Riposo'&&x.type!=='Gara');assert.ok(w);
 const r=run(plan,w.id,{status:'changed',actualType:'Lungo',actualKm:15,rpe:5},w.date);
 const saved=cleanAccountState({seasonPlan:r.plan}).seasonPlan;
 assert.ok(saved);assert.deepEqual(saved.seasonRaces.map(x=>x.date),[b.date,race.date]);
 assert.equal(workoutOn(saved,b.date).type,'Gara');assert.equal(workoutOn(saved,race.date).type,'Gara');
 assert.ok(moveWorkoutIssue(saved,w.date,b.date,w.date));
});
