import test from 'node:test';
import assert from 'node:assert/strict';
import {coachPaces,parseGoalPace,paceSeconds} from '../shared/coach-paces.js';
import {cleanCoachProfile} from '../shared/coach-profile.js';
import {buildRacePlan,dateAfter} from '../shared/race-plan.js';
import {recordCoachFeedback,reviewCoachPlan,proposeCoachAdaptation,cleanWorkoutFeedback} from '../shared/coach-feedback.js';
import {cleanAccountState} from '../shared/account-state.js';

const start='2026-12-19';
const profile={weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,easyPace:'6:00',recent10kMinutes:50,referenceDistance:10,referenceEffort:'race',referenceDate:'2026-12-10'};
const race={id:'race_synthetic',name:'Mezza test',distance:'21K (Mezza)',date:dateAfter(83,start),target:'1h50'};
const build=(p=profile,target=race.target)=>buildRacePlan({...race,target},[],{daysPerWeek:3,coachProfile:p},start);
const flatten=p=>p.weeks.flatMap(w=>w.workouts), training=p=>flatten(p).filter(w=>w.distanceKm>0&&w.type!=='Gara');
const report=(p,w,date,values={})=>recordCoachFeedback(p,w.id,{status:'completed',recovery:'good',rpe:4,actualKm:w.distanceKm,...values},date);
const weekTotal=w=>Math.round(w.workouts.reduce((n,x)=>n+x.distanceKm,0)*10)/10;

