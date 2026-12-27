// Only independent manual/device data is persisted. Strava API payloads,
// tokens and old AI-derived plans are deliberately excluded.
import {cleanPerformanceRecords} from './coach-records.js';
import {cleanRaceStrategy} from './race-strategy.js';
import {cleanPlanKey,cleanRacePriority} from './coach-calendar.js';
import {cleanPreferredDays,cleanPreferredLongDay} from './coach-schedule.js';
import {cleanCoachProfile,cleanAccountProfile} from './coach-profile.js';
import {cleanWorkoutFeedback,cleanCoachAdaptation,cleanFlexibleAdjustment} from './coach-feedback.js';
const text=(v,max=200)=>typeof v==='string'?v.slice(0,max):'';
const finite=(v,min=0,max=1000000)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):min;
const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'') && Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v ? v : '';
const iso=v=>typeof v==='string' && Number.isFinite(Date.parse(v))?new Date(v).toISOString():'';
const arr=(v,max)=>Array.isArray(v)?v.slice(0,max):[];
const noStrava=a=>a&&!a.stravaId&&!a.gear_id&&!a.stravaGearId&&a.source!=='strava';
export const isManualActivity=a=>Boolean(noStrava(a)&&/^manual_/.test(String(a.id))&&(!a.source||a.source==='manual'));
export const isDeviceActivity=a=>Boolean(noStrava(a)&&/^device_\d+_\d+_\d+$/.test(String(a.id))&&a.source==='device'&&['fit','gpx','tcx'].includes(a.fileFormat));
export const isIndependentActivity=a=>isManualActivity(a)||isDeviceActivity(a);
export const isManualShoe=s=>Boolean(s && /^shoe_/.test(String(s.id)) && !s.stravaGearId);
const validShoeId=v=>/^shoe_/.test(String(v||''))?text(v,100):null;
export function cleanGoal(g={},today,accountProfile=false) {
  if(!g||typeof g!=='object')g={};
  const preferredDays=cleanPreferredDays(g.preferredDays);
  return {preferredDays,preferredLongDay:cleanPreferredLongDay(g.preferredLongDay,preferredDays),targetDistance:text(g.targetDistance,40)||'10K',targetTimeOrPace:text(g.targetTimeOrPace),daysPerWeek:Math.round(finite(g.daysPerWeek||4,1,6)),
    focus:text(g.focus),raceDate:date(g.raceDate),maxHr:finite(g.maxHr||190,80,240),raceId:/^race_/.test(String(g.raceId||''))?text(g.raceId,100):null,raceName:text(g.raceName),coachProfile:accountProfile?cleanAccountProfile(g.coachProfile,today):cleanCoachProfile(g.coachProfile,today)};
}
function cleanActivity(a){
  return {id:text(a.id,100),...(isDeviceActivity(a)?{source:'device',fileFormat:a.fileFormat,durationBasis:a.durationBasis==='elapsed'?'elapsed':'recorded'}:{}),name:text(a.name),start_date:iso(a.start_date),distance:finite(a.distance,0,500000),moving_time:finite(a.moving_time,0,172800),
    total_elevation_gain:finite(a.total_elevation_gain),average_heartrate:finite(a.average_heartrate,0,250),max_heartrate:finite(a.max_heartrate,0,260),
    average_cadence:finite(a.average_cadence,0,300),type:'Run',workout_type:text(a.workout_type,40),perceived_exertion:finite(a.perceived_exertion,0,10),shoeId:validShoeId(a.shoeId)};
}
function cleanPlan(p){
  if (!p || !['manual','independent','profile'].includes(p.inputSource) || !['automatic','local'].includes(p.source) || !date(p.startDate) || !date(p.raceDate)) return null;
  const weeks=arr(p.weeks,105).filter(w=>w&&typeof w==='object').map(w=>({weekNumber:finite(w.weekNumber,1,105),theme:text(w.theme),totalKm:finite(w.totalKm,0,500),
    workouts:arr(w.workouts,7).filter(a=>a&&typeof a==='object').map(a=>({id:text(a.id,150),date:date(a.date),day:text(a.day,40),type:text(a.type,40),title:text(a.title),distanceOrDuration:text(a.distanceOrDuration),
       ...(typeof a.distanceKm==='number' && Number.isFinite(a.distanceKm) ? {distanceKm:finite(a.distanceKm,0,500)}:{}), targetPace:text(a.targetPace),hrZone:text(a.hrZone),description:text(a.description,700),completed:Boolean(a.completed),...(typeof a.adjustedFromKm==='number'&&Number.isFinite(a.adjustedFromKm)&&a.adjustedFromKm>=0&&a.adjustedFromKm<=500?{adjustedFromKm:a.adjustedFromKm}:{}),...(Array.isArray(p.seasonRaces)&&a.seasonLocked?{seasonLocked:true}:{}),...(Array.isArray(p.seasonRaces)&&/^race_[A-Za-z0-9_-]+$/.test(String(a.seasonRaceId||''))?{seasonRaceId:text(a.seasonRaceId,100)}:{}),...(p.inputSource==='profile'&&cleanWorkoutFeedback(a.feedback)?{feedback:cleanWorkoutFeedback(a.feedback)}:{})}))}));
  return {source:p.source,inputSource:p.inputSource,raceId:/^race_/.test(String(p.raceId||''))?text(p.raceId,100):null,raceName:text(p.raceName),
    startDate:date(p.startDate),raceDate:date(p.raceDate),goal:cleanGoal(p.goal,p.startDate),planTitle:text(p.planTitle),coachAnalysis:text(p.coachAnalysis,4500),estimatedRacePace:text(p.estimatedRacePace),weeks,...(p.inputSource==='profile'&&cleanFlexibleAdjustment(p.flexAdjustment)?{flexAdjustment:cleanFlexibleAdjustment(p.flexAdjustment)}:{}),...(p.inputSource==='profile'&&cleanCoachAdaptation(p.adaptation)?{adaptation:cleanCoachAdaptation(p.adaptation)}:{})};
}
function cleanSeasonPlan(p){
  if(!p||p.raceId||p.inputSource!=='profile'||!Array.isArray(p.seasonRaces))return null;
  const plan=cleanPlan(p);if(!plan)return null;
  const seasonRaces=arr(p.seasonRaces,100).filter(r=>r&&/^race_[A-Za-z0-9_-]+$/.test(String(r.id))&&date(r.date)).map(r=>({id:text(r.id,100),name:text(r.name),date:date(r.date),distance:text(r.distance,40),target:text(r.target),priority:cleanRacePriority(r.priority)})).sort((a,b)=>a.date.localeCompare(b.date));
  if(seasonRaces.length<2||new Set(seasonRaces.map(r=>r.id)).size!==seasonRaces.length||new Set(seasonRaces.map(r=>r.date)).size!==seasonRaces.length||seasonRaces.at(-1).date!==plan.raceDate)return null;
  const events=plan.weeks.flatMap(w=>w.workouts).filter(w=>w.type==='Gara');
  if(events.length!==seasonRaces.length||!seasonRaces.every(r=>events.some(w=>w.seasonRaceId===r.id&&w.date===r.date&&w.seasonLocked)))return null;
  return {...plan,seasonRaces};
}
export function cleanAccountState(input={}){
  if(!input||typeof input!=='object')input={};
  return {activities:arr(input.activities,2000).filter(isIndependentActivity).map(cleanActivity).filter(a=>a.start_date && a.distance>0 && a.moving_time>0),
    shoes:arr(input.shoes,200).filter(isManualShoe).map(s=>({id:text(s.id,100),brand:text(s.brand,100),model:text(s.model,100),firstUse:date(s.firstUse),initialKm:finite(s.initialKm??s.km),lifespanKm:finite(s.lifespanKm||700,100,10000)})),
    races:arr(input.races,100).filter(r=>r && /^race_/.test(String(r.id)) && date(r.date)).map(r=>({id:text(r.id,100),name:text(r.name),date:date(r.date),distance:text(r.distance,40),target:text(r.target),priority:cleanRacePriority(r.priority),plan:cleanPlan(r.plan),...(cleanRaceStrategy(r.strategy,r.distance)?{strategy:cleanRaceStrategy(r.strategy,r.distance)}:{}),...(r.coachGoal&&typeof r.coachGoal==='object'?{coachGoal:{...cleanGoal(r.coachGoal),raceId:text(r.id,100),raceName:text(r.name),raceDate:date(r.date),targetDistance:text(r.distance,40)||'10K',targetTimeOrPace:text(r.target),coachProfile:null}}:{})})),
    goalConfig:cleanGoal(input.goalConfig,undefined,true),trainingPlan:cleanPlan(input.trainingPlan),seasonPlan:cleanSeasonPlan(input.seasonPlan),calendarPlanKey:cleanPlanKey(input.calendarPlanKey),performanceRecords:cleanPerformanceRecords(input.performanceRecords)};
}
export function legacyState(storage, athleteName){
  try{
    const read=(key,fallback)=>JSON.parse(storage.getItem(key)||JSON.stringify(fallback));
    const legacy=read('runcoach_strava_config',{});
    if(!legacy.athleteName || legacy.athleteName.trim()!==athleteName.trim())return null;
    const state=cleanAccountState({activities:read('runcoach_activities',[]),shoes:read('runcoach_shoes',[]),races:read('runcoach_races',[]),goalConfig:read('runcoach_goal_config',{})});
    return state.activities.length||state.shoes.length||state.races.length?state:null;
  }catch{return null;}
}
export function clearLegacy(storage){
  for(const key of ['runcoach_activities','runcoach_shoes','runcoach_races','runcoach_goal_config','runcoach_ai_plan','runcoach_strava_config'])storage.removeItem(key);
}
