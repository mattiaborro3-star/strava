import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanCoachProfile,coachProfileIssue,coachRecoveryPolicy} from '../shared/coach-profile.js';
import {buildRacePlan,buildFreePlan,requiresCoachProfile,dateAfter} from '../shared/race-plan.js';
import {coachPaces} from '../shared/coach-paces.js';
import {COACH_EVIDENCE,planEvidenceSummary} from '../shared/coach-evidence.js';
import {reviewCoachPlan,recordCoachFeedback,proposeCoachAdaptation} from '../shared/coach-feedback.js';
import {cleanAccountState} from '../shared/account-state.js';

const start='2026-12-19';
const template={weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,easyPace:'6:00',recent10kMinutes:50,referenceDistance:10,referenceEffort:'race',recoveryPattern:'normal',massLoadContext:'stable'};
const race={id:'race_synthetic',name:'Mezza test',distance:'21K (Mezza)',date:dateAfter(83,start),target:'1h50'};
const build=(profile=template,requested=3,r=race)=>buildRacePlan(r,[],{daysPerWeek:requested,coachProfile:profile},start);
const runs=p=>p.weeks.flatMap(w=>w.workouts).filter(w=>w.distanceKm>0&&w.type!=='Gara');
const peak=p=>Math.max(...p.weeks.map(w=>w.workouts.filter(x=>x.type!=='Gara').reduce((n,x)=>n+x.distanceKm,0)));
const hard=new Set(['Medio','Intervalli','Fartlek','Ritmo specifico']);
const easyOnly=p=>runs(p).every(w=>!hard.has(w.type));

test('optional personal context is sanitized and legacy profiles remain valid',()=>{
  const p=cleanCoachProfile({...template,ageYears:'52',weightKg:'81.5',recoveryPattern:'slow',massLoadContext:'changed_more_demanding',birthDate:'1974-01-01',token:'not saved'},'2026-12-22');
  assert.equal(p.ageYears,52);assert.equal(p.weightKg,81.5);
  assert.equal(p.recoveryPattern,'slow');
  assert.equal(p.massLoadContext,'changed_more_demanding');
  assert.ok(!('birthDate'in p));assert.ok(!('token'in p));
  const persisted=cleanAccountState({goalConfig:{coachProfile:p}}).goalConfig.coachProfile;
  assert.deepEqual(persisted,p);
  assert.equal(coachProfileIssue(template),null);
  assert.equal(cleanCoachProfile(template).ageYears,null);
  assert.equal(cleanCoachProfile(template).weightKg,null);
  assert.ok(coachProfileIssue({...template,ageYears:17.5}));
  assert.ok(coachProfileIssue({...template,weightKg:-1}));
  assert.equal(cleanCoachProfile({...template,weightKg:[],ageYears:{}}).weightKg,null);
});
test('a known minor cannot receive an adult plan through the fallback or free plan',()=>{
  const g={targetDistance:'21K (Mezza)',raceDate:race.date,daysPerWeek:3,coachProfile:{...template,ageYears:16}};
  assert.ok(requiresCoachProfile(g,start));
  for (const r of [race,{...race,date:dateAfter(2,start)},{...race,distance:'Maratona (42K)'}])
    assert.throws(()=>build(g.coachProfile,3,r),/minorenne/);
  assert.throws(()=>buildFreePlan(g,[],start),/minorenne/);
});
test('same demonstrated fitness and recovery means same training regardless of body weight or adult age',()=>{
  const young=build({...template,ageYears:23,weightKg:54});
  const older=build({...template,ageYears:69,weightKg:98});
  assert.deepEqual(young.weeks,older.weeks);
  assert.equal(young.estimatedRacePace,older.estimatedRacePace);
  assert.match(older.coachAnalysis,/Profilo master/);
  assert.match(older.coachAnalysis,/peso ideale/);
});
test('age contextual caution and reported difficult recovery change progression, not proven pace',()=>{
  const normal=build({...template,ageYears:62,weightKg:82});
  const unknown=build({...template,ageYears:62,weightKg:82,recoveryPattern:'unknown'});
  const slow=build({...template,ageYears:28,weightKg:82,recoveryPattern:'slow'});
  const changed=build({...template,ageYears:42,weightKg:82,massLoadContext:'changed_more_demanding'});
  const changedFine=build({...template,ageYears:42,weightKg:82,massLoadContext:'changed_no_difference'});
  const returning=build({...template,ageYears:37,weightKg:82,recoveryPattern:'returning'});
  for(const p of [unknown,slow,changed,returning]){
    assert.ok(peak(p)<peak(normal));
    assert.ok(easyOnly(p));
    assert.equal(p.estimatedRacePace,normal.estimatedRacePace);
    assert.ok(p.weeks[0].workouts.filter(w=>w.distanceKm>0).length===3);
  }
  assert.deepEqual(changedFine.weeks,normal.weeks);
  assert.ok(returning.weeks[0].totalKm<normal.weeks[0].totalKm);
  assert.ok(coachRecoveryPolicy(cleanCoachProfile({...template,ageYears:62,recoveryPattern:'unknown'})).contextual);
});
test('a single fatigue signal triggers earlier review for a declared slower recovery profile',()=>{
  const normal=build({...template,ageYears:55});
  const slow=build({...template,ageYears:55,recoveryPattern:'slow'});
  for(const [p,mode] of [[normal,'caution'],[slow,'reduce']]){
    const first=runs(p)[0];
    const updated=recordCoachFeedback(p,first.id,{status:'completed',recovery:'tired',rpe:4,actualKm:first.distanceKm},first.date);
    assert.equal(reviewCoachPlan(updated,first.date).mode,mode);
    if(mode==='reduce')assert.ok(proposeCoachAdaptation(updated,first.date).afterKm<proposeCoachAdaptation(updated,first.date).beforeKm);
  }
});
test('evidence aggregates have traceable attribution and are not used to derive individual pace or readiness guarantees',()=>{
  assert.equal(COACH_EVIDENCE.find(s=>s.id==='global-participation').resultCount,107900000);
  assert.equal(COACH_EVIDENCE.find(s=>s.id==='half-training').halfMarathonCount,556);
  assert.ok(COACH_EVIDENCE.every(s=>s.url.startsWith('https://')&&s.limitation));
  const p=build({...template,weeklyKm:12,usualRuns:2,longestKm:7,qualityExperience:false,referenceEffort:'controlled'});
  assert.match(p.coachAnalysis,/non certifica la preparazione/);
  assert.equal(planEvidenceSummary(p.weeks,21.1).requiresReview,true);
  assert.equal(coachPaces(cleanCoachProfile({...template,referenceEffort:'controlled'}),21.1,'1h50',start).equivalentTime,null);
});

