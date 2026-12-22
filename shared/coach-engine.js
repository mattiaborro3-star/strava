import { cleanCoachProfile, coachProfileIssue, coachRecoveryPolicy } from './coach-profile.js';
import {coachPaces,paceText} from './coach-paces.js';
import {cleanPreferredDays,cleanPreferredLongDay,weekday,circularGap,chooseCoachSlots} from './coach-schedule.js';
import {planEvidenceSummary} from './coach-evidence.js';

// Experimental road-running planner. This is not a physiological model:
// conservative load heuristics must be checked against actual recovery.
// It never reads activities, Strava, tokens or an AI API.
const half = n => Math.floor((n + 1e-8) * 2) / 2;
const dec = n => Math.round(n * 10) / 10;
const fmt = n => Number(n).toLocaleString('it-IT', { maximumFractionDigits: 1 });
const dateLabel = date => new Intl.DateTimeFormat('it-IT', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
const slots = { 1: [2], 2: [0,4], 3: [0,2,5], 4: [0,2,3,5], 5: [0,1,3,4,5], 6: [0,1,2,3,4,5] };
const ratios = { 1: 1, 2: .55, 3: .46, 4: .38, 5: .34, 6: .30 };

export function supportsRoadCoach(distance) {
  return [5, 10, 21.1].includes(distance);
}
const easyPace = p => p.paces?.easy ? `${p.paces.easy} · solo se conversazionale` : 'Conversazionale · RPE 3–4/10';
const easy = (km, p, title = 'Corsa facile') => ({
  type:'Lento', title, distanceKm:km, targetPace:easyPace(p), hrZone:'Facile · parli in frasi complete',
  description:'Inizia molto piano, mantieni una respirazione comoda. Obiettivo: resistenza aerobica senza accumulare fatica. Rallenta o accorcia se lo sforzo aumenta.'
});
const long = (km,p) => ({
  ...easy(km,p), type:'Lungo', title:'Lungo aerobico',targetPace:p.paces?.long?`${p.paces.long} · facile`:easyPace(p),
  description:'Distanza continua a sforzo facile, senza cercare il record. Parti piano; mantieni un ritmo gestibile fino alla fine. Obiettivo: durata e resistenza; nessun finale veloce obbligatorio.'
});
const rest = (mobility = false) => ({
  type:'Riposo', title:mobility ? 'Recupero attivo facoltativo' : 'Riposo e recupero',
  distanceKm:0, targetPace:'—',hrZone:'—',
  description:mobility ? 'Se recuperato, passeggiata, mobilità o breve forza leggera già abituale; altrimenti riposo completo. Non aggiungere corsa.' : 'Riposo. Non recuperare le sedute saltate accumulandole nei giorni successivi.'
});
// Build exact distance-bounded quality sessions with warmup and cooldown.
function quality(km, p, kind, specificDistance, buildIndex = 0) {
  if (km < 4.5) return easy(km,p);
  if (kind === 'strides') return {
    ...easy(km,p), type:'Allunghi',title:'Facile + allunghi controllati',
    description:`All'interno dei ${fmt(km)} km: almeno 15 min facili; 4 × 15–20 s fluidi, non sprint, con 60–90 s di recupero camminando o in corsetta; termina molto piano. Se non c'è spazio per il recupero, fai meno allunghi. Obiettivo: tecnica e fluidità.`
  };
  // Repetitions are constrained to the session budget, including recovery.
  const warm = Math.min(2, half(km*.3));
  const minimumCool = Math.min(1.5, half(km*.25));
  const choices = kind === 'intervals' ? (buildIndex>5?{length:.8,recovery:.4,max:4}:{length:.6,recovery:.3,max:5})
    : kind === 'specific' ? (specificDistance===21.1&&buildIndex>=8&&km>=8?{length:1.5,recovery:.4,max:3}:{length:1,recovery:.3,max:4})
    : kind === 'tempo' ? (buildIndex>=6&&km>=7?{length:1.2,recovery:.4,max:3}:{length:.8,recovery:.3,max:4})
    : {length:.4,recovery:.3,max:6};
  let reps = choices.max;
  while (reps > 1 && (dec(warm + reps*choices.length + (reps-1)*choices.recovery + minimumCool) > km || reps*choices.length>km*.46)) reps--;
  if (reps < 2) return easy(km,p);
  const cool = dec(km - warm - reps*choices.length - (reps-1)*choices.recovery);
  const harder = kind === 'intervals' || kind === 'tempo';
  const effort = harder ? 'RPE 6–7/10, controllato' : 'RPE 5–6/10, controllato';
  const titles = {intervals:['Intervalli','Ripetute aerobiche controllate','sostenere un ritmo regolare senza sprint'],
    specific:['Ritmo specifico',specificDistance===21.1?'Blocchi a sforzo mezza':'Blocchi a sforzo gara controllato','abituarti a un ritmo sostenibile, non inseguire il tempo obiettivo'],
    tempo:['Medio','Medio frazionato','migliorare la capacità di sostenere lo sforzo'],
    fartlek:['Fartlek','Variazioni di ritmo','alternare ritmi senza arrivare al limite']};
  const [type,title,purpose] = titles[kind];
  const band=kind==='intervals'?p.paces.interval:kind==='specific'?p.paces.specific:p.paces.moderate;
  return {type,title,distanceKm:km,targetPace:band?`${band} · ${effort}`:effort,hrZone:'Usa lo sforzo percepito; niente FC inventata',
    description:`${fmt(warm)} km facili + ${reps} × ${fmt(choices.length)} km a sforzo controllato, con ${fmt(choices.recovery)} km di corsa lenta tra le prove + ${fmt(cool)} km facili. Totale ${fmt(km)} km (recuperi inclusi). Obiettivo: ${purpose}. Interrompi le prove se perdi il controllo del ritmo o non recuperi.`};
}

export function buildRoadCoach({ race, goal, distance, today, schedule, previousPlan, isRace = true }) {
  const issue = coachProfileIssue(goal.coachProfile,today);
  if (issue) throw Object.assign(new Error(issue), {code:'COACH_PROFILE'});
  const p = cleanCoachProfile(goal.coachProfile,today);
  const policy=coachRecoveryPolicy(p);
  p.paces=coachPaces(p,distance,goal.targetTimeOrPace,today);
  const request = Math.max(1,Math.min(6,Math.round(Number(goal.daysPerWeek)||3)));
  const preferred = cleanPreferredDays(goal.preferredDays);
  const longDay = cleanPreferredLongDay(goal.preferredLongDay,preferred);
  if(preferred.length && preferred.length !== request) throw new Error('Seleziona esattamente il numero di giorni di corsa indicato, oppure usa la distribuzione automatica.');
  const totalDays = schedule.reduce((n,w)=>n+w.dates.length,0);
  // When reducing frequency, do not redistribute old peak mileage into fewer, bigger runs.
  const base = Math.max(1,half(Math.min(p.weeklyKm * Math.min(1,request/p.usualRuns),p.longestKm * Math.min(request,p.usualRuns))*policy.baseFactor));
  const cautious = /prevenzione|gradualit/i.test(goal.focus || '') || policy.cautious;
  const enduranceFocus = /resistenza|lunghi/i.test(goal.focus || '');
  const experienced = p.qualityExperience && p.usualRuns >= 3 && p.weeklyKm >= 18 && p.longestKm >= 6;
  const readyForQuality = p.usualRuns >= 3 && base >= 15 && p.longestKm >= 5 && !cautious;
  // Longer horizons spend excess weeks consolidating, rather than increasing indefinitely.
  // Higher initial mileage calls for a smaller relative expansion, not an automatic
  // 45% increase for every athlete. These are provisional product bounds.
  const highBase=base>=50;
  const maxBuild = half(base * Math.min(cautious ? 1.2 : highBase ? 1.25 : 1.45,policy.peakFactor));
  const longCap=distance===21.1?(experienced&&p.usualRuns>=4&&base>=35&&p.longestKm>=14&&p.recoveryPattern==='normal'&&!cautious?20:18):distance===10?13:9;
  const initialLong = Math.min(p.longestKm,base);
  let peak = base, peakLong = initialLong, lastBuildIndex = -1;
  let offset = 0, frequency = Math.min(request,p.usualRuns);
  const advice = [
    `Profilo dichiarato: ${fmt(p.weeklyKm)} km/settimana, ${p.usualRuns} uscite, lungo ${fmt(p.longestKm)} km. Disponibilità: ${request} uscite/settimana.`,
    'Il piano alterna continuità, sviluppo, settimane di recupero e scarico finale. Una sola seduta impegnativa per settimana quando il livello lo consente; il lungo resta facile. Nello scarico, chi è già abituato può mantenere pochi allunghi senza accumulare fatica.',
    'I carichi sono proposte da adeguare al recupero, non soglie di sicurezza certificate. Se una settimana risulta troppo impegnativa, ripetila o riducila; non recuperare le sedute perse.',
    ...policy.notes
  ];
  if(preferred.length) advice.push('Rispetto i giorni selezionati; la gara può cadere in un altro giorno. Nelle settimane ridotte o di recupero possono esserci meno uscite. Se i giorni sono consecutivi, privilegio la corsa facile quando non c’è spazio per una seduta di qualità lontana dal lungo.');
  if (request > p.usualRuns) advice.push('La frequenza iniziale segue le abitudini recenti; eventuali uscite aggiuntive sono introdotte gradualmente, senza alzare il volume nella stessa settimana. Se la base non lo consente, la disponibilità scelta rimane un obiettivo, non un obbligo.');
  if (highBase) advice.push('Il volume di partenza è già elevato: concentro la preparazione sulla qualità e sulla continuità, senza rincorrere incrementi percentuali elevati.');
  if (base < request*1.5) advice.push('Il volume abituale non permette ancora di distribuire tutte le uscite richieste: prima consolida la continuità.');
  if (!readyForQuality) advice.push('Per ora prevale la costruzione aerobica: niente lavori intensi senza una base adeguata.');
  if (distance >= 10 && (initialLong < distance*.4 || base < distance*.7 || (distance === 21.1 && totalDays < 70))) advice.push('La base o il tempo disponibile potrebbero non essere sufficienti per la distanza obiettivo: non forzare la gara e valuta un obiettivo più graduale.');
  advice.push(p.paces.note);
  if(p.paces.target!==null) advice.push(`Tempo/passo obiettivo: ${paceText(p.paces.target)} min/km. ${p.paces.goalStatus==='ambitious'?'È più rapido dell’equivalenza attuale: il coach mantiene i ritmi legati alla forma presente e richiede una nuova verifica.':p.paces.goalStatus==='plausible'?'Compatibile con l’equivalenza teorica, non garantito; resta subordinato alla resistenza e al recupero.':'Non ancora valutabile senza un riferimento prestativo confermato.'}`);
  else if(goal.targetTimeOrPace) advice.push('Tempo obiettivo non interpretabile: usa un formato come 1h50 oppure 5:13 min/km.');
  if (totalDays <= 14) advice.push('Mancano pochi giorni: solo uscite brevi compatibili con le abitudini recenti, senza recuperare gli allenamenti mancanti.');
  if (totalDays > 112) advice.push('Il periodo iniziale consolida la base; il blocco specifico si avvicina alla data obiettivo.');
  advice.push('In presenza di dolore, malessere o affaticamento anomalo, sospendi la seduta e valuta la situazione con un professionista.');
  const completed = new Map((previousPlan?.weeks || []).flatMap(w=>w.workouts || []).map(w=>[w.date,w]));
  const weeks = schedule.map((week, i) => {
    const remaining = totalDays - 1 - offset;
    const final = remaining <= 6, taper = remaining <= 13;
    const consolidation = remaining > 105;
    const buildIndex = Math.max(0,i-Math.max(0,schedule.length-15));
    const cutback = !taper && !consolidation && buildIndex % 4 === 3;
    const basePhase = consolidation || buildIndex < 2;
    const specific = !basePhase && remaining <= 42;
    const canAdd = !taper && !cutback && i >= (policy.cautious ? 4 : 2) && (i-(policy.cautious ? 4 : 2)) % 3 === 0 && frequency < request && base >= (frequency+1)*3;
    if (canAdd) frequency++;
    const increaseFrequency = canAdd;
    if (!taper && !consolidation && !cutback && !increaseFrequency && buildIndex > lastBuildIndex) {
      if (lastBuildIndex >= 0) {
        peak = Math.min(maxBuild,half(peak * (1+Math.min(cautious ? .04 : .07,policy.growth))));
        peakLong = Math.min(peakLong + ((policy.cautious||policy.contextual) ? .5 : 1), longCap, p.longestKm + Math.max(0,base*.35));
        peakLong = Math.max(initialLong,peakLong);
      }
      lastBuildIndex = buildIndex;
    }
    const n = Math.min(frequency,Math.max(1,Math.floor(peak/1.5)));
    const factor = final ? .38 : taper ? .65 : cutback ? .8 : 1;
    const budget = half(peak*factor);
    let selected = chooseCoachSlots(week.dates,n,remaining,preferred,longDay,slots[n],taper,isRace);
    // Short end windows do not cram runs into the final days.
    if(taper && budget / Math.max(1,selected.length) < 1.5) selected = selected.slice(0,Math.floor(budget/1.5));
    const count = selected.length;
    const kms = new Map();
    let longSlot=-1;
    if (count) {
      let left = Math.min(budget, half(count*Math.max(1.5,initialLong + (taper?0:Math.max(0,peakLong-initialLong)))));
      const mainLong = count>1 && !taper;
      if (mainLong) {
        const last = selected.find(j=>weekday(week.dates[j])===longDay) ?? selected.at(-1);
        longSlot=last;
        // When adding a third short outing, preserve more of the prior long-run habit
        // without increasing weekly volume. Do not assign a long run beyond that budget.
        const longRatio=(count===3&&p.usualRuns<request) ? .52 : ratios[count];
        const longKm = Math.max(1,Math.min(half(peakLong*(cutback?.8:1)),half(left*longRatio),left-1*(count-1)));
        kms.set(last,longKm); left = dec(left-longKm);
      }
      const easySlots = selected.filter(s=>!kms.has(s));
      easySlots.forEach((s,j)=>{
        const km = Math.min(half(Math.max(0,left)/(easySlots.length-j)),half(Math.max(1,initialLong)));
        kms.set(s,Math.max(0,km));left=dec(left-km);
      });
      // If the budget cannot support all sessions, use recovery rather than a fictitious workout.
      selected = selected.filter(s=>kms.get(s)>=1);
    }
    const lightTaperStimulus = taper && !final && experienced && readyForQuality && totalDays >= 56 && selected.length >= 3;
    const introducedLightQuality = !readyForQuality && !cautious && p.usualRuns>=2 && frequency>=3 && peak>=15 && i>=5;
    const eligibleQuality = selected.filter(j=>j!==longSlot&&(longSlot<0||circularGap(j,longSlot)>1));
    const preferredQuality=eligibleQuality.includes(selected[1])?selected[1]:eligibleQuality[0]??-1;
    const qualitySlot = selected.length >= 3 && (readyForQuality || introducedLightQuality) && (!taper || lightTaperStimulus) && !cutback && !consolidation && !increaseFrequency ? preferredQuality : -1;
    const kind = (lightTaperStimulus||introducedLightQuality||!policy.allowHard)?'strides':basePhase?'strides':!experienced?(buildIndex < 4?'strides':'fartlek')
      : specific ? (buildIndex%2===0?'specific':'tempo') : (enduranceFocus ? ['fartlek','tempo'][buildIndex%2] : ['fartlek','intervals','tempo'][buildIndex%3]);
    const theme = final?(isRace?'Settimana gara':'Settimana finale'):taper?'Scarico finale':cutback?'Scarico e consolidamento':basePhase?'Base aerobica':specific?'Preparazione specifica':'Sviluppo della resistenza';
    const workouts = week.dates.map((date,j)=>{
      const km=kms.get(j)||0;
      let w=rest(!taper && j%3===1);
      if (date === race.date) {
        if (isRace) w={type:'Gara',title:race.name,distanceKm:distance,targetPace:'Sforzo sostenibile, non forzare il target',hrZone:'Non prestabilita',
          description:'Giorno gara. Se condizioni e preparazione lo consentono, parti in modo controllato e distribuisci lo sforzo senza inseguire secondi nei primi chilometri. Rivaluta il ritmo in base alle sensazioni e al percorso. Il piano non garantisce di essere pronti.'};
        else w={...rest(),title:'Fine preparazione · verifica e recupero',description:'Rivaluta le ultime settimane e definisci il prossimo obiettivo. Nessuna prova massimale improvvisata.'};
      } else if (selected.includes(j)) {
        w = j===qualitySlot ? quality(km,p,kind,distance,buildIndex) : (!taper && selected.length>1 && j===longSlot) ? long(km,p) : easy(km,p,taper?'Corsa facile breve':'Corsa facile');
      }
      const old=completed.get(date), distanceOrDuration=w.distanceKm>0?`${fmt(w.distanceKm)} km`:'—';
      return {...w,id:race.id+'_'+date,date,day:dateLabel(date),distanceOrDuration,
        completed:Boolean(old?.completed && old.type===w.type && old.title===w.title && old.distanceOrDuration===distanceOrDuration && old.description===w.description)};
    });
    offset += week.dates.length;
    return {weekNumber:i+1,theme,totalKm:dec(workouts.reduce((n,w)=>n+w.distanceKm,0)),workouts};
  });
  advice.push(planEvidenceSummary(weeks,distance).statement);
  return {source:isRace?'automatic':'local',inputSource:'profile',raceId:isRace?race.id:null,raceName:isRace?race.name:'',raceDate:race.date,startDate:today,goal:{...goal,coachProfile:cleanCoachProfile(goal.coachProfile,today)},
    planTitle:'Preparazione · '+(isRace?race.name:goal.targetDistance),coachAnalysis:advice.join(' '),
    estimatedRacePace:p.paces.estimatedRacePace,weeks};
}
