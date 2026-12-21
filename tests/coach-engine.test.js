import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRacePlan,buildFreePlan,dateAfter,requiresCoachProfile} from '../shared/race-plan.js';
import {cleanAccountState} from '../shared/account-state.js';
import {coachProfileIssue} from '../shared/coach-profile.js';

const today='2026-12-19';
const goal={daysPerWeek:3,coachProfile:{weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,easyPace:'6:00',recent10kMinutes:50}};
const race={id:'race_coach',name:'Mezza test',date:dateAfter(83,today),distance:'21K (Mezza)',target:'1:50'};
const runTypes=['Lento','Lungo','Allunghi','Fartlek','Medio','Intervalli','Ritmo specifico'];
const qualityTypes=runTypes.slice(2);
const runs=w=>w.workouts.filter(x=>runTypes.includes(x.type));
const sum=w=>Math.round(w.workouts.reduce((n,x)=>n+(x.distanceKm||0),0)*10)/10;
const build=(g=goal,r=race,a=[])=>buildRacePlan(r,a,g,today);

test('12-week half with three established runs: 3 real runs, varied quality, long progression and taper',()=>{
  const plan=build();
  assert.equal(plan.inputSource,'profile');
  assert.equal(plan.weeks.length,12);
  for(const w of plan.weeks.slice(0,11)) assert.equal(runs(w).length,3);
  assert.equal(runs(plan.weeks.at(-1)).length,2);
  assert.equal(plan.weeks.at(-1).workouts.at(-1).type,'Gara');
  for(const w of plan.weeks) {
    assert.equal(w.totalKm,sum(w));
    assert.ok(w.workouts.filter(x=>qualityTypes.includes(x.type)).length<=1);
  }
  assert.ok(new Set(plan.weeks.flatMap(w=>runs(w).map(x=>x.type))).size>=5);
  assert.equal(plan.weeks[0].totalKm,24);
  assert.ok(plan.weeks[3].totalKm<plan.weeks[2].totalKm);
  assert.ok(plan.weeks[7].totalKm<plan.weeks[6].totalKm);
  assert.ok(plan.weeks[9].totalKm>plan.weeks[0].totalKm);
  assert.ok(plan.weeks[9].workouts.find(x=>x.type==='Lungo').distanceKm>10);
  assert.ok(plan.weeks[10].totalKm<plan.weeks[9].totalKm);
  assert.ok(runs(plan.weeks[11]).reduce((n,x)=>n+x.distanceKm,0)<plan.weeks[10].totalKm);
  assert.ok(runs(plan.weeks[10]).every(x=>['Lento','Allunghi'].includes(x.type)));
  assert.ok(runs(plan.weeks[11]).every(x=>x.type==='Lento'));
  assert.equal(runs(plan.weeks[10]).filter(x=>x.type==='Allunghi').length,1);
  assert.equal(plan.weeks.flatMap(w=>w.workouts).length,84);
  assert.equal(plan.weeks[0].workouts[0].date,today);
  assert.equal(plan.weeks.at(-1).workouts.at(-1).date,race.date);
});
test('quality is budgeted including warmup, cooldown and recovery, not added on top',()=>{
  const p=build();
  for(const w of p.weeks.flatMap(w=>w.workouts).filter(w=>['Intervalli','Medio','Ritmo specifico','Fartlek'].includes(w.type))){
    const m=w.description.match(/^(\d+(?:,\d+)?) km facili \+ (\d+) × (\d+(?:,\d+)?) km .*? con (\d+(?:,\d+)?) km .*? \+ (\d+(?:,\d+)?) km facili/);
    assert.ok(m,w.description);
    const [warm,reps,work,recovery,cool]=m.slice(1).map(x=>Number(x.replace(',','.')));
    assert.ok(warm>=1 && cool>=1);
    assert.ok(Math.abs(warm+reps*work+(reps-1)*recovery+cool-w.distanceKm)<1e-8);
  }
});
test('frequency is not silently capped at three and load remains based on the stated baseline',()=>{
  for(const frequency of [2,3,4,5,6]){
    const p=build({...goal,daysPerWeek:frequency,coachProfile:{weeklyKm:frequency*8,usualRuns:frequency,longestKm:12,qualityExperience:true}});
    assert.equal(runs(p.weeks[0]).length,frequency);
    assert.equal(p.weeks[0].totalKm,frequency*8);
  }
  const returning=build({...goal,coachProfile:{weeklyKm:10,usualRuns:2,longestKm:6,qualityExperience:false}});
  assert.equal(runs(returning.weeks[0]).length,2);
  assert.ok(runs(returning.weeks[6]).length>=2);
  assert.ok(returning.weeks.flatMap(w=>w.workouts).every(w=>!qualityTypes.includes(w.type)));
  assert.match(returning.coachAnalysis,/frequenza iniziale/);
});
test('imminent race and partial weeks do not cram runs, and the final day is exact',()=>{
  for(const days of [0,1,2,3,5,8,13,35,86]){
    const p=build(goal,{...race,date:dateAfter(days,today)});
    const all=p.weeks.flatMap(w=>w.workouts);
    assert.equal(all.length,days+1);
    assert.equal(all.at(-1).type,'Gara');
    if(days) assert.equal(all.at(-2).type,'Riposo');
    if(days<=13) assert.ok(all.slice(0,-1).every(w=>['Lento','Riposo'].includes(w.type)));
  }
});
test('profile is independent of Strava and survives account sanitation; no target-driven aggressive pace',()=>{
  const strava=[{id:'strava_1',stravaId:'1',distance:100000,moving_time:100,start_date:today}];
  const p=build(goal,race,strava);
  assert.deepEqual(p,build());
  assert.equal(cleanAccountState({trainingPlan:p,goalConfig:goal}).trainingPlan.inputSource,'profile');
  assert.equal(cleanAccountState({goalConfig:goal}).goalConfig.coachProfile.weeklyKm,24);
  assert.equal(cleanAccountState({trainingPlan:p}).trainingPlan.weeks[0].workouts[0].distanceKm,p.weeks[0].workouts[0].distanceKm);
  const target=build(goal,{...race,target:'1:00'});
  assert.deepEqual(target.weeks,p.weeks);
});
test('free plans have no phantom race and missing/bad profile must be clarified before long plans',()=>{
  const g={...goal,targetDistance:race.distance,raceDate:race.date};
  const p=buildFreePlan(g,[],today);
  assert.equal(p.source,'local');
  assert.equal(p.raceId,null);
  assert.equal(p.weeks.at(-1).workouts.at(-1).type,'Riposo');
  assert.ok(!p.weeks.flatMap(w=>w.workouts).some(w=>w.type==='Gara'));
  assert.ok(requiresCoachProfile({...g,coachProfile:null},today));
  assert.ok(!requiresCoachProfile(g,today));
  assert.ok(coachProfileIssue({weeklyKm:1,usualRuns:1,longestKm:1}));
  assert.ok(coachProfileIssue({weeklyKm:24,usualRuns:3,longestKm:1}));
});
test('long horizons consolidate without unlimited load growth and novice profile avoids intense sessions',()=>{
  const p=build({...goal,coachProfile:{...goal.coachProfile,qualityExperience:false}}, {...race,date:dateAfter(240,today)});
  assert.equal(p.weeks[0].totalKm,p.weeks[4].totalKm);
  assert.ok(p.weeks.every(w=>w.workouts.filter(x=>x.type!=='Gara').reduce((n,x)=>n+x.distanceKm,0)<=24*1.45+1e-8));
  assert.ok(p.weeks.flatMap(w=>w.workouts).every(w=>!['Intervalli','Medio'].includes(w.type)));
});