// Deliberately synthetic adult profiles with varied base, frequency, body mass, age and recovery.
// Exercise invariants across different distances and horizons, rather than overfit one athlete.
const profiles=[
 {ageYears:18,weightKg:50,weeklyKm:10,usualRuns:2,longestKm:6,qualityExperience:false,recoveryPattern:'normal'},
 {ageYears:25,weightKg:92,weeklyKm:14,usualRuns:2,longestKm:8,qualityExperience:false,recoveryPattern:'normal'},
 {ageYears:32,weightKg:62,weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,recoveryPattern:'normal'},
 {ageYears:39,weightKg:105,weeklyKm:30,usualRuns:3,longestKm:14,qualityExperience:true,recoveryPattern:'slow'},
 {ageYears:44,weightKg:74,weeklyKm:42,usualRuns:4,longestKm:17,qualityExperience:true,recoveryPattern:'returning'},
 {ageYears:53,weightKg:60,weeklyKm:45,usualRuns:5,longestKm:15,qualityExperience:true,recoveryPattern:'normal'},
 {ageYears:58,weightKg:95,weeklyKm:28,usualRuns:3,longestKm:12,qualityExperience:true,recoveryPattern:'unknown'},
 {ageYears:65,weightKg:78,weeklyKm:30,usualRuns:4,longestKm:12,qualityExperience:true,massLoadContext:'changed_more_demanding'},
 {ageYears:70,weightKg:55,weeklyKm:22,usualRuns:3,longestKm:10,qualityExperience:true,recoveryPattern:'normal'},
 {ageYears:79,weightKg:84,weeklyKm:13,usualRuns:2,longestKm:7,qualityExperience:false,recoveryPattern:'slow'},
 {ageYears:null,weightKg:null,weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,recoveryPattern:'unknown'},
 {ageYears:34,weightKg:69,weeklyKm:70,usualRuns:6,longestKm:22,qualityExperience:true,recoveryPattern:'normal'}
];
for(const [i,p] of profiles.entries())test(`synthetic profile ${i+1}: finite mileage, exact dates, bounded quality, no phantom workouts on 5K/10K/HM`,()=>{
  for(const distance of ['5K','10K','21K (Mezza)']){
    for(const days of [35,83]){
      const raw={...template,...p};
      const requested=Math.min(6,p.usualRuns+1);
      const r={...race,distance,date:dateAfter(days,start),target:''};
      const plan=build(raw,requested,r);
      assert.equal(plan.weeks.flatMap(w=>w.workouts).length,days+1);
      assert.equal(plan.weeks.at(-1).workouts.at(-1).type,'Gara');
      assert.equal(plan.weeks.at(-1).workouts.at(-1).date,r.date);
      for(const week of plan.weeks){
        assert.ok(Number.isFinite(week.totalKm)&&week.totalKm>=0);
        const running=week.workouts.filter(x=>x.type!=='Riposo'&&x.type!=='Gara');
        assert.ok(running.length<=requested);
        assert.ok(running.every(w=>w.distanceKm>=1&&Number.isFinite(w.distanceKm)));
        assert.ok(running.filter(w=>hard.has(w.type)||w.type==='Allunghi').length<=1);
        assert.equal(Math.round(week.workouts.reduce((n,x)=>n+x.distanceKm,0)*10)/10,week.totalKm);
      }
    }
  }
});
test('established high-mileage runner gets modest relative expansion rather than the standard cap',()=>{
  const plan=build({...template,ageYears:35,weeklyKm:60,usualRuns:5,longestKm:17,recoveryPattern:'normal'},5);
  assert.ok(peak(plan)<=75);
  assert.match(plan.coachAnalysis,/volume di partenza è già elevato/);
  assert.ok(runs(plan).filter(x=>x.type==='Lungo').every(x=>x.distanceKm<=20));
});
