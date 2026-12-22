import {isIndependentActivity,isDeviceActivity} from './account-state.js';
import {buildRoadCoach,supportsRoadCoach} from './coach-engine.js';
import {coachProfileIssue,coachAgeIssue,cleanCoachProfile} from './coach-profile.js';
const DAY = 86400000;
export function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
function dayNumber(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('Data gara non valida.');
  const ms = Date.parse(date+'T00:00:00Z');
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0,10) !== date) throw new Error('Data gara non valida.');
  return ms/DAY;
}
export function daysUntilRace(raceDate, today = localDate()) {
  return dayNumber(raceDate) - dayNumber(today);
}
function dateAt(day) { return new Date(day*DAY).toISOString().slice(0,10); }
const dayLabel = date => new Intl.DateTimeFormat('it-IT',{weekday:'short',day:'2-digit',month:'2-digit', timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
// Date-only calendar arithmetic avoids timezone and daylight-saving shifts.
export function dateAfter(days, today = localDate()) {
  return dateAt(dayNumber(today) + days);
}
export function preparationWindow(endDate, today = localDate()) {
  const remainingDays = daysUntilRace(endDate, today);
  if (remainingDays < 0) throw new Error('La data di fine preparazione è già passata.');
  if (remainingDays > 730) throw new Error('Seleziona una data entro i prossimi due anni.');
  const calendarDays = remainingDays + 1;
  return { startDate: today, endDate, remainingDays, calendarDays,
    weeks: Math.ceil(calendarDays / 7), fullWeeks: Math.floor(calendarDays / 7), extraDays: calendarDays % 7 };
}
export function datedWeeks(window, specificWeek = null) {
  const weeks = Array.from({length:window.weeks}, (_,i) => ({
    weekNumber:i+1,
    dates:Array.from({length:Math.min(7,window.calendarDays-i*7)}, (_,j)=>dateAfter(i*7+j,window.startDate))
  }));
  if (specificWeek === null) return weeks;
  const selected = weeks.find(w=>w.weekNumber===specificWeek);
  if (!selected) throw new Error('Settimana non presente nel periodo selezionato.');
  return [selected];
}
export function assignPlanDates(plan, expectedWeeks) {
  // A malformed AI response must not silently produce a shorter or longer plan.
  const invalid = () => { throw new Error('Il piano AI non copre esattamente il periodo selezionato. Riprova a generarlo.'); };
  if (!Array.isArray(plan?.weeks) || plan.weeks.length !== expectedWeeks.length) invalid();
  return { ...plan, weeks:expectedWeeks.map(expected=>{
    const week=plan.weeks.find(w=>w.weekNumber===expected.weekNumber);
    if (!Array.isArray(week?.workouts) || week.workouts.length!==expected.dates.length) invalid();
    return {...week, workouts:expected.dates.map((date,i)=>({
      ...week.workouts[i], id:'ai_'+date, day:dayLabel(date), date, completed:false
    }))};
  }) };
}
export function raceDistance(distance) {
  if (/^5K$/i.test(distance)) return 5;
  if (/^10K$/i.test(distance)) return 10;
  if (/mezza|^21/i.test(distance)) return 21.1;
  if (/maratona|^42/i.test(distance)) return 42.2;
  const match=String(distance || '').match(/(\d+(?:[.,]\d+)?)\s*k(?:m)?/i);
  return match ? Number(match[1].replace(',','.')) : null;
}
export function goalForRace(race, current, today = localDate()) {
  const days = daysUntilRace(race.date,today);
  if (days < 0) throw new Error('La gara è già passata.');
  if (days > 730) throw new Error('Inserisci una gara entro i prossimi due anni.');
  return { ...current, raceId:race.id, raceName:race.name, raceDate:race.date,
    targetDistance:race.distance, targetTimeOrPace:race.target || '',
    planWeeks:Math.max(1,Math.ceil((days+1)/7)) };
}
export const hasRoadCoach = distance => !/trail/i.test(String(distance)) && supportsRoadCoach(raceDistance(distance));
export function requiresCoachProfile(goal,today=localDate()) {
  return Boolean(coachAgeIssue(goal.coachProfile,today)) || hasRoadCoach(goal.targetDistance) && daysUntilRace(goal.raceDate,today)>14 && Boolean(coachProfileIssue(goal.coachProfile,today));
}
export function buildRacePlan(race, activities, current, today = localDate(), previousPlan = null) {
  const goal = goalForRace(race,current,today);
  const ageIssue=coachAgeIssue(goal.coachProfile,today);if(ageIssue)throw new Error(ageIssue);
  if(hasRoadCoach(race.distance) && !coachProfileIssue(goal.coachProfile,today)) {
    return buildRoadCoach({race,goal,distance:raceDistance(race.distance),today,schedule:datedWeeks(preparationWindow(race.date,today)),previousPlan});
  }
  const start = dayNumber(today), days = daysUntilRace(race.date,today);
  const recent = [...new Map(activities.filter(isIndependentActivity).filter(a => {
    const d = Date.parse(a.start_date);
    return Number.isFinite(d) && d >= (start-28)*DAY && d < (start+1)*DAY && Number(a.distance)>0 && Number(a.moving_time)>0;
  }).map(a => [String(a.id),a])).values()];
  const averageWeeklyKm = recent.reduce((n,a)=>n+Number(a.distance)/1000,0)/4;
  const recentLongest = Math.max(0,...recent.map(a=>Number(a.distance)/1000));
  const recentlyActive = recent.some(a=>Date.parse(a.start_date)>=(start-10)*DAY);
  const weeklyRuns = recentlyActive ? Math.min(3, Math.max(1, Math.round(recent.length/4)), Number(goal.daysPerWeek)||3) : 0;
  const easyKm = weeklyRuns ? Math.max(0.5, Math.floor(Math.min(averageWeeklyKm/weeklyRuns, recentLongest*0.7, 10)*2)/2) : 0;
  const distance = raceDistance(race.distance);
  const longKm=weeklyRuns>=3 && distance>=10 ? Math.floor(Math.min(recentLongest,averageWeeklyKm*0.4)*2)/2 : 0;
  const regularKm=longKm>easyKm ? Math.floor(Math.min(easyKm,(averageWeeklyKm-longKm)/(weeklyRuns-1))*2)/2 : easyKm;
  const advice = [];
  if (days===0) advice.push('Gara oggi: niente allenamento aggiuntivo; partecipa solo se ti senti in condizioni adeguate.');
  else if (days<=6) advice.push('Mancano pochi giorni: non recuperare la preparazione con sedute intense o lunghi. Priorità al recupero.');
  else if (days<=14) advice.push('Ultime due settimane: riduci il carico, mantieni solo uscite brevi e facili e arriva riposato.');
  else advice.push('Costruisci continuità con uscite facili alternate al riposo; rivaluta il piano dopo nuove corse, senza recuperare sedute saltate.');
  if (!recentlyActive) advice.push('Non ci sono corse recenti sufficienti per stimare un carico affidabile: le sedute sono facoltative e leggere; valuta la preparazione con un professionista prima della gara.');
  else advice.push(`Storico disponibile: circa ${averageWeeklyKm.toFixed(1)} km/settimana nelle ultime quattro settimane; il programma evita aumenti improvvisi rispetto a questo carico.`);
  if (distance && (recentLongest < distance*0.5 || (!recentlyActive && distance>=10))) advice.push('La distanza obiettivo è elevata rispetto alle uscite recenti: non è una garanzia di preparazione. Se necessario rivedi il ritmo, la distanza o la partecipazione.');
  if (/trail/i.test(race.distance)) advice.push('Per un trail, considera il dislivello e il terreno: senza distanza o percorso precisi non viene stimato un ritmo gara.');
  if(days>14 && hasRoadCoach(race.distance)) advice.push('Piano conservativo provvisorio: per un programma progressivo e variato, completa il profilo atleta nel coach.');
  if(!hasRoadCoach(race.distance)) advice.push('Il nuovo motore sperimentale è specifico per 5 km, 10 km e mezza su strada: per maratona o trail resta la logica conservativa precedente.');
  advice.push('Non forzare in caso di dolore, malessere o affaticamento insolito. Usa scarpe già provate e rispetta i giorni di recupero.');
  const weeks=[];
  const completed = new Map((previousPlan?.weeks || []).flatMap(w=>w.workouts || []).map(w=>[w.date,w]));
  for(let offset=0;offset<=days;offset++){
    const date=dateAt(start+offset), remaining=days-offset, weekIndex=Math.floor(offset/7);
    if(!weeks[weekIndex]) weeks.push({weekNumber:weekIndex+1, theme:remaining<=7?'Settimana gara e recupero':remaining<=14?'Scarico pre-gara':'Continuità aerobica',totalKm:0,workouts:[]});
    let type='Riposo',title='Riposo e recupero',distanceOrDuration='—',targetPace='—',hrZone='—',description='Riposo o mobilità leggera, se ti senti bene.',km=0;
    if(remaining===0){
      type='Gara'; title=race.name; distanceOrDuration=race.distance; targetPace=goal.targetTimeOrPace||'Ritmo adeguato alla preparazione'; hrZone='Non prestabilita';
      description='Giorno gara. Non forzare per raggiungere il tempo obiettivo se non sei preparato o non ti senti bene.'; km=distance||0;
    } else {
      const slot = offset%7;
      const runSlot = [0,2,4].slice(0,weeklyRuns).includes(slot);
      if (remaining>=2 && runSlot && easyKm>0) {
        const factor=remaining<=3?0.35:remaining<=7?0.5:remaining<=14?0.75:1;
        const longDay=remaining>14 && slot===4 && longKm>easyKm;
        const suggested=longDay?longKm:remaining>14?regularKm:easyKm;
        km=Math.round(suggested*factor*2)/2 || 0.5;
        type=longDay?'Lungo':'Lento';title=longDay?'Uscita aerobica abituale':remaining<=7?'Uscita breve facoltativa':'Corsa facile';
        distanceOrDuration=`Fino a ${km.toLocaleString('it-IT')} km`;targetPace='Conversazionale';hrZone='Facile, senza forzare';
        description='Solo se recuperato e abituato a correre. Accorcia o salta la seduta in caso di stanchezza.';
      } else if(!recentlyActive && remaining>2 && slot===2) {
        type='Lento';title='Movimento leggero facoltativo';distanceOrDuration='Passeggiata breve';targetPace='Comodo';hrZone='Facile';description='Non iniziare un carico di corsa nuovo a ridosso della gara.';
      }
    }
    const previous=completed.get(date);
    const completedFlag=Boolean(previous?.completed && previous.type===type && previous.title===title);
    weeks[weekIndex].workouts.push({id:`${race.id}_${date}`,date,day:dayLabel(date),type,title,distanceOrDuration,targetPace,hrZone,description,completed:completedFlag});
    weeks[weekIndex].totalKm=Math.round((weeks[weekIndex].totalKm+km)*10)/10;
  }
  return { source:'automatic',raceId:race.id,raceName:race.name,raceDate:race.date,startDate:today,goal:{...goal,coachProfile:cleanCoachProfile(goal.coachProfile,today)},
    planTitle:`Preparazione · ${race.name}`,coachAnalysis:advice.join(' '),estimatedRacePace:'Non stimato',weeks };
}

// Local planner. No external model and no Strava-derived input.
export function buildFreePlan(goal, manualActivities, today=localDate()){
  const ageIssue=coachAgeIssue(goal.coachProfile,today);if(ageIssue)throw new Error(ageIssue);
  const range=preparationWindow(goal.raceDate,today);
  const race={id:'free',name:'Fine preparazione',date:goal.raceDate,distance:goal.targetDistance,target:goal.targetTimeOrPace};
  if(hasRoadCoach(goal.targetDistance) && !coachProfileIssue(goal.coachProfile,today)) return buildRoadCoach({race,goal:{...goal,raceId:null,raceName:null},distance:raceDistance(goal.targetDistance),today,schedule:datedWeeks(range),isRace:false});
  const plan=buildRacePlan(race,manualActivities,goal,today);
  const lastWeek=plan.weeks.at(-1), last=lastWeek.workouts.at(-1);
  lastWeek.totalKm=Math.max(0,Math.round((lastWeek.totalKm-(raceDistance(goal.targetDistance)||0))*10)/10);
  Object.assign(last,{type:'Riposo',title:'Fine preparazione · recupero',distanceOrDuration:'—',targetPace:'—',hrZone:'—',description:'Rivaluta il percorso e come ti senti; non aggiungere una prova massimale improvvisata.'});
  for(const week of plan.weeks)week.theme=week.theme.replace('gara','finale').replace('pre-gara','finale');
  return {...plan,source:'local',inputSource:manualActivities.some(isDeviceActivity)?'independent':'manual',raceId:null,raceName:'',goal:{...goal,coachProfile:cleanCoachProfile(goal.coachProfile,today),raceId:null,raceName:null},planTitle:'Preparazione · '+goal.targetDistance,
    coachAnalysis:range.remainingDays===0?'Il periodo termina oggi: non improvvisare sedute impegnative.':plan.coachAnalysis.replace(/giorno gara/gi,'giorno finale').replace(/prima della gara/gi,'prima della data finale').replace(/gara/gi,'obiettivo')};
}
