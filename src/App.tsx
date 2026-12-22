import React, { useState, useEffect, useMemo, useRef } from 'react';
import StravaDashboard from './StravaDashboard';
import RaceStrategy from './RaceStrategy';
import {cleanRaceStrategy} from '../shared/race-strategy.js';
import {MobileNavigation,MobileCoachTabs,MobileMore,InstallHelp} from './MobileNavigation';
import {readMetric} from '../shared/strava-display.js';
import { cleanAccountState, isIndependentActivity, isDeviceActivity, isManualShoe, legacyState, clearLegacy } from '../shared/account-state.js';
import { importDeviceFile, mergeIndependentImports } from '../shared/device-import.js';
import { isRunningActivity, runningGearId, stravaShoeId, mergeStravaShoes, shoeMileage, shoeTitle } from '../shared/strava-shoes.js';
import { coachProfileIssue } from '../shared/coach-profile.js';
import {COACH_EVIDENCE} from '../shared/coach-evidence.js';
import {recordCoachFeedback,reviewCoachPlan,proposeCoachAdaptation} from '../shared/coach-feedback.js';
import {CoachFeedbackForm,FeedbackSummary} from './CoachFeedback';
import {CoachOverview,ExampleCoach} from './CoachOverview';
import {separateCoachPlans,raceCoachGoal,setRaceCoachGoal,setRaceCoachPlan,coachPlanProgress,overlappingCoachPlans,coachPlanDeletionIssue,removeCoachPlan} from '../shared/coach-workspace.js';
import CoachCalendar,{TodayWorkout} from './CoachCalendar';
import PerformanceRecords from './PerformanceRecords';
import {SeasonLaunch,SeasonRacePicker,SeasonMilestones} from './SeasonPlanner';
import {buildSeasonPlan,seasonSelection,seasonGoalFor,seasonRaceEligible,orderedUpcomingRaces} from '../shared/season-plan.js';
import {addPerformanceRecord,profileFromPerformance} from '../shared/coach-records.js';
import {calendarPlans,chooseCalendarPlan,cleanRacePriority,priorityText,moveCalendarWorkout,toggleCalendarCompleted} from '../shared/coach-calendar.js';
import { localDate, daysUntilRace, goalForRace, buildRacePlan, dateAfter, preparationWindow, buildFreePlan, requiresCoachProfile, hasRoadCoach } from '../shared/race-plan.js';
import {
  Activity,
  Calendar,
  CalendarDays,
  TrendingUp,
  Award,
  Zap,
  RefreshCw,
  CheckCircle2,
  Circle,
  Settings,
  Plus,
  Download,
  Upload,
  Flame,
  Heart,
  Mountain,
  Clock,
  ChevronRight,
  ChevronDown,
  Sparkles,
  AlertCircle,
  Sliders,
  BarChart2,
  ExternalLink,
  Trash2,
  Edit3,
  FileText,
  Compass,
  Play,
  ShieldCheck,
  Sun,
  Moon
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  PieChart,
  Pie
} from 'recharts';

// ============================================================================
// DATASET INIZIALE REALISTICO (FALLBACK STRAVA & DEMO)
// ============================================================================


