import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanCoachProfile,coachProfileIssue,ageFromBirthDate,cleanAccountProfile,coachAgeIssue} from '../shared/coach-profile.js';
import {cleanAccountState} from '../shared/account-state.js';
import {raceCoachGoal,separateCoachPlans} from '../shared/coach-workspace.js';
import {seasonGoalFor,buildSeasonPlan} from '../shared/season-plan.js';
import {buildFreePlan,buildRacePlan} from '../shared/race-plan.js';
import {initialReplacementProfile,recommendReplacement} from '../shared/shoe-replacement.js';

const today='2026-12-22';
const manual={weeklyKm:24,usualRuns:3,longestKm:10,ageYears:31,weightKg:72.4,heightCm:178,recoveryPattern:'normal'};
const race={id:'race_1',name:'Mezza test',date:'2027-03-21',distance:'Mezza maratona',target:''};
const goal={targetDistance:'10K',daysPerWeek:3,raceDate:'2027-02-28',coachProfile:manual};

test('shared profile preserves manually declared height, weight, age through cloud cleanup; old profiles remain valid',()=>{
 const state=cleanAccountState({goalConfig:goal});
 assert.equal(state.goalConfig.coachProfile.heightCm,178);
 assert.equal(state.goalConfig.coachProfile.weightKg,72.4);
 assert.equal(state.goalConfig.coachProfile.ageYears,31);
 assert.equal(cleanCoachProfile({...manual,heightCm:null}).heightCm,null);
 assert.equal(coachProfileIssue(manual),null);
 assert.equal(cleanCoachProfile({...manual,heightCm:999}).heightCm,null);
 assert.match(coachProfileIssue({...manual,heightCm:999}),/altezza/);
 assert.equal(cleanCoachProfile({...manual,heightCm:undefined}).heightCm,null);
});

test('one shared profile is consumed by free, race, season and shoe recommendations; stored plan snapshots remain immutable',()=>{
 const data=separateCoachPlans(cleanAccountState({goalConfig:goal,trainingPlan:buildFreePlan(goal,[],today),races:[{...race,plan:buildRacePlan(race,[],goal,today)}]}),'2027-01-19');
 const next={...data.goalConfig,coachProfile:{...data.goalConfig.coachProfile,weightKg:74,heightCm:179,ageYears:32}};
 const roundtrip=cleanAccountState({...data,goalConfig:next});
 assert.equal(roundtrip.goalConfig.coachProfile.weightKg,74);
 assert.equal(raceCoachGoal(race,roundtrip.goalConfig).coachProfile.heightCm,179);
 assert.equal(seasonGoalFor([race],roundtrip.goalConfig).coachProfile.ageYears,32);
 const q=initialReplacementProfile(roundtrip.goalConfig.coachProfile);
 assert.equal(q.weightKg,74);assert.equal(q.ageYears,32);assert.equal(q.heightCm,179);
 assert.ok(recommendReplacement(q).context.includes('179 cm'));
 assert.equal(roundtrip.trainingPlan.goal.coachProfile.heightCm,178);
 assert.equal(roundtrip.races[0].plan.goal.coachProfile.weightKg,72.4);
});
test('explicit Strava profiles cannot enter the independent profile or the shoe consultant',()=>{
 const strava={source:'strava',get heightCm(){throw Error('Strava data read')},get weightKg(){throw Error('Strava data read')},get ageYears(){throw Error('Strava data read')}};
 assert.equal(cleanCoachProfile(strava),null);
 const q=initialReplacementProfile(strava);
 assert.equal(q.heightCm,'');assert.equal(q.weightKg,'');assert.equal(q.ageYears,'');
});
test('height alone does not determine pace, shoe support or risk',()=>{
 const a=buildFreePlan(goal,[],today);
 const b=buildFreePlan({...goal,coachProfile:{...manual,heightCm:192}},[],today);
 assert.deepEqual(a.weeks,b.weeks);
 const ids=p=>recommendReplacement(initialReplacementProfile(p)).choices.map(s=>s.id);
 assert.deepEqual(ids(manual),ids({...manual,heightCm:192}));
});

test('birthdays use date-only arithmetic, not elapsed milliseconds',()=>{
 assert.equal(ageFromBirthDate('1995-12-22','2026-12-21'),30);
 assert.equal(ageFromBirthDate('1995-12-22','2026-12-22'),31);
 assert.equal(ageFromBirthDate('1995-12-22','2026-12-23'),31);
 assert.equal(ageFromBirthDate('2000-02-29','2027-02-28'),26);
 assert.equal(ageFromBirthDate('2000-02-29','2027-03-01'),27);
 for(const d of ['2027-01-01','1998-02-30','1900-01-01','31/01/1995',''])assert.equal(ageFromBirthDate(d,today),null);
});
test('date of birth is persisted only in the live account profile; an old declared age remains a fallback',()=>{
 const raw={...manual,ageYears:99,birthDate:'1995-12-23'};
 const live=cleanAccountState({goalConfig:{...goal,coachProfile:raw}}).goalConfig.coachProfile;
 assert.equal(live.birthDate,'1995-12-23');assert.equal(live.ageYears,null);
 assert.equal(cleanCoachProfile(live,today).ageYears,30);
 assert.equal(cleanCoachProfile(live,'2026-12-23').ageYears,31);
 assert.equal(initialReplacementProfile(live,[],[],today).ageYears,30);
 assert.equal(initialReplacementProfile(live,[],[],'2026-12-23').ageYears,31);
 assert.equal(cleanAccountProfile(manual,today).ageYears,31);
 assert.equal(cleanAccountProfile({...manual,birthDate:'2027-02-03'},today).birthDate,undefined);
});
test('plan snapshots retain age at creation and omit the date of birth including race and season plans',()=>{
 const profile={...manual,birthDate:'1995-12-23',ageYears:null};
 const g={...goal,coachProfile:profile};
 const second={...race,id:'race_2',name:'10K',date:'2027-01-31',distance:'10K'};
 const plans=[buildFreePlan(g,[],today),buildRacePlan(race,[],g,today),buildSeasonPlan([second,race],g,today)];
 for(const p of plans){assert.equal(p.goal.coachProfile.ageYears,30);assert.ok(!('birthDate'in p.goal.coachProfile));}
 const saved=cleanAccountState({goalConfig:g,trainingPlan:plans[0],races:[{...race,plan:plans[1]},second],seasonPlan:plans[2]});
 assert.equal(saved.goalConfig.coachProfile.birthDate,'1995-12-23');
 for(const p of [saved.trainingPlan,saved.races[0].plan,saved.seasonPlan]){assert.equal(p.goal.coachProfile.ageYears,30);assert.ok(!('birthDate'in p.goal.coachProfile));}
});
test('adulthood eligibility changes at birthday, invalid dates cannot override it',()=>{
 const p={...manual,birthDate:'2008-12-23',ageYears:31};
 assert.match(coachAgeIssue(p,'2026-12-22'),/minorenne/);
 assert.equal(coachAgeIssue(p,'2026-12-23'),null);
 assert.match(coachAgeIssue({...p,birthDate:'2027-09-01'},'2026-12-23'),/data di nascita/);
});
