import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFreePlan,buildRacePlan,dateAfter} from '../shared/race-plan.js';
import {cleanAccountState} from '../shared/account-state.js';
import {recordCoachFeedback,proposeCoachAdaptation} from '../shared/coach-feedback.js';
import {calendarPlans,chooseCalendarPlan,suggestedCalendarPlan,calendarDay,calendarWeekSummary,calendarMoveTargets,moveCalendarWorkout,moveWorkoutIssue,workoutOn,toggleCalendarCompleted,weekDates,monthDates,shiftCalendarMonth} from '../shared/coach-calendar.js';

const today='2026-12-21';
const goal={targetDistance:'10K',targetTimeOrPace:'50 min',daysPerWeek:3,preferredDays:[1,3,6],preferredLongDay:6,raceDate:dateAfter(55,today),coachProfile:{weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,recoveryPattern:'normal'}};
const raw=[{id:'race_a',name:'Mezza',date:dateAfter(83,today),distance:'Mezza maratona',target:'1h50',priority:'A'},{id:'race_b',name:'10K',date:dateAfter(38,today),distance:'10K',target:'48 min',priority:'B'}];
const fixture=()=>({free:buildFreePlan(goal,[],today),races:raw.map(r=>({...r,plan:buildRacePlan(r,[],goal,today)}))});
test('calendar navigates Monday-based weeks and months over year, leap and DST boundaries',()=>{
 assert.deepEqual(weekDates('2026-12-31'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']);
 assert.equal(monthDates('2028-02-29').includes('2028-02-29'),true);
 assert.equal(monthDates('2026-03-29').length%7,0);
 assert.equal(shiftCalendarMonth('2026-12-31',1),'2027-01-01');
 assert.equal(shiftCalendarMonth('2027-01-31',-1),'2026-12-01');
});
test('explicit primary plan selection, optional A suggestion and account preference persist',()=>{
 const f=fixture(),entries=calendarPlans(f.free,f.races);
 assert.equal(chooseCalendarPlan(entries,null,today),null);
 assert.equal(suggestedCalendarPlan(entries,today).key,'race_a');
 assert.equal(chooseCalendarPlan(entries,'race_b',today).key,'race_b');
 assert.equal(chooseCalendarPlan(calendarPlans(f.free,[]),null,today).key,'free');
 assert.equal(chooseCalendarPlan(entries,null,dateAfter(84,today)),null);
 const saved=cleanAccountState({trainingPlan:f.free,races:f.races,calendarPlanKey:'race_b'});
 assert.equal(saved.calendarPlanKey,'race_b');assert.equal(saved.races[0].priority,'A');
 const invalid=cleanAccountState({races:[{...f.races[0],priority:'X'}],calendarPlanKey:'https://test.invalid'});
 assert.equal(invalid.calendarPlanKey,null);assert.equal(invalid.races[0].priority,'');
});
test('calendar separates primary workout, other workouts and race events without adding loads',()=>{
 const f=fixture(),entries=calendarPlans(f.free,f.races);
 const d=calendarDay(entries,f.races,'free',today);
 assert.equal(d.main.title,workoutOn(f.free,today).title);
 assert.equal(d.alternatives.length,2);
 const r=calendarDay(entries,f.races,'race_a',raw[0].date);
 assert.equal(r.main.type,'Gara');assert.equal(r.events.length,0);
 const secondary=calendarDay(entries,f.races,'race_a',raw[1].date);
 assert.equal(secondary.events[0].id,'race_b');
 const noSelection=calendarDay(entries,f.races,null,today);
 assert.equal(noSelection.main,null);assert.equal(noSelection.alternatives.length,3);
});
test('weekly actual/planned comparison uses only reported matched workouts, not missing actuals',()=>{
 const {free}=fixture(),w=workoutOn(free,today);
 assert.ok(w.distanceKm>0);
 const completed=recordCoachFeedback(free,w.id,{status:'completed',recovery:'good',rpe:4,actualKm:6},today);
 const s=calendarWeekSummary(completed,today,today);
 assert.equal(s.sessions,3);assert.equal(s.completed,1);assert.equal(s.reported,1);
 assert.equal(s.reportedActualKm,6);assert.equal(s.reportedPlannedKm,w.distanceKm);
 assert.equal(calendarWeekSummary(free,today,today).reported,0);
 const missing=recordCoachFeedback(free,w.id,{status:'completed',recovery:'good',rpe:4,actualKm:null},today);
 assert.equal(calendarWeekSummary(missing,today,today).reported,0);
});
test('move within same week swaps only eligible date slots; no load or date/id changes',()=>{
 const f=fixture(),plan=f.races[0].plan,origin=today;
 const target=calendarMoveTargets(plan,origin,today)[0];
 assert.ok(target);
 const updated=moveCalendarWorkout(plan,origin,target,today);
 assert.equal(workoutOn(updated,target).title,workoutOn(plan,origin).title);
 assert.equal(workoutOn(updated,origin).type,'Riposo');
 assert.equal(workoutOn(updated,target).id,workoutOn(plan,target).id);
 assert.deepEqual(updated.weeks.map(w=>w.totalKm),plan.weeks.map(w=>w.totalKm));
 assert.equal(updated.raceDate,plan.raceDate);
 assert.equal(updated.weeks.at(-1).workouts.at(-1).type,'Gara');
 const saved=cleanAccountState({races:[{...f.races[0],plan:updated},f.races[1]],trainingPlan:f.free,calendarPlanKey:'race_a'});
 assert.equal(workoutOn(saved.races[0].plan,target).type,workoutOn(plan,origin).type);
 assert.deepEqual(saved.races[1].plan,cleanAccountState({races:[f.races[1]]}).races[0].plan);
});
test('move blocks past, completed, other week, race and unsafe adjacency / recovery',()=>{
 const plan=fixture().races[0].plan,origin=today,target=calendarMoveTargets(plan,origin,today)[0];
 assert.throws(()=>moveCalendarWorkout(plan,origin,target,dateAfter(1,today)),/non ancora svolta/);
 assert.throws(()=>moveCalendarWorkout(plan,origin,dateAfter(8,today),today),/stessa settimana/);
 assert.throws(()=>moveCalendarWorkout(plan,origin,target,today,true),/recupero/);
 const day=workoutOn(plan,origin);
 const completed=recordCoachFeedback(plan,day.id,{status:'completed',recovery:'good',rpe:3,actualKm:day.distanceKm},today);
 assert.throws(()=>moveCalendarWorkout(completed,origin,target,today),/non svolta/);
 const fatigued=recordCoachFeedback(plan,day.id,{status:'partial',recovery:'poor',rpe:9,actualKm:1},today);
 assert.equal(calendarMoveTargets(fatigued,dateAfter(2,today),today).length,0);
 const adapted=proposeCoachAdaptation(fatigued,today).plan;
 assert.equal(calendarMoveTargets(adapted,dateAfter(2,today),dateAfter(10,today)).length,0);
 assert.ok(moveWorkoutIssue(plan,dateAfter(2,today),dateAfter(4,today),today)); // quality adjacent to long
 assert.equal(calendarMoveTargets(plan,plan.raceDate,today).length,0);
});
test('calendar cannot mark future or feedback-based workouts completed directly',()=>{
 const plan=fixture().races[0].plan;
 assert.throws(()=>toggleCalendarCompleted(plan,today,today),/feedback/);
 assert.throws(()=>toggleCalendarCompleted(plan,plan.raceDate,today),/futura/);
 const updated=toggleCalendarCompleted(plan,plan.raceDate,plan.raceDate);
 assert.equal(workoutOn(updated,plan.raceDate).completed,true);
 assert.equal(workoutOn(toggleCalendarCompleted(updated,plan.raceDate,plan.raceDate),plan.raceDate).completed,false);
});