test('parse unambiguous pace, hour and minute formats; invalid text not guessed',()=>{
  assert.equal(parseGoalPace('5:13 min/km',21.1),313);
  assert.equal(parseGoalPace('1h50',21.1),6600/21.1);
  assert.equal(parseGoalPace('1:50',21.1),6600/21.1);
  assert.equal(parseGoalPace('49:30',10),297);
  assert.equal(parseGoalPace('50 min',10),300);
  assert.equal(parseGoalPace('sotto i 45 min',10),270);
  assert.equal(parseGoalPace('veloce',21.1),null);
  assert.equal(parseGoalPace('0:40 min/km',21.1),null);
  assert.equal(paceSeconds('6:00'),360);
});
test('a confirmed recent test permits a theoretical equivalence; controlled workouts and stale results do not',()=>{
  const ready=coachPaces(cleanCoachProfile(profile),21.1,'1h50',start);
  assert.ok(ready.verified);
  assert.ok(ready.equivalentTime>6600&&ready.equivalentTime<6900);
  assert.equal(ready.goalStatus,'plausible');
  assert.match(ready.easy,/min\/km/);
  assert.match(ready.interval,/5:00/);
  const controlled=coachPaces(cleanCoachProfile({...profile,referenceEffort:'controlled'}),21.1,'1h50',start);
  assert.equal(controlled.equivalentTime,null);
  assert.equal(controlled.specific,null);
  assert.equal(controlled.goalStatus,'unverified');
  assert.equal(coachPaces(cleanCoachProfile({...profile,referenceDate:'2026-08-01'}),21.1,'1h50',start).verified,false);
  assert.equal(coachPaces(cleanCoachProfile({...profile,referenceDate:'2027-01-01'}),21.1,'1h50',start).verified,false);
  assert.ok(coachPaces(cleanCoachProfile({...profile,referenceDistance:5,recent5kMinutes:24}),21.1,'1h50',start).verified);
  assert.equal(coachPaces(cleanCoachProfile({...profile,referenceDistance:5,recent5kMinutes:null}),21.1,'1h50',start).verified,false);
});
test('overambitious goal cannot increase quality intensity above the current equivalent; slower goal can change specific pace',()=>{
  const normal=build(), tooFast=build(profile,'1h15'), slower=build(profile,'2h00');
  const specific=p=>training(p).filter(w=>w.type==='Ritmo specifico').map(w=>w.targetPace);
  assert.deepEqual(specific(tooFast),specific(normal));
  assert.notDeepEqual(specific(slower),specific(normal));
  assert.match(tooFast.coachAnalysis,/più rapido/);
  assert.equal(normal.weeks.length,12);
  assert.ok(training(normal).filter(w=>w.type==='Intervalli').every(w=>w.targetPace.includes('5:00')));
  assert.ok(training(normal).filter(w=>w.type==='Ritmo specifico').some(w=>w.description.includes('1,5 km')));
});
test('positive feedback never increases the plan automatically; missing feedback never assumes tolerance',()=>{
  const original=build(), w=training(original), today=w[1].date;
  assert.equal(reviewCoachPlan(original,today).mode,'insufficient');
  const one=report(original,w[0],today);
  assert.equal(reviewCoachPlan(one,today).mode,'insufficient');
  const two=report(one,w[1],today);
  assert.equal(reviewCoachPlan(two,today).mode,'maintain');
  assert.equal(proposeCoachAdaptation(two,today),null);
  assert.deepEqual(training(two).map(x=>x.distanceKm),training(original).map(x=>x.distanceKm));
  assert.equal(training(original)[0].feedback,undefined);
});
test('fatigue proposal reduces only the following seven days, preserves past and race, and is idempotent',()=>{
  const original=build(), w=training(original), today=w[1].date;
  const withFeedback=report(original,w[1],today,{rpe:9,recovery:'poor'});
  const review=reviewCoachPlan(withFeedback,today);
  assert.equal(review.mode,'reduce');
  const proposal=proposeCoachAdaptation(withFeedback,today);
  assert.ok(proposal.afterKm<proposal.beforeKm);
  assert.ok(proposal.afterKm>0);
  const saved=cleanAccountState({trainingPlan:proposal.plan}).trainingPlan;
  assert.equal(saved.adaptation.mode,'reduce');
  assert.equal(proposeCoachAdaptation(saved,today),null);
  const old=flatten(withFeedback), now=flatten(proposal.plan);
  for(let i=0;i<old.length;i++){
    if(old[i].date<=today||old[i].date>proposal.through||old[i].type==='Gara')assert.deepEqual(now[i],old[i]);
    else if(old[i].distanceKm>0)assert.ok(now[i].distanceKm<=old[i].distanceKm&&['Lento','Riposo'].includes(now[i].type));
  }
  assert.ok(proposal.plan.weeks.every(w=>w.totalKm===weekTotal(w)));
  assert.equal(saved.weeks.flatMap(w=>w.workouts).find(x=>x.id===w[1].id).feedback.rpe,9);
});
test('stop flag persists beyond one week, proposes no running next seven days, never edits race',()=>{
  const original=build(), w=training(original), today=w[0].date;
  const flagged=report(original,w[0],today,{recovery:'stop',status:'partial',rpe:6});
  const proposed=proposeCoachAdaptation(flagged,today);
  assert.equal(proposed.mode,'pause');
  assert.equal(proposed.afterKm,0);
  assert.equal(flatten(proposed.plan).at(-1).type,'Gara');
  assert.equal(reviewCoachPlan(proposed.plan,dateAfter(9,today)).mode,'pause');
  assert.equal(reviewCoachPlan(proposed.plan,today).canApply,false);
});
test('skipped/partial training is not marked completed; invalid or future feedback is rejected and account data sanitized',()=>{
  const p=build(), w=training(p), today=w[0].date;
  const skipped=report(p,w[0],today,{status:'skipped',recovery:'good'});
  assert.equal(training(skipped)[0].completed,false);
  assert.equal(training(skipped)[0].feedback.actualKm,0);
  assert.equal(training(skipped)[0].feedback.rpe,null);
  assert.throws(()=>report(p,w[1],today),/già programmata/);
  assert.throws(()=>report(p,w[0],today,{rpe:0}),/Completa/);
  assert.equal(cleanWorkoutFeedback({status:'done',recovery:'x',recordedOn:today}),null);
  const clean=cleanAccountState({trainingPlan:{...skipped,weeks:skipped.weeks.map(week=>({...week,workouts:week.workouts.map(x=>x.feedback?{...x,feedback:{...x.feedback,token:'secret',medicalNotes:'private'}}:x)}))}}).trainingPlan;
  assert.ok(!JSON.stringify(clean).includes('secret'));
  assert.ok(!JSON.stringify(clean).includes('private'));
});
test('a lower-volume, two-day runner is not assigned the full three-day load from day one',()=>{
  const p=build({...profile,weeklyKm:14,usualRuns:2,longestKm:10,referenceEffort:'unknown',qualityExperience:false});
  assert.equal(training(p).filter(x=>x.date>=p.weeks[0].workouts[0].date&&x.date<=p.weeks[0].workouts.at(-1).date).length,2);
  assert.equal(p.weeks[0].totalKm,14);
  assert.equal(p.weeks[2].workouts.filter(x=>x.distanceKm>0&&x.type!=='Gara').length,3);
  assert.ok(p.weeks[2].totalKm<=p.weeks[1].totalKm);
  assert.ok(training(p).every(w=>!['Intervalli','Medio','Ritmo specifico'].includes(w.type)));
  assert.match(p.coachAnalysis,/potrebbero non essere sufficienti/);
});