// ============================================================================
// UTILITY DI FORMATTAZIONE E CALCOLO METRICHE RUNNING
// ============================================================================
const formatPace = (distanceMeters, movingTimeSeconds) => {
  if (!distanceMeters || !movingTimeSeconds) return '--:--';
  const km = distanceMeters / 1000;
  const paceSecondsPerKm = movingTimeSeconds / km;
  const rounded = Math.round(paceSecondsPerKm);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

const getPaceSeconds = (distanceMeters, movingTimeSeconds) => {
  if (!distanceMeters || !movingTimeSeconds) return 0;
  return movingTimeSeconds / (distanceMeters / 1000);
};

const formatDuration = (seconds) => {
  if (!seconds) return '0m';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.round(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s}s`;
};

const formatDateIT = (isoString) => {
  try {
    const d = new Date(isoString);
    return d.toLocaleDateString('it-IT', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return isoString;
  }
};

// Calcola TRIMP semplificato (Training Impulse)
const calculateTRIMP = (activity, maxHR = 190, restHR = 50) => {
  const durationMin = (activity.moving_time || 0) / 60;
  const avgHR = activity.average_heartrate;
  if (!avgHR || activity.durationBasis==='elapsed' || maxHR<=restHR) return null;
  const hrReserve = Math.max(0.1, Math.min(1, (avgHR - restHR) / (maxHR - restHR)));
  return Math.round(durationMin * hrReserve * 0.64 * Math.exp(1.92 * hrReserve));
};

// ============================================================================
// CHIAMATA API GEMINI CON EXPONENTIAL BACKOFF
// ============================================================================
async function apiJson(response) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (response.status === 404 || response.ok) {
      throw new Error('Backend non pubblicato o percorso API errato. Verifica /api/health e la Root Directory di Vercel.');
    }
    throw new Error(`Backend non raggiungibile (HTTP ${response.status}). Controlla il deployment Vercel.`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error('Risposta API non valida. Controlla i log del backend.');
  }
}

function PrivacyInfo(){
  return <details className="text-sm text-slate-400 mt-4"><summary className="cursor-pointer">Privacy e gestione dei dati (beta)</summary><div className="space-y-2 mt-2"><p>Accedendo autorizzi RunCoach a leggere le tue corse e le scarpe associate. Le informazioni Strava sono mostrate nel tuo profilo durante la sessione, senza inviarle a Gemini. Il database conserva l'identificativo atleta, le attività indipendenti (manuali o file originali del dispositivo), le scarpe manuali, le gare, il profilo di allenamento dichiarato, i piani e i feedback facoltativi sulle sedute. Il coach non usa le attività Strava e non invia il profilo a modelli AI esterni.</p><p>Puoi uscire dal tuo account oppure cancellare i dati salvati nella sezione Account. Per revocare l'autorizzazione, accedi alle <a className="underline" href="https://www.strava.com/settings/apps" target="_blank" rel="noreferrer">app collegate Strava</a>. Per il lancio pubblico sarà pubblicata l'informativa completa.</p></div></details>;
}
async function accountRequest(path,id,body){
  const res=await fetch(path,{cache:'no-store',method:body===undefined?'GET':'POST',headers:{'X-RunCoach-Account':String(id),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await apiJson(res);
  if(!res.ok){const e=new Error(data.error||'Errore account');e.status=res.status;throw e;}
  return data;
}
export default function App(){
  const [account,setAccount]=useState(null);
  const [status,setStatus]=useState('loading');
  const [error,setError]=useState('');
  async function load(){
    setStatus('loading');setError('');
    try{
      const response=await fetch('/api/strava/status',{cache:'no-store'});
      const data=await apiJson(response);
      if(!response.ok)throw new Error(data.error||'Sessione non disponibile.');
      const params=new URLSearchParams(location.search);
      if(params.get('strava')==='error')setError('Collegamento Strava non riuscito: '+(params.get('reason')||'accesso negato'));
      if(params.has('strava'))history.replaceState({},'',location.pathname);
      if(!data.connected||!data.athlete?.id){setAccount(null);setStatus('login');return;}
      const id=String(data.athlete.id);
      const saved=await accountRequest('/api/account/state',id);
      if(saved.athleteId!==id)throw new Error('Identità non corrispondente.');
      setAccount({athlete:data.athlete,...saved});setStatus('ready');
    }catch(e){setAccount(null);setStatus('error');setError(e.message);}
  }
  useEffect(()=>{load();},[]);
  const startLogin=async()=>{
    setError('');
    try{const response=await fetch('/api/strava/auth');const data=await apiJson(response);if(!response.ok||!data.url)throw new Error(data.error||'Autorizzazione non disponibile.');location.assign(data.url);}
    catch(e){setError(e.message);}
  };
  if(status==='ready'&&account)return <AccountDashboard key={account.athlete.id} account={account} onSessionLost={load}/>;
  return <div className="app-login min-h-screen bg-[#0B0D11] text-slate-100 flex items-center justify-center p-5"><div className="max-w-md w-full bg-[#141820] border border-slate-800 rounded-2xl p-7 space-y-5"><div className="flex items-center gap-3"><div className="rounded-xl p-3 bg-[#FC4C02]"><Activity className="w-6 h-6"/></div><div><h1 className="text-2xl font-extrabold">RunCoach <span className="text-[#FC4C02]">AI</span></h1><p className="text-sm text-slate-400">Il tuo spazio di allenamento</p></div></div>{status==='loading'?<p className="text-sm text-slate-400">Verifica della sessione e del database…</p>:<><p className="text-sm text-slate-300">Accedi con il tuo account Strava per trovare gare, scarpe e piani personali anche da un altro dispositivo.</p>{error&&<p role="alert" className="text-sm text-red-400">{error}</p>}{status==='error'?<div className="flex flex-col gap-2"><button onClick={load} className="rounded-xl bg-[#FC4C02] p-3 font-bold">Riprova</button><button onClick={async()=>{try{await fetch('/api/strava/disconnect',{method:'POST'});}finally{location.reload();}}} className="rounded-xl border p-3">Esci dalla sessione</button></div>:<button onClick={startLogin} className="w-full rounded-xl bg-[#FC4C02] p-3 font-bold">Connetti Strava</button>}<PrivacyInfo/><div className="mobile-only"><InstallHelp bgCard="border-slate-800"/></div></>}</div></div>;
}
function AccountDashboard({account,onSessionLost}) {
  const accountId=String(account.athlete.id);
  const athleteName=[account.athlete.firstname,account.athlete.lastname].filter(Boolean).join(' ')||'Atleta';
  const initial=useMemo(()=>separateCoachPlans(account.state||{},dateAfter(28)),[account.state]);
  // Tema UI (Dark di default per estetica sportiva moderna stile Strava/Garmin)
  const [darkMode, setDarkMode] = useState(true);

  // Navigazione a schede
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedRaceId,setSelectedRaceId]=useState(null);
  useEffect(()=>{
    if(window.matchMedia?.('(max-width: 767px)').matches)window.scrollTo({top:0,behavior:'auto'});
  },[activeTab,selectedRaceId]);
  useEffect(()=>{
    document.documentElement.style.colorScheme=darkMode?'dark':'light';
    const meta=document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content',darkMode?'#0B0D11':'#ffffff');
    return ()=>{document.documentElement.style.colorScheme='dark';meta?.setAttribute('content','#0B0D11');};
  },[darkMode]);
  const [races, setRaces] = useState(initial.races||[]);
  const [calendarPlanKey,setCalendarPlanKey]=useState(initial.calendarPlanKey||null);
  const [performanceRecords,setPerformanceRecords]=useState(initial.performanceRecords||[]);
  const [shoes, setShoes] = useState(initial.shoes||[]);
  const [newRace, setNewRace] = useState({ name: '', date: '', distance: '10K', target: '', priority:'' });
  const [newShoe, setNewShoe] = useState({ brand: '', model: '', firstUse: new Date().toISOString().slice(0,10), initialKm: '0', lifespanKm: '700' });
  const [selectedShoeId, setSelectedShoeId] = useState('');

  // Stato Attività Strava
  const [activities,setActivities]=useState(initial.activities||[]);
  const [runTotals,setRunTotals]=useState(null);
  const [runTotalsUnavailable,setRunTotalsUnavailable]=useState(false);
  const [pageLimited,setPageLimited]=useState(false);
  const [showIndependent,setShowIndependent]=useState(false);
  const [activityFilter,setActivityFilter]=useState('all');
  const [importing,setImporting]=useState(false);
  const [importFeedback,setImportFeedback]=useState('');
  const [syncError,setSyncError]=useState('');
  const importInput=useRef(null);
  const [stravaConfig,setStravaConfig]=useState({athleteName,isConnected:true,lastSync:null});

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotification, setSyncNotification] = useState(null);

  // Stato Modale Aggiunta Attività Manuale
  const [showAddModal, setShowAddModal] = useState(false);
  const [newActivity, setNewActivity] = useState({
    name: '',
    date: new Date().toISOString().split('T')[0],
    distanceKm: '',
    durationMin: '',
    elevation: '',
    avgHr: '',
    cadence: '',
    workoutType: 'Lento'
  });

  // Stato Generatore Piano AI
  const [freeGoal, setFreeGoal] = useState(() => ({
    targetDistance: '10K',
    targetTimeOrPace: '',
    daysPerWeek: 4,
    preferredDays: [] as number[],
    preferredLongDay: null as number | null,
    focus: 'Velocità e soglia anaerobica',
    maxHr: 190,
    ...initial.goalConfig,
    raceDate:initial.goalConfig?.raceDate||dateAfter(28)
  }));

  const [freePlan,setFreePlan]=useState(initial.trainingPlan||null);
  const [seasonPlan,setSeasonPlan]=useState(initial.seasonPlan||null);
  const [seasonDraft,setSeasonDraft]=useState(initial.seasonPlan?.goal||null);
  const [seasonIds,setSeasonIds]=useState(initial.seasonPlan?.seasonRaces?.map(r=>r.id)||[]);
  const selectedSeason=activeTab==='race_planner'&&selectedRaceId==='season';
  const selectedSeasonRaces=seasonSelection(races,seasonIds,localDate());
  const selectedRace=activeTab==='race_planner'?races.find(r=>r.id===selectedRaceId):null;
  const goalConfig=selectedSeason?seasonGoalFor(selectedSeasonRaces,{...freeGoal,...seasonDraft,coachProfile:freeGoal.coachProfile,maxHr:freeGoal.maxHr}):selectedRace?raceCoachGoal(selectedRace,freeGoal):freeGoal;
  const trainingPlan=selectedSeason?seasonPlan:selectedRace?selectedRace.plan||null:freePlan;
  const setGoalConfig=update=>{
    if(selectedSeason)setSeasonDraft(typeof update==='function'?update(goalConfig):update);
    else if(selectedRace)setRaces(prev=>setRaceCoachGoal(prev,selectedRace.id,update,freeGoal));
    else setFreeGoal(update);
  };
  const setTrainingPlan=update=>{
    if(selectedSeason)setSeasonPlan(update);
    else if(selectedRace)setRaces(prev=>setRaceCoachPlan(prev,selectedRace.id,update));
    else setFreePlan(update);
  };

  let preparation = null;
  try { preparation = preparationWindow(goalConfig.raceDate); } catch { /* Invalid/expired date: require selection. */ }

  const isGeneratingPlan=false;
  const [planError,setPlanError]=useState(null);
  const [feedbackOpenId,setFeedbackOpenId]=useState(null);
  const coachToday=localDate();
  const coachReview=useMemo(()=>reviewCoachPlan(trainingPlan,coachToday),[trainingPlan,coachToday]);
  const coachProposal=useMemo(()=>proposeCoachAdaptation(trainingPlan,coachToday),[trainingPlan,coachToday]);
  const allPlans=useMemo(()=>[freePlan,seasonPlan,...races.map(r=>r.plan)].filter(Boolean),[freePlan,seasonPlan,races]);
  const pausedPlans=useMemo(()=>allPlans.filter(p=>reviewCoachPlan(p,coachToday).mode==='pause'),[allPlans,coachToday]);
  const coachPaused=pausedPlans.length>0;
  const otherPlanPaused=coachPaused&&coachReview.mode!=='pause';
  const overlapping=overlappingCoachPlans(allPlans,coachToday);
  const calendarEntries=useMemo(()=>calendarPlans(freePlan,races,seasonPlan),[freePlan,races,seasonPlan]);
  const calendarPrimary=chooseCalendarPlan(calendarEntries,calendarPlanKey,coachToday);
  const pausedCalendarEntries=calendarEntries.filter(e=>pausedPlans.includes(e.plan));
  const [expandedWeek,setExpandedWeek]=useState(1);
  const [cloudStatus,setCloudStatus]=useState('saved');
  const [cloudError,setCloudError]=useState('');
  const [migration,setMigration]=useState(()=>account.revision===0?legacyState(localStorage,athleteName):null);
  const migrationPending=useRef(false);
  const snapshot=JSON.stringify(cleanAccountState({activities,shoes,races,goalConfig:freeGoal,trainingPlan:freePlan,seasonPlan,calendarPlanKey,performanceRecords}));
  const current=useRef(snapshot);current.current=snapshot;
  const lastSaved=useRef(snapshot);
  const revision=useRef(account.revision);
  const pending=useRef(null);
  const stopped=useRef(false);
  async function persist(){
    if(pending.current)return pending.current;
    if(stopped.current)return false;
    if(lastSaved.current===current.current)return true;
    const job=async()=>{
      setCloudStatus('saving');setCloudError('');
      try{
        while(lastSaved.current!==current.current&&!stopped.current){
          const sent=current.current;
          const saved=await accountRequest('/api/account/state',accountId,{revision:revision.current,state:JSON.parse(sent)});
          if(saved.athleteId!==accountId)throw new Error('Identità non corrispondente.');
          revision.current=saved.revision;lastSaved.current=sent;
          if(migrationPending.current){clearLegacy(localStorage);migrationPending.current=false;setMigration(null);}
        }
        setCloudStatus('saved');return true;
      }catch(e){setCloudStatus('error');setCloudError(e.message);return false;}
    };
    pending.current=job();try{return await pending.current;}finally{pending.current=null;}
  }
  useEffect(()=>{
    if(snapshot===lastSaved.current)return;
    setCloudStatus('dirty');
    const timer=setTimeout(()=>persist(),500);
    return ()=>clearTimeout(timer);
  },[snapshot]);
  useEffect(()=>{
    const before=e=>{if(lastSaved.current!==current.current){e.preventDefault();e.returnValue='';}};
    const check=async()=>{try{const data=await apiJson(await fetch('/api/strava/status',{cache:'no-store'}));if(!data.connected||String(data.athlete?.id)!==accountId){stopped.current=true;location.reload();}}catch{}};
    window.addEventListener('beforeunload',before);window.addEventListener('focus',check);
    return()=>{window.removeEventListener('beforeunload',before);window.removeEventListener('focus',check);};
  },[accountId]);
  const migrate=()=>{
    if(!migration||revision.current!==0||!window.confirm('Confermi che gare, corse manuali e scarpe locali ti appartengano? I vecchi piani e i dati importati da Strava non saranno migrati.'))return;
    migrationPending.current=true;
    setRaces(migration.races);setShoes(migration.shoes);setActivities(prev=>[...migration.activities,...prev.filter(a=>a.stravaId)]);
    setFreeGoal(prev=>({...prev,...migration.goalConfig,raceId:null,raceName:'',raceDate:migration.goalConfig.raceDate||dateAfter(28)}));setFreePlan(null);
    setMigration(null);
  };
  const logout=async()=>{
    if(!(await persist())&&!window.confirm('Modifiche non salvate. Uscire comunque?'))return;
    stopped.current=true;
    try{await accountRequest('/api/strava/disconnect',accountId,{});location.reload();}
    catch(e){stopped.current=false;triggerNotice('error',e.message);}
  };
  const deleteAccount=async()=>{
    if(!window.confirm('Eliminare definitivamente attività manuali, scarpe, gare e piani salvati nel database?'))return;
    stopped.current=true;
    if(pending.current)await pending.current;
    try{await accountRequest('/api/account/delete',accountId,{});if(legacyState(localStorage,athleteName))clearLegacy(localStorage);location.reload();}
    catch(e){stopped.current=false;triggerNotice('error',e.message);}
  };

  // Helper per notifiche toast
  const triggerNotice = (type, message) => {
    setSyncNotification({ type, message });
    setTimeout(() => setSyncNotification(null), 5000);
  };

  // ==========================================================================
  // SINCRONIZZAZIONE REALE CON STRAVA API V3 + FALLBACK INTELLIGENTE
  // ==========================================================================
  const connectStrava = async () => {
    try {
      const response = await fetch('/api/strava/auth');
      const data = await apiJson(response);
      if (!response.ok || !data.url) throw new Error(data.error || 'Backend OAuth non configurato.');
      window.location.assign(data.url);
    } catch (error) {
      triggerNotice('error', error.message || 'Impossibile avviare il collegamento Strava.');
    }
  };

  // The account is verified and cloud state loaded before this dashboard mounts.
  useEffect(()=>{handleSyncStrava();},[]);

  const handleSyncStrava = async () => {
    setIsSyncing(true);setSyncError('');
    try {
      const response = await fetch('/api/strava/activities',{cache:'no-store',headers:{'X-RunCoach-Account':accountId}});
      const payload = await apiJson(response);
      if (response.status === 401) {
        stopped.current=true; onSessionLost();
        throw new Error(payload.error || 'Collega prima il tuo account Strava con il pulsante “Connetti Strava”.');
      }
      if (!response.ok) throw new Error(payload.error || 'Errore durante la sincronizzazione Strava.');
      if(String(payload.athlete?.id)!==accountId)throw new Error('Account cambiato. Ricarica la pagina.');
      const runActivities = (payload.activities || []).filter(isRunningActivity).map((act) => ({
        id: `strava_${act.id}`, stravaId: String(act.id), name: act.name, start_date: act.start_date,
        distance: act.distance, moving_time: act.moving_time, average_speed:act.average_speed, total_elevation_gain: readMetric(act.total_elevation_gain),
        average_heartrate: readMetric(act.average_heartrate), max_heartrate: readMetric(act.max_heartrate),
        average_cadence: readMetric(act.average_cadence), type: 'Run', sport_type: act.sport_type,
        gear_id: runningGearId(act), workout_type: 'Corsa Strava'
      }));
      setRunTotals(payload.runTotals||null);setRunTotalsUnavailable(Boolean(payload.runTotalsUnavailable));setPageLimited(Boolean(payload.pageLimited));
      setActivities(prev=>[...prev.filter(isIndependentActivity),...runActivities.map(a=>({...a,shoeId:a.gear_id?stravaShoeId(a.gear_id):null}))].sort((a,b)=>new Date(b.start_date)-new Date(a.start_date)));
      setShoes(prev=>mergeStravaShoes(prev.filter(isManualShoe),runActivities,payload.gear||[]));
      setStravaConfig((prev) => ({ ...prev, isConnected: true, lastSync: new Date().toISOString(), athleteName: payload.athlete?.firstname ? `${payload.athlete.firstname} ${payload.athlete.lastname || ''}`.trim() : 'Account Strava collegato' }));
      const pairCount = new Set(runActivities.map(a => a.gear_id).filter(Boolean)).size;
      const unavailable = payload.gearUnavailable?.length || 0;
      triggerNotice('success', `Sincronizzate ${runActivities.length} corse e ${pairCount} paia da Strava.${unavailable ? ' Alcuni dettagli delle scarpe non sono disponibili: riprova più tardi.' : ''}`);
    } catch (error) {
      setSyncError(error.message||'Errore durante la sincronizzazione.');
      triggerNotice('error', error.message || 'Errore durante la sincronizzazione.');
    } finally { setIsSyncing(false); }
  };

  // ==========================================================================
  // IMPORT / EXPORT JSON, GPX, TCX
  // ==========================================================================
  const handleManualImport = async e => {
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    try{
      if(file.size>1200000)throw new Error('File troppo grande.');
      const parsed=JSON.parse(await file.text());
      if(!Array.isArray(parsed)||!parsed.every(isIndependentActivity))throw new Error('Importa solo JSON di corse indipendenti esportate da RunCoach.');
      if(!window.confirm('Confermi che il JSON proviene da un tuo export RunCoach con sole attività indipendenti, non da Strava?'))return;
      const accepted=cleanAccountState({activities:parsed}).activities;
      if(!accepted.length||accepted.length!==parsed.length)throw new Error('Dati JSON mancanti o non validi.');
      if(activities.filter(isIndependentActivity).length+accepted.filter(a=>!activities.some(b=>a.id===b.id)).length>2000)throw new Error('Limite di 2000 attività indipendenti raggiunto.');
      setActivities(prev=>mergeIndependentImports(prev,accepted).activities);
      triggerNotice('success',`Corse indipendenti importate: ${accepted.length}`);
    }catch(error){triggerNotice('error',error.message);}
  };
  const handleDeviceImport=async e=>{
    const files=Array.from(e.target.files||[]) as File[];e.target.value='';if(!files.length||importing)return;
    if(files.length>30){setImportFeedback('Seleziona al massimo 30 file alla volta.');return;}
    if(!window.confirm('Confermi che sono file originali delle tue corse, esportati direttamente dal dispositivo o da una piattaforma che ne autorizza l’uso in RunCoach (non esportazioni Strava)? Verranno salvati nel tuo account solo i riepiloghi, non il percorso GPS.'))return;
    setImporting(true);setImportFeedback('');
    try{
      const parsed=[],errors=[];
      for(const file of files){try{parsed.push(...await importDeviceFile(file));}catch(err){errors.push(file.name+': '+err.message);}}
      if(stopped.current)return;
      if(parsed.length>2000)throw new Error('Troppi riepiloghi, seleziona meno file.');
      const accepted=cleanAccountState({activities:parsed}).activities;
      if(accepted.length!==parsed.length)throw new Error('Riepiloghi non validi.');
      const next=mergeIndependentImports(activities,accepted);
      if(next.activities.filter(isIndependentActivity).length>2000)throw new Error('Limite di 2000 attività indipendenti raggiunto. Riduci il numero di file.');
      setActivities(prev=>mergeIndependentImports(prev,accepted).activities);
      const message=`${next.added} corse aggiunte · ${next.duplicates} doppioni ignorati`+(errors.length?` · ${errors.length} file non importati: ${errors.join('; ')}`:'');
      setImportFeedback(message);triggerNotice(errors.length?'error':'success',message);
    }catch(err){setImportFeedback(err.message);triggerNotice('error',err.message);}
    finally{setImporting(false);}
  };
  const handleExportJSON = () => {
    const dataStr = JSON.stringify(activities.filter(isIndependentActivity), null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `runcoach_corse_indipendenti_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    triggerNotice('success', 'Storico attività esportato in formato JSON.');
  };

  // ==========================================================================
  // AGGIUNTA MANUALE ATTIVITÀ
  // ==========================================================================
  const handleAddManualActivity = (e) => {
    e.preventDefault();
    const distMeters = Math.round(Number(newActivity.distanceKm)*1000);
    const timeSec = Math.round(Number(newActivity.durationMin)*60);
    if(!(distMeters>0&&distMeters<=500000&&timeSec>0&&timeSec<=172800)){triggerNotice('error','Inserisci distanza e durata reali e valide.');return;}
    if(activities.filter(isIndependentActivity).length>=2000){triggerNotice('error','Limite di 2000 attività raggiunto.');return;}

    const created = {
      id: `manual_${crypto.randomUUID()}`,
      name: newActivity.name.trim() || `Corsa ${newActivity.workoutType}`,
      start_date: new Date(newActivity.date).toISOString(),
      distance: distMeters,
      moving_time: timeSec,
      total_elevation_gain: parseInt(newActivity.elevation || 0, 10),
      average_heartrate: parseInt(newActivity.avgHr || 0, 10),
      max_heartrate: 0,
      average_cadence: parseInt(newActivity.cadence || 0, 10),
      type: 'Run',
      workout_type: newActivity.workoutType,
      perceived_exertion: 6,
      shoeId: selectedShoeId || null
    };

    setActivities((prev) => [created, ...prev]);
    setSelectedShoeId('');
    setShowAddModal(false);
    setNewActivity({
      name: '',
      date: new Date().toISOString().split('T')[0],
      distanceKm: '',
      durationMin: '',
      elevation: '',
      avgHr: '',
      cadence: '',
      workoutType: 'Lento'
    });
    triggerNotice('success', 'Nuova attività aggiunta allo storico!');
  };

  const handleDeleteActivity = (id) => {
    setActivities((prev) => prev.filter((a) => a.id !== id));
    triggerNotice('success', id.startsWith('strava_')?'Corsa rimossa dalla vista. Sarà ricaricata alla prossima sincronizzazione.':'Attività indipendente rimossa.');
  };

  const assignShoeToActivity = (activity, nextShoeId) => {
    if (activity.stravaId) {
      triggerNotice('error', 'Modifica le scarpe della corsa su Strava e poi sincronizza.');
      return;
    }
    setActivities(prev => prev.map(item => item.id === activity.id ? { ...item, shoeId: nextShoeId || null } : item));
  };

  const realActivities = () => activities.filter(isIndependentActivity);

  const hasSavedFeedback=plan=>Boolean(plan?.weeks?.some(w=>w.workouts?.some(x=>x.feedback)));
  const canReplaceCoachPlan=(plan)=>{
    if(coachPaused || reviewCoachPlan(plan,coachToday).mode==='pause'){
      triggerNotice('error','Prima di creare un nuovo piano rivaluta il feedback di interruzione. Il coach non può autorizzare la ripresa.');
      return false;
    }
    return !hasSavedFeedback(plan)||window.confirm('Rigenerare il piano sostituisce le sedute e i feedback di quel piano. Vuoi continuare? Per mantenerli, usa la valutazione del recupero.');
  };
  const deleteCurrentCoachPlan=()=>{
    const key=selectedSeason?'season':selectedRace?.id||'free';
    try {
      const next=removeCoachPlan({trainingPlan:freePlan,seasonPlan,races,goalConfig:freeGoal,calendarPlanKey},key,coachToday);
      if(!window.confirm(`Eliminare ${selectedSeason?'il piano stagionale':selectedRace?'il piano di '+selectedRace.name:'il piano libero'}? Verranno rimossi sedute, progressi e feedback di questo piano. La gara, il profilo e gli altri piani resteranno invariati. L’operazione è definitiva.`))return;
      if(key==='free')setFreePlan(next.trainingPlan);
      else if(key==='season')setSeasonPlan(null);
      else setRaces(next.races);
      setCalendarPlanKey(next.calendarPlanKey);
      setFeedbackOpenId(null);setPlanError(null);setExpandedWeek(1);
      triggerNotice('success','Piano eliminato. Il calendario è stato aggiornato.');
    } catch(error) {triggerNotice('error',error.message);}
  };
  const racePlanWithSource = (race, goal, previous = null) => {
    const plan = buildRacePlan(race,realActivities(),goal,localDate(),previous);
    return {...plan,inputSource:plan.inputSource || (realActivities().some(isDeviceActivity)?'independent':'manual')};
  };
  const navigate = tab => {
    setFeedbackOpenId(null);setPlanError(null);setExpandedWeek(1);
    setSelectedRaceId(null);setActiveTab(tab);
  };
  const openRace = race => {
    setFeedbackOpenId(null);setPlanError(null);setExpandedWeek(1);
    setSelectedRaceId(race.id);setActiveTab('race_planner');
  };
  const openSeason=()=>{
    setFeedbackOpenId(null);setPlanError(null);setExpandedWeek(1);
    if(!seasonPlan&&!seasonIds.length)setSeasonIds(orderedUpcomingRaces(races,coachToday).filter(r=>seasonRaceEligible(r,coachToday)).map(r=>r.id));
    setSelectedRaceId('season');setActiveTab('race_planner');
  };
  const openCalendarPlan=(key,date)=>{
    const entry=calendarEntries.find(e=>e.key===key);
    if(key==='free')navigate('planner');
    else if(key==='season')openSeason();
    else {const race=races.find(r=>r.id===key);if(!race)return;openRace(race);}
    const week=entry?.plan?.weeks?.find(w=>w.workouts.some(x=>x.date===date));
    if(week)setExpandedWeek(week.weekNumber);
  };
  const changeRacePriority=(id,value)=>setRaces(prev=>prev.map(r=>r.id===id?{...r,priority:cleanRacePriority(value)}:r));
  const changeCalendarPlan=(key,update,message)=>{
    const entry=calendarEntries.find(e=>e.key===key);
    if(!entry)throw new Error('Il piano non è più disponibile.');
    const plan=update(entry.plan);
    if(key==='free')setFreePlan(plan);
    else if(key==='season')setSeasonPlan(plan);
    else setRaces(prev=>setRaceCoachPlan(prev,key,plan));
    triggerNotice('success',message);
  };
  const calendarFeedback=(key,id,value)=>changeCalendarPlan(key,p=>recordCoachFeedback(p,id,value,coachToday),'Feedback salvato nel piano.');
  const calendarComplete=(key,date)=>changeCalendarPlan(key,p=>toggleCalendarCompleted(p,date,coachToday),'Completamento aggiornato.');
  const calendarAdapt=key=>{
    if(coachPaused)throw new Error('Rivaluta prima il feedback di interruzione.');
    changeCalendarPlan(key,p=>{const proposal=proposeCoachAdaptation(p,coachToday);if(!proposal||proposal.mode!=='reduce')throw new Error('Non è più disponibile una proposta di recupero.');return proposal.plan;},'Proposta di recupero applicata al piano scelto.');
  };
  const calendarMove=(key,from,to)=>{
    if(calendarPrimary?.key!==key)throw new Error('Scegli il piano da seguire prima di spostare la seduta.');
    changeCalendarPlan(key,p=>moveCalendarWorkout(p,from,to,coachToday,coachPaused),'Seduta spostata nel calendario.');
  };
  const showRacePlan = (race, regenerate = false) => {
    openRace(race);
    // Opening any saved plan is read-only, even for past races. Regeneration
    // is an explicit action and must never replace a different plan.
    if(!regenerate)return;
    try {
      if(!canReplaceCoachPlan(race.plan))return;
      const goal = goalForRace(race,raceCoachGoal(race,freeGoal));
      if(requiresCoachProfile(goal)){
        setPlanError(coachProfileIssue(goal.coachProfile));
        return;
      }
      const plan = racePlanWithSource(race,goal,race.plan);
      setRaces(prev=>setRaceCoachPlan(setRaceCoachGoal(prev,race.id,goal,freeGoal),race.id,plan));
      triggerNotice('success','Piano e consigli creati per la gara.');
    } catch (error) { setPlanError(error.message); }
  };

  const addRace = e => {
    e.preventDefault();
    if (!newRace.name.trim() || !newRace.date) return;
    try {
      const race = {...newRace,name:newRace.name.trim(),id:`race_${Date.now()}_${Math.random().toString(36).slice(2,8)}`};
      preparationWindow(race.date,coachToday);
      setRaces(prev=>[...prev,{...race,plan:null}].sort((a,b)=>a.date.localeCompare(b.date)));
      setNewRace({name:'',date:'',distance:'10K',target:'',priority:''});
      triggerNotice('success','Gara aggiunta al calendario. Potrai scegliere quando generare il piano in Allenatore gara.');
    } catch (error) { triggerNotice('error', error.message); }
  };

  // ==========================================================================
  // CALCOLO KPI E DATI GRAFICI ANALITICI
  // ==========================================================================
  const analytics = useMemo(() => {
    const sorted = activities.filter(isIndependentActivity).sort(
      (a, b) => new Date(b.start_date) - new Date(a.start_date)
    );

    const totalDistanceKm = sorted.reduce((acc, a) => acc + a.distance / 1000, 0);
    const totalTimeSec = sorted.reduce((acc, a) => acc + a.moving_time, 0);
    const totalElevation = sorted.reduce((acc, a) => acc + (a.total_elevation_gain || 0), 0);
    const measured=sorted.filter(a=>a.average_heartrate>0);
    const avgHr=measured.length?Math.round(measured.reduce((sum,a)=>sum+a.average_heartrate,0)/measured.length):null;

    const avgPaceFormatted = formatPace(totalDistanceKm*1000,totalTimeSec);
    const hasElapsed=sorted.some(a=>a.durationBasis==='elapsed');

    // Calcolo ACWR (Acute:Chronic Workload Ratio)
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const twentyEightDaysAgo = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000);

    // ACWR semplificato su finestre temporali reali: carico 7 giorni / media settimanale dei 28 giorni.
    const acuteLoad = sorted.filter((act) => new Date(act.start_date) >= sevenDaysAgo && new Date(act.start_date) <= now)
      .reduce((sum, act) => sum + (calculateTRIMP(act, goalConfig.maxHr)||0), 0);
    const chronic28d = sorted.filter((act) => new Date(act.start_date) >= twentyEightDaysAgo && new Date(act.start_date) <= now)
      .reduce((sum, act) => sum + (calculateTRIMP(act, goalConfig.maxHr)||0), 0);
    const chronicLoadAvg = chronic28d / 4;
    const coverage=measured.filter(a=>a.durationBasis!=='elapsed'&&new Date(a.start_date)>=twentyEightDaysAgo&&new Date(a.start_date)<=now);
    const acwr = coverage.length>=4&&chronicLoadAvg>0 ? Number((acuteLoad / chronicLoadAvg).toFixed(2)) : null;

    // Chilometraggio ultimi 7 / 30 giorni (o ultimi batch)
    const last4RunsKm = sorted
      .slice(0, 4)
      .reduce((acc, a) => acc + a.distance / 1000, 0)
      .toFixed(1);

    // Dati per grafico andamento chilometri e passo per uscita
    const chartRuns = [...sorted]
      .slice(0, 10)
      .reverse()
      .map((act) => {
        const paceMin = Number((getPaceSeconds(act.distance, act.moving_time) / 60).toFixed(2));
        return {
          date: formatDateIT(act.start_date),
          name: act.name,
          km: Number((act.distance / 1000).toFixed(1)),
          pace: paceMin,
          paceStr: formatPace(act.distance, act.moving_time),
          hr: act.average_heartrate || null,
          trimp: calculateTRIMP(act, goalConfig.maxHr)
        };
      });

    // Distribuzione Zone Cardiache / Ritmi (Z1 - Z5)
    const zonesCount = [
      { zone: 'Z1 Recupero', desc: '< 65% FCmax', minutes: 0, color: '#94a3b8' },
      { zone: 'Z2 Aerobico', desc: '65-75% FCmax', minutes: 0, color: '#3b82f6' },
      { zone: 'Z3 Tempo/Medio', desc: '76-84% FCmax', minutes: 0, color: '#10b981' },
      { zone: 'Z4 Soglia', desc: '85-91% FCmax', minutes: 0, color: '#f59e0b' },
      { zone: 'Z5 VO2Max', desc: '> 91% FCmax', minutes: 0, color: '#FC4C02' }
    ];

    sorted.forEach((act) => {
      if(!act.average_heartrate||act.durationBasis==='elapsed')return;
      const hrRatio = act.average_heartrate / goalConfig.maxHr;
      const mins = Math.round(act.moving_time / 60);
      if (hrRatio < 0.65) zonesCount[0].minutes += mins;
      else if (hrRatio < 0.76) zonesCount[1].minutes += mins;
      else if (hrRatio < 0.85) zonesCount[2].minutes += mins;
      else if (hrRatio < 0.91) zonesCount[3].minutes += mins;
      else zonesCount[4].minutes += mins;
    });

    return {
      sorted,
      totalDistanceKm: totalDistanceKm.toFixed(1),
      last4RunsKm,
      totalElevation,
      avgHr,hasElapsed,
      avgPaceFormatted,
      acwr,
      chartRuns,
      zonesCount
    };
  }, [activities, goalConfig.maxHr]);

  // ==========================================================================
  // GENERAZIONE LOCALE DEL PIANO
  // ==========================================================================
  const updateCoachProfile=(field,value)=>setFreeGoal(p=>({...p,coachProfile:{...(p.coachProfile || {}),[field]:value}}));
  const addRecord=value=>{const next=addPerformanceRecord(performanceRecords,value,coachToday);setPerformanceRecords(next);triggerNotice('success','Prestazione salvata nello storico.');};
  const useRecord=record=>{const profile=profileFromPerformance(freeGoal.coachProfile,record,coachToday);setFreeGoal(p=>({...p,coachProfile:profile}));triggerNotice('success','Riferimento aggiornato. I piani esistenti restano invariati.');};

  const generateAITrainingPlan=()=>{
    if(!canReplaceCoachPlan(freePlan))return;
    setFeedbackOpenId(null);
    setPlanError(null);
    try{if(requiresCoachProfile(freeGoal))throw new Error(coachProfileIssue(freeGoal.coachProfile));const plan=buildFreePlan(freeGoal,realActivities());setFreePlan(plan);setExpandedWeek(1);triggerNotice('success','Piano automatico creato.');}
    catch(e){setPlanError(e.message);}
  };

  const generateSeasonPlan=()=>{
    if(!canReplaceCoachPlan(seasonPlan))return;
    setFeedbackOpenId(null);setPlanError(null);
    try{const plan=buildSeasonPlan(selectedSeasonRaces,goalConfig,coachToday);setSeasonPlan(plan);setSeasonDraft(plan.goal);setExpandedWeek(1);triggerNotice('success','Piano stagionale creato. Scegli di seguirlo nel calendario.');}
    catch(e){setPlanError(e.message);}
  };

  const saveCoachFeedback=(workoutId,value)=>{
    try{
      const updated=recordCoachFeedback(trainingPlan,workoutId,value,coachToday);
      setTrainingPlan(updated);setFeedbackOpenId(null);setPlanError(null);
      triggerNotice('success','Feedback salvato. Controlla la valutazione prima della prossima seduta.');
    }catch(e){setPlanError(e.message);}
  };
  const applyCoachProposal=()=>{
    if(!coachProposal||otherPlanPaused)return;
    setTrainingPlan(coachProposal.plan);
    triggerNotice('success','Aggiornati i prossimi sette giorni. Rivaluta prima di continuare.');
  };

  // Toggle completamento singolo allenamento
  const toggleWorkoutCompleted = (weekNum, workoutId) => {
    if (!trainingPlan) return;
    const workout=trainingPlan.weeks.find(w=>w.weekNumber===weekNum)?.workouts.find(w=>w.id===workoutId);
    if(coachPaused&&workout?.date>coachToday)return;
    setTrainingPlan((prev) => ({
      ...prev,
      weeks: prev.weeks.map((w) =>
        w.weekNumber === weekNum
          ? {
              ...w,
              workouts: w.workouts.map((wo) =>
                wo.id === workoutId ? { ...wo, completed: !wo.completed } : wo
              )
            }
          : w
      )
    }));
  };

  // ==========================================================================
  // ESPORTAZIONE TABELLA IN CSV E CALENDARIO (.ICS)
  // ==========================================================================
  const handleExportPlanCSV = () => {
    if (!trainingPlan || coachPaused) return;
    const headers = [
      'Settimana',
      'Giorno',
      'Tipologia',
      'Titolo',
      'Distanza/Durata',
      'Passo Target',
      'Zona FC',
      'Descrizione',
      'Completato'
    ];
    const rows = [];
    trainingPlan.weeks.forEach((w) => {
      w.workouts.forEach((wo) => {
        rows.push([
          `Settimana ${w.weekNumber}`,
          wo.day,
          wo.type,
          `"${wo.title.replace(/"/g, '""')}"`,
          `"${wo.distanceOrDuration}"`,
          `"${wo.targetPace}"`,
          `"${wo.hrZone}"`,
          `"${wo.description.replace(/"/g, '""')}"`,
          wo.completed ? 'Sì' : 'No'
        ]);
      });
    });

    const csvContent =
      '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Piano_Allenamento_${trainingPlan.seasonRaces?.length?'Stagionale':trainingPlan.raceName||trainingPlan.goal.targetDistance}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    triggerNotice('success', 'Tabella esportata in formato CSV (compatibile Excel).');
  };

  const handleExportPlanICS = () => {
    if (!trainingPlan || coachPaused) return;
    let icsLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//RunCoach AI//Strava Running Planner//IT',
      'CALSCALE:GREGORIAN'
    ];

    // Partiamo dal prossimo lunedì
    const startDate = new Date();
    const dayOfWeek = startDate.getDay();
    const daysUntilMonday = dayOfWeek === 0 ? 1 : (8 - dayOfWeek) % 7;
    startDate.setDate(startDate.getDate() + daysUntilMonday);

    let dayOffset = 0;
    trainingPlan.weeks.forEach((w) => {
      w.workouts.forEach((wo) => {
        if (wo.type.toLowerCase() !== 'riposo') {
          const eventDate = new Date(startDate);
          eventDate.setDate(startDate.getDate() + dayOffset);
          const dateStr = (wo.date || localDate(eventDate)).replace(/-/g, '');

          icsLines.push('BEGIN:VEVENT');
          icsLines.push(`UID:${wo.id}@runcoach.ai`);
          icsLines.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`);
          icsLines.push(`DTSTART;VALUE=DATE:${dateStr}`);
          icsLines.push(`SUMMARY:[RunCoach] ${wo.type}: ${wo.title} (${wo.distanceOrDuration})`);
          icsLines.push(
            `DESCRIPTION:Passo Target: ${wo.targetPace} | Zona FC: ${wo.hrZone}\\nDettagli: ${wo.description}`
          );
          icsLines.push('END:VEVENT');
        }
        dayOffset++;
      });
    });

    icsLines.push('END:VCALENDAR');
    const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Calendario_Allenamenti_${trainingPlan.seasonRaces?.length?'Stagionale':trainingPlan.raceName||trainingPlan.goal.targetDistance}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    triggerNotice('success', 'File calendario .ICS scaricato! Importalo su Google Calendar o Apple Calendar.');
  };

  // Helper badge colore tipologia allenamento
  const getWorkoutBadgeStyle = (type) => {
    const t = (type || '').toLowerCase();
    if (t.includes('ripetute') || t.includes('intervalli'))
      return 'bg-red-500/15 text-red-500 border-red-500/30';
    if (t.includes('medio') || t.includes('tempo'))
      return 'bg-amber-500/15 text-amber-500 border-amber-500/30';
    if (t.includes('progressivo'))
      return 'bg-orange-500/15 text-[#FC4C02] border-[#FC4C02]/30';
    if (t.includes('lungo'))
      return 'bg-purple-500/15 text-purple-400 border-purple-500/30';
    if (t.includes('riposo'))
      return 'bg-slate-500/15 text-slate-400 border-slate-500/30';
    return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  };

  // Classi tema dinamiche
  const bgMain = darkMode ? 'bg-[#0B0D11] text-slate-100' : 'bg-slate-50 text-slate-900';
  const bgCard = darkMode
    ? 'bg-[#141820] border-slate-800/80'
    : 'bg-white border-slate-200 shadow-sm';
  const bgSubCard = darkMode ? 'bg-[#1B202B] border-slate-800' : 'bg-slate-100/80 border-slate-200';
  const textMuted = darkMode ? 'text-slate-400' : 'text-slate-500';
  const inputBg = darkMode
    ? 'bg-[#0F1218] border-slate-700 text-slate-100 focus:border-[#FC4C02]'
    : 'bg-white border-slate-300 text-slate-900 focus:border-[#FC4C02]';

  // Calcolo progresso piano attuale
  const planProgress = useMemo(()=>coachPlanProgress(trainingPlan),[trainingPlan]);

  return (
    <div className={`app-shell min-h-screen transition-colors duration-200 ${bgMain} font-sans`}>
      {/* ==================================================================== */}
      {/* TOP NAVIGATION BAR                                                   */}
      {/* ==================================================================== */}
      <header
        className={`app-header sticky top-0 z-30 border-b backdrop-blur-md ${
          darkMode ? 'bg-[#0B0D11]/90 border-slate-800' : 'bg-white/90 border-slate-200'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="app-header-row flex flex-wrap items-center justify-between h-16 gap-3">
            {/* Brand Logo */}
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#FC4C02] to-[#ff7b39] flex items-center justify-center shadow-lg shadow-[#FC4C02]/25">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-lg tracking-tight">
                    RunCoach <span className="text-[#FC4C02]">AI</span>
                  </span>
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#FC4C02]/15 text-[#FC4C02] border border-[#FC4C02]/30">
                    Strava Sync
                  </span>
                </div>
                <p className={`text-xs ${textMuted} hidden sm:block`}>
                  Statistiche personali e piani di allenamento
                </p>
              </div>
            </div>

            {/* Azioni Rapide Header */}
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={handleSyncStrava}
                disabled={isSyncing}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#FC4C02] hover:bg-[#e34402] active:scale-[0.98] text-white font-semibold text-xs sm:text-sm transition shadow-md shadow-[#FC4C02]/20 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span className="hidden md:inline">
                  {isSyncing ? 'Sincronizzazione...' : stravaConfig.isConnected ? 'Sincronizza Strava' : 'Connetti Strava'}
                </span>
                <span className="md:hidden">Sync</span>
              </button>

              <button
                onClick={() => setDarkMode(!darkMode)}
                className={`p-2 rounded-xl border transition ${
                  darkMode
                    ? 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
                    : 'border-slate-200 bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
                title="Cambia tema Chiaro/Scuro" aria-label="Cambia tema Chiaro/Scuro"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Barra Navigazione Schede */}
          <nav aria-label="Navigazione desktop" className="desktop-nav flex items-center gap-1 sm:gap-2 overflow-x-auto pb-2 pt-1 no-scrollbar">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: BarChart2 },
              {
                id: 'activities',
                label: `Attività (${activities.length})`,
                icon: Activity
              },
              { id: 'calendar', label: 'Calendario', icon: CalendarDays },
              { id: 'planner', label: 'Allenatore', icon: Sparkles },
              { id: 'race_planner', label: 'Allenatore gara', icon: Compass },
              { id: 'races', label: 'Gare', icon: Calendar },
              { id: 'shoes', label: 'Le mie scarpe', icon: Award },
              { id: 'strava_settings', label: 'Account', icon: Settings }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => navigate(tab.id)}
                  aria-current={isActive?"page":undefined}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-[#FC4C02] text-white shadow-sm'
                      : `${textMuted} hover:bg-slate-800/40 hover:text-current`
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* ==================================================================== */}
      {/* BANNER NOTIFICHE / TOAST                                             */}
      {/* ==================================================================== */}
      {syncNotification && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div
            className={`flex items-center justify-between p-3.5 rounded-xl border text-sm font-medium ${
              syncNotification.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-400'
                : syncNotification.type === 'warning'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{syncNotification.message}</span>
            </div>
            <button
              onClick={() => setSyncNotification(null)}
              className="text-xs opacity-70 hover:opacity-100 ml-4"
            >
              Chiudi
            </button>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* CONTENUTO PRINCIPALE                                                 */}
      {/* ==================================================================== */}
      <main className="app-content max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <div className={`cloud-status mb-4 p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${bgCard}`}>
          <span><ShieldCheck className="inline w-4 h-4 mr-1 text-[#FC4C02]"/><strong>{athleteName}</strong> · {cloudStatus==='saved'?'Dati cloud sincronizzati':cloudStatus==='saving'?'Salvataggio…':cloudStatus==='dirty'?'Modifiche in attesa':'Salvataggio non riuscito'}</span>
          {cloudStatus==='error'&&<div className="flex items-center gap-2 flex-wrap"><span className="text-red-400">{cloudError}</span><button onClick={persist} className="underline">Riprova salvataggio</button><button onClick={()=>{if(window.confirm('Ricaricare i dati dal cloud? Le modifiche non salvate andranno perse.'))location.reload();}} className="underline">Ricarica</button></div>}
          <button onClick={()=>setActiveTab('strava_settings')} className="font-bold text-[#FC4C02]">Account</button>
        </div>
        {migration&&<div className={`mb-4 p-4 rounded-xl border ${bgCard}`}><p className="text-sm font-bold">Dati della versione precedente trovati su questo dispositivo</p><p className={`text-xs mt-1 ${textMuted}`}>Importa solo gare, scarpe e attività manuali se ti appartengono. Le attività Strava si sincronizzano nuovamente e i vecchi piani vanno rigenerati.</p><button onClick={migrate} className="mt-2 text-sm text-[#FC4C02] font-bold">Importa i miei dati locali</button></div>}

        {/* ================================================================== */}
        {/* TAB 1: DASHBOARD ANALITICA DELLE PERFORMANCE                       */}
        {/* ================================================================== */}
        {activeTab === 'dashboard' && (
          <div className="mobile-dashboard space-y-6">
            {/* Stato Connessione Strava Banner */}
            <div
              className={`dashboard-connection p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${bgCard}`}
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-3 h-3 rounded-full ${
                    stravaConfig.isConnected
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-amber-500'
                  }`}
                />
                <div>
                  <div className="sync-status-text flex items-center gap-2">
                    <span className="font-bold text-sm">
                      {stravaConfig.isConnected
                        ? 'Account Strava Collegato (API v3 Live)'
                        : 'Account non collegato'}
                    </span>
                    <span className={`text-xs ${textMuted}`}>
                      {stravaConfig.lastSync?`· Ultimo agg.: ${formatDateIT(stravaConfig.lastSync)}`:isSyncing?'· Sincronizzazione…':'· In attesa di sincronizzazione'}
                    </span>
                  </div>
                  <p className={`text-xs ${textMuted} mt-0.5`}>
                    {stravaConfig.isConnected
                      ? `Atleta: ${stravaConfig.athleteName}`
                      : 'Collega il tuo account Strava.'}
                  </p>
                </div>
              </div>
              <div className="dashboard-connection-actions flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('strava_settings')}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition ${bgSubCard} hover:border-[#FC4C02]`}
                >
                  Configura Strava
                </button>
                <button
                  onClick={() => navigate('planner')}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FC4C02] to-[#ff6b2b] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Genera piano automatico
                </button>
              </div>
            </div>

            {calendarEntries.length>0?<div className="dashboard-today"><TodayWorkout entries={calendarEntries} primary={calendarPrimary} paused={coachPaused} today={coachToday} bgCard={bgCard} textMuted={textMuted} onCalendar={()=>navigate('calendar')}/></div>:<button type="button" onClick={()=>navigate('planner')} className={`mobile-only dashboard-today w-full rounded-2xl border p-4 text-left ${bgCard}`}><div className="flex items-center justify-between gap-3"><div><p className={`text-xs font-semibold ${textMuted}`}>Allenamento di oggi</p><p className="font-extrabold mt-1">Crea il tuo piano</p></div><ChevronRight className="text-[#FC4C02] w-5 h-5 shrink-0"/></div></button>}

            <StravaDashboard accountId={accountId} lastSync={stravaConfig.lastSync} pageLimited={pageLimited} activities={activities} runTotals={runTotals} runTotalsUnavailable={runTotalsUnavailable} isSyncing={isSyncing} syncError={syncError} darkMode={darkMode} bgCard={bgCard} bgSubCard={bgSubCard} textMuted={textMuted} onActivities={()=>{setActivityFilter('strava');setActiveTab('activities')}}/>
            <button type="button" aria-expanded={showIndependent} onClick={()=>setShowIndependent(v=>!v)} className={`w-full rounded-2xl border p-4 flex items-center justify-between gap-3 text-left ${bgCard}`}><div><h2 className="font-bold text-sm">Statistiche indipendenti e carico di allenamento</h2><p className={`text-xs mt-1 ${textMuted}`}>Opzionali · solo dati manuali o file del dispositivo</p></div><ChevronDown className={`w-5 h-5 shrink-0 transition-transform ${showIndependent?'rotate-180':''}`}/></button>
            {showIndependent&&<>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="text-lg font-extrabold">Statistiche di allenamento</h2><p className={`text-xs mt-1 ${textMuted}`}>{analytics.sorted.length} corse indipendenti · dati manuali e file del dispositivo, esclusi i dati Strava</p></div>
              <button onClick={()=>{setActiveTab('activities');setActivityFilter('independent')}} className="px-4 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold flex items-center gap-2"><Upload className="w-4 h-4"/> Importa dal dispositivo</button>
            </div>
            {analytics.sorted.length===0?<div className={`p-8 rounded-2xl border border-dashed text-center ${bgCard}`}><Upload className="mx-auto w-8 h-8 text-[#FC4C02] mb-3"/><h3 className="font-bold">Aggiungi il tuo storico per attivare i grafici</h3><p className={`mt-2 text-sm ${textMuted}`}>Importa file FIT, GPX o TCX originali delle tue corse oppure aggiungi un allenamento manuale. Le corse Strava restano visibili qui sopra.</p><button onClick={()=>setShowAddModal(true)} className="mt-4 text-sm font-bold text-[#FC4C02]">Aggiungi una corsa manuale</button></div>:<>
            
            {/* 5 KPI Cards Principali */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {/* KPI 1: Volume */}
              <div className={`p-5 rounded-2xl border ${bgCard}`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold uppercase tracking-wider ${textMuted}`}>
                    Volume Recente
                  </span>
                  <div className="p-2 rounded-lg bg-[#FC4C02]/15 text-[#FC4C02]">
                    <Compass className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold">{analytics.last4RunsKm}</span>
                  <span className={`text-xs font-semibold ${textMuted}`}>km (ultime 4)</span>
                </div>
                <p className={`text-xs ${textMuted} mt-1`}>
                  Totale storico: {analytics.totalDistanceKm} km
                </p>
              </div>

              {/* KPI 2: Passo Medio */}
              <div className={`p-5 rounded-2xl border ${bgCard}`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold uppercase tracking-wider ${textMuted}`}>
                    Passo Medio
                  </span>
                  <div className="p-2 rounded-lg bg-blue-500/15 text-blue-400">
                    <Zap className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold">{analytics.avgPaceFormatted}</span>
                  <span className={`text-xs font-semibold ${textMuted}`}>min/km</span>
                </div>
                <p className="text-xs text-emerald-400 mt-1 font-medium">
                  {analytics.hasElapsed?'Include tempi trascorsi GPX':'Media ponderata sulla distanza'}
                </p>
              </div>

              {/* KPI 3: Carico ACWR */}
              <div className={`p-5 rounded-2xl border ${bgCard}`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold uppercase tracking-wider ${textMuted}`}>
                    Carico ACWR
                  </span>
                  <div className="p-2 rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Flame className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold">{analytics.acwr??'—'}</span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      analytics.acwr!==null && analytics.acwr >= 0.8 && analytics.acwr <= 1.3
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {analytics.acwr!==null && analytics.acwr >= 0.8 && analytics.acwr <= 1.3 ? '0.8–1.3' : analytics.acwr===null?'Dati insufficienti':'Fuori intervallo'}
                  </span>
                </div>
                <p className={`text-xs ${textMuted} mt-1`}>Stima descrittiva, non un indicatore di sicurezza</p>
              </div>

              {/* KPI 4: Frequenza Cardiaca Media */}
              <div className={`p-5 rounded-2xl border ${bgCard}`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold uppercase tracking-wider ${textMuted}`}>
                    FC Media
                  </span>
                  <div className="p-2 rounded-lg bg-rose-500/15 text-rose-400">
                    <Heart className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold">{analytics.avgHr??'—'}</span>
                  <span className={`text-xs font-semibold ${textMuted}`}>bpm</span>
                </div>
                <p className={`text-xs ${textMuted} mt-1`}>
                  {analytics.avgHr? `~${Math.round((analytics.avgHr/goalConfig.maxHr)*100)}% FCmax (${goalConfig.maxHr})`:'Nessuna FC rilevata'}
                </p>
              </div>

              {/* KPI 5: Dislivello Totale */}
              <div className={`p-5 rounded-2xl border ${bgCard}`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold uppercase tracking-wider ${textMuted}`}>
                    Dislivello D+
                  </span>
                  <div className="p-2 rounded-lg bg-purple-500/15 text-purple-400">
                    <Mountain className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-2xl font-extrabold">{analytics.totalElevation}</span>
                  <span className={`text-xs font-semibold ${textMuted}`}>m D+</span>
                </div>
                <p className={`text-xs ${textMuted} mt-1`}>Su {analytics.sorted.length} corse</p>
              </div>
            </div>

            {/* Sezione Grafici Interattivi */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Grafico 1: Chilometraggio per Uscita */}
              <div className={`lg:col-span-2 p-6 rounded-2xl border ${bgCard}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                  <div>
                    <h3 className="font-bold text-base">Andamento chilometraggio</h3>
                    <p className={`text-xs ${textMuted}`}>
                      Distanza nelle ultime uscite indipendenti
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#FC4C02] bg-[#FC4C02]/10 px-2.5 py-1 rounded-lg self-start">
                    Ultime {analytics.chartRuns.length} attività
                  </span>
                </div>

                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics.chartRuns} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="stravaOrange" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#FC4C02" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#FC4C02" stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: darkMode ? '#94a3b8' : '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: darkMode ? '#94a3b8' : '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        unit=" km"
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: darkMode ? '#141820' : '#ffffff',
                          borderColor: darkMode ? '#334155' : '#cbd5e1',
                          borderRadius: '12px',
                          fontSize: '12px'
                        }}
                        formatter={(value, name) => [
                          name === 'km' ? `${value} km` : value,
                          name === 'km' ? 'Distanza' : name
                        ]}
                      />
                      <Area
                        type="monotone"
                        dataKey="km"
                        stroke="#FC4C02"
                        strokeWidth={3}
                        fillOpacity={1}
                        fill="url(#stravaOrange)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Grafico 2: Distribuzione Zone Cardiache / Ritmo */}
              <div className={`p-6 rounded-2xl border ${bgCard} flex flex-col justify-between`}>
                <div>
                  <h3 className="font-bold text-base">Stima fasce FC media (Z1–Z5)</h3>
                  <p className={`text-xs ${textMuted} mb-4`}>
                    Durata delle corse per fascia di FC media (non tempo effettivo in zona)
                  </p>
                </div>

                <div className="space-y-3.5 my-auto">
                  {analytics.zonesCount.map((z) => {
                    const totalMins = analytics.zonesCount.reduce((s, item) => s + item.minutes, 0) || 1;
                    const pct = Math.round((z.minutes / totalMins) * 100);
                    return (
                      <div key={z.zone} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span>
                            {z.zone}{' '}
                            <span className={`font-normal ${textMuted}`}>({z.desc})</span>
                          </span>
                          <span>
                            {z.minutes} min ({pct}%)
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-slate-800/60 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${pct}%`, backgroundColor: z.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className={`mt-5 pt-4 border-t ${darkMode ? 'border-slate-800' : 'border-slate-200'} text-xs ${textMuted}`}>
                  Solo corse indipendenti con FC misurata e tempo registrato. Le stime non sostituiscono le misure effettive.
                </div>
              </div>
            </div>

            {/* Grafico 3: Trend Passo Medio */}
            <div className={`p-6 rounded-2xl border ${bgCard}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-bold text-base">Carico TRIMP per corsa</h3>
                  <p className={`text-xs ${textMuted}`}>
                    Stima del carico sulle corse con frequenza cardiaca disponibile.
                  </p>
                </div>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.chartRuns} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={darkMode ? '#1e293b' : '#e2e8f0'}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: darkMode ? '#94a3b8' : '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: darkMode ? '#94a3b8' : '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: darkMode ? '#141820' : '#ffffff',
                        borderColor: darkMode ? '#334155' : '#cbd5e1',
                        borderRadius: '12px',
                        fontSize: '12px'
                      }}
                    />
                    <Bar dataKey="trimp" name="Carico TRIMP" radius={[6, 6, 0, 0]}>
                      {analytics.chartRuns.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.trimp > 110 ? '#FC4C02' : '#3b82f6'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            </>}
            </>}
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 2: ATTIVITÀ STRAVA & IMPORT/EXPORT                             */}
        {/* ================================================================== */}
        {activeTab === 'activities' && (
          <div className="space-y-6">
            {/* Barra Strumenti Attività */}
            <div
              className={`p-5 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${bgCard}`}
            >
              <div>
                <h2 className="text-lg font-extrabold">Storico Attività di Corsa</h2>
                <p className={`text-xs ${textMuted}`}>
                  Strava, file originali FIT/GPX/TCX e corse manuali
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => setShowAddModal(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FC4C02] hover:bg-[#e34402] text-white text-xs font-bold transition shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  Aggiungi Corsa
                </button>

                <button disabled={importing} onClick={()=>importInput.current?.click()} className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold ${bgSubCard}`}><Upload className="w-4 h-4"/>{importing?'Importazione…':'Importa FIT / GPX / TCX'}</button><input ref={importInput} type="file" accept=".fit,.gpx,.tcx" multiple onChange={handleDeviceImport} className="hidden"/>
                <label className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${bgSubCard}`}><Upload className="w-4 h-4"/>Importa JSON<input type="file" accept=".json" onChange={handleManualImport} className="hidden"/></label>
                <button
                  onClick={handleExportJSON}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${bgSubCard} hover:border-[#FC4C02]`}
                >
                  <Download className="w-4 h-4" />
                  Esporta JSON
                </button>
              </div>
            </div>

            <div className={`p-4 rounded-xl border ${bgCard}`}><p className={`text-xs ${textMuted}`}>Importa solo file delle tue corse, originali del dispositivo o da fonti autorizzate (non esportazioni Strava). Il GPX usa distanza GPS e tempo trascorso stimati; non salva il percorso. Una corsa presente anche su Strava rimane separata e non viene sommata alle statistiche.</p>{importFeedback&&<p role="status" className="text-sm mt-2 break-words">{importFeedback}</p>}</div>
            <div className="flex flex-wrap gap-2">{[['all','Tutte',activities.length],['strava','Strava',activities.filter(a=>a.stravaId).length],['independent','Indipendenti',activities.filter(isIndependentActivity).length]].map(([id,label,count])=><button key={id} onClick={()=>setActivityFilter(String(id))} className={`rounded-xl px-3 py-2 text-xs font-bold border ${activityFilter===id?'bg-[#FC4C02] text-white border-[#FC4C02]':bgSubCard}`}>{label} ({count})</button>)}</div>
            {/* Lista Attività */}
            <div className="grid grid-cols-1 gap-3.5">
              {!activities.some(a=>activityFilter==='all'||(activityFilter==='strava'?a.stravaId:isIndependentActivity(a)))&&<p className={`p-5 rounded-xl border ${bgCard} ${textMuted}`}>Nessuna attività in questa categoria.</p>}
              {[...activities].filter(a=>activityFilter==='all'||(activityFilter==='strava'?a.stravaId:isIndependentActivity(a))).sort((a,b)=>new Date(b.start_date)-new Date(a.start_date)).map((act) => {
                const pace = act.stravaId?(act.average_speed>0?formatPace(1000,1000/act.average_speed):'—'):formatPace(act.distance, act.moving_time);
                const trimp = isIndependentActivity(act)?(calculateTRIMP(act, goalConfig.maxHr)??'—'):'—';
                return (
                  <div
                    key={act.id}
                    className={`p-4 sm:p-5 rounded-2xl border transition hover:border-[#FC4C02]/50 ${bgCard}`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Info Principali */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${getWorkoutBadgeStyle(
                              act.workout_type
                            )}`}
                          >
                            {act.stravaId?'Strava':isDeviceActivity(act)?act.fileFormat.toUpperCase():act.workout_type || 'Manuale'}
                          </span>
                          <span className={`text-xs ${textMuted}`}>
                            {formatDateIT(act.start_date)}
                          </span>
                        </div>
                        <h3 className="font-bold text-base sm:text-lg">{act.name}</h3>
                        {act.stravaId && act.gear_id ? <div className={`text-xs ${textMuted}`}><span className="text-[#FC4C02] font-semibold">Scarpe Strava:</span> {shoeTitle(shoes.find(s => s.stravaGearId === act.gear_id) || {stravaGearId:act.gear_id})} <span>· modifica su Strava</span></div> : !act.stravaId && shoes.filter(isManualShoe).length > 0 && <div className="mt-1"><select aria-label="Associa scarpe a questa corsa" value={act.shoeId || ''} onChange={(e) => assignShoeToActivity(act, e.target.value)} className={`max-w-xs px-2 py-1 rounded-lg border text-xs ${inputBg}`}><option value="">Associa scarpe utilizzate…</option>{shoes.filter(isManualShoe).map((shoe) => <option key={shoe.id} value={shoe.id}>{shoeTitle(shoe)}</option>)}</select>{act.stravaId && <p className={`text-[11px] mt-1 ${textMuted}`}>Nessun paio assegnato su Strava.</p>}</div>}
                      </div>

                      {/* Metriche Dettagliate */}
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 sm:gap-5 items-center">
                        <div>
                          <span className={`block text-[11px] uppercase ${textMuted}`}>Distanza</span>
                          <span className="font-extrabold text-sm sm:text-base">
                            {(act.distance / 1000).toFixed(2)} km
                          </span>
                        </div>

                        <div>
                          <span className={`block text-[11px] uppercase ${textMuted}`}>{act.durationBasis==='elapsed'?'Passo stimato':'Passo'}</span>
                          <span className="font-extrabold text-sm sm:text-base text-[#FC4C02]">
                            {pace} /km
                          </span>
                        </div>

                        <div>
                          <span className={`block text-[11px] uppercase ${textMuted}`}>{act.durationBasis==='elapsed'?'Tempo trascorso':'Tempo'}</span>
                          <span className="font-bold text-sm sm:text-base">
                            {formatDuration(act.moving_time)}
                          </span>
                        </div>

                        <div>
                          <span className={`block text-[11px] uppercase ${textMuted}`}>FC Media</span>
                          <span className="font-bold text-sm sm:text-base">
                            {act.average_heartrate || '--'} bpm
                          </span>
                        </div>

                        <div>
                          <span className={`block text-[11px] uppercase ${textMuted}`}>
                            Dislivello
                          </span>
                          <span className="font-bold text-sm sm:text-base">
                            +{act.total_elevation_gain || 0} m
                          </span>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3">
                          <div>
                            <span className={`block text-[11px] uppercase ${textMuted}`}>
                              Cadenza
                            </span>
                            <span className="font-bold text-sm">
                              {act.average_cadence ? `${act.average_cadence * 2} spm` : '--'}
                            </span>
                          </div>
                          <button
                            onClick={() => handleDeleteActivity(act.id)}
                            className="p-2 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition"
                            title="Rimuovi dalla vista"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* TAB 3: GENERATORE TABELLE DI ALLENAMENTO CON GEMINI AI             */}
        {/* ================================================================== */}
        {activeTab==='calendar'&&<CoachCalendar entries={calendarEntries} primary={calendarPrimary} races={races} today={coachToday} paused={coachPaused} pausedEntries={pausedCalendarEntries} bgCard={bgCard} bgSubCard={bgSubCard} inputBg={inputBg} textMuted={textMuted} onSelect={setCalendarPlanKey} onOpen={openCalendarPlan} onFeedback={calendarFeedback} onComplete={calendarComplete} onMove={calendarMove} onAdapt={calendarAdapt} onCreatePlan={()=>navigate(races.length?'race_planner':'planner')}/>}

        {['planner','race_planner'].includes(activeTab)&&<MobileCoachTabs activeTab={activeTab} bgCard={bgCard} onNavigate={navigate}/>}
        {activeTab==='more'&&<MobileMore onNavigate={navigate} bgCard={bgCard} textMuted={textMuted}/>}
        {activeTab==='race_planner' && !selectedRace && !selectedSeason && (
          <div className="space-y-5">
            <div className={`p-5 sm:p-6 rounded-2xl border ${bgCard} flex flex-wrap items-center justify-between gap-3`}>
              <div><h2 className="text-xl font-extrabold">Allenatore gara</h2><p className={`text-sm mt-1 ${textMuted}`}>Scegli una gara oppure prepara la stagione. Il piano libero resta separato.</p></div>
              <button onClick={()=>navigate('races')} className="px-4 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold flex items-center gap-2"><Plus className="w-4 h-4"/>Aggiungi gara</button>
            </div>
            {(races.some(r=>r.date>=coachToday)||seasonPlan)&&<SeasonLaunch races={races} seasonPlan={seasonPlan} today={coachToday} bgCard={bgCard} bgSubCard={bgSubCard} textMuted={textMuted} onRace={showRacePlan} onSeason={openSeason}/>}
            {coachPaused&&<div className="border border-amber-500/60 bg-amber-500/5 p-4 rounded-xl text-sm text-amber-500">Hai segnalato un'interruzione in uno dei tuoi piani. Sospendi tutte le sedute e rivaluta il problema prima di riprendere.</div>}
            {overlapping&&<div className="border border-amber-500/40 bg-amber-500/5 p-4 rounded-xl text-sm text-amber-500">I tuoi piani si sovrappongono. Sono programmi indipendenti, non da sommare: scegli un percorso da seguire e non accumulare le sedute degli altri.</div>}
            {races.length===0?<div className={`p-10 text-center border border-dashed rounded-2xl ${bgCard}`}><Calendar className="w-10 h-10 mx-auto text-[#FC4C02] mb-3"/><h3 className="font-bold">Nessuna gara in programma</h3><p className={`text-sm mt-2 ${textMuted}`}>Aggiungi una gara per creare il suo percorso di allenamento.</p></div>:<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[...races].sort((a,b)=>{const ap=a.date<coachToday,bp=b.date<coachToday;return ap!==bp?Number(ap)-Number(bp):ap?b.date.localeCompare(a.date):a.date.localeCompare(b.date)}).map(race=>{
                const days=daysUntilRace(race.date),progress=coachPlanProgress(race.plan),paused=reviewCoachPlan(race.plan,coachToday).mode==='pause';
                const status=paused?'Interruzione':days<0?'Gara passata':race.plan?'Piano pronto':'Da configurare';
                return <button type="button" key={race.id} disabled={days<0&&!race.plan} onClick={()=>showRacePlan(race)} className={`text-left border rounded-2xl p-5 space-y-4 ${bgCard} hover:border-[#FC4C02]/60 transition disabled:opacity-50`}>
                  <div className="flex items-start justify-between gap-3"><div className="min-w-0"><span className={`text-xs ${textMuted}`}>{formatDateIT(race.date+'T12:00:00')} · {race.distance}</span><h3 className="font-extrabold text-lg break-words mt-1">{race.name}</h3>{race.target&&<p className={`text-sm mt-1 ${textMuted}`}>Obiettivo: {race.target}</p>}{race.priority&&<p className={`text-xs mt-1 ${textMuted}`}>Priorità {race.priority} · {priorityText(race.priority)}</p>}</div><span className={`text-xs font-bold shrink-0 rounded-lg px-2 py-1 ${paused?'text-amber-500 bg-amber-500/10':race.plan?'text-emerald-500 bg-emerald-500/10':'text-[#FC4C02] bg-[#FC4C02]/10'}`}>{status}</span></div>
                  <div className="flex justify-between items-center text-xs"><span className="font-semibold text-[#FC4C02]">{days>0?`${days} giorni alla gara`:days===0?'Gara oggi':'Gara conclusa'}</span><span className={textMuted}>{race.plan?`${race.plan.weeks.length} sett. · ${progress.completed}/${progress.total} sedute`:'Piano non generato'}</span></div>
                  {race.plan&&<div className="h-1.5 rounded-full bg-slate-500/20 overflow-hidden"><div className="h-full rounded-full bg-[#FC4C02]" style={{width:`${progress.pct}%`}}/></div>}
                  <div className="flex items-center justify-between text-sm font-bold text-[#FC4C02]">{race.plan?'Apri programma':days<0?'Piano non disponibile':'Configura piano gara'}<ChevronRight className="w-4 h-4"/></div>
                </button>;
              })}
            </div>}
          </div>
        )}

        {(activeTab === 'planner' || (activeTab==='race_planner'&&(selectedRace||selectedSeason))) && (
          <>
          {selectedRace&&<div className="flex items-center justify-between gap-3 flex-wrap"><button onClick={()=>navigate('race_planner')} className={`text-sm font-bold flex items-center gap-2 ${textMuted} hover:text-[#FC4C02]`}><ChevronRight className="w-4 h-4 rotate-180"/>Tutte le gare</button><div className="flex items-center gap-2 flex-wrap"><span className={`text-xs ${textMuted}`}>Allenatore gara / {selectedRace.name}</span>{selectedRace.plan&&<button type="button" className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${calendarPrimary?.key===selectedRace.id?'text-emerald-500 border-emerald-500/40':'text-[#FC4C02] border-[#FC4C02]/40'}`} onClick={()=>{setCalendarPlanKey(selectedRace.id);navigate('calendar')}}>{calendarPrimary?.key===selectedRace.id?'Apri calendario':'Segui questo piano'}</button>}</div></div>}
          {selectedSeason&&<div className="flex items-center justify-between gap-3 flex-wrap"><button onClick={()=>navigate('race_planner')} className={`text-sm font-bold flex items-center gap-2 ${textMuted}`}><ChevronRight className="w-4 h-4 rotate-180"/>Tutte le gare</button>{seasonPlan&&<button type="button" className="px-3 py-1.5 rounded-lg text-xs font-bold border text-[#FC4C02] border-[#FC4C02]/40" onClick={()=>{setCalendarPlanKey('season');navigate('calendar')}}>{calendarPrimary?.key==='season'?'Apri calendario':'Segui questo piano'}</button>}</div>}
          {!selectedRace&&!selectedSeason&&freePlan&&<div className="flex justify-end"><button type="button" className={`border rounded-xl px-3 py-2 text-xs font-bold ${calendarPrimary?.key==='free'?'text-emerald-500 border-emerald-500/40':'text-[#FC4C02] border-[#FC4C02]/40'}`} onClick={()=>{setCalendarPlanKey('free');navigate('calendar')}}>{calendarPrimary?.key==='free'?'Apri calendario':'Segui questo piano libero'}</button></div>}
          {otherPlanPaused&&<div className="border border-amber-500/60 bg-amber-500/5 rounded-xl p-3 text-sm text-amber-500">Interruzione segnalata in un altro piano. Sospendi le sedute; apri il piano interessato per rivalutare il feedback. <button className="underline font-bold" onClick={()=>{const paused=pausedPlans[0];if(paused===seasonPlan)openSeason();else if(paused.raceId){const r=races.find(r=>r.id===paused.raceId);if(r)openRace(r);}else navigate('planner');}}>Vai al piano</button></div>}
          {overlapping&&<p className="p-3 text-xs border border-amber-500/40 rounded-xl text-amber-500">I periodi di preparazione si sovrappongono. Non sommare i programmi: scegli un piano da seguire.</p>}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Colonna Sinistra: Configurazione Obiettivo AI (4 colonne su desktop) */}
            <div className="lg:col-span-4 space-y-5">
              <div className={`p-5 sm:p-6 rounded-2xl border ${bgCard} space-y-4`}>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-[#FC4C02]/15 text-[#FC4C02]">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-extrabold text-base">{selectedSeason?'Configura stagione':goalConfig.raceId?'Obiettivo gara':'Configura piano libero'}</h2>
                    <p className={`text-xs ${textMuted}`}>
                      {selectedSeason?'Un programma per più gare':goalConfig.raceId?goalConfig.raceName:'Disponibilità e livello di partenza'}
                    </p>
                  </div>
                </div>

                {selectedSeason&&<SeasonRacePicker races={races} selected={seasonIds} today={coachToday} seasonPlan={seasonPlan} onChange={ids=>{setSeasonIds(ids);setPlanError(null)}} bgSubCard={bgSubCard} textMuted={textMuted}/>}
                {goalConfig.raceId && <div className={`p-3 rounded-xl border text-sm ${bgSubCard}`}><div className="font-bold">{goalConfig.targetDistance} · {formatDateIT(goalConfig.raceDate+'T12:00:00')}</div><div className={`text-xs mt-1 ${textMuted}`}>{goalConfig.targetTimeOrPace || 'Nessun tempo obiettivo'} · {selectedRace?.date<coachToday?'Gara passata':`${preparation?.remainingDays ?? 0} giorni alla gara`}</div></div>}
                <p className={`text-xs ${textMuted}`}>Il nuovo coach usa il profilo di allenamento che dichiari tu; non elabora le corse sincronizzate da Strava.</p>
                {/* Distanza Target */}
                {!goalConfig.raceId&&!selectedSeason && <><div>
                  <label className="block text-xs font-bold mb-1.5">Distanza di riferimento</label>
                  <div className="grid grid-cols-3 gap-2">
                    {['5K', '10K', '21K (Mezza)', '42K (Maratona)', 'Trail 25K'].map((dist) => (
                      <button
                        key={dist}
                        type="button"
                        onClick={() => setGoalConfig({ ...goalConfig, targetDistance: dist })}
                        className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                          goalConfig.targetDistance === dist
                            ? 'bg-[#FC4C02] text-white border-[#FC4C02]'
                            : `${bgSubCard} hover:border-[#FC4C02]/50`
                        }`}
                      >
                        {dist}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tempo / Passo Obiettivo */}
                <div>
                  <label className="block text-xs font-bold mb-1.5">
                    Tempo o Passo Target (min/km)
                  </label>
                  <input
                    type="text"
                    value={goalConfig.targetTimeOrPace}
                    onChange={(e) =>
                      setGoalConfig({ ...goalConfig, targetTimeOrPace: e.target.value })
                    }
                    placeholder="Es. 1h50, 50 min o 5:13 min/km"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none transition ${inputBg}`}
                  />
                </div>

                <div>
                  <label htmlFor="plan-end-date" className="block text-xs font-bold mb-1.5">Data fine preparazione</label>
                  <input id="plan-end-date" type="date" min={localDate()} max={dateAfter(730)} required value={goalConfig.raceDate} onChange={e=>setGoalConfig(p=>({...p,raceDate:e.target.value,raceId:null,raceName:null}))} className={`w-full px-3 py-2.5 rounded-xl border text-sm ${inputBg}`}/>
                </div>
                </>}
                <div className={`p-3 rounded-xl border ${bgSubCard}`} aria-live="polite">
                  {preparation ? <>
                    <div className="text-sm font-bold text-[#FC4C02]">{preparation.calendarDays} {preparation.calendarDays===1?'giorno':'giorni'} di piano</div>
                    <div className={`text-xs mt-1 ${textMuted}`}>
                      Dal {formatDateIT(preparation.startDate+'T12:00:00')} al {formatDateIT(preparation.endDate+'T12:00:00')} inclusi
                      {preparation.fullWeeks>0 && ` · ${preparation.fullWeeks} ${preparation.fullWeeks===1?'settimana':'settimane'}`}
                      {preparation.fullWeeks>0 && preparation.extraDays>0 && ` + ${preparation.extraDays} ${preparation.extraDays===1?'giorno':'giorni'}`}
                    </div>
                  </> : <div className={`text-xs ${selectedRace?.date<coachToday?textMuted:'text-red-400'}`}>{selectedRace?.date<coachToday?'Gara passata: il programma rimane consultabile, non rigenerabile.':'Seleziona una data valida da oggi ai prossimi due anni.'}</div>}
                </div>
                {/* Frequenza settimanale */}
                <div>
                  <div>
                    <label className="block text-xs font-bold mb-1.5">Uscite / Settimana</label>
                    <select
                      value={goalConfig.daysPerWeek}
                      onChange={(e) =>
                        setGoalConfig({ ...goalConfig, daysPerWeek: Number(e.target.value), preferredDays: [], preferredLongDay: null })
                      }
                      className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none ${inputBg}`}
                    >
                      <option value={1}>1 giorno / sett.</option>
                      <option value={2}>2 giorni / sett.</option>
                      <option value={3}>3 giorni / sett.</option>
                      <option value={4}>4 giorni / sett.</option>
                      <option value={5}>5 giorni / sett.</option>
                      <option value={6}>6 giorni / sett.</option>
                    </select>
                  </div>
                </div>

                {hasRoadCoach(goalConfig.targetDistance) && <div className={`space-y-2 rounded-xl border p-3 ${bgSubCard}`}>
                  <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold">Giorni di corsa</h3><button type="button" className="text-[#FC4C02] text-xs font-bold" onClick={()=>setGoalConfig({...goalConfig,preferredDays:[],preferredLongDay:null})}>Automatico</button></div>
                  <div className="grid grid-cols-7 gap-1">
                    {[1,2,3,4,5,6,0].map((day,i)=>{const days=goalConfig.preferredDays??[],active=days.includes(day);return <button key={day} type="button" aria-pressed={active} disabled={!active&&days.length>=goalConfig.daysPerWeek} onClick={()=>setGoalConfig({...goalConfig,preferredDays:active?days.filter(d=>d!==day):[...days,day],preferredLongDay:active&&goalConfig.preferredLongDay===day?null:goalConfig.preferredLongDay})} className={`text-xs font-bold py-2 rounded-lg border disabled:opacity-40 ${active?'bg-[#FC4C02] text-white border-[#FC4C02]':inputBg}`}>{['L','Ma','Me','G','V','S','D'][i]}</button>})}
                  </div>
                  <p className={`text-xs ${textMuted}`}>{(goalConfig.preferredDays??[]).length? `Selezionati ${goalConfig.preferredDays.length} di ${goalConfig.daysPerWeek}. Scegli tutti i giorni desiderati.`:'Nessuna preferenza: distribuzione automatica.'} {goalConfig.raceId?'La gara mantiene la sua data.':'La data finale resta quella scelta.'}</p>
                  {(goalConfig.preferredDays??[]).length>0&&<label className="text-xs font-bold block">Giorno del lungo<select value={goalConfig.preferredLongDay??''} onChange={e=>setGoalConfig({...goalConfig,preferredLongDay:e.target.value===''?null:Number(e.target.value)})} className={`mt-1 w-full p-2 rounded-lg border font-normal ${inputBg}`}><option value="">Automatico</option>{[1,2,3,4,5,6,0].filter(d=>goalConfig.preferredDays.includes(d)).map(d=><option key={d} value={d}>{['Domenica','Lunedì','Martedì','Mercoledì','Giovedì','Venerdì','Sabato'][d]}</option>)}</select></label>}
                </div>}

                {hasRoadCoach(goalConfig.targetDistance) && <div className={`space-y-3 rounded-xl border p-3 ${bgSubCard}`}>
                  <div>
                    <h3 className="text-sm font-bold">Profilo atleta</h3>
                    <p className={`text-xs mt-1 ${textMuted}`}>Inserisci le abitudini effettive delle ultime quattro settimane. Il profilo è condiviso tra piano libero e tutte le gare; aggiornarlo non modifica i piani già generati.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ['weeklyKm','Km medi / settimana','0','180','0.5','Es. 24'],
                      ['usualRuns','Uscite abituali / sett.','0','7','1','Es. 3'],
                      ['longestKm','Lungo recente (km)','0','100','0.5','Es. 10']
                    ].map(([field,label,min,max,step,placeholder])=><label key={field} className="text-xs font-bold">{label}<input type="number" min={min} max={max} step={step} placeholder={placeholder} value={goalConfig.coachProfile?.[field] ?? ''} onChange={e=>updateCoachProfile(field,e.target.value===''?null:Number(e.target.value))} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}/></label>)}
                    <label className="text-xs font-bold">Età (facoltativa)<input type="number" min="1" max="120" step="1" placeholder="Anni" value={goalConfig.coachProfile?.ageYears??''} onChange={e=>updateCoachProfile('ageYears',e.target.value===''?null:Number(e.target.value))} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}/></label>
                    <label className="text-xs font-bold">Peso (facoltativo)<input type="number" min="25" max="300" step="0.1" placeholder="Kg" value={goalConfig.coachProfile?.weightKg??''} onChange={e=>updateCoachProfile('weightKg',e.target.value===''?null:Number(e.target.value))} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}/></label>
                    <label className="text-xs font-bold col-span-2">Recupero abituale<select value={goalConfig.coachProfile?.recoveryPattern??'unknown'} onChange={e=>updateCoachProfile('recoveryPattern',e.target.value)} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}><option value="unknown">Non specificato</option><option value="normal">Mi riprendo bene tra le uscite</option><option value="slow">Mi serve più tempo per recuperare</option><option value="returning">Sto riprendendo dopo una pausa</option></select></label>
                    <label className="text-xs font-bold col-span-2">Peso e risposta al carico (facoltativo)<select value={goalConfig.coachProfile?.massLoadContext??'unknown'} onChange={e=>updateCoachProfile('massLoadContext',e.target.value)} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}><option value="unknown">Non specificato</option><option value="stable">Situazione stabile</option><option value="changed_no_difference">Peso variato, corsa percepita invariata</option><option value="changed_more_demanding">Peso variato, corsa percepita più impegnativa</option></select><span className={`font-normal block mt-1 ${textMuted}`}>Età e peso sono dati facoltativi salvati con il profilo. Il ritmo dipende dalla preparazione effettiva; nessun peso ideale o obiettivo di dimagrimento.</span></label>
                    <label className="text-xs font-bold">Passo facile (facoltativo)<input type="text" placeholder="Es. 6:00" value={goalConfig.coachProfile?.easyPace ?? ''} onChange={e=>updateCoachProfile('easyPace',e.target.value)} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}/></label>
                    <label className="text-xs font-bold">Distanza di riferimento<select value={goalConfig.coachProfile?.referenceDistance??10} onChange={e=>updateCoachProfile('referenceDistance',Number(e.target.value))} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}><option value={5}>5 km</option><option value={10}>10 km</option></select></label>
                    <label className="text-xs font-bold">Tempo recente (minuti)<input type="number" min={(goalConfig.coachProfile?.referenceDistance??10)===5?13:25} max={(goalConfig.coachProfile?.referenceDistance??10)===5?90:150} step="0.1" placeholder="Facoltativo" value={(goalConfig.coachProfile?.referenceDistance??10)===5?goalConfig.coachProfile?.recent5kMinutes??'':goalConfig.coachProfile?.recent10kMinutes??''} onChange={e=>updateCoachProfile((goalConfig.coachProfile?.referenceDistance??10)===5?'recent5kMinutes':'recent10kMinutes',e.target.value===''?null:Number(e.target.value))} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}/></label>
                    <label className="text-xs font-bold col-span-2">Tipo di prestazione<select value={goalConfig.coachProfile?.referenceEffort??'unknown'} onChange={e=>updateCoachProfile('referenceEffort',e.target.value)} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}><option value="unknown">Non specificato</option><option value="controlled">Allenamento controllato</option><option value="race">Gara o test recente a sforzo competitivo</option></select><span className={`font-normal block mt-1 ${textMuted}`}>Solo una gara/test confermato permette di stimare un'equivalenza teorica.</span></label>
                    <label className="text-xs font-bold col-span-2">Data della prestazione (facoltativa)<input type="date" max={coachToday} value={goalConfig.coachProfile?.referenceDate??''} onChange={e=>updateCoachProfile('referenceDate',e.target.value)} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}/></label>
                    <label className="col-span-2 flex gap-2 items-start text-xs"><input type="checkbox" checked={Boolean(goalConfig.coachProfile?.qualityExperience)} onChange={e=>updateCoachProfile('qualityExperience',e.target.checked)} className="mt-0.5 accent-[#FC4C02]"/>Sono già abituato a medi, ripetute o altri lavori di qualità.</label>
                  </div>
                  <p className={`text-xs ${textMuted}`}>Il carico non è una prescrizione medica. Se hai dolore o stai riprendendo dopo uno stop, non usare un piano specifico senza prima valutare il recupero.</p>
                </div>}
                {!hasRoadCoach(goalConfig.targetDistance) && <p className={`text-xs ${textMuted}`}>Per maratona e trail resta per ora la logica conservativa precedente: il nuovo motore è in sperimentazione per 5K, 10K e mezza su strada.</p>}

                {/* Focus Specifico */}
                {!goalConfig.raceId && <><div>
                  <label className="block text-xs font-bold mb-1.5">Focus Allenamento</label>
                  <select
                    value={goalConfig.focus}
                    onChange={(e) => setGoalConfig({ ...goalConfig, focus: e.target.value })}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none ${inputBg}`}
                  >
                    <option value="Velocità e soglia anaerobica">
                      Velocità e soglia anaerobica
                    </option>
                    <option value="Resistenza aerobica e lunghi">
                      Resistenza aerobica e lunghi
                    </option>
                    <option value="Prevenzione infortuni e gradualità">
                      Prevenzione infortuni e gradualità
                    </option>
                    <option value="Potenza in salita e dislivello">
                      Potenza in salita e dislivello
                    </option>
                  </select>
                </div>

                {/* FC Max */}
                <div>
                  <label className="block text-xs font-bold mb-1.5">
                    Frequenza Cardiaca Massima (bpm)
                  </label>
                  <input
                    type="number"
                    value={goalConfig.maxHr}
                    onChange={(e) =>
                      setGoalConfig({ ...goalConfig, maxHr: Number(e.target.value) || 190 })
                    }
                    className={`w-full px-3.5 py-2 rounded-xl border text-sm outline-none ${inputBg}`}
                  />
                </div>

                </>}
                {/* Bottone Genera con AI */}
                <button
                  onClick={() => { if(selectedSeason)generateSeasonPlan();else if(selectedRace)showRacePlan(selectedRace,true);else generateAITrainingPlan(); }}
                  disabled={isGeneratingPlan || !preparation || coachPaused || selectedSeason&&selectedSeasonRaces.length<2}
                  className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#FC4C02] to-[#ff6f31] hover:opacity-95 active:scale-[0.99] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#FC4C02]/25 transition disabled:opacity-60"
                >
                  {isGeneratingPlan ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Generazione piano...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      {selectedSeason?(seasonPlan?'Aggiorna piano stagionale':'Genera piano stagionale'):selectedRace?(selectedRace.plan?'Aggiorna piano gara':'Genera piano gara'):(freePlan?'Aggiorna piano libero':'Genera piano libero')}
                    </>
                  )}
                </button>
              </div>
              <PerformanceRecords records={performanceRecords} profile={freeGoal.coachProfile} today={coachToday} bgCard={bgCard} bgSubCard={bgSubCard} inputBg={inputBg} textMuted={textMuted} onAdd={addRecord} onRemove={id=>setPerformanceRecords(prev=>prev.filter(r=>r.id!==id))} onReference={useRecord}/>
            </div>

            {/* Colonna Destra: Visualizzazione Piano di Allenamento (8 colonne su desktop) */}
            <div className="lg:col-span-8 space-y-5">
              {planError && (
                <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                  {planError}
                </div>
              )}

              {!trainingPlan && !isGeneratingPlan && (
                <div
                  className={`p-10 rounded-2xl border border-dashed text-center flex flex-col items-center justify-center min-h-[420px] ${
                    darkMode ? 'border-slate-800 bg-[#141820]/50' : 'border-slate-300 bg-white'
                  }`}
                >
                  <div className="w-16 h-16 rounded-2xl bg-[#FC4C02]/15 text-[#FC4C02] flex items-center justify-center mb-4">
                    <Calendar className="w-8 h-8" />
                  </div>
                  <h3 className="text-xl font-extrabold">Nessuna tabella generata</h3>
                  <p className={`text-sm ${textMuted} max-w-md mt-2 mb-6`}>
                    Imposta il tuo obiettivo (es. 10K sotto i 42 minuti o Mezza Maratona) e lascia
                    che il coach costruisca un programma su misura in base al tuo profilo e al tempo disponibile.
                  </p>
                  <button
                    onClick={() => { if(selectedSeason)generateSeasonPlan();else if(selectedRace)showRacePlan(selectedRace,true);else generateAITrainingPlan(); }}
                    disabled={!preparation||coachPaused||selectedSeason&&selectedSeasonRaces.length<2}
                    className="disabled:opacity-60 px-6 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#e34402] text-white font-bold text-sm flex items-center gap-2 shadow-md"
                  >
                    <Sparkles className="w-4 h-4" />
                    Crea il mio primo piano
                  </button>
                </div>
              )}

              {!selectedRace && !selectedSeason && !trainingPlan && !isGeneratingPlan && <ExampleCoach bgCard={bgCard} bgSubCard={bgSubCard} textMuted={textMuted}/> }

              {isGeneratingPlan && (
                <div
                  className={`p-12 rounded-2xl border text-center flex flex-col items-center justify-center min-h-[420px] ${bgCard}`}
                >
                  <RefreshCw className="w-10 h-10 text-[#FC4C02] animate-spin mb-4" />
                  <h3 className="text-lg font-extrabold">
                    Costruzione del piano in corso...
                  </h3>
                  <p className={`text-xs ${textMuted} max-w-md mt-2`}>
                    Il coach sta organizzando le sedute, il recupero e il calendario in base al profilo.
                  </p>
                </div>
              )}

              {trainingPlan && !isGeneratingPlan && (
                <div className="space-y-5">
                  {/* Intestazione Piano Generato + Esportazioni */}
                  <div className={`p-6 rounded-2xl border ${bgCard} space-y-4`}>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FC4C02]/15 text-[#FC4C02]">
                            {selectedSeason?'PIANO STAGIONALE':selectedRace?'PIANO GARA':'PIANO LIBERO'}
                          </span>
                          <span className={`text-xs font-semibold ${textMuted}`}>
                            {trainingPlan.startDate && trainingPlan.raceDate ? `${formatDateIT(trainingPlan.startDate+'T12:00:00')} – ${formatDateIT(trainingPlan.raceDate+'T12:00:00')}` : `Passo Gara Stimato: ${trainingPlan.estimatedRacePace}`}
                          </span>
                        </div>
                        <p className={`text-xs mb-1 ${textMuted}`}>Coach locale · dati indipendenti · nessun invio a modelli AI</p>
                        <h2 className="text-xl sm:text-2xl font-extrabold">
                          {trainingPlan.planTitle}
                        </h2>
                        {trainingPlan.startDate && <p className={`text-xs mt-1 ${textMuted}`}>{selectedRace?'Passo gara stimato':'Equivalenza di riferimento'}: {trainingPlan.estimatedRacePace}</p>}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={handleExportPlanCSV}
                          disabled={coachPaused}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition ${bgSubCard} hover:border-[#FC4C02]`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          CSV
                        </button>
                        <button
                          onClick={handleExportPlanICS}
                          disabled={coachPaused}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition ${bgSubCard} hover:border-[#FC4C02]`}
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          Calendario .ICS
                        </button>
                        <button
                          type="button"
                          onClick={deleteCurrentCoachPlan}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-500/30 text-red-500 text-xs font-bold hover:bg-red-500/10 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Elimina piano
                        </button>
                      </div>
                    </div>

                    {selectedSeason&&<SeasonMilestones plan={trainingPlan} bgSubCard={bgSubCard} textMuted={textMuted}/>}
                    {trainingPlan.inputSource==='profile'&&<CoachOverview plan={trainingPlan} bgSubCard={bgSubCard} textMuted={textMuted}/>}

                    {/* Analisi del Coach */}
                    <div className={`p-4 rounded-xl border text-xs sm:text-sm leading-relaxed ${bgSubCard}`}>
                      <span className="font-bold text-[#FC4C02] block mb-1">
                        {trainingPlan.source==='automatic'?'Consigli per la preparazione (piano automatico)':'Consigli per la preparazione:'}
                      </span>
                      {trainingPlan.coachAnalysis}
                    </div>

                    {trainingPlan.inputSource==='profile'&&<details className={`rounded-xl border p-4 text-xs ${bgSubCard}`}>
                      <summary className="cursor-pointer font-bold text-sm">Fonti e limiti del coach</summary>
                      <p className={`mt-2 ${textMuted}`}>Ricerche e statistiche aggregate internazionali, non allenamenti individuali importati. Le regole del coach sono sperimentali e i risultati storici non indicano il tuo livello.</p>
                      <ul className="space-y-3 mt-3">{COACH_EVIDENCE.map(study=><li key={study.id}><a href={study.url} target="_blank" rel="noreferrer" className="font-bold text-[#FC4C02] underline">{study.title}</a><p className={`mt-1 ${textMuted}`}>{study.description} {study.limitation}</p></li>)}</ul>
                    </details>}
                    {trainingPlan.inputSource==='profile'&&<div className={`p-4 rounded-xl border space-y-3 ${coachReview.mode==='pause'?'border-amber-500/60 bg-amber-500/5':bgSubCard}`}>
                      <div><h3 className="font-bold text-sm">Valutazione del recupero</h3><p className={`text-xs sm:text-sm mt-1 ${textMuted}`}>{coachReview.message}</p></div>
                      {trainingPlan.adaptation&&<p className="text-xs text-amber-500">Piano rivisto il {formatDateIT(trainingPlan.adaptation.appliedOn+'T12:00:00')}. Rivaluta prima di proseguire dal {formatDateIT(trainingPlan.adaptation.reviewOn+'T12:00:00')}; le settimane successive sono indicative, non un'autorizzazione a riprendere il carico.</p>}
                      {coachProposal&&!otherPlanPaused&&<div className="space-y-2 border-t border-slate-500/20 pt-3">
                        <p className="text-sm font-bold">Proposta per i prossimi 7 giorni: {coachProposal.beforeKm.toLocaleString('it-IT')} → {coachProposal.afterKm.toLocaleString('it-IT')} km</p>
                        <p className={`text-xs ${textMuted}`}>{coachProposal.affected} sedute future interessate; lo storico e la data della gara restano invariati. Applica solo se sei d'accordo.</p>
                        <button type="button" onClick={applyCoachProposal} className="bg-[#FC4C02] text-white px-3 py-2 rounded-lg font-bold text-xs">Applica il recupero consigliato</button>
                      </div>}
                      {coachPaused&&<p className="text-xs text-amber-500 font-bold">Le sedute future e le esportazioni di tutti i piani restano sospese finché il feedback di interruzione non viene rivalutato.</p>}
                    </div>}

                    {/* Barra Progresso Completamento Piano */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-bold">
                        <span>Avanzamento Allenamenti Completati</span>
                        <span className="text-[#FC4C02]">
                          {planProgress.completed} / {planProgress.total} sedute ({planProgress.pct}
                          %)
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-800/60 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#FC4C02] to-emerald-500 transition-all duration-500"
                          style={{ width: `${planProgress.pct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Accordion Settimane */}
                  <div className="space-y-4">
                    {trainingPlan.weeks.map((week) => {
                      const isOpen = expandedWeek === week.weekNumber;
                      return (
                        <div
                          key={week.weekNumber}
                          className={`rounded-2xl border overflow-hidden transition ${bgCard}`}
                        >
                          {/* Header Settimana */}
                          <div
                            onClick={() => setExpandedWeek(isOpen ? null : week.weekNumber)}
                            className="p-4 sm:p-5 flex items-center justify-between cursor-pointer hover:bg-slate-800/20 transition"
                          >
                            <div className="flex items-center gap-3.5">
                              <div className="w-10 h-10 rounded-xl bg-[#FC4C02]/15 text-[#FC4C02] font-extrabold flex items-center justify-center text-sm">
                                S{week.weekNumber}
                              </div>
                              <div>
                                <h3 className="font-extrabold text-base">
                                  Settimana {week.weekNumber}: {week.theme}
                                </h3>
                                <p className={`text-xs ${textMuted}`}>
                                  {trainingPlan.inputSource==='profile' && week.workouts.some(w=>w.type==='Gara') ? <><span>Allenamento: <strong>{Number(week.workouts.filter(w=>w.type!=='Gara').reduce((n,w)=>n+(w.distanceKm||0),0).toFixed(1))} km</strong> + gara {week.workouts.find(w=>w.type==='Gara')?.distanceKm} km</span> • </> : <>Volume stimato: <strong>{week.totalKm} km</strong> • </>}
                                  {week.workouts.filter((w) => w.type.toLowerCase() !== 'riposo').length}{' '}
                                  allenamenti
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {isOpen ? (
                                <ChevronDown className="w-5 h-5 opacity-60" />
                              ) : (
                                <ChevronRight className="w-5 h-5 opacity-60" />
                              )}
                            </div>
                          </div>

                          {/* Dettaglio Giorni della Settimana */}
                          {isOpen && (
                            <div
                              className={`p-4 sm:p-5 border-t space-y-3 ${
                                darkMode ? 'border-slate-800/80' : 'border-slate-200'
                              }`}
                            >
                              {week.workouts.map((wo) => {
                                const isRest = wo.type.toLowerCase() === 'riposo';
                                return (
                                  <div
                                    key={wo.id}
                                    className={`p-4 rounded-xl border transition ${
                                      wo.completed
                                        ? darkMode
                                          ? 'bg-emerald-950/20 border-emerald-500/30'
                                          : 'bg-emerald-50 border-emerald-200'
                                        : bgSubCard
                                    }`}
                                  >
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                      <div className="space-y-1.5 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <span className="font-extrabold text-xs uppercase tracking-wider text-[#FC4C02]">
                                            {wo.day}
                                          </span>
                                          <span
                                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${getWorkoutBadgeStyle(
                                              wo.type
                                            )}`}
                                          >
                                            {wo.type}
                                          </span>
                                          {!isRest && (
                                            <>
                                              <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-slate-500/10">
                                                📏 {wo.distanceOrDuration}
                                              </span>
                                              <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-slate-500/10">
                                                ⚡ {wo.targetPace}
                                              </span>
                                              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-400">
                                                ❤️ {wo.hrZone}
                                              </span>
                                            </>
                                          )}
                                        </div>

                                        <h4
                                          className={`font-bold text-sm sm:text-base ${
                                            wo.completed ? 'line-through opacity-70' : ''
                                          }`}
                                        >
                                          {wo.title}
                                        </h4>
                                        <p className={`text-xs sm:text-sm ${textMuted}`}>
                                          {wo.description}
                                        </p>
                                      </div>

                                      {!isRest && trainingPlan.inputSource==='profile' && wo.type!=='Gara' ? (
                                        wo.date<=coachToday ? <button type="button" onClick={()=>setFeedbackOpenId(feedbackOpenId===wo.id?null:wo.id)} className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border ${wo.feedback?'border-emerald-500 text-emerald-500':'border-slate-600 hover:border-[#FC4C02]'}`}>{wo.feedback?'Modifica feedback':'Dai feedback'}</button>
                                        : <span className="text-xs text-amber-500">{coachPaused?'Sospesa':trainingPlan.adaptation&&wo.date>trainingPlan.adaptation.reviewOn?'Indicativa · rivalutare':''}</span>
                                      ) : !isRest && (
                                        <button
                                          disabled={coachPaused&&wo.date>coachToday}
                                          onClick={() =>
                                            toggleWorkoutCompleted(week.weekNumber, wo.id)
                                          }
                                          className={`shrink-0 flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                                            wo.completed
                                              ? 'bg-emerald-500 text-white border-emerald-500'
                                              : 'border-slate-600 hover:border-[#FC4C02]'
                                          }`}
                                        >
                                          {wo.completed ? (
                                            <>
                                              <CheckCircle2 className="w-4 h-4" />
                                              Completato
                                            </>
                                          ) : (
                                            <>
                                              <Circle className="w-4 h-4" />
                                              Segna completato
                                            </>
                                          )}
                                        </button>
                                      )}
                                    </div>
                                    {trainingPlan.inputSource==='profile'&&wo.feedback&&<FeedbackSummary feedback={wo.feedback} textMuted={textMuted}/>}
                                    {trainingPlan.inputSource==='profile'&&feedbackOpenId===wo.id&&wo.date<=coachToday&&!isRest&&wo.type!=='Gara'&&<CoachFeedbackForm key={wo.id} workout={wo} inputBg={inputBg} textMuted={textMuted} onSave={value=>saveCoachFeedback(wo.id,value)} onCancel={()=>setFeedbackOpenId(null)}/>}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
          </>
        )}

        {/* ================================================================== */}
        {/* TAB 4: IMPOSTAZIONI CONNESSIONE API STRAVA V3                      */}
        {/* ================================================================== */}
        {activeTab === 'races' && (
          <div className="max-w-5xl mx-auto space-y-5">
            <div className={`p-6 rounded-2xl border ${bgCard}`}>
              <h2 className="text-xl font-extrabold">Gare obiettivo</h2>
              <p className={`text-sm mt-1 ${textMuted}`}>Aggiungi tutte le gare a cui sei iscritto. Compariranno nel calendario; decidi tu quando creare un piano in Allenatore gara.</p>
              <form className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-5" onSubmit={addRace}>
                <input required value={newRace.name} onChange={(e) => setNewRace({...newRace,name:e.target.value})} placeholder="Nome gara" className={`px-3 py-2.5 rounded-xl border text-sm ${inputBg}`} />
                <input required type="date" min={localDate()} value={newRace.date} onChange={(e) => setNewRace({...newRace,date:e.target.value})} className={`px-3 py-2.5 rounded-xl border text-sm ${inputBg}`} />
                <select value={newRace.distance} onChange={(e) => setNewRace({...newRace,distance:e.target.value})} className={`px-3 py-2.5 rounded-xl border text-sm ${inputBg}`}><option>5K</option><option>10K</option><option>Mezza maratona</option><option>Maratona</option><option>Trail</option></select>
                <input value={newRace.target} onChange={(e) => setNewRace({...newRace,target:e.target.value})} placeholder="Obiettivo tempo (facoltativo)" className={`px-3 py-2.5 rounded-xl border text-sm ${inputBg}`} />
                <select aria-label="Priorità della nuova gara" value={newRace.priority} onChange={e=>setNewRace({...newRace,priority:e.target.value})} className={`px-3 py-2.5 rounded-xl border text-sm ${inputBg}`}><option value="">Priorità (opzionale)</option><option value="A">A · Principale</option><option value="B">B · Secondaria</option><option value="C">C · Preparazione</option></select>
                <button className="sm:col-span-2 lg:col-span-5 px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold">Aggiungi gara</button>
              </form>
            </div>
            <div className="grid gap-3">{races.length === 0 ? <div className={`p-8 text-center rounded-2xl border ${bgCard} ${textMuted}`}>Nessuna gara inserita. Aggiungi la tua prossima competizione qui sopra.</div> : races.map((race) => { const days = daysUntilRace(race.date); return <div key={race.id} className={`p-5 rounded-2xl border ${bgCard} flex flex-wrap items-center justify-between gap-3`}><div><div className="font-bold text-lg">{race.name}</div><div className={`text-xs ${textMuted}`}>{new Date(`${race.date}T12:00:00`).toLocaleDateString('it-IT')} · {race.distance} {race.target ? `· ${race.target}` : ''}</div><div className="text-sm text-[#FC4C02] font-semibold mt-1">{days > 0 ? `${days} giorni alla gara` : days === 0 ? 'Gara oggi' : `Gara disputata da ${Math.abs(days)} giorni`}</div></div><div className="flex flex-wrap gap-2 items-center"><select aria-label={`Priorità di ${race.name}`} value={race.priority||''} onChange={e=>changeRacePriority(race.id,e.target.value)} className={`px-3 py-2 rounded-lg border text-xs ${inputBg}`}><option value="">Priorità</option><option value="A">A · Principale</option><option value="B">B · Secondaria</option><option value="C">C · Preparazione</option></select><button onClick={()=>showRacePlan(race)} disabled={days<0&&!race.plan} className="px-3 py-2 rounded-lg bg-[#FC4C02] text-white text-xs font-bold">{race.plan?'Apri piano':'Configura piano'}</button><button onClick={() => {if(seasonPlan?.seasonRaces?.some(r=>r.id===race.id)){triggerNotice('error','Questa gara è inclusa nel piano stagionale. Aggiorna o elimina prima quel piano, senza perdere gli altri programmi.');return;}if(race.plan){const issue=coachPlanDeletionIssue(race.plan,coachToday);if(issue){triggerNotice('error',issue);return;}if(!window.confirm('Rimuovere questa gara e il suo piano, inclusi i feedback? Gli altri piani resteranno invariati.'))return;}setRaces(p=>p.filter(x=>x.id!==race.id));if(selectedRaceId===race.id)setSelectedRaceId(null);if(calendarPlanKey===race.id)setCalendarPlanKey(null);}} className="px-3 py-2 rounded-lg border text-xs">Rimuovi</button></div><RaceStrategy race={race} bgSubCard={bgSubCard} inputBg={inputBg} textMuted={textMuted} onSave={strategy=>setRaces(prev=>prev.map(r=>r.id===race.id?{...r,strategy:cleanRaceStrategy(strategy,r.distance)}:r))}/></div>; })}</div>
          </div>
        )}

        {activeTab === 'shoes' && (
          <div className="max-w-5xl mx-auto space-y-5">
            <div className={`p-6 rounded-2xl border ${bgCard}`}><div className="flex flex-wrap justify-between items-center gap-3"><div><h2 className="text-xl font-extrabold">Le mie scarpe</h2><p className={`text-sm mt-1 ${textMuted}`}>Sincronizza le scarpe associate alle corse Strava e aggiungi eventuali paia manuali.</p></div><button disabled={isSyncing} onClick={handleSyncStrava} className="px-4 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold flex items-center gap-2 disabled:opacity-60"><RefreshCw className={`w-4 h-4 ${isSyncing?'animate-spin':''}`}/>{isSyncing?'Sincronizzazione…':stravaConfig.isConnected?'Sincronizza da Strava':'Connetti Strava'}</button></div><p className={`text-xs mt-2 ${textMuted}`}>I km Strava includono lo storico completo del paio quando disponibile. Le soglie di sostituzione sono indicative e modificabili.</p><h3 className="font-bold text-sm mt-5">Aggiungi manualmente</h3>
              <form className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-5" onSubmit={(e) => {e.preventDefault(); const shoe={...newShoe,id:`shoe_${Date.now()}`,km:Number(newShoe.initialKm)||0};setShoes((p)=>[...p,shoe]);setNewShoe({brand:'',model:'',firstUse:new Date().toISOString().slice(0,10),initialKm:'0',lifespanKm:'700'});triggerNotice('success','Paio di scarpe aggiunto.');}}>
                <input required value={newShoe.brand} onChange={(e)=>setNewShoe({...newShoe,brand:e.target.value})} placeholder="Marca" className={`px-3 py-2 rounded-xl border text-sm ${inputBg}`} /><input required value={newShoe.model} onChange={(e)=>setNewShoe({...newShoe,model:e.target.value})} placeholder="Modello" className={`px-3 py-2 rounded-xl border text-sm ${inputBg}`} /><input type="date" value={newShoe.firstUse} onChange={(e)=>setNewShoe({...newShoe,firstUse:e.target.value})} className={`px-3 py-2 rounded-xl border text-sm ${inputBg}`} /><input type="number" min="0" value={newShoe.initialKm} onChange={(e)=>setNewShoe({...newShoe,initialKm:e.target.value})} placeholder="Km già percorsi" className={`px-3 py-2 rounded-xl border text-sm ${inputBg}`} /><input type="number" min="100" value={newShoe.lifespanKm} onChange={(e)=>setNewShoe({...newShoe,lifespanKm:e.target.value})} placeholder="Durata stimata km" className={`px-3 py-2 rounded-xl border text-sm ${inputBg}`} /><button className="sm:col-span-2 lg:col-span-5 px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold">Aggiungi paio</button>
              </form></div>
            <div className="grid md:grid-cols-2 gap-3">{shoes.length===0 ? <div className={`md:col-span-2 p-8 text-center rounded-2xl border ${bgCard} ${textMuted}`}>Nessuna scarpa registrata. Sincronizza Strava dopo aver associato le scarpe alle tue corse.</div> : shoes.map(shoe=>{
              const mileage=shoeMileage(shoe,activities);
              const limit=Math.max(100,Number(shoe.lifespanKm)||700);
              const pct=Math.min(100,Math.round(mileage.totalKm/limit*100));
              return <div key={shoe.id} className={`p-5 rounded-2xl border ${bgCard}`}>
                <div className="flex justify-between gap-3"><div><div className="font-bold text-lg">{shoeTitle(shoe)}</div>
                  {shoe.stravaGearId ? <><div className="text-xs font-semibold text-[#FC4C02]">Sincronizzata da Strava</div>{shoe.stravaName && shoe.stravaName!==shoeTitle(shoe) && <div className={`text-xs ${textMuted}`}>{shoe.stravaName}</div>}<div className={`text-xs ${textMuted}`}>{shoe.firstObserved ? 'Prima corsa importata: '+formatDateIT(shoe.firstObserved+'T12:00:00') : 'Data primo utilizzo non disponibile'}</div></> : <div className={`text-xs ${textMuted}`}>In uso dal {shoe.firstUse ? formatDateIT(shoe.firstUse+'T12:00:00') : '—'}</div>}
                </div>{!shoe.stravaGearId && <button onClick={()=>{setShoes(p=>p.filter(x=>x.id!==shoe.id));setActivities(p=>p.map(a=>a.shoeId===shoe.id?{...a,shoeId:null}:a));}} className="text-xs text-red-400">Rimuovi</button>}</div>
                <div className="flex justify-between mt-5 text-sm"><b>{mileage.totalKm.toFixed(1)} km</b><span className={textMuted}>Stima {limit} km · {pct}%</span></div>
                <div className="h-2.5 rounded-full bg-slate-700/40 mt-2 overflow-hidden"><div className="h-full rounded-full" style={{width:`${pct}%`,background:pct>=90?'#ef4444':pct>=75?'#f59e0b':'#FC4C02'}}/></div>
                {shoe.stravaGearId && <div className={`text-xs mt-2 ${shoe.stravaStale?'text-amber-400':textMuted}`}>{mileage.partial?'Solo corse importate: totale Strava non disponibile.':`Totale Strava: ${mileage.stravaKm.toFixed(1)} km${shoe.stravaStale?' (ultimo dato disponibile)':''}`}{mileage.localKm>0?` · +${mileage.localKm.toFixed(1)} km registrati solo qui`:''}</div>}
                <p className={`text-xs mt-2 ${pct>=90?'text-red-400':pct>=75?'text-amber-400':textMuted}`}>{pct>=100?'Durata stimata raggiunta: valuta sostituzione.':pct>=90?'Usura elevata: valuta un nuovo paio.':pct>=75?'Hai superato il 75% della durata stimata.':'Usura sotto il 75% della stima.'}</p>
                <label className={`flex items-center justify-between gap-2 text-xs mt-3 ${textMuted}`}><span>Durata stimata (km)</span><input aria-label={`Durata stimata ${shoeTitle(shoe)}`} type="number" min="100" step="50" defaultValue={limit} key={limit} onBlur={e=>{const km=Number(e.target.value);if(Number.isFinite(km)&&km>=100)setShoes(p=>p.map(x=>x.id===shoe.id?{...x,lifespanKm:km}:x));else e.target.value=String(limit);}} className={`w-24 rounded-lg border px-2 py-1.5 text-sm ${inputBg}`}/></label>
              </div>})}</div>
          </div>
        )}

        {activeTab === 'strava_settings' && (
          <div className="max-w-3xl mx-auto space-y-5"><div className={`p-7 rounded-2xl border ${bgCard} space-y-5`}>
            <div><h2 className="text-xl font-extrabold">Account personale</h2><p className={`text-sm ${textMuted}`}>{athleteName} · Strava collegato</p></div>
            <p className={`text-sm ${textMuted}`}>Le gare, i piani e i dati indipendenti vengono salvati nel tuo spazio cloud. Le corse e le scarpe Strava sono ricaricate durante la sessione.</p>
            <div className="flex flex-wrap gap-3"><button onClick={logout} className="px-5 py-3 rounded-xl bg-[#FC4C02] text-white font-bold">Esci</button><button onClick={deleteAccount} className="px-5 py-3 rounded-xl border border-red-500/40 text-red-400 font-bold">Cancella dati e esci</button></div>
            <PrivacyInfo/>
            <div className="mobile-only"><InstallHelp bgCard={bgSubCard} textMuted={textMuted}/></div>
          </div></div>
        )}

      </main>
      <MobileNavigation activeTab={activeTab} onNavigate={navigate} darkMode={darkMode}/>

      {/* ==================================================================== */}
      {/* MODALE AGGIUNTA CORSA MANUALE                                        */}
      {/* ==================================================================== */}
      {showAddModal && (
        <div className="activity-modal fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-label="Aggiungi attività manuale" className={`activity-dialog w-full max-w-md rounded-2xl border p-6 space-y-4 ${bgCard}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-lg">Aggiungi Attività Manuale</h3>
              <button
                onClick={() => setShowAddModal(false)} aria-label="Chiudi aggiunta attività"
                className="text-sm opacity-60 hover:opacity-100"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddManualActivity} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">Titolo Uscita</label>
                <input
                  type="text"
                  required
                  value={newActivity.name}
                  onChange={(e) => setNewActivity({ ...newActivity, name: e.target.value })}
                  placeholder="Es. Corsa Lenta Mattutina"
                  className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${inputBg}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={newActivity.date}
                    onChange={(e) => setNewActivity({ ...newActivity, date: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Tipologia</label>
                  <select
                    value={newActivity.workoutType}
                    onChange={(e) =>
                      setNewActivity({ ...newActivity, workoutType: e.target.value })
                    }
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${inputBg}`}
                  >
                    <option value="Lento">Lento</option>
                    <option value="Medio">Medio</option>
                    <option value="Progressivo">Progressivo</option>
                    <option value="Ripetute">Ripetute</option>
                    <option value="Lungo">Lungo</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Distanza (km)</label>
                  <input
                    type="number"
                    min="0.1" max="500" step="0.1"
                    required
                    value={newActivity.distanceKm}
                    onChange={(e) =>
                      setNewActivity({ ...newActivity, distanceKm: e.target.value })
                    }
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Durata (minuti)</label>
                  <input
                    type="number"
                    required
                    value={newActivity.durationMin}
                    onChange={(e) =>
                      setNewActivity({ ...newActivity, durationMin: e.target.value })
                    }
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${inputBg}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">FC Media</label>
                  <input
                    type="number"
                    value={newActivity.avgHr}
                    onChange={(e) => setNewActivity({ ...newActivity, avgHr: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">D+ (m)</label>
                  <input
                    type="number"
                    value={newActivity.elevation}
                    onChange={(e) =>
                      setNewActivity({ ...newActivity, elevation: e.target.value })
                    }
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${inputBg}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Cadenza</label>
                  <input
                    type="number"
                    value={newActivity.cadence}
                    onChange={(e) => setNewActivity({ ...newActivity, cadence: e.target.value })}
                    className={`w-full px-3 py-2 rounded-xl border text-sm outline-none ${inputBg}`}
                  />
                </div>
              </div>

              {shoes.length > 0 && <div><label className="block text-xs font-bold mb-1">Scarpe utilizzate</label><select value={selectedShoeId} onChange={(e) => setSelectedShoeId(e.target.value)} className={`w-full px-3 py-2 rounded-xl border text-sm ${inputBg}`}><option value="">Seleziona un paio (facoltativo)</option>{shoes.filter(isManualShoe).map((shoe) => <option key={shoe.id} value={shoe.id}>{shoeTitle(shoe)}</option>)}</select></div>}
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className={`px-4 py-2 rounded-xl border text-xs font-bold ${bgSubCard}`}
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FC4C02] text-white text-xs font-extrabold"
                >
                  Salva Corsa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}