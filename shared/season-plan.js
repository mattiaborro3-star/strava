// One continuous road-running programme. All loads originate from the existing
// profile-only coach; race days replace, rather than supplement, its sessions.
import {buildFreePlan,hasRoadCoach,raceDistance,daysUntilRace,preparationWindow,dateAfter,datedWeeks} from './race-plan.js';
import {coachProfileIssue,cleanCoachProfile} from './coach-profile.js';
import {cleanRacePriority} from './coach-calendar.js';
const round=n=>Math.round(n*10)/10;
const down=n=>Math.floor(n*2)/2;
const recoveryDays=km=>km>=21?4:km>=10?2:1;
const taperDays=r=>r.priority==='A'?7:r.priority==='C'?2:4;
const kmText=km=>`${km.toLocaleString('it-IT')} km`;
export const seasonRaceEligible=(r,today)=>Boolean(r?.date>=today&&hasRoadCoach(r.distance)&&daysUntilRace(r.date,today)<=730);
export const orderedUpcomingRaces=(races,today)=>[...races].filter(r=>r.date>=today).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
export function seasonSelection(races,ids,today){
  const selected=new Set(ids||[]);
  return orderedUpcomingRaces(races,today).filter(r=>selected.has(r.id));
}
export function seasonGoalFor(races,goal){
  if(!races.length)return {...goal,raceId:null,raceName:'',raceDate:''};
  // Longest selected road distance governs endurance; a principal event at that
  // distance supplies the reference target. All individual race targets remain
  // on the corresponding event snapshots and are never combined into a pace.
  const focus=[...races].sort((a,b)=>raceDistance(b.distance)-raceDistance(a.distance)||Number(b.priority==='A')-Number(a.priority==='A')||b.date.localeCompare(a.date))[0];
  const last=[...races].sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
  return {...goal,raceId:null,raceName:'',raceDate:last.date,targetDistance:focus.distance,targetTimeOrPace:focus.target||''};
}
export function buildSeasonPlan(races,goal,today){
  const issue=coachProfileIssue(goal.coachProfile,today);if(issue)throw new Error(issue);
  if(!Array.isArray(races)||races.length<2)throw new Error('Seleziona almeno due gare per pianificare una stagione.');
  if(races.length>100||new Set(races.map(r=>r.id)).size!==races.length)throw new Error('Selezione gare non valida.');
  const ordered=[...races].sort((a,b)=>a.date.localeCompare(b.date));
  for(const r of ordered){
    if(!/^race_[A-Za-z0-9_-]+$/.test(r.id)||!seasonRaceEligible(r,today))throw new Error('Il piano stagionale supporta gare future su strada da 5 km, 10 km e mezza maratona, entro due anni.');
    preparationWindow(r.date,today);
  }
  const events=ordered.map(r=>({id:r.id,name:r.name,date:r.date,distance:r.distance,target:r.target||'',priority:cleanRacePriority(r.priority)}));
  for(let i=1;i<events.length;i++){
    const gap=daysUntilRace(events[i].date,events[i-1].date);
    if(gap<=recoveryDays(raceDistance(events[i-1].distance))+1)throw new Error('Due gare sono troppo ravvicinate per i giorni di recupero previsti. Seleziona un solo evento tra quelli ravvicinati; gli altri restano nel calendario.');
  }
  const overallGoal=seasonGoalFor(events,goal);
  const request=Math.max(1,Math.min(6,Math.round(Number(goal.daysPerWeek)||3)));
  const eventByDate=new Map(events.map(r=>[r.date,r]));
  const schedule=datedWeeks(preparationWindow(overallGoal.raceDate,today));
  if(schedule.some(w=>w.dates.filter(date=>eventByDate.has(date)).length>request))throw new Error('In una settimana ci sono più gare delle uscite disponibili. Aumenta la disponibilità solo se abituale oppure seleziona meno gare.');
  // Principal events divide the season into blocks. Each block starts from
  // the same declared base, not an assumed future improvement. The final
  // event also ends the season, even if it is secondary.
  const endpoints=events.filter((r,i)=>r.priority==='A'||i===events.length-1);
  const blocks=[];const byDate=new Map();let start=today;
  for(const endpoint of endpoints){
    const group=events.filter(r=>r.date>=start&&r.date<=endpoint.date);
    const block=buildFreePlan(seasonGoalFor(group,goal),[],start);
    blocks.push({endpoint,block});
    for(const week of block.weeks)for(const w of week.workouts)byDate.set(w.date,{...w,theme:week.theme});
    start=dateAfter(1,endpoint.date);
  }
  const base={...blocks[0].block,goal:{...overallGoal,coachProfile:cleanCoachProfile(goal.coachProfile,today)},raceDate:overallGoal.raceDate,startDate:today,estimatedRacePace:'Riferimenti diversi per ciascuna gara',weeks:schedule.map(week=>{
    const workouts=week.dates.map(date=>{const {theme,...w}=byDate.get(date);return w;});
    return {weekNumber:week.weekNumber,theme:byDate.get(week.dates[0]).theme,totalKm:round(workouts.reduce((n,w)=>n+(w.distanceKm||0),0)),workouts};
  })};
  const easy=(w,km,reason)=>km<1?rest(w,reason):{...w,type:'Lento',title:reason,distanceKm:km,distanceOrDuration:kmText(km),targetPace:'Conversazionale · RPE 3–4/10',hrZone:'Facile',description:'Uscita facile e facoltativa, solo se recuperato. Accorcia o salta la seduta in caso di affaticamento; non recuperare i km mancanti.',completed:false,seasonLocked:true};
  const rest=(w,reason)=>({...w,type:'Riposo',title:reason,distanceKm:0,distanceOrDuration:'—',targetPace:'—',hrZone:'—',description:'Recupero. Non aggiungere una corsa per recuperare gli allenamenti saltati; rivaluta come ti senti.',completed:false,seasonLocked:true});
  const weeks=base.weeks.map(week=>{
    const originalBudget=week.workouts.reduce((n,w)=>n+(w.distanceKm||0),0);
    const inWeek=week.workouts.filter(w=>eventByDate.has(w.date)).map(w=>eventByDate.get(w.date));
    let modified=week.workouts.map(w=>{
      const race=eventByDate.get(w.date);
      if(race){const km=raceDistance(race.distance),priority=race.priority||'C';return {...w,type:'Gara',title:race.name,distanceKm:km,distanceOrDuration:kmText(km),seasonRaceId:race.id,seasonLocked:true,targetPace:priority==='A'?'Sforzo sostenibile · obiettivo da rivalutare':'Sforzo controllato · non forzare il tempo',hrZone:'Non prestabilita',description:`Priorità ${race.priority||'non assegnata (approccio conservativo)'}. ${race.target?`Obiettivo dichiarato: ${race.target}. `:''}Partecipa solo se preparato e recuperato. Non è un obbligo né una garanzia di prestazione; se le condizioni non lo consentono, riduci l’obiettivo o rinuncia alla gara.`,completed:false};}
      let before=null,after=null;
      for(const r of events){const delta=daysUntilRace(w.date,r.date);if(!before&&delta<0&&-delta<=taperDays(r))before=r;if(delta>0&&delta<=recoveryDays(raceDistance(r.distance))+5)after=r;}
      if((before&&daysUntilRace(before.date,w.date)===1) || (after&&daysUntilRace(w.date,after.date)<=recoveryDays(raceDistance(after.distance))))return rest(w,after?'Recupero post-gara':'Riposo pre-gara');
      if(before||after||inWeek.length){
        if(w.type==='Riposo')return {...w,seasonLocked:true};
        const reason=after?'Ripresa facile post-gara':before?'Corsa facile · scarico':'Corsa facile · settimana gara';
        return easy(w,down((w.distanceKm||0)*(after||before?.priority==='A'?0.55:0.65)),reason);
      }
      return w;
    });
    // Race mileage counts toward the original week's budget, except that an
    // enrolled event itself is not shortened. Never add training to fill volume.
    if(inWeek.length){
      const raceKm=inWeek.reduce((n,r)=>n+raceDistance(r.distance),0);
      let available=Math.max(0,down(originalBudget-raceKm)),slots=Math.max(0,request-inWeek.length);
      modified=modified.map(w=>{
        if(w.type==='Gara'||w.type==='Riposo')return {...w,seasonLocked:true};
        if(!slots||available<1)return rest(w,'Recupero · carico gara');
        const km=Math.min(available,w.distanceKm||0);slots--;available=down(available-km);
        return easy(w,km,'Corsa facile · settimana gara');
      });
    }
    const locked=modified.some(w=>w.seasonLocked);
    return {...week,theme:inWeek.length?'Gara · recupero e scarico':locked?'Scarico / ripresa graduale':week.theme,workouts:modified.map(w=>({...w,id:`season_${w.date}`})),totalKm:round(modified.reduce((n,w)=>n+(w.distanceKm||0),0))};
  });
  const raceWarnings=[];
  for(let i=0;i<events.length;i++){
    const r=events[i],km=raceDistance(r.distance);
    if(km>goal.coachProfile.longestKm*1.35||km>goal.coachProfile.weeklyKm)raceWarnings.push(`${r.name}: distanza importante rispetto alla base dichiarata. Rivaluta la partecipazione e non forzare.`);
    if(i&&daysUntilRace(r.date,events[i-1].date)<14)raceWarnings.push('Gare ravvicinate: privilegia il recupero e valuta se partecipare a entrambe.');
  }
  const notes=[`Programma unico da oggi all’ultima gara, con ${events.length} eventi e ${blocks.length} blocchi. Le gare A chiudono un blocco; le gare B e C si inseriscono come preparazione controllata. Distanza di riferimento complessiva: ${base.goal.targetDistance}. Ogni blocco riparte dal profilo dichiarato, senza presumere miglioramenti futuri. Rivaluta la forma prima di aggiornare il programma.`, 'Le gare sostituiscono le sedute, il carico non viene sommato ad altri piani. Il volume extra delle gare non è un via libera: valuta ogni evento in base alla preparazione reale. Dopo ogni gara recupera e rivaluta prima di continuare. Il piano non garantisce il recupero e non autorizza la ripresa in presenza di dolore o malessere.', ...new Set(raceWarnings),base.coachAnalysis];
  return {...base,planTitle:'Piano stagionale',raceId:null,raceName:'',seasonRaces:events,weeks,coachAnalysis:notes.join(' ')};
}
