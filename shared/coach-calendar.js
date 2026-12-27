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
  const comparable=allWorkouts(plan).filter(w=>dates.has(w.date)&&(w.type!=='Riposo'||w.feedback)).filter(w=>w.date<=today&&Number.isFinite(w.distanceKm)&&Number.isFinite(w.feedback?.actualKm));
  return {sessions:scheduled.length,completed:scheduled.filter(w=>w.completed).length,
    reported:comparable.length,reportedPlannedKm:round(comparable.reduce((n,w)=>n+w.distanceKm,0)),
    reportedActualKm:round(comparable.reduce((n,w)=>n+w.feedback.actualKm,0))};
}
const round=n=>Math.round(n*10)/10;
const effectiveType=w=>w?.feedback?.status==='skipped'?'Riposo':w?.feedback?.actualType||w?.type;
const isKey=w=>w&&effectiveType(w)!=='Riposo'&&effectiveType(w)!=='Lento';
const anyRun=w=>w&&effectiveType(w)!=='Riposo';
function localStreak(date,map){
  if(!anyRun(map.get(date)))return 0;
  let length=1;
  for(let offset=1;anyRun(map.get(shiftCalendarDate(date,offset)));offset++)length++;
  for(let offset=-1;anyRun(map.get(shiftCalendarDate(date,offset)));offset--)length++;
  return length;
}
const logged=w=>Boolean(w?.completed||w?.feedback);
const movable=w=>isCalendarRun(w)||(w?.type==='Riposo'&&logged(w));
export function moveWorkoutIssue(plan,from,to,today,paused=false){
  if(!plan||!['profile','manual','independent'].includes(plan.inputSource))return 'Il piano non è disponibile.';
  if(![from,to,today].every(validCalendarDate)||from===to)return 'Scegli una data diversa.';
  const all=allWorkouts(plan),before=new Map(all.map(w=>[w.date,w]));
  const a=before.get(from),b=before.get(to);
  if(!a||!b||to<plan.startDate||to>plan.raceDate)return 'Scegli una data all’interno del piano.';
  if(!movable(a)||b.type==='Gara'||a.type==='Gara')return 'Le gare e la data finale restano fisse.';
  if(logged(b))return 'In quella data c’è già una seduta registrata: non verrà sovrascritta.';
  if(logged(a)&&to>today)return 'Una seduta già registrata può essere spostata solo a oggi o nel passato.';
  if(from>today&&to<=today&&b.type!=='Riposo')return 'Per anticipare una seduta a una data già trascorsa, scegli un giorno senza un altro allenamento.';
  if(to>today&&b.type!=='Riposo'&&from<=today)return 'Per rinviare una seduta non svolta, scegli un giorno futuro di riposo.';
  // A past correction documents reality; it is not permission to prescribe the same load again.
  if(from<=today&&to<=today)return null;
  const review=reviewCoachPlan(plan,today);
  const correctingPast=to<=today&&from>today;
  if(correctingPast&&b.type==='Riposo'&&!logged(a))return null;
  if(paused||review.mode==='pause')return 'Rivaluta prima il recupero; puoi comunque correggere le date delle sedute già svolte.';
  const recoveryUntil=plan.adaptation?.reviewOn>=today?plan.adaptation.reviewOn:review.mode==='reduce'?shiftCalendarDate(today,7):null;
  // Do not reintroduce a hard or unreduced session into an active recovery block.
  if(recoveryUntil&&[[from,b,to],[to,a,from]].some(([d,w,original])=>d>today&&d<=recoveryUntil&&isCalendarRun(w)&&
    (isKey(w)||original>recoveryUntil)))return 'Non introdurre nuovi lavori di qualità o sedute più impegnative nel periodo di recupero.';
  if(review.mode==='caution'&&[[from,b],[to,a]].some(([d,w])=>d>today&&d<=shiftCalendarDate(today,2)&&isKey(w)))return 'Mantieni il recupero vicino alla seduta segnalata.';
  if(a.seasonLocked||b.seasonLocked)return 'Le sedute di scarico e recupero stagionale restano protette.';
  const protectedDay=d=>d>=plan.raceDate||(plan.raceId&&d>=shiftCalendarDate(plan.raceDate,-1))||all.some(w=>w.type==='Gara'&&Math.abs(ms(w.date)-ms(d))===DAY);
  if(to>today&&protectedDay(to)||from>today&&b.type!=='Riposo'&&protectedDay(from))return 'Non modificare la data finale o il recupero vicino a una gara.';
  const after=new Map(before);after.set(from,b);after.set(to,a);
  // Check both sides of a swap, also across calendar weeks.
  for(const d of [from,to].filter(x=>x>=today)){
    if(isKey(after.get(d))&&[-1,1].some(n=>isKey(after.get(shiftCalendarDate(d,n)))))return 'Lascia un giorno tra i lavori di qualità, i lunghi e la gara.';
    const oldMax=Math.max(localStreak(d,before),localStreak(shiftCalendarDate(d,-1),before),localStreak(shiftCalendarDate(d,1),before));
    const newStreak=localStreak(d,after);
    if(newStreak>Math.max(2,oldMax)||(Number(plan.goal?.coachProfile?.usualRuns)<=3&&newStreak>2))return 'Lo spostamento concentrerebbe troppe corse consecutive.';
  }
  // Across weeks allow a modest redistribution, not an abrupt stack of two weeks.
  const sourceWeek=plan.weeks.find(w=>w.workouts.some(x=>x.date===from)),targetWeek=plan.weeks.find(w=>w.workouts.some(x=>x.date===to));
  if(to>today&&sourceWeek!==targetWeek){
    const planned=targetWeek.workouts.filter(isCalendarRun);
    const next=targetWeek.workouts.map(w=>after.get(w.date)).filter(isCalendarRun);
    const km=ws=>ws.reduce((n,w)=>n+(w.distanceKm||0),0);
    if(next.length>Math.max(planned.length,(Number(plan.goal?.daysPerWeek)||3)+1)||km(next)>Math.max(km(planned)*1.5,km(planned)+3)+.01)return 'Il rinvio concentrerebbe troppo carico nella settimana. Scegli un’altra data.';
  }
  return null;
}
export function calendarMoveTargets(plan,from,today,paused=false){
  return allWorkouts(plan).filter(w=>!moveWorkoutIssue(plan,from,w.date,today,paused)).map(w=>w.date);
}
export function moveCalendarWorkout(plan,from,to,today,paused=false){
  const issue=moveWorkoutIssue(plan,from,to,today,paused);if(issue)throw new Error(issue);
  const a=workoutOn(plan,from),b=workoutOn(plan,to);
  // Date-slot IDs stay stable. Preserve recorded execution, even if the date was wrong.
  const swap=(slot,{seasonLocked,...content})=>({
    ...content,id:slot.id,date:slot.date,day:slot.day,
    ...(content.feedback?{feedback:{...content.feedback,recordedOn:content.feedback.recordedOn<slot.date?today:content.feedback.recordedOn}}:{}),
    ...(slot.seasonLocked?{seasonLocked:true}:{})
  });
  return {...plan,weeks:plan.weeks.map(week=>{
    if(!week.workouts.some(w=>w.date===from||w.date===to))return week;
    const workouts=week.workouts.map(w=>w.date===from?swap(w,b):w.date===to?swap(w,a):w);
    return {...week,workouts,totalKm:round(workouts.reduce((n,w)=>n+(w.distanceKm||0),0))};
  })};
}
export function toggleCalendarCompleted(plan,date,today){
  const w=workoutOn(plan,date);
  if(!w||w.type==='Riposo'||date>today||w.feedback||plan.inputSource==='profile'&&w.type!=='Gara')throw new Error('Per questa seduta usa il feedback; non puoi completare una seduta futura.');
  return {...plan,weeks:plan.weeks.map(week=>({...week,workouts:week.workouts.map(x=>x.date===date?{...x,completed:!x.completed}:x)}))};
}
