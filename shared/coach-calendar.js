// Calendar operates exclusively on the user's existing, independent training
// plans, never on Strava activities or aggregated Strava data.
import {reviewCoachPlan} from './coach-feedback.js';
const DAY=86400000;
export const cleanPlanKey=value=>(value==='free'||value==='season')||typeof value==='string'&&/^race_[A-Za-z0-9_-]{1,95}$/.test(value)?value:null;
export const cleanRacePriority=value=>['A','B','C'].includes(value)?value:'';
export const priorityText=value=>({A:'Gara principale',B:'Gara secondaria',C:'Gara di preparazione'}[value]||'Non assegnata');
export const validCalendarDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const ms=date=>Date.parse(date+'T00:00:00Z');
const iso=n=>new Date(n).toISOString().slice(0,10);
export const shiftCalendarDate=(date,n)=>iso(ms(date)+n*DAY);
export const mondayOf=date=>shiftCalendarDate(date,-((new Date(ms(date)).getUTCDay()+6)%7));
export const weekDates=date=>Array.from({length:7},(_,i)=>shiftCalendarDate(mondayOf(date),i));
export function monthDates(date){
  const first=date.slice(0,7)+'-01';
  const d=new Date(ms(first));d.setUTCMonth(d.getUTCMonth()+1);
  const last=shiftCalendarDate(iso(d.getTime()),-1);
  const start=mondayOf(first);
  const end=shiftCalendarDate(mondayOf(last),6);
  return Array.from({length:(ms(end)-ms(start))/DAY+1},(_,i)=>shiftCalendarDate(start,i));
}
export function shiftCalendarMonth(date,n){
  const d=new Date(ms(date.slice(0,7)+'-01'));d.setUTCMonth(d.getUTCMonth()+n);
  return iso(d.getTime());
}
export function calendarPlans(freePlan,races,seasonPlan=null){
  const entries=[
    ...(freePlan&&!freePlan.raceId?[{key:'free',name:'Piano libero',priority:'',plan:freePlan}]:[]),
    ...(seasonPlan?.seasonRaces?.length?[{key:'season',name:'Piano stagionale',priority:'',plan:seasonPlan}]:[]),
    ...races.filter(r=>r.plan?.raceId===r.id).map(r=>({key:r.id,name:r.name,priority:cleanRacePriority(r.priority),race:r,plan:r.plan}))
  ];
  return entries.map(e=>({...e,byDate:new Map(allWorkouts(e.plan).map(w=>[w.date,w]))}));
}
export function chooseCalendarPlan(entries,savedKey,today){
  const saved=entries.find(x=>x.key===savedKey);
  if(saved)return saved;
  // With more than one active plan the athlete must decide; priority labels
  // are not permission to automatically combine or replace training plans.
  const active=entries.filter(x=>x.plan.raceDate>=today);
  return active.length===1?active[0]:null;
}
export function suggestedCalendarPlan(entries,today){
  return [...entries].filter(e=>e.plan.raceDate>=today&&e.priority==='A').sort((a,b)=>a.plan.raceDate.localeCompare(b.plan.raceDate))[0]||null;
}
export const isCalendarRun=w=>Boolean(w&&w.type!=='Riposo'&&w.type!=='Gara');
const allWorkouts=plan=>(plan?.weeks||[]).flatMap(w=>w.workouts||[]);
export function workoutOn(plan,date){return allWorkouts(plan).find(w=>w.date===date)||null;}
export function calendarDay(entries,races,primaryKey,date){
  const primary=entries.find(x=>x.key===primaryKey);
  const main=primary?.byDate?.get(date)||workoutOn(primary?.plan,date);
  return {
    main,
    alternatives:entries.filter(e=>e.key!==primaryKey).flatMap(e=>{
      const w=e.byDate?.get(date)||workoutOn(e.plan,date);
      return w&&w.type!=='Riposo'&&w.type!=='Gara'?[{key:e.key,name:e.name,workout:w}]:[];
    }),
    events:races.filter(r=>r.date===date&&r.id!==primaryKey&&!(main?.type==='Gara'&&main.seasonRaceId===r.id))
  };
}
export function calendarWeekSummary(plan,date,today){
  const dates=new Set(weekDates(date));
  const scheduled=allWorkouts(plan).filter(w=>dates.has(w.date)&&w.type!=='Riposo');
  const comparable=scheduled.filter(w=>w.date<=today&&Number.isFinite(w.distanceKm)&&Number.isFinite(w.feedback?.actualKm));
  return {sessions:scheduled.length,completed:scheduled.filter(w=>w.completed).length,
    reported:comparable.length,reportedPlannedKm:round(comparable.reduce((n,w)=>n+w.distanceKm,0)),
    reportedActualKm:round(comparable.reduce((n,w)=>n+w.feedback.actualKm,0))};
}
const round=n=>Math.round(n*10)/10;
const isKey=w=>w&&w.type!=='Riposo'&&w.type!=='Lento';
const anyRun=w=>w&&w.type!=='Riposo';
function localStreak(date,map){
  if(!anyRun(map.get(date)))return 0;
  let length=1;
  for(let offset=1;anyRun(map.get(shiftCalendarDate(date,offset)));offset++)length++;
  for(let offset=-1;anyRun(map.get(shiftCalendarDate(date,offset)));offset--)length++;
  return length;
}
export function moveWorkoutIssue(plan,from,to,today,paused=false){
  if(!plan||plan.inputSource!=='profile')return 'Lo spostamento è disponibile solo per i piani del nuovo coach.';
  if(![from,to,today].every(validCalendarDate)||from===to||from<today||to<today)return 'Scegli una seduta non ancora svolta e una data non passata.';
  const review=reviewCoachPlan(plan,today);
  if(paused||['pause','reduce','caution'].includes(review.mode)||plan.adaptation)return 'Rivaluta prima il recupero nel piano: lo spostamento non deve aggirare le indicazioni del coach.';
  const week=plan.weeks.find(w=>w.workouts.some(x=>x.date===from));
  const a=week?.workouts.find(w=>w.date===from),b=week?.workouts.find(w=>w.date===to);
  if(!a||!b||!isCalendarRun(a)||b.type!=='Riposo'||a.completed||a.feedback||b.completed||b.feedback)
    return 'Puoi spostare solo una corsa non svolta su un giorno di riposo della stessa settimana di piano.';
  if(a.seasonLocked||b.seasonLocked)return 'Le sedute di scarico e recupero stagionale restano protette. Sposta solo allenamenti delle settimane ordinarie.';
  if(to>=plan.raceDate||(plan.raceId&&to>=shiftCalendarDate(plan.raceDate,-1)))return 'Non modificare la data finale né il riposo prima della gara.';
  const before=new Map(allWorkouts(plan).map(w=>[w.date,w]));
  const after=new Map(before);
  after.set(from,b);after.set(to,a);
  // Check adjacent hard/long sessions, including those in a neighbouring week.
  if(isKey(a)&&[-1,1].some(n=>isKey(after.get(shiftCalendarDate(to,n)))))return 'Lascia un giorno tra i lavori di qualità, i lunghi e la gara.';
  // A move may not create a longer cluster of consecutive runs than existed
  // around the original and new dates. It must not turn a 3-day runner into
  // a sequence of three consecutive days (regardless of the requested days).
  const oldMax=Math.max(localStreak(from,before),localStreak(shiftCalendarDate(to,-1),before),localStreak(shiftCalendarDate(to,1),before));
  const newStreak=localStreak(to,after);
  if(newStreak>Math.max(2,oldMax)||(Number(plan.goal?.coachProfile?.usualRuns)<=3&&newStreak>2))return 'Lo spostamento concentrerebbe troppe corse consecutive.';
  return null;
}
export function calendarMoveTargets(plan,from,today,paused=false){
  const week=plan?.weeks?.find(w=>w.workouts.some(x=>x.date===from));
  return (week?.workouts||[]).filter(w=>!moveWorkoutIssue(plan,from,w.date,today,paused)).map(w=>w.date);
}
export function moveCalendarWorkout(plan,from,to,today,paused=false){
  const issue=moveWorkoutIssue(plan,from,to,today,paused);if(issue)throw new Error(issue);
  const a=workoutOn(plan,from),b=workoutOn(plan,to);
  // Preserve date-slot IDs and labels; swap only future session content. No
  // volume, completed workload, feedback, or race date is changed.
  const swap=(slot,content)=>({...content,id:slot.id,date:slot.date,day:slot.day});
  return {...plan,weeks:plan.weeks.map(week=>({...week,workouts:week.workouts.map(w=>w.date===from?swap(w,b):w.date===to?swap(w,a):w)}))};
}
export function toggleCalendarCompleted(plan,date,today){
  const w=workoutOn(plan,date);
  if(!w||w.type==='Riposo'||date>today||w.feedback||plan.inputSource==='profile'&&w.type!=='Gara')throw new Error('Per questa seduta usa il feedback; non puoi completare una seduta futura.');
  return {...plan,weeks:plan.weeks.map(week=>({...week,workouts:week.workouts.map(x=>x.date===date?{...x,completed:!x.completed}:x)}))};
}
