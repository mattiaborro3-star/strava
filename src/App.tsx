import React, { useState, useEffect, useMemo } from 'react';
import { isRunningActivity, runningGearId, stravaShoeId, mergeStravaShoes, shoeMileage, shoeTitle } from '../shared/strava-shoes.js';
import { localDate, daysUntilRace, goalForRace, buildRacePlan, dateAfter, preparationWindow, datedWeeks, assignPlanDates } from '../shared/race-plan.js';
import {
  Activity,
  Calendar,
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
const INITIAL_STRAVA_ACTIVITIES = [
  {
    id: 'strava_101',
    name: 'Lungo Domenicale sulla Martesana',
    start_date: '2026-12-13T08:30:00Z',
    distance: 18500, // metri
    moving_time: 5272, // secondi (4:45 min/km)
    total_elevation_gain: 85,
    average_heartrate: 152,
    max_heartrate: 168,
    average_cadence: 87, // passi per piede (174 spm)
    type: 'Run',
    workout_type: 'Lungo',
    perceived_exertion: 7
  },
  {
    id: 'strava_102',
    name: 'Ripetute in pista 6x1000m @ 4:02',
    start_date: '2026-12-10T18:15:00Z',
    distance: 10200,
    moving_time: 2640, // 4:19 min/km inclusi risc/defat
    total_elevation_gain: 15,
    average_heartrate: 169,
    max_heartrate: 186,
    average_cadence: 91,
    type: 'Run',
    workout_type: 'Ripetute',
    perceived_exertion: 9
  },
  {
    id: 'strava_103',
    name: 'Corsa Lenta Rigenerante Parco Sempione',
    start_date: '2026-12-08T07:20:00Z',
    distance: 7500,
    moving_time: 2325, // 5:10 min/km
    total_elevation_gain: 32,
    average_heartrate: 138,
    max_heartrate: 148,
    average_cadence: 84,
    type: 'Run',
    workout_type: 'Lento',
    perceived_exertion: 4
  },
  {
    id: 'strava_104',
    name: 'Test 10K Tempo Run - Ritmo Gara',
    start_date: '2026-12-05T09:00:00Z',
    distance: 10000,
    moving_time: 2540, // 4:14 min/km (42:20)
    total_elevation_gain: 45,
    average_heartrate: 174,
    max_heartrate: 185,
    average_cadence: 90,
    type: 'Run',
    workout_type: 'Medio',
    perceived_exertion: 8
  },
  {
    id: 'strava_105',
    name: 'Progressivo 12km collinare Monte Stella',
    start_date: '2026-12-01T17:45:00Z',
    distance: 12000,
    moving_time: 3360, // 4:40 min/km
    total_elevation_gain: 195,
    average_heartrate: 161,
    max_heartrate: 179,
    average_cadence: 88,
    type: 'Run',
    workout_type: 'Progressivo',
    perceived_exertion: 7
  },
  {
    id: 'strava_106',
    name: 'Mezza Maratona di Allenamento',
    start_date: '2026-11-28T08:00:00Z',
    distance: 21100,
    moving_time: 5950, // 4:42 min/km
    total_elevation_gain: 110,
    average_heartrate: 158,
    max_heartrate: 174,
    average_cadence: 88,
    type: 'Run',
    workout_type: 'Lungo',
    perceived_exertion: 8
  },
  {
    id: 'strava_107',
    name: 'Fondo Lento Mattutino',
    start_date: '2026-11-25T07:00:00Z',
    distance: 8200,
    moving_time: 2501, // 5:05 min/km
    total_elevation_gain: 28,
    average_heartrate: 141,
    max_heartrate: 152,
    average_cadence: 85,
    type: 'Run',
    workout_type: 'Lento',
    perceived_exertion: 5
  },
  {
    id: 'strava_108',
    name: 'Fartlek 10x(1\' veloce / 1\' recupero)',
    start_date: '2026-11-22T18:00:00Z',
    distance: 9400,
    moving_time: 2585, // 4:35 min/km
    total_elevation_gain: 40,
    average_heartrate: 164,
    max_heartrate: 182,
    average_cadence: 89,
    type: 'Run',
    workout_type: 'Ripetute',
    perceived_exertion: 8
  }
];

// ============================================================================
// UTILITY DI FORMATTAZIONE E CALCOLO METRICHE RUNNING
// ============================================================================
const formatPace = (distanceMeters, movingTimeSeconds) => {
  if (!distanceMeters || !movingTimeSeconds) return '--:--';
  const km = distanceMeters / 1000;
  const paceSecondsPerKm = movingTimeSeconds / km;
  const mins = Math.floor(paceSecondsPerKm / 60);
  const secs = Math.round(paceSecondsPerKm % 60);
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
  const avgHR = activity.average_heartrate || 145;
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

async function fetchGeminiWithBackoff(payload, maxRetries = 4) {
  let delay = 1000;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch('/api/coach/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await apiJson(response);
    if (response.ok) return data;
    const message = typeof data.error === 'string' ? data.error : data.error?.message || `Errore generazione AI (${response.status})`;
    if (![429, 502, 504].includes(response.status) || attempt === maxRetries) throw new Error(message);
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay *= 2;
  }
}

// ============================================================================
// COMPONENTE PRINCIPALE APP
// ============================================================================
export default function App() {
  // Tema UI (Dark di default per estetica sportiva moderna stile Strava/Garmin)
  const [darkMode, setDarkMode] = useState(true);

  // Navigazione a schede
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard | activities | planner | races | shoes | strava_settings
  const [races, setRaces] = useState(() => JSON.parse(localStorage.getItem('runcoach_races') || '[]'));
  const [shoes, setShoes] = useState(() => JSON.parse(localStorage.getItem('runcoach_shoes') || '[]'));
  const [newRace, setNewRace] = useState({ name: '', date: '', distance: '10K', target: '' });
  const [newShoe, setNewShoe] = useState({ brand: '', model: '', firstUse: new Date().toISOString().slice(0,10), initialKm: '0', lifespanKm: '700' });
  const [selectedShoeId, setSelectedShoeId] = useState('');

  // Stato Attività Strava
  const [activities, setActivities] = useState(() => {
    const saved = localStorage.getItem('runcoach_activities');
    return saved ? JSON.parse(saved) : INITIAL_STRAVA_ACTIVITIES;
  });

  // Configurazione API Strava
  const [stravaConfig, setStravaConfig] = useState(() => {
    const saved = JSON.parse(localStorage.getItem('runcoach_strava_config') || '{}');
    // Migrazione: non reimportare mai token/secret eventualmente salvati dalla vecchia versione.
    return { athleteName: saved.athleteName || 'Account non collegato', isConnected: false, lastSync: saved.lastSync || new Date().toISOString() };
  });

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotification, setSyncNotification] = useState(null);

  // Stato Modale Aggiunta Attività Manuale
  const [showAddModal, setShowAddModal] = useState(false);
  const [newActivity, setNewActivity] = useState({
    name: '',
    date: new Date().toISOString().split('T')[0],
    distanceKm: '10',
    durationMin: '48',
    elevation: '50',
    avgHr: '155',
    cadence: '88',
    workoutType: 'Lento'
  });

  // Stato Generatore Piano AI
  const [goalConfig, setGoalConfig] = useState(() => ({
    targetDistance: '10K',
    targetTimeOrPace: 'Sotto i 42:00 (Passo 4:12 min/km)',
    daysPerWeek: 4,
    focus: 'Velocità e soglia anaerobica',
    raceDate: dateAfter(28),
    maxHr: 190,
    ...JSON.parse(localStorage.getItem('runcoach_goal_config') || '{}')
  }));

  let preparation = null;
  try { preparation = preparationWindow(goalConfig.raceDate); } catch { /* Invalid/expired date: require selection. */ }

  const [trainingPlan, setTrainingPlan] = useState(() => {
    const saved = localStorage.getItem('runcoach_ai_plan');
    return saved ? JSON.parse(saved) : null;
  });

  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [regeneratingWeek, setRegeneratingWeek] = useState(null);
  const [planError, setPlanError] = useState(null);
  const [expandedWeek, setExpandedWeek] = useState(1);

  // Persistenza su localStorage
  useEffect(() => { localStorage.setItem('runcoach_activities', JSON.stringify(activities)); }, [activities]);
  useEffect(() => { localStorage.setItem('runcoach_races', JSON.stringify(races)); }, [races]);
  useEffect(() => { localStorage.setItem('runcoach_shoes', JSON.stringify(shoes)); }, [shoes]);
  useEffect(() => { localStorage.setItem('runcoach_goal_config', JSON.stringify(goalConfig)); }, [goalConfig]);

  useEffect(() => {
    localStorage.setItem('runcoach_strava_config', JSON.stringify({ athleteName: stravaConfig.athleteName, lastSync: stravaConfig.lastSync }));
  }, [stravaConfig]);

  useEffect(() => {
    if (trainingPlan) {
      localStorage.setItem('runcoach_ai_plan', JSON.stringify(trainingPlan));
      if (trainingPlan.raceId) setRaces(prev => prev.map(race => race.id === trainingPlan.raceId && race.plan !== trainingPlan ? { ...race, plan: trainingPlan } : race));
    }
  }, [trainingPlan]);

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

  // Al ritorno dal redirect OAuth aggiorna lo stato e importa lo storico.
  useEffect(() => {
    fetch('/api/strava/status').then(apiJson).then((data) => { setStravaConfig((prev) => ({ ...prev, isConnected: Boolean(data.connected), athleteName: data.connected ? (data.athlete?.firstname ? `${data.athlete.firstname} ${data.athlete.lastname || ''}`.trim() : 'Account Strava collegato') : 'Account non collegato' })); }).catch(() => {});
    const params = new URLSearchParams(window.location.search);
    if (params.get('strava') === 'connected') {
      window.history.replaceState({}, '', window.location.pathname);
      setStravaConfig((prev) => ({ ...prev, isConnected: true, athleteName: 'Account Strava collegato', lastSync: new Date().toISOString() }));
      triggerNotice('success', 'Autorizzazione completata. Sto sincronizzando le attività…');
      handleSyncStrava();
    }
    if (params.get('strava') === 'error') {
      const reason = params.get('reason') || 'autorizzazione non completata';
      window.history.replaceState({}, '', window.location.pathname);
      triggerNotice('error', `Collegamento Strava non riuscito: ${reason}`);
    }
  }, []);

  const handleSyncStrava = async () => {
    setIsSyncing(true);
    try {
      const response = await fetch('/api/strava/activities');
      const payload = await apiJson(response);
      if (response.status === 401) {
        setStravaConfig((prev) => ({ ...prev, isConnected: false, athleteName: 'Account non collegato' }));
        throw new Error(payload.error || 'Collega prima il tuo account Strava con il pulsante “Connetti Strava”.');
      }
      if (!response.ok) throw new Error(payload.error || 'Errore durante la sincronizzazione Strava.');
      const runActivities = (payload.activities || []).filter(isRunningActivity).map((act) => ({
        id: `strava_${act.id}`, stravaId: String(act.id), name: act.name, start_date: act.start_date,
        distance: act.distance, moving_time: act.moving_time, total_elevation_gain: Math.round(act.total_elevation_gain || 0),
        average_heartrate: Math.round(act.average_heartrate || 0), max_heartrate: Math.round(act.max_heartrate || 0),
        average_cadence: Math.round(act.average_cadence || 0), type: 'Run', sport_type: act.sport_type,
        gear_id: runningGearId(act), workout_type: act.distance > 16000 ? 'Lungo' : act.average_heartrate > 166 ? 'Ripetute' : 'Lento', perceived_exertion: 6
      }));
      setActivities((prev) => {
        const demoIds = new Set(INITIAL_STRAVA_ACTIVITIES.map(a => a.id));
        // Le uscite dimostrative non devono contaminare le statistiche reali.
        const map = new Map(prev.filter(a => a.stravaId || !demoIds.has(a.id)).map((a) => [String(a.stravaId || a.id).replace(/^strava_/, ''), a]));
        runActivities.forEach((a) => {
          const key = String(a.stravaId || a.id);
          const existing = map.get(key);
          const shoeId = a.gear_id ? stravaShoeId(a.gear_id) : existing?.shoeId?.startsWith('strava-gear_') ? null : existing?.shoeId || null;
          map.set(key, { ...existing, ...a, shoeId });
        });
        return [...map.values()].map(a=>a.stravaId && runningGearId(a) ? {...a,shoeId:stravaShoeId(a.gear_id)} : a).sort((a,b) => new Date(b.start_date) - new Date(a.start_date));
      });
      const recentIds=new Set(runActivities.map(a=>a.stravaId));
      const cached=activities.filter(a=>a.stravaId && !recentIds.has(a.stravaId));
      setShoes(prev => mergeStravaShoes(prev, [...cached,...runActivities], payload.gear || []));
      setStravaConfig((prev) => ({ ...prev, isConnected: true, lastSync: new Date().toISOString(), athleteName: payload.athlete?.firstname ? `${payload.athlete.firstname} ${payload.athlete.lastname || ''}`.trim() : 'Account Strava collegato' }));
      const pairCount = new Set(runActivities.map(a => a.gear_id).filter(Boolean)).size;
      const unavailable = payload.gearUnavailable?.length || 0;
      triggerNotice('success', `Sincronizzate ${runActivities.length} corse e ${pairCount} paia da Strava.${unavailable ? ' Alcuni dettagli delle scarpe non sono disponibili: riprova più tardi.' : ''}`);
    } catch (error) {
      triggerNotice('error', error.message || 'Errore durante la sincronizzazione.');
    } finally { setIsSyncing(false); }
  };

  // ==========================================================================
  // IMPORT / EXPORT JSON, GPX, TCX
  // ==========================================================================
  const handleExportJSON = () => {
    const dataStr = JSON.stringify(activities, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `strava_attivita_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    triggerNotice('success', 'Storico attività esportato in formato JSON.');
  };

  const handleFileImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content !== 'string') return;

      try {
        if (file.name.endsWith('.json')) {
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed)) {
            setActivities((prev) => [...parsed, ...prev]);
            triggerNotice('success', `Importate ${parsed.length} attività da file JSON.`);
          }
        } else if (file.name.endsWith('.gpx') || file.name.endsWith('.tcx')) {
          // Parsing semplificato di file GPX/TCX per estrarre traccia e distanza stimata
          const parser = new DOMParser();
          const xmlDoc = parser.parseFromString(content, 'text/xml');
          const trackPoints = xmlDoc.getElementsByTagName('trkpt');
          const nameTag = xmlDoc.getElementsByTagName('name')[0]?.textContent || file.name.replace(/\.(gpx|tcx)$/i, '');

          let totalDist = 0;
          for (let i = 1; i < trackPoints.length; i++) {
            const lat1 = parseFloat(trackPoints[i - 1].getAttribute('lat'));
            const lon1 = parseFloat(trackPoints[i - 1].getAttribute('lon'));
            const lat2 = parseFloat(trackPoints[i].getAttribute('lat'));
            const lon2 = parseFloat(trackPoints[i].getAttribute('lon'));
            // Formula Haversine
            const R = 6371e3;
            const φ1 = (lat1 * Math.PI) / 180;
            const φ2 = (lat2 * Math.PI) / 180;
            const Δφ = ((lat2 - lat1) * Math.PI) / 180;
            const Δλ = ((lon2 - lon1) * Math.PI) / 180;
            const a =
              Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
              Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            totalDist += R * c;
          }

          const finalDist = totalDist > 200 ? Math.round(totalDist) : 8500;
          const estimatedTime = Math.round((finalDist / 1000) * 290); // ~4:50/km

          const importedAct = {
            id: `import_${Date.now()}`,
            name: nameTag,
            start_date: new Date().toISOString(),
            distance: finalDist,
            moving_time: estimatedTime,
            total_elevation_gain: 65,
            average_heartrate: 154,
            max_heartrate: 172,
            average_cadence: 87,
            type: 'Run',
            workout_type: 'Lento',
            perceived_exertion: 6
          };

          setActivities((prev) => [importedAct, ...prev]);
          triggerNotice(
            'success',
            `Traccia ${file.name.toUpperCase()} importata (${(finalDist / 1000).toFixed(2)} km)!`
          );
        } else {
          triggerNotice('error', 'Formato non supportato. Usa .JSON, .GPX o .TCX.');
        }
      } catch (err) {
        triggerNotice('error', 'Errore durante la lettura del file importato.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // ==========================================================================
  // AGGIUNTA MANUALE ATTIVITÀ
  // ==========================================================================
  const handleAddManualActivity = (e) => {
    e.preventDefault();
    const distMeters = Math.round(parseFloat(newActivity.distanceKm || 5) * 1000);
    const timeSec = Math.round(parseFloat(newActivity.durationMin || 25) * 60);

    const created = {
      id: `manual_${Date.now()}`,
      name: newActivity.name.trim() || `Corsa ${newActivity.workoutType}`,
      start_date: new Date(newActivity.date).toISOString(),
      distance: distMeters,
      moving_time: timeSec,
      total_elevation_gain: parseInt(newActivity.elevation || 0, 10),
      average_heartrate: parseInt(newActivity.avgHr || 150, 10),
      max_heartrate: parseInt(newActivity.avgHr || 150, 10) + 16,
      average_cadence: parseInt(newActivity.cadence || 86, 10),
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
      distanceKm: '10',
      durationMin: '48',
      elevation: '50',
      avgHr: '155',
      cadence: '88',
      workoutType: 'Lento'
    });
    triggerNotice('success', 'Nuova attività aggiunta allo storico!');
  };

  const handleDeleteActivity = (id) => {
    setActivities((prev) => prev.filter((a) => a.id !== id));
    triggerNotice('success', 'Attività rimossa.');
  };

  const assignShoeToActivity = (activity, nextShoeId) => {
    if (activity.stravaId && activity.gear_id) {
      triggerNotice('error', 'Modifica le scarpe della corsa su Strava e poi sincronizza.');
      return;
    }
    setActivities(prev => prev.map(item => item.id === activity.id ? { ...item, shoeId: nextShoeId || null } : item));
  };

  const realActivities = () => {
    const demoIds = new Set(INITIAL_STRAVA_ACTIVITIES.map(a => a.id));
    return activities.filter(a => a.stravaId || !demoIds.has(a.id));
  };

  const showRacePlan = (race, regenerate = false) => {
    try {
      const goal = goalForRace(race, goalConfig);
      const plan = !regenerate && race.plan ? race.plan : buildRacePlan(race, realActivities(), goal, localDate(), race.plan);
      setGoalConfig(goal);
      setTrainingPlan(plan);
      setPlanError(null);
      setExpandedWeek(1);
      setActiveTab('planner');
      if (regenerate || !race.plan) triggerNotice('success', 'Piano e consigli creati per la gara.');
    } catch (error) { triggerNotice('error', error.message); }
  };

  const addRace = e => {
    e.preventDefault();
    if (!newRace.name.trim() || !newRace.date) return;
    try {
      const race = { ...newRace, name:newRace.name.trim(), id:`race_${Date.now()}` };
      const goal = goalForRace(race, goalConfig);
      const plan = buildRacePlan(race, realActivities(), goal);
      setRaces(prev => [...prev, { ...race, plan }].sort((a,b)=>a.date.localeCompare(b.date)));
      setGoalConfig(goal);
      setTrainingPlan(plan);
      setPlanError(null);
      setExpandedWeek(1);
      setActiveTab('planner');
      setNewRace({ name:'', date:'', distance:'10K', target:'' });
      triggerNotice('success', 'Gara salvata. Piano e consigli pronti!');
    } catch (error) { triggerNotice('error', error.message); }
  };

  // ==========================================================================
  // CALCOLO KPI E DATI GRAFICI ANALITICI
  // ==========================================================================
  const analytics = useMemo(() => {
    const sorted = [...activities].sort(
      (a, b) => new Date(b.start_date) - new Date(a.start_date)
    );

    const totalDistanceKm = sorted.reduce((acc, a) => acc + a.distance / 1000, 0);
    const totalTimeSec = sorted.reduce((acc, a) => acc + a.moving_time, 0);
    const totalElevation = sorted.reduce((acc, a) => acc + (a.total_elevation_gain || 0), 0);
    const avgHr =
      sorted.length > 0
        ? Math.round(
            sorted.reduce((acc, a) => acc + (a.average_heartrate || 150), 0) / sorted.length
          )
        : 0;

    const avgPaceSec = totalDistanceKm > 0 ? totalTimeSec / totalDistanceKm : 0;
    const avgPaceFormatted =
      avgPaceSec > 0
        ? `${Math.floor(avgPaceSec / 60)}:${
            Math.round(avgPaceSec % 60) < 10 ? '0' : ''
          }${Math.round(avgPaceSec % 60)}`
        : '--:--';

    // Calcolo ACWR (Acute:Chronic Workload Ratio)
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const twentyEightDaysAgo = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000);

    // ACWR semplificato su finestre temporali reali: carico 7 giorni / media settimanale dei 28 giorni.
    const acuteLoad = sorted.filter((act) => new Date(act.start_date) >= sevenDaysAgo && new Date(act.start_date) <= now)
      .reduce((sum, act) => sum + calculateTRIMP(act, goalConfig.maxHr), 0);
    const chronic28d = sorted.filter((act) => new Date(act.start_date) >= twentyEightDaysAgo && new Date(act.start_date) <= now)
      .reduce((sum, act) => sum + calculateTRIMP(act, goalConfig.maxHr), 0);
    const chronicLoadAvg = chronic28d / 4;
    const acwr = chronicLoadAvg > 0 ? Number((acuteLoad / chronicLoadAvg).toFixed(2)) : 0;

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
          hr: act.average_heartrate || 150,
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
      const hrRatio = (act.average_heartrate || 150) / goalConfig.maxHr;
      const mins = Math.round(act.moving_time / 60);
      if (hrRatio < 0.68) zonesCount[0].minutes += mins;
      else if (hrRatio < 0.78) zonesCount[1].minutes += mins;
      else if (hrRatio < 0.85) zonesCount[2].minutes += mins;
      else if (hrRatio < 0.91) zonesCount[3].minutes += mins;
      else zonesCount[4].minutes += mins;
    });

    return {
      sorted,
      totalDistanceKm: totalDistanceKm.toFixed(1),
      last4RunsKm,
      totalElevation,
      avgHr,
      avgPaceFormatted,
      acwr,
      chartRuns,
      zonesCount
    };
  }, [activities, goalConfig.maxHr]);

  // ==========================================================================
  // GENERAZIONE TABELLA DI ALLENAMENTO CON GEMINI AI (STRUCTURED JSON OUTPUT)
  // ==========================================================================
  const generateAITrainingPlan = async (adaptationNote = null, specificWeekToRegen = null) => {
    if (specificWeekToRegen !== null) {
      setRegeneratingWeek(specificWeekToRegen);
    } else {
      setIsGeneratingPlan(true);
    }
    setPlanError(null);

    try {
      const regenerating = specificWeekToRegen !== null;
      if (regenerating && (!trainingPlan?.startDate || !trainingPlan?.raceDate)) {
        throw new Error('Rigenera prima il piano completo per associarlo a date di calendario.');
      }
      const planGoal = regenerating ? (trainingPlan.goal || goalConfig) : goalConfig;
      const window = regenerating
        ? preparationWindow(trainingPlan.raceDate, trainingPlan.startDate)
        : preparationWindow(goalConfig.raceDate);
      const schedule = datedWeeks(window, specificWeekToRegen);
      if (regenerating && schedule[0].dates.at(-1) < localDate()) throw new Error('Questa settimana è già terminata.');

      // Sintesi dello storico Strava per il prompt
      const recentSummary = analytics.sorted
        .slice(0, 8)
        .map(
          (a) =>
            `- ${formatDateIT(a.start_date)}: ${a.name} | ${(a.distance / 1000).toFixed(
              1
            )} km | Passo ${formatPace(a.distance, a.moving_time)} min/km | FC media ${
              a.average_heartrate
            } bpm | D+ ${a.total_elevation_gain}m`
        )
        .join('\n');

      const systemPrompt = `Sei un allenatore professionista di atletica leggera e running certificato FIDAL/World Athletics.
Analizza i dati reali delle ultime corse Strava dell'atleta e crea una tabella di allenamento altamente personalizzata, progressiva, scientificamente prudente e sicura. Adatta il piano esclusivamente al tempo realmente disponibile: non comprimere settimane di carico in pochi giorni. Se mancano meno di 14 giorni, privilegia mantenimento leggero, recupero e tapering; se mancano meno di 7 giorni, niente carichi intensi o lunghi improvvisati. Inserisci tapering prima della gara e giorni di riposo espliciti.
Rispondi ESCLUSIVAMENTE in italiano con dati strutturati secondo lo schema JSON richiesto.`;

      let userPrompt = `Dati Atleta e Obiettivo:
- Distanza Gara Target: ${planGoal.targetDistance}
- Obiettivo Tempo/Passo: ${planGoal.targetTimeOrPace}
- Periodo di preparazione inclusivo: dal ${window.startDate} al ${window.endDate}
- Durata piano: ${window.calendarDays} giorni di calendario, in ${window.weeks} blocchi settimanali (l'ultimo può essere parziale).
- Restituisci SOLO questi blocchi e, in ogni blocco, ESATTAMENTE una voce workouts per ciascuna delle date elencate, in ordine cronologico, riposo incluso. Non aggiungere giorni fuori periodo. Date obbligatorie:
${schedule.map(w=>`Settimana ${w.weekNumber}: ${w.dates.join(', ')}`).join('\n')}
- Giorni di allenamento a settimana: ${planGoal.daysPerWeek} (gli altri giorni devono essere inseriti come "Riposo")
- Focus specifico: ${planGoal.focus}
- FC Massima stimata: ${planGoal.maxHr} bpm
- Volume recente (ultime 4 uscite): ${analytics.last4RunsKm} km | Passo medio storico: ${analytics.avgPaceFormatted} min/km | ACWR attuale: ${analytics.acwr}

Storico ultime corse da Strava:
${recentSummary}
`;

      if (adaptationNote) {
        userPrompt += `\nADATTAMENTO RICHIESTO DALL'ATLETA: "${adaptationNote}". Ricalibra i carichi, i ritmi e i recuperi di conseguenza per evitare sovrallenamento o infortuni.`;
      }

      if (specificWeekToRegen !== null && trainingPlan) {
        userPrompt += `\nRigenera mantenendo coerenza con il piano esistente, concentrandoti in particolare sull'ottimizzazione della Settimana ${specificWeekToRegen}.`;
      }

      const payload = {
        contents: [{ parts: [{ text: userPrompt }] }],
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              planTitle: { type: 'STRING' },
              coachAnalysis: { type: 'STRING' },
              estimatedRacePace: { type: 'STRING' },
              weeks: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    weekNumber: { type: 'INTEGER' },
                    theme: { type: 'STRING' },
                    totalKm: { type: 'NUMBER' },
                    workouts: {
                      type: 'ARRAY',
                      items: {
                        type: 'OBJECT',
                        properties: {
                          id: { type: 'STRING' },
                          day: { type: 'STRING' },
                          type: {
                            type: 'STRING',
                            description:
                              'Uno tra: Lento, Ripetute, Progressivo, Medio, Lungo, Riposo'
                          },
                          title: { type: 'STRING' },
                          distanceOrDuration: { type: 'STRING' },
                          targetPace: { type: 'STRING' },
                          hrZone: { type: 'STRING' },
                          description: { type: 'STRING' }
                        },
                        required: [
                          'id',
                          'day',
                          'type',
                          'title',
                          'distanceOrDuration',
                          'targetPace',
                          'hrZone',
                          'description'
                        ]
                      }
                    }
                  },
                  required: ['weekNumber', 'theme', 'totalKm', 'workouts']
                }
              }
            },
            required: ['planTitle', 'coachAnalysis', 'estimatedRacePace', 'weeks']
          }
        }
      };

      const result = await fetchGeminiWithBackoff(payload);
      const rawText = result?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error('Risposta vuota dal modello Gemini.');
      }

      const parsedPlan = assignPlanDates(JSON.parse(rawText), schedule);

      if (specificWeekToRegen !== null && trainingPlan) {
        const updatedWeeks = trainingPlan.weeks.map((w) =>
          w.weekNumber === specificWeekToRegen
            ? parsedPlan.weeks.find((nw) => nw.weekNumber === specificWeekToRegen) || w
            : w
        );
        setTrainingPlan({ ...trainingPlan, weeks: updatedWeeks });
        triggerNotice('success', `Settimana ${specificWeekToRegen} rigenerata con successo!`);
      } else {
        setTrainingPlan({...parsedPlan, source:'ai', startDate:window.startDate, raceDate:window.endDate, goal:{...planGoal}});
        setExpandedWeek(1);
        triggerNotice(
          'success',
          adaptationNote
            ? 'Piano adattato con successo alle tue condizioni!'
            : 'Nuova tabella di allenamento generata da Gemini AI!'
        );
      }
    } catch (err) {
      console.error(err);
      setPlanError(
        err.message || 'Impossibile generare il piano con Gemini AI al momento. Riprova tra qualche secondo.'
      );
    } finally {
      setIsGeneratingPlan(false);
      setRegeneratingWeek(null);
    }
  };

  // Toggle completamento singolo allenamento
  const toggleWorkoutCompleted = (weekNum, workoutId) => {
    if (!trainingPlan) return;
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
    if (!trainingPlan) return;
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
    a.download = `Piano_Allenamento_${goalConfig.targetDistance}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    triggerNotice('success', 'Tabella esportata in formato CSV (compatibile Excel).');
  };

  const handleExportPlanICS = () => {
    if (!trainingPlan) return;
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
    a.download = `Calendario_Allenamenti_${goalConfig.targetDistance}.ics`;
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
  const planProgress = useMemo(() => {
    if (!trainingPlan) return { completed: 0, total: 0, pct: 0 };
    let completed = 0;
    let total = 0;
    trainingPlan.weeks.forEach((w) =>
      w.workouts.forEach((wo) => {
        if (wo.type.toLowerCase() !== 'riposo') {
          total++;
          if (wo.completed) completed++;
        }
      })
    );
    return {
      completed,
      total,
      pct: total > 0 ? Math.round((completed / total) * 100) : 0
    };
  }, [trainingPlan]);

  return (
    <div className={`min-h-screen transition-colors duration-200 ${bgMain} font-sans`}>
      {/* ==================================================================== */}
      {/* TOP NAVIGATION BAR                                                   */}
      {/* ==================================================================== */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          darkMode ? 'bg-[#0B0D11]/90 border-slate-800' : 'bg-white/90 border-slate-200'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between h-16 gap-3">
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
                  Analisi Performance & Tabelle Allenamento AI
                </p>
              </div>
            </div>

            {/* Azioni Rapide Header */}
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={stravaConfig.isConnected ? handleSyncStrava : connectStrava}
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
                title="Cambia tema Chiaro/Scuro"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Barra Navigazione Schede */}
          <nav className="flex items-center gap-1 sm:gap-2 overflow-x-auto pb-2 pt-1 no-scrollbar">
            {[
              { id: 'dashboard', label: 'Dashboard', icon: BarChart2 },
              {
                id: 'activities',
                label: `Attività Strava (${activities.length})`,
                icon: Activity
              },
              { id: 'planner', label: 'Allenatore AI', icon: Sparkles },
              { id: 'races', label: 'Gare', icon: Calendar },
              { id: 'shoes', label: 'Le mie scarpe', icon: Award },
              { id: 'strava_settings', label: 'Collega Strava', icon: Settings }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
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
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* ================================================================== */}
        {/* TAB 1: DASHBOARD ANALITICA DELLE PERFORMANCE                       */}
        {/* ================================================================== */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Stato Connessione Strava Banner */}
            <div
              className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${bgCard}`}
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
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">
                      {stravaConfig.isConnected
                        ? 'Account Strava Collegato (API v3 Live)'
                        : 'Modalità Dataset Demo Attiva'}
                    </span>
                    <span className={`text-xs ${textMuted}`}>
                      • Ultimo agg.: {formatDateIT(stravaConfig.lastSync)}
                    </span>
                  </div>
                  <p className={`text-xs ${textMuted} mt-0.5`}>
                    {stravaConfig.isConnected
                      ? `Atleta: ${stravaConfig.athleteName}`
                      : 'Collega il tuo account Strava con OAuth oppure usa lo storico demo per esplorare RunCoach AI.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('strava_settings')}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition ${bgSubCard} hover:border-[#FC4C02]`}
                >
                  Configura Strava
                </button>
                <button
                  onClick={() => setActiveTab('planner')}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FC4C02] to-[#ff6b2b] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Genera Tabella AI
                </button>
              </div>
            </div>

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
                  Ritmo aerobico costante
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
                  <span className="text-2xl font-extrabold">{analytics.acwr}</span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      analytics.acwr >= 0.8 && analytics.acwr <= 1.3
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {analytics.acwr >= 0.8 && analytics.acwr <= 1.3 ? 'Ottimale' : 'Attenzione'}
                  </span>
                </div>
                <p className={`text-xs ${textMuted} mt-1`}>Range ideale: 0.80 - 1.30</p>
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
                  <span className="text-2xl font-extrabold">{analytics.avgHr}</span>
                  <span className={`text-xs font-semibold ${textMuted}`}>bpm</span>
                </div>
                <p className={`text-xs ${textMuted} mt-1`}>
                  ~{Math.round((analytics.avgHr / goalConfig.maxHr) * 100)}% FCmax ({goalConfig.maxHr})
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
                <p className={`text-xs ${textMuted} mt-1`}>Su {activities.length} corse</p>
              </div>
            </div>

            {/* Sezione Grafici Interattivi */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Grafico 1: Chilometraggio per Uscita */}
              <div className={`lg:col-span-2 p-6 rounded-2xl border ${bgCard}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                  <div>
                    <h3 className="font-bold text-base">Andamento Chilometraggio & Carico TRIMP</h3>
                    <p className={`text-xs ${textMuted}`}>
                      Distanza percorsa (km) nelle ultime uscite sincronizzate da Strava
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
                  <h3 className="font-bold text-base">Distribuzione Zone FC (Z1–Z5)</h3>
                  <p className={`text-xs ${textMuted} mb-4`}>
                    Minuti trascorsi per fascia di intensità cardiaca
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
                  Consiglio AI: Mantieni circa l'80% del volume settimanale in Z1-Z2 per ottimizzare la base aerobica.
                </div>
              </div>
            </div>

            {/* Grafico 3: Trend Passo Medio */}
            <div className={`p-6 rounded-2xl border ${bgCard}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-bold text-base">Trend Passo Medio & Frequenza Cardiaca</h3>
                  <p className={`text-xs ${textMuted}`}>
                    Confronto tra ritmo medio (min/km decimale) e sforzo cardiaco (bpm)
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
                  Tutte le uscite sincronizzate da Strava o importate da file GPX/TCX/JSON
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

                <label
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${bgSubCard} hover:border-[#FC4C02]`}
                >
                  <Upload className="w-4 h-4" />
                  Importa GPX / TCX / JSON
                  <input
                    type="file"
                    accept=".json,.gpx,.tcx"
                    onChange={handleFileImport}
                    className="hidden"
                  />
                </label>

                <button
                  onClick={handleExportJSON}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${bgSubCard} hover:border-[#FC4C02]`}
                >
                  <Download className="w-4 h-4" />
                  Esporta JSON
                </button>
              </div>
            </div>

            {/* Lista Attività */}
            <div className="grid grid-cols-1 gap-3.5">
              {analytics.sorted.map((act) => {
                const pace = formatPace(act.distance, act.moving_time);
                const trimp = calculateTRIMP(act, goalConfig.maxHr);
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
                            {act.workout_type || 'Corsa'}
                          </span>
                          <span className={`text-xs ${textMuted}`}>
                            {formatDateIT(act.start_date)}
                          </span>
                        </div>
                        <h3 className="font-bold text-base sm:text-lg">{act.name}</h3>
                        {act.stravaId && act.gear_id ? <div className={`text-xs ${textMuted}`}><span className="text-[#FC4C02] font-semibold">Scarpe Strava:</span> {shoeTitle(shoes.find(s => s.stravaGearId === act.gear_id) || {stravaGearId:act.gear_id})} <span>· modifica su Strava</span></div> : shoes.length > 0 && <div className="mt-1"><select aria-label="Associa scarpe a questa corsa" value={act.shoeId || ''} onChange={(e) => assignShoeToActivity(act, e.target.value)} className={`max-w-xs px-2 py-1 rounded-lg border text-xs ${inputBg}`}><option value="">Associa scarpe utilizzate…</option>{shoes.filter(s=>!act.stravaId || !s.stravaGearId).map((shoe) => <option key={shoe.id} value={shoe.id}>{shoeTitle(shoe)}</option>)}</select>{act.stravaId && <p className={`text-[11px] mt-1 ${textMuted}`}>Nessun paio assegnato su Strava.</p>}</div>}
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
                          <span className={`block text-[11px] uppercase ${textMuted}`}>Passo</span>
                          <span className="font-extrabold text-sm sm:text-base text-[#FC4C02]">
                            {pace} /km
                          </span>
                        </div>

                        <div>
                          <span className={`block text-[11px] uppercase ${textMuted}`}>Tempo</span>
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
                            title="Elimina attività"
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
        {activeTab === 'planner' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Colonna Sinistra: Configurazione Obiettivo AI (4 colonne su desktop) */}
            <div className="lg:col-span-4 space-y-5">
              <div className={`p-5 sm:p-6 rounded-2xl border ${bgCard} space-y-4`}>
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-[#FC4C02]/15 text-[#FC4C02]">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-extrabold text-base">{goalConfig.raceId ? 'Obiettivo gara' : 'Configura Piano AI'}</h2>
                    <p className={`text-xs ${textMuted}`}>
                      {goalConfig.raceId ? goalConfig.raceName : `Basato sulle tue ${activities.length} corse`}
                    </p>
                  </div>
                </div>

                {goalConfig.raceId && <div className={`p-3 rounded-xl border text-sm ${bgSubCard}`}><div className="font-bold">{goalConfig.targetDistance} · {formatDateIT(goalConfig.raceDate+'T12:00:00')}</div><div className={`text-xs mt-1 ${textMuted}`}>{goalConfig.targetTimeOrPace || 'Nessun tempo obiettivo'} · {preparation?.remainingDays ?? 0} giorni alla gara</div><button type="button" className="text-xs text-[#FC4C02] font-bold mt-2" onClick={()=>setGoalConfig(p=>({...p,raceId:null,raceName:null}))}>Crea invece un piano libero AI</button></div>}
                {/* Distanza Target */}
                {!goalConfig.raceId && <><div>
                  <label className="block text-xs font-bold mb-1.5">Distanza Gara Obiettivo</label>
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
                    placeholder="Es. 10K sotto i 42 minuti o 4:15 min/km"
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
                  </> : <div className="text-xs text-red-400">Seleziona una data valida da oggi ai prossimi due anni.</div>}
                </div>
                {/* Frequenza settimanale */}
                <div>
                  <div>
                    <label className="block text-xs font-bold mb-1.5">Uscite / Settimana</label>
                    <select
                      value={goalConfig.daysPerWeek}
                      onChange={(e) =>
                        setGoalConfig({ ...goalConfig, daysPerWeek: Number(e.target.value) })
                      }
                      className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none ${inputBg}`}
                    >
                      <option value={3}>3 giorni / sett.</option>
                      <option value={4}>4 giorni / sett.</option>
                      <option value={5}>5 giorni / sett.</option>
                      <option value={6}>6 giorni / sett.</option>
                    </select>
                  </div>
                </div>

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
                  onClick={() => { const race=races.find(r=>r.id===goalConfig.raceId); if(race) showRacePlan(race,true); else generateAITrainingPlan(); }}
                  disabled={isGeneratingPlan || !preparation}
                  className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#FC4C02] to-[#ff6f31] hover:opacity-95 active:scale-[0.99] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#FC4C02]/25 transition disabled:opacity-60"
                >
                  {isGeneratingPlan ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Analisi Strava & Generazione...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      {goalConfig.raceId ? 'Aggiorna piano gara' : 'Genera Tabella con Gemini AI'}
                    </>
                  )}
                </button>
              </div>

              {/* Adattamento Rapido Fatica / Imprevisti */}
              {trainingPlan && trainingPlan.source!=='automatic' && (
                <div className={`p-5 rounded-2xl border ${bgCard} space-y-3`}>
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#FC4C02]" />
                    Adattamento Dinamico AI
                  </h3>
                  <p className={`text-xs ${textMuted}`}>
                    Hai saltato una seduta o senti le gambe pesanti? Ricalibra subito il piano:
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      onClick={() =>
                        generateAITrainingPlan(
                          'Mi sento affaticato e ho le gambe pesanti: riduci il volume del 20% questa settimana e inserisci più recupero in Z1-Z2.'
                        )
                      }
                      disabled={isGeneratingPlan}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold text-left flex items-center justify-between transition ${bgSubCard} hover:border-amber-500`}
                    >
                      <span>😓 Mi sento affaticato (Scarico -20%)</span>
                      <ChevronRight className="w-4 h-4 opacity-60" />
                    </button>
                    <button
                      onClick={() =>
                        generateAITrainingPlan(
                          'Ho saltato gli ultimi 2 allenamenti: ridistribuisci gli stimoli chiave senza sovraccaricare.'
                        )
                      }
                      disabled={isGeneratingPlan}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold text-left flex items-center justify-between transition ${bgSubCard} hover:border-blue-500`}
                    >
                      <span>⏭️ Ho saltato un allenamento</span>
                      <ChevronRight className="w-4 h-4 opacity-60" />
                    </button>
                  </div>
                </div>
              )}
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
                    che l'intelligenza artificiale analizzi le tue attività Strava per costruire un
                    programma su misura.
                  </p>
                  <button
                    onClick={() => { const race=races.find(r=>r.id===goalConfig.raceId); if(race) showRacePlan(race,true); else generateAITrainingPlan(); }}
                    disabled={!preparation}
                    className="disabled:opacity-60 px-6 py-3 rounded-xl bg-[#FC4C02] hover:bg-[#e34402] text-white font-bold text-sm flex items-center gap-2 shadow-md"
                  >
                    <Sparkles className="w-4 h-4" />
                    Crea il mio primo Piano AI
                  </button>
                </div>
              )}

              {isGeneratingPlan && (
                <div
                  className={`p-12 rounded-2xl border text-center flex flex-col items-center justify-center min-h-[420px] ${bgCard}`}
                >
                  <RefreshCw className="w-10 h-10 text-[#FC4C02] animate-spin mb-4" />
                  <h3 className="text-lg font-extrabold">
                    Elaborazione Fisiologica e Calcolo Ritmi in corso...
                  </h3>
                  <p className={`text-xs ${textMuted} max-w-md mt-2`}>
                    Gemini AI sta analizzando il tuo passo medio ({analytics.avgPaceFormatted}{' '}
                    min/km), le zone cardiache e il carico ACWR ({analytics.acwr}) per strutturare
                    le settimane di carico e scarico.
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
                            {trainingPlan.source==='automatic'?'PIANO AUTOMATICO GARA':'PIANO PERSONALIZZATO AI'}
                          </span>
                          <span className={`text-xs font-semibold ${textMuted}`}>
                            {trainingPlan.startDate && trainingPlan.raceDate ? `${formatDateIT(trainingPlan.startDate+'T12:00:00')} – ${formatDateIT(trainingPlan.raceDate+'T12:00:00')}` : `Passo Gara Stimato: ${trainingPlan.estimatedRacePace}`}
                          </span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-extrabold">
                          {trainingPlan.planTitle}
                        </h2>
                        {trainingPlan.source!=='automatic' && trainingPlan.startDate && <p className={`text-xs mt-1 ${textMuted}`}>Passo gara stimato: {trainingPlan.estimatedRacePace}</p>}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={handleExportPlanCSV}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition ${bgSubCard} hover:border-[#FC4C02]`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          CSV
                        </button>
                        <button
                          onClick={handleExportPlanICS}
                          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition ${bgSubCard} hover:border-[#FC4C02]`}
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          Calendario .ICS
                        </button>
                      </div>
                    </div>

                    {/* Analisi del Coach AI */}
                    <div className={`p-4 rounded-xl border text-xs sm:text-sm leading-relaxed ${bgSubCard}`}>
                      <span className="font-bold text-[#FC4C02] block mb-1">
                        {trainingPlan.source==='automatic'?'Consigli per la preparazione (piano automatico)':'Analisi del Coach AI sui tuoi dati Strava:'}
                      </span>
                      {trainingPlan.coachAnalysis}
                    </div>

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
                      const isRegenThis = regeneratingWeek === week.weekNumber;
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
                                  Volume stimato: <strong>{week.totalKm} km</strong> •{' '}
                                  {week.workouts.filter((w) => w.type.toLowerCase() !== 'riposo').length}{' '}
                                  allenamenti
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {trainingPlan.source!=='automatic' && <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  generateAITrainingPlan(null, week.weekNumber);
                                }}
                                disabled={isRegenThis}
                                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition ${bgSubCard} hover:border-[#FC4C02]`}
                                title="Rigenera solo questa settimana"
                              >
                                <RefreshCw
                                  className={`w-3.5 h-3.5 ${isRegenThis ? 'animate-spin' : ''}`}
                                />
                                <span className="hidden sm:inline">Rigenera</span>
                              </button>}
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

                                      {!isRest && (
                                        <button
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
        )}

        {/* ================================================================== */}
        {/* TAB 4: IMPOSTAZIONI CONNESSIONE API STRAVA V3                      */}
        {/* ================================================================== */}
        {activeTab === 'races' && (
          <div className="max-w-5xl mx-auto space-y-5">
            <div className={`p-6 rounded-2xl border ${bgCard}`}>
              <h2 className="text-xl font-extrabold">Gare obiettivo</h2>
              <p className={`text-sm mt-1 ${textMuted}`}>Inserisci la gara: appena la salvi, RunCoach crea un piano giornaliero e consigli fino alla data prevista, anche senza Gemini.</p>
              <form className="grid grid-cols-1 md:grid-cols-4 gap-3 mt-5" onSubmit={addRace}>
                <input required value={newRace.name} onChange={(e) => setNewRace({...newRace,name:e.target.value})} placeholder="Nome gara" className={`px-3 py-2.5 rounded-xl border text-sm ${inputBg}`} />
                <input required type="date" min={localDate()} value={newRace.date} onChange={(e) => setNewRace({...newRace,date:e.target.value})} className={`px-3 py-2.5 rounded-xl border text-sm ${inputBg}`} />
                <select value={newRace.distance} onChange={(e) => setNewRace({...newRace,distance:e.target.value})} className={`px-3 py-2.5 rounded-xl border text-sm ${inputBg}`}><option>5K</option><option>10K</option><option>Mezza maratona</option><option>Maratona</option><option>Trail</option></select>
                <input value={newRace.target} onChange={(e) => setNewRace({...newRace,target:e.target.value})} placeholder="Obiettivo tempo (facoltativo)" className={`px-3 py-2.5 rounded-xl border text-sm ${inputBg}`} />
                <button className="md:col-span-4 px-5 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold">Aggiungi gara e crea piano</button>
              </form>
            </div>
            <div className="grid gap-3">{races.length === 0 ? <div className={`p-8 text-center rounded-2xl border ${bgCard} ${textMuted}`}>Nessuna gara inserita. Aggiungi la tua prossima competizione qui sopra.</div> : races.map((race) => { const days = daysUntilRace(race.date); return <div key={race.id} className={`p-5 rounded-2xl border ${bgCard} flex flex-wrap items-center justify-between gap-3`}><div><div className="font-bold text-lg">{race.name}</div><div className={`text-xs ${textMuted}`}>{new Date(`${race.date}T12:00:00`).toLocaleDateString('it-IT')} · {race.distance} {race.target ? `· ${race.target}` : ''}</div><div className="text-sm text-[#FC4C02] font-semibold mt-1">{days > 0 ? `${days} giorni alla gara` : days === 0 ? 'Gara oggi' : `Gara disputata da ${Math.abs(days)} giorni`}</div></div><div className="flex gap-2"><button onClick={()=>showRacePlan(race)} disabled={days<0} className="px-3 py-2 rounded-lg bg-[#FC4C02] text-white text-xs font-bold">{race.plan?'Apri piano':'Crea piano'}</button>{race.plan && days>=0 && <button onClick={()=>showRacePlan(race,true)} className="px-3 py-2 rounded-lg border text-xs">Aggiorna piano</button>}<button onClick={() => {setRaces(p=>p.filter(x=>x.id!==race.id));if(goalConfig.raceId===race.id)setGoalConfig(p=>({...p,raceId:null,raceName:null}));}} className="px-3 py-2 rounded-lg border text-xs">Rimuovi</button></div></div>; })}</div>
          </div>
        )}

        {activeTab === 'shoes' && (
          <div className="max-w-5xl mx-auto space-y-5">
            <div className={`p-6 rounded-2xl border ${bgCard}`}><div className="flex flex-wrap justify-between items-center gap-3"><div><h2 className="text-xl font-extrabold">Le mie scarpe</h2><p className={`text-sm mt-1 ${textMuted}`}>Sincronizza le scarpe associate alle corse Strava e aggiungi eventuali paia manuali.</p></div><button disabled={isSyncing} onClick={stravaConfig.isConnected ? handleSyncStrava : connectStrava} className="px-4 py-2.5 rounded-xl bg-[#FC4C02] text-white text-sm font-bold flex items-center gap-2 disabled:opacity-60"><RefreshCw className={`w-4 h-4 ${isSyncing?'animate-spin':''}`}/>{isSyncing?'Sincronizzazione…':stravaConfig.isConnected?'Sincronizza da Strava':'Connetti Strava'}</button></div><p className={`text-xs mt-2 ${textMuted}`}>I km Strava includono lo storico completo del paio quando disponibile. Le soglie di sostituzione sono indicative e modificabili.</p><h3 className="font-bold text-sm mt-5">Aggiungi manualmente</h3>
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
            <div className="flex items-center gap-3"><div className="w-12 h-12 rounded-2xl bg-[#FC4C02] text-white flex items-center justify-center font-black text-xl">S</div><div><h2 className="text-xl font-extrabold">Collega il tuo account Strava</h2><p className={`text-sm ${textMuted}`}>Autorizzazione ufficiale Strava OAuth 2.0</p></div></div>
            <div className={`p-4 rounded-xl border ${bgSubCard} text-sm ${textMuted}`}>Accederai direttamente alla pagina ufficiale Strava, potrai autorizzare RunCoach AI e tornerai qui con le attività sincronizzate. Non inserire qui password Strava o Google: l'accesso avviene solo sul sito Strava. Il collegamento richiede il backend configurato con Client ID e Client Secret.</div>
            <div className="flex flex-wrap items-center gap-3"><button onClick={connectStrava} className="px-6 py-3 rounded-xl bg-[#FC4C02] text-white font-extrabold text-sm">{stravaConfig.isConnected?'Ricollega Strava':'Connetti Strava'}</button><button onClick={handleSyncStrava} disabled={isSyncing} className={`px-5 py-3 rounded-xl border text-sm font-bold ${bgSubCard}`}>{isSyncing?'Sincronizzazione…':'Sincronizza attività'}</button></div>
            <div className={`text-xs ${textMuted}`}>{stravaConfig.isConnected ? `Collegato · ${stravaConfig.athleteName} · Ultimo aggiornamento ${formatDateIT(stravaConfig.lastSync)}` : 'Account non ancora collegato.'}</div>
            <div className="border-t border-slate-700/40 pt-4 text-xs"><a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer" className="text-[#FC4C02] underline">Apri le impostazioni API Strava</a><p className={`mt-2 ${textMuted}`}>Per motivi di sicurezza Client Secret e token vengono configurati sul server, non nel browser.</p></div>
          </div></div>
        )}

      </main>

      {/* ==================================================================== */}
      {/* MODALE AGGIUNTA CORSA MANUALE                                        */}
      {/* ==================================================================== */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`w-full max-w-md rounded-2xl border p-6 space-y-4 ${bgCard}`}>
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-lg">Aggiungi Attività Manuale</h3>
              <button
                onClick={() => setShowAddModal(false)}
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
                    step="0.1"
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

              {shoes.length > 0 && <div><label className="block text-xs font-bold mb-1">Scarpe utilizzate</label><select value={selectedShoeId} onChange={(e) => setSelectedShoeId(e.target.value)} className={`w-full px-3 py-2 rounded-xl border text-sm ${inputBg}`}><option value="">Seleziona un paio (facoltativo)</option>{shoes.map((shoe) => <option key={shoe.id} value={shoe.id}>{shoeTitle(shoe)}</option>)}</select></div>}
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