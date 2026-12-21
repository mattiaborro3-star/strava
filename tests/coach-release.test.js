import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRacePlan,dateAfter} from '../shared/race-plan.js';
import {cleanAccountState} from '../shared/account-state.js';
import {summarizeCoachPlan,getRaceGuide} from '../shared/coach-overview.js';
import {weekday,circularGap} from '../shared/coach-schedule.js';
const today='2026-12-21';
const race={id:'race_release',date:dateAfter(83,today),name:'Example half',distance:'21K (Mezza)',target:'1h50'};
const profile={weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,easyPace:'6:00',recent10kMinutes:50,referenceEffort:'race',referenceDate:today,recoveryPattern:'normal'};
const goal={daysPerWeek:3,coachProfile:profile,preferredDays:[2,4,0],preferredLongDay:0};
const runs=w=>w.workouts.filter(x=>x.type!=='Riposo'&&x.type!=='Gara'&&x.distanceKm>0);
const build=(g=goal,r=race)=>buildRacePlan(r,[],g,today);

test('custom weekdays persist and long stays on selected day; no adjacent quality',()=>{
 const plan=build();
 for(const week of plan.weeks.slice(0,10)){
  assert.equal(runs(week).length,3);
  assert.deepEqual(runs(week).map(x=>weekday(x.date)).sort(),[0,2,4]);
  const long=runs(week).find(w=>w.type==='Lungo');
  assert.equal(weekday(long.date),0);
  for(const w of runs(week).filter(x=>!['Lento','Lungo'].includes(x.type))) assert.ok(circularGap(weekday(long.date),weekday(w.date))>1);
 }
 const clean=cleanAccountState({goalConfig:goal,trainingPlan:plan});
 assert.deepEqual(clean.goalConfig.preferredDays,[0,2,4]);
 assert.equal(clean.trainingPlan.goal.preferredLongDay,0);
 assert.equal(plan.weeks.at(-1).workouts.at(-1).type,'Gara');
 assert.ok(runs(plan.weeks.at(-1)).length<=2);
});
test('incomplete preferences are explicit; consecutive availability never forces quality adjacent to long',()=>{
 assert.throws(()=>build({...goal,preferredDays:[2]}),/Seleziona esattamente/);
 const p=build({...goal,preferredDays:[1,2,3],preferredLongDay:2});
 for(const w of p.weeks.slice(0,10)){
   assert.equal(runs(w).length,3);
   assert.ok(runs(w).every(x=>['Lento','Lungo'].includes(x.type)));
 }
});
test('race date outranks preferences and the race counts toward final week frequency',()=>{
 const p=build({...goal,daysPerWeek:1,preferredDays:[1],preferredLongDay:1});
 assert.equal(p.weeks.at(-1).workouts.at(-1).date,race.date);
 assert.equal(p.weeks.at(-1).workouts.at(-1).type,'Gara');
 assert.equal(runs(p.weeks.at(-1)).length,0);
 assert.ok(p.weeks.slice(0,10).every(w=>runs(w).every(x=>weekday(x.date)===1)));
});
test('overview excludes race mileage, includes rest and true workout count, theoretical splits labelled',()=>{
 const p=build();
 const s=summarizeCoachPlan(p);
 assert.equal(s.weeks.length,12);
 assert.equal(s.weeks[0].km,24);
 assert.equal(s.weeks[0].runs,3);
 assert.equal(s.totalKm,Math.round((p.weeks.reduce((n,w)=>n+w.totalKm,0)-21.1)*10)/10);
 const guide=getRaceGuide(p);
 assert.equal(guide.splits.at(-1).time,'01:50:00');
 assert.equal(guide.splits.at(-1).km,21.1);
 assert.match(getRaceGuide(build(goal,{...race,target:'1h15'})).note,/non rincorrere/);
 assert.equal(getRaceGuide(build(goal,{...race,target:''})).splits.length,0);
 assert.equal(getRaceGuide({...p,raceId:null}),null);
});
