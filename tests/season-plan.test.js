import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSeasonPlan,seasonSelection,seasonGoalFor,orderedUpcomingRaces} from '../shared/season-plan.js';
import {buildFreePlan,buildRacePlan,dateAfter,daysUntilRace} from '../shared/race-plan.js';
import {cleanAccountState} from '../shared/account-state.js';
import {calendarPlans,calendarDay,chooseCalendarPlan,calendarMoveTargets} from '../shared/coach-calendar.js';
import {removeCoachPlan} from '../shared/coach-workspace.js';
import {recordCoachFeedback,reviewCoachPlan} from '../shared/coach-feedback.js';
const today='2026-12-21';
const goal={targetDistance:'10K',targetTimeOrPace:'50 min',daysPerWeek:3,preferredDays:[1,3,6],preferredLongDay:6,raceDate:dateAfter(55,today),coachProfile:{weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,recoveryPattern:'normal'}};
const races=[{id:'race_a',name:'10K iniziale',date:dateAfter(40,today),distance:'10K',priority:'C',target:'50 min'},{id:'race_b',name:'Mezza',date:dateAfter(83,today),distance:'Mezza',priority:'A',target:'1h50'},{id:'race_c',name:'10K finale',date:dateAfter(111,today),distance:'10K',priority:'B',target:'48 min'}];
const all=p=>p.weeks.flatMap(w=>w.workouts);
const fixture=()=>buildSeasonPlan(races,goal,today);
test('enrolled races exist and appear chronologically without generated plans; selection is explicit',()=>{
 const s=cleanAccountState({races:[...races].reverse()});assert.ok(s.races.every(r=>!r.plan));
 assert.equal(calendarPlans(null,s.races).length,0);
 assert.deepEqual(orderedUpcomingRaces(s.races,today).map(r=>r.id),races.map(r=>r.id));
 assert.equal(calendarDay([],s.races,null,races[1].date).events[0].id,'race_b');
 assert.deepEqual(seasonSelection(races,['race_c','race_a'],today).map(r=>r.id),['race_a','race_c']);
});
test('single continuous season covers dates exactly, places each enrolled race once, counts race mileage and protects taper/recovery',()=>{
 const p=fixture(),w=all(p);
 assert.equal(p.startDate,today);assert.equal(p.raceDate,races.at(-1).date);assert.equal(w.length,112);
 assert.equal(new Set(w.map(x=>x.date)).size,w.length);assert.equal(w.every((x,i)=>x.date===dateAfter(i,today)),true);
 assert.deepEqual(w.filter(x=>x.type==='Gara').map(x=>[x.seasonRaceId,x.date]),races.map(r=>[r.id,r.date]));
 assert.ok(p.coachAnalysis.includes('2 blocchi'));
 for(const r of races){const previous=w.find(x=>x.date===dateAfter(-1,r.date));assert.equal(previous.type,'Riposo');assert.equal(previous.seasonLocked,true);const next=w.find(x=>x.date===dateAfter(1,r.date));if(next){assert.equal(next.type,'Riposo');assert.equal(next.seasonLocked,true);}}
 for(const week of p.weeks){assert.ok(week.workouts.filter(x=>x.type!=='Riposo').length<=3);assert.equal(week.totalKm,Math.round(week.workouts.reduce((n,x)=>n+x.distanceKm,0)*10)/10);if(week.workouts.some(x=>x.type==='Gara'))assert.ok(week.workouts.every(x=>['Riposo','Lento','Gara'].includes(x.type)));}
 assert.ok(w.some(x=>x.type==='Lungo'));assert.ok(w.some(x=>!['Lento','Lungo','Gara','Riposo'].includes(x.type)));
});
test('invalid incompatible or overlapping races reject without removing them',()=>{
 assert.throws(()=>buildSeasonPlan([races[0]],goal,today),/almeno due/);
 assert.throws(()=>buildSeasonPlan([races[0],{...races[1],date:races[0].date}],goal,today),/ravvicinate/);
 assert.throws(()=>buildSeasonPlan([races[0],{...races[1],distance:'42K (Maratona)'}],goal,today),/5 km, 10 km e mezza/);
 assert.throws(()=>buildSeasonPlan(races,{...goal,coachProfile:null},today));
 assert.throws(()=>buildSeasonPlan([races[0],{...races[1],date:dateAfter(-1,today)}],goal,today));
});
test('season roundtrip, calendars, priority snapshots, normal deletion and existing plans remain independent',()=>{
 const p=fixture(),free=buildFreePlan(goal,[],today),racePlan=buildRacePlan(races[0],[],goal,today);
 const s=cleanAccountState({races:[{...races[0],plan:racePlan},...races.slice(1)],trainingPlan:free,seasonPlan:p,goalConfig:goal,calendarPlanKey:'season'});
 assert.ok(s.seasonPlan);assert.deepEqual(cleanAccountState(s),s);assert.equal(s.seasonPlan.seasonRaces[0].priority,'C');
 const entries=calendarPlans(s.trainingPlan,s.races,s.seasonPlan);assert.equal(chooseCalendarPlan(entries,s.calendarPlanKey,today).key,'season');
 const event=calendarDay(entries,s.races,'season',races[0].date);assert.equal(event.main.type,'Gara');assert.equal(event.events.length,0);
 const protectedDay=all(s.seasonPlan).find(x=>x.type==='Lento'&&x.seasonLocked);assert.ok(protectedDay);assert.equal(calendarMoveTargets(s.seasonPlan,protectedDay.date,today).length,0);
 const next=removeCoachPlan(s,'season',today);assert.equal(next.seasonPlan,null);assert.equal(next.calendarPlanKey,null);assert.deepEqual(next.races,s.races);assert.deepEqual(next.trainingPlan,s.trainingPlan);
});
test('season stop feedback survives cloud cleaning and prevents deleting the plan as a shortcut',()=>{
 const p=fixture(),w=all(p).find(x=>x.type==='Lento');
 const paused=recordCoachFeedback(p,w.id,{status:'partial',recovery:'stop',rpe:9,actualKm:1},w.date);
 const s=cleanAccountState({races,seasonPlan:paused,goalConfig:goal});assert.equal(reviewCoachPlan(s.seasonPlan,w.date).mode,'pause');
 assert.throws(()=>removeCoachPlan(s,'season',w.date),/interruzione/);
});
