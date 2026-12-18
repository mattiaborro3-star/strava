import React,{useEffect,useMemo,useState} from 'react';
import { BarChart2,ChevronRight,Clock,Heart,Mountain,Zap,Compass,ExternalLink } from 'lucide-react';
import { ResponsiveContainer,AreaChart,Area,LineChart,Line,BarChart,Bar,XAxis,YAxis,Tooltip,CartesianGrid } from 'recharts';
import {activityDisplayPoints,paceLabel,officialPeriodPace,officialPeriodRange,dateRangeBounds,filterActivitiesInRange} from '../shared/strava-display.js';
import {isRunningActivity} from '../shared/strava-shoes.js';

const decimal=(v,digits=1)=>v==null?'—':Number(v).toLocaleString('it-IT',{minimumFractionDigits:digits,maximumFractionDigits:digits});
const duration=(v)=>v==null?'—':`${Math.floor(v/3600)}h ${Math.floor(v%3600/60)}m`;
const fullDate=(iso)=>new Date(iso).toLocaleDateString('it-IT',{day:'2-digit',month:'short',year:'numeric'});
const shortDate=iso=>new Date(iso).toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit'});

export default function StravaDashboard({accountId,lastSync,pageLimited,activities,runTotals,runTotalsUnavailable,isSyncing,syncError,darkMode,bgCard,bgSubCard,textMuted,onActivities}){
  const [period,setPeriod]=useState('recent_run_totals');
  const [limit,setLimit]=useState(100);
  const [draft,setDraft]=useState(()=>officialPeriodRange('recent_run_totals'));
  const [applied,setApplied]=useState(null);
  const [customResult,setCustomResult]=useState(null);
  const [customError,setCustomError]=useState('');
  const [customLoading,setCustomLoading]=useState(false);
  const isCustom=period==='custom';
  const bounds=dateRangeBounds(draft.from,draft.to);
  const today=officialPeriodRange('recent_run_totals').to;
  const validDraft=!!bounds&&draft.to<=today;
  useEffect(()=>{
    if(!isCustom||!applied||isSyncing)return;
    const interval=dateRangeBounds(applied.from,applied.to);
    if(!interval)return;
    const controller=new AbortController();
    setCustomLoading(true);setCustomResult(null);setCustomError('');
    (async()=>{
      try{
        const response=await fetch('/api/strava/activities?'+new URLSearchParams({after:String(interval.after),before:String(interval.before)}),{cache:'no-store',signal:controller.signal,headers:{'X-RunCoach-Account':accountId}});
        const payload=await response.json();
        if(!response.ok)throw new Error(payload.error||'Impossibile caricare il periodo.');
        if(String(payload.athlete?.id)!==accountId||!Array.isArray(payload.activities))throw new Error('Dati account non validi.');
        const runs=payload.activities.filter(isRunningActivity).map(a=>({...a,stravaId:String(a.id)}));
        if(!controller.signal.aborted)setCustomResult({activities:runs,pageLimited:!!payload.pageLimited,from:applied.from,to:applied.to});
      }catch(err){if(!controller.signal.aborted)setCustomError(err.message||'Errore caricamento periodo.');}
      finally{if(!controller.signal.aborted)setCustomLoading(false);}
    })();
    return ()=>controller.abort();
  },[isCustom,applied,isSyncing,lastSync,accountId]);
  const activeRange=isCustom?applied:officialPeriodRange(period);
  const matchesCustom=customResult&&applied&&customResult.from===applied.from&&customResult.to===applied.to;
  const baseRows=isCustom?(matchesCustom?customResult.activities:[]):activities;
  const selectedActivities=useMemo(()=>filterActivitiesInRange(baseRows,activeRange),[baseRows,activeRange?.from,activeRange?.to]);
  const rows=useMemo(()=>activityDisplayPoints(selectedActivities,limit),[selectedActivities,limit]);
  const allRows=useMemo(()=>activityDisplayPoints(selectedActivities,100),[selectedActivities]);
  const latest=rows.at(-1);
  const total=isCustom?null:runTotals?.[period];
  const usableTotals=Boolean(total);
  const metrics=[
    {label:'Chilometri',value:decimal(total?.distance==null?null:total.distance/1000),unit:'km',icon:Compass,color:'#FC4C02',detail:'Totale Strava del periodo'},
    {label:'Passo medio',value:paceLabel(officialPeriodPace(total)),unit:'min/km',icon:Zap,color:'#60a5fa',detail:'Tempo / distanza ufficiali'},
    {label:'Tempo',value:duration(total?.moving_time),unit:'',icon:Clock,color:'#34d399',detail:'Tempo in movimento'},
    {label:'FC media',value:'—',unit:'bpm',icon:Heart,color:'#fb7185',detail:'Media di periodo non fornita'},
    {label:'Dislivello',value:decimal(total?.elevation_gain,0),unit:'m D+',icon:Mountain,color:'#c084fc',detail:'Totale Strava del periodo'}
  ];
  const tick={fontSize:11,fill:darkMode?'#94a3b8':'#64748b'};
  const grid=darkMode?'#263140':'#e2e8f0';
  const tooltip={backgroundColor:darkMode?'#141820':'#fff',color:darkMode?'#e2e8f0':'#0f172a',borderColor:grid,borderRadius:12,fontSize:12};
  const empty=(text)=><div className={`h-full flex justify-center items-center text-sm text-center ${textMuted}`}>{text}</div>;
  const chart=(key,title,unit,color,style='line',format=(v)=>decimal(v,1))=>{
    const present=rows.some(row=>row[key]!==null);
    const Chart=style==='area'?AreaChart:style==='bar'?BarChart:LineChart;
    return <section className={`rounded-2xl border p-4 sm:p-6 min-w-0 ${bgCard}`}>
      <h3 className="font-bold text-base">{title}</h3>
      <p className={`text-xs ${textMuted} mt-1 mb-4`}>Ultime {rows.length} corse · valore di ciascuna attività</p>
      <div className="h-56 sm:h-64 w-full min-w-0">
        {present?<ResponsiveContainer width="100%" height="100%"><Chart data={rows} margin={{left:2,right:8,top:8,bottom:0}}>
          <CartesianGrid stroke={grid} strokeDasharray="3 3" vertical={false}/>
          <XAxis dataKey="date" tickFormatter={shortDate} tick={tick} minTickGap={20} axisLine={false} tickLine={false}/>
          <YAxis width={47} tick={tick} tickFormatter={style==='line'&&key==='pace'?paceLabel:undefined} reversed={key==='pace'} domain={key==='pace'||key==='hr'?['auto','auto']:[0,'auto']} axisLine={false} tickLine={false}/>
          <Tooltip contentStyle={tooltip} labelStyle={{color:tick.fill}} labelFormatter={(date,payload)=>`${fullDate(date)} · ${payload?.[0]?.payload?.name||''}`} formatter={(v)=>[`${format(v)} ${unit}`,title]}/>
          {style==='area'?<Area type="linear" dataKey={key} stroke={color} fill={color} fillOpacity={.16} strokeWidth={2.5} dot={{r:2}} connectNulls={false} isAnimationActive={false}/>:style==='bar'?<Bar dataKey={key} fill={color} radius={[4,4,0,0]} isAnimationActive={false}/>:<Line type="linear" dataKey={key} stroke={color} strokeWidth={2.5} dot={{r:2.5}} connectNulls={false} isAnimationActive={false}/>}
        </Chart></ResponsiveContainer>:empty('Dato non disponibile nelle corse visualizzate')}
      </div>
    </section>;
  };
  return <section className="space-y-4">
    <div className="flex flex-wrap justify-between items-center gap-3">
      <div><h2 className="text-xl font-extrabold flex items-center gap-2"><BarChart2 className="h-5 w-5 text-[#FC4C02]"/>Statistiche Strava</h2><p className={`text-xs mt-1 ${textMuted}`}>Aggiornate automaticamente con le tue attività · visibili soltanto a te</p></div>
      <button onClick={onActivities} className="text-[#FC4C02] text-sm font-bold flex items-center gap-1">Tutte le attività <ChevronRight className="w-4 h-4"/></button>
    </div>
    {syncError&&<p role="alert" className="text-sm text-red-400">{syncError} {latest?'Sono mostrati i dati dell’ultima sincronizzazione riuscita.':''}</p>}
    {isSyncing&&!latest?<div className={`rounded-2xl border p-7 text-center ${bgCard} ${textMuted}`}>Caricamento delle tue corse e statistiche…</div>:<>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" aria-label="Periodo Strava">{[['recent_run_totals','Ultime 4 settimane'],['ytd_run_totals','Quest’anno'],['all_run_totals','Da sempre'],['custom','Personalizzato']].map(([key,label])=><button key={key} onClick={()=>{setPeriod(key);if(key!=='custom')setCustomLoading(false);}} aria-pressed={period===key} className={`rounded-xl border px-3 py-2 text-xs font-bold ${period===key?'text-white bg-[#FC4C02] border-[#FC4C02]':bgSubCard}`}>{label}</button>)}</div>
        {total?.count!=null&&<span className={`text-sm font-bold ${textMuted}`}>{decimal(total.count,0)} corse nel riepilogo Strava</span>}
      </div>
      {isCustom&&<form onSubmit={e=>{e.preventDefault();if(validDraft){setCustomResult(null);setCustomError('');setCustomLoading(true);setApplied({...draft});}}} className={`flex flex-wrap items-end gap-3 p-3 rounded-xl border ${bgCard}`}>
        <label className={`text-xs flex flex-col gap-1 ${textMuted}`}>Dal<input type="date" required value={draft.from} max={draft.to||today} onChange={e=>setDraft(p=>({...p,from:e.target.value}))} className={`rounded-lg border p-2 text-sm ${bgSubCard}`}/></label>
        <label className={`text-xs flex flex-col gap-1 ${textMuted}`}>Al<input type="date" required value={draft.to} min={draft.from} max={today} onChange={e=>setDraft(p=>({...p,to:e.target.value}))} className={`rounded-lg border p-2 text-sm ${bgSubCard}`}/></label>
        <button type="submit" disabled={!validDraft||customLoading||isSyncing} className="rounded-xl bg-[#FC4C02] text-white px-4 py-2 text-sm font-bold disabled:opacity-40">Applica</button>
        {applied&&<span className={`text-xs ${textMuted}`}>Periodo: {fullDate(applied.from+'T12:00:00')} – {fullDate(applied.to+'T12:00:00')}</span>}
        {customError&&<span role="alert" className="text-xs text-red-400">{customError}</span>}
      </form>}
      <p className={`text-xs ${textMuted}`}>{isCustom?'Strava non restituisce riepiloghi aggregati per date personalizzate. I grafici mostrano le singole corse del periodo.':usableTotals?'Totali ufficiali Strava: solo attività con visibilità «Tutti». Il passo medio esprime il tempo in movimento per chilometro del riepilogo selezionato. I grafici includono anche le corse private autorizzate.':runTotalsUnavailable?'Totali ufficiali non disponibili. Sono comunque consultabili le singole corse del periodo.':'Riepilogo del periodo non disponibile.'} La media FC di periodo non è fornita dall’API; vedi la FC media delle singole corse nel grafico.</p>
      {(isCustom?matchesCustom&&customResult.pageLimited:pageLimited)&&<p className={`text-xs ${textMuted}`}>I grafici mostrano le corse fra le ultime 100 attività restituite da Strava. Per uno storico più remoto seleziona un intervallo personalizzato più breve.</p>}
      {usableTotals&&<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {metrics.map(({label,value,unit,icon:Icon,color,detail})=><div key={label} className={`rounded-2xl border p-4 min-w-0 ${bgCard}`}><div className="flex items-center justify-between gap-2"><span className={`text-xs font-semibold uppercase ${textMuted}`}>{label}</span><Icon className="h-5 w-5 shrink-0" style={{color}}/></div><div className="mt-3 flex flex-wrap items-baseline gap-1"><span className="text-2xl font-extrabold">{value}</span><span className={`text-xs ${textMuted}`}>{unit}</span></div><p className={`text-xs mt-1 ${textMuted}`}>{detail}</p></div>)}
      </div>}
      {isCustom&&(customLoading||isSyncing)?<div className={`rounded-2xl border p-7 text-center ${bgCard} ${textMuted}`}>Caricamento delle corse nel periodo…</div>:rows.length>0?<><div className="flex justify-between items-center gap-2 flex-wrap"><h3 className="font-bold">Andamento delle corse <span className={`text-xs font-normal ${textMuted}`}>({rows.length} visualizzate)</span></h3><label className={`text-xs flex items-center gap-2 ${textMuted}`}>Mostra<select value={limit} onChange={e=>setLimit(Number(e.target.value))} className={`rounded-lg border p-2 text-xs ${bgSubCard}`}>{[10,20,50,100].map(n=><option key={n} value={n}>{n===100?'Tutte le caricate':`Ultime ${n}`}</option>)}</select></label></div>
      <div className="grid lg:grid-cols-2 gap-4">
        {chart('km','Chilometraggio','km','#FC4C02','area',v=>decimal(v,2))}
        {chart('pace','Passo medio per corsa','min/km','#60a5fa','line',paceLabel)}
        {chart('hr','Frequenza cardiaca media','bpm','#fb7185','line',v=>decimal(v,0))}
        {chart('elevation','Dislivello positivo','m','#c084fc','bar',v=>decimal(v,0))}
      </div>
      <section className={`rounded-2xl border p-5 space-y-3 ${bgCard}`}><h3 className="font-extrabold">Ultime corse</h3><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{allRows.slice(-3).reverse().map(row=><a key={row.id} href={`https://www.strava.com/activities/${encodeURIComponent(row.id)}`} target="_blank" rel="noreferrer" className={`block rounded-xl border p-4 min-w-0 hover:border-[#FC4C02] ${bgSubCard}`}><div className={`text-xs flex justify-between ${textMuted}`}>{fullDate(row.date)}<span className="flex items-center gap-1 text-[#FC4C02] font-semibold">Vedi su Strava <ExternalLink className="w-3.5 h-3.5"/></span></div><h4 className="font-bold mt-2 truncate">{row.name}</h4><div className="flex justify-between items-baseline mt-3 gap-2 flex-wrap"><span className="font-extrabold text-lg">{decimal(row.km,2)} km</span><span className={`text-sm ${textMuted}`}>{paceLabel(row.pace)} /km</span></div></a>)}</div></section>
      </>:<div className={`rounded-2xl border p-7 text-center ${bgCard} ${textMuted}`}>{syncError?'Riprova la sincronizzazione.':isCustom&&customError?'Non è stato possibile caricare il periodo. Riprova.':isCustom&&!applied?'Scegli le date e premi Applica.':'Non ci sono corse Strava disponibili nel periodo.'}</div>}
    </>}
  </section>;
}
