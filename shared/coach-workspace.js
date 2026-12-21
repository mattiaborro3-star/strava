import {reviewCoachPlan} from './coach-feedback.js';

// The free plan and each competition have distinct storage, with one shared
// manually declared athlete profile. A saved plan retains its own snapshot.
export function separateCoachPlans(state, defaultEndDate) {
  let races = [...(state.races || [])];
  let freePlan = state.trainingPlan || null;
  let freeGoal = {...(state.goalConfig || {})};
  // v3.2 and earlier kept a duplicate of the last opened race plan in
  // trainingPlan. Migrate that copy (it may contain the latest feedback).
  if (freePlan?.raceId) {
    const plan = freePlan;
    const existing = races.find(r => r.id === plan.raceId);
    const draft=freeGoal.raceId===plan.raceId?freeGoal:plan.goal;
    if (existing) {
      races = races.map(r => r.id === plan.raceId ? {...r, plan, coachGoal:r.coachGoal || draft} : r);
    } else {
      races.push({id:plan.raceId,name:plan.raceName||plan.goal?.raceName||'Gara salvata',date:plan.raceDate,distance:plan.goal?.targetDistance||'10K',target:plan.goal?.targetTimeOrPace||'',plan,coachGoal:draft});
    }
    freeGoal.coachProfile = freeGoal.coachProfile || plan.goal?.coachProfile || null;
    freePlan = null;
  }
  if (freeGoal.raceId) {
    const draft=freeGoal;
    races=races.map(r=>r.id===draft.raceId&&!r.coachGoal?{...r,coachGoal:draft}:r);
    // The old goal form was overwritten by a competition. Recover a free
    // plan's goal if it still exists; otherwise start a fresh free objective.
    const sharedProfile = freeGoal.coachProfile || freePlan?.goal?.coachProfile || null;
    freeGoal = {
      ...freeGoal,
      ...(freePlan?.goal || {targetDistance:'10K',targetTimeOrPace:'',raceDate:defaultEndDate}),
      coachProfile:sharedProfile
    };
  }
  if(!freeGoal.coachProfile)freeGoal.coachProfile=freePlan?.goal?.coachProfile||[...races].filter(r=>r.plan?.goal?.coachProfile).sort((a,b)=>b.plan.startDate.localeCompare(a.plan.startDate))[0]?.plan?.goal?.coachProfile||null;
  return {...state,races:races.map(r=>r.coachGoal?{...r,coachGoal:{...r.coachGoal,coachProfile:null}}:r).sort((a,b)=>a.date.localeCompare(b.date)),
    goalConfig:{...freeGoal,raceId:null,raceName:'',raceDate:freeGoal.raceDate||defaultEndDate},
    trainingPlan:freePlan};
}
export function raceCoachGoal(race, freeGoal) {
  const draft = race.coachGoal || race.plan?.goal || freeGoal;
  return {...freeGoal,...draft,
    raceId:race.id,raceName:race.name,raceDate:race.date,
    targetDistance:race.distance,targetTimeOrPace:race.target||'',
    coachProfile:freeGoal.coachProfile,maxHr:freeGoal.maxHr};
}
// The shared athlete profile exists in freeGoal only; no stale duplicate in
// drafts. Generated plan snapshots intentionally retain their original profile.
export function setRaceCoachGoal(races, raceId, update, freeGoal) {
  return races.map(r => {
    if(r.id!==raceId)return r;
    const previous=raceCoachGoal(r,freeGoal);
    const next=typeof update==='function'?update(previous):update;
    return {...r,coachGoal:{...next,raceId:r.id,raceName:r.name,raceDate:r.date,
      targetDistance:r.distance,targetTimeOrPace:r.target||'',coachProfile:null}};
  });
}
export function setRaceCoachPlan(races, raceId, update) {
  return races.map(r => {
    if(r.id!==raceId)return r;
    const next=typeof update==='function'?update(r.plan||null):update;
    // Never let one race's plan be attached to another race or to the free plan.
    if(next && next.raceId!==r.id)throw new Error('Il piano non appartiene a questa gara.');
    return {...r,plan:next};
  });
}
export function coachPlanProgress(plan) {
  const sessions=(plan?.weeks||[]).flatMap(w=>w.workouts||[]).filter(w=>w.type.toLowerCase()!=='riposo');
  const completed=sessions.filter(w=>w.completed).length;
  return {completed,total:sessions.length,pct:sessions.length?Math.round(completed/sessions.length*100):0};
}
export function overlappingCoachPlans(plans,today) {
  const active=plans.filter(p=>p&&p.raceDate>=today);
  return active.some((p,i)=>active.slice(i+1).some(q=>Math.max(0,Date.parse(p.startDate),Date.parse(q.startDate),Date.parse(today))<=Math.min(Date.parse(p.raceDate),Date.parse(q.raceDate))));
}

// Deleting one programme must not remove its competition, shared profile,
// other plans, or silently clear an unresolved stop affecting safe training.
export function coachPlanDeletionIssue(plan,today) {
  if(!plan)return 'Non c’è un piano da eliminare.';
  if(reviewCoachPlan(plan,today).mode==='pause')return 'Prima di eliminare questo piano, rivaluta il feedback di interruzione. L’eliminazione non può autorizzare la ripresa degli allenamenti.';
  return null;
}
export function removeCoachPlan(state,key,today) {
  const race=key==='free'||key==='season'?null:state.races.find(r=>r.id===key);
  const plan=key==='free'?state.trainingPlan:key==='season'?state.seasonPlan:race?.plan;
  if(plan&&(key==='free'?plan.raceId:key==='season'?plan.raceId||!plan.seasonRaces?.length:plan.raceId!==key))throw new Error('Il piano non appartiene a questo obiettivo.');
  const issue=coachPlanDeletionIssue(plan,today);
  if(issue)throw new Error(issue);
  const calendarPlanKey=state.calendarPlanKey===key?null:state.calendarPlanKey;
  if(key==='free')return {...state,trainingPlan:null,calendarPlanKey};
  if(key==='season')return {...state,seasonPlan:null,calendarPlanKey};
  // Preserve the saved draft; for older race plans without a separate draft,
  // copy their settings before discarding the historical plan snapshot.
  const races=race.coachGoal?state.races:setRaceCoachGoal(state.races,key,raceCoachGoal(race,state.goalConfig),state.goalConfig);
  return {...state,races:setRaceCoachPlan(races,key,null),calendarPlanKey};
}
