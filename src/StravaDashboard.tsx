import React,{useMemo,useState} from 'react';
import { BarChart2,ChevronRight,Clock,Heart,Mountain,Zap,Compass,ExternalLink } from 'lucide-react';
import { ResponsiveContainer,AreaChart,Area,LineChart,Line,BarChart,Bar,XAxis,YAxis,Tooltip,CartesianGrid } from 'recharts';
import {activityDisplayPoints,paceLabel} from '../shared/strava-display.js';

const decimal=(v,digits=1)=>v==null?'—':Number(v).toLocaleString('it-IT',{minimumFractionDigits:digits,maximumFractionDigits:digits});
const duration=(v)=>v==null?'—':`${Math.floor(v/3600)}h ${Math.floor(v%3600/60)}m`;
const fullDate=(iso)=>new Date(iso).toLocaleDateString('it-IT',{day:'2-digit',month:'short',year:'numeric'});
const shortDate=iso=>new Date(iso).toLocaleDateString('it-IT',{day:'2-digit',month:'2-digit'});

export default function StravaDashboard({activities,runTotals,runTotalsUnavailable,isSyncing,syncError,darkMode,bgCard,bgSubCard,textMuted,onActivities}){
  const [period,setPeriod]=useState('recent_run_totals');
  const [limit,setLimit]=useState(20);
  const rows=useMemo(()=>activityDisplayPoints(activities,limit),[activities,limit]);
  const allRows=useMemo(()=>activityDisplayPoints(activities,100),[activities]);
  const latest=rows.at(-1);
  const selectedPeriod=runTotals?.[period]?period:Object.keys(runTotals||{})[0];
  const total=runTotals?.[selectedPeriod];
  const usableTotals=Boolean(total);
  const metrics=[
    {label:'Chilometri',value:usableTotals?decimal(total.distance==null?null:total.distance/1000):decimal(latest?.km,2),unit:'km',icon:Compass,color:'#FC4C02',detail:usableTotals?'Totale Strava':'Ultima corsa'},
    {label:'Passo',value:paceLabel(latest?.pace),unit:'min/km',icon:Zap,color:'#60a5fa',detail:'Ultima corsa'},
    {label:'Tempo',value:duration(usableTotals?total.moving_time:latest?.seconds),unit:'',icon:Clock,color:'#34d399',detail:usableTotals?'Tempo in movimento':'Ultima corsa'},
    {label:'FC media',value:decimal(latest?.hr,0),unit:'bpm',icon:Heart,color:'#fb7185',detail:'Ultima corsa'},
    {label:'Dislivello',value:decimal(usableTotals?total.elevation_gain:latest?.elevation,0),unit:'m D+',icon:Mountain,color:'#c084fc',detail:usableTotals?'Totale Strava':'Ultima corsa'}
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
      {Object.keys(runTotals||{}).length>0&&<div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" aria-label="Periodo totali Strava">{[['recent_run_totals','Ultime 4 settimane'],['ytd_run_totals','Quest’anno'],['all_run_totals','Da sempre']].map(([key,label])=><button key={key} disabled={!runTotals?.[key]} onClick={()=>setPeriod(key)} aria-pressed={selectedPeriod===key} className={`rounded-xl border px-3 py-2 text-xs font-bold disabled:opacity-40 ${selectedPeriod===key?'text-white bg-[#FC4C02] border-[#FC4C02]':bgSubCard}`}>{label}</button>)}</div>
        {total?.count!=null&&<span className={`text-sm font-bold ${textMuted}`}>{decimal(total.count,0)} corse nel periodo</span>}
      </div>}
      {usableTotals?<p className={`text-xs ${textMuted}`}>I totali sono forniti da Strava e includono soltanto le attività con visibilità «Tutti». I grafici mostrano anche le tue corse private autorizzate.</p>:<p className={`text-xs ${textMuted}`}>{runTotalsUnavailable?'Totali ufficiali Strava non disponibili. Mostriamo i valori dell’ultima corsa e i grafici delle attività sincronizzate.':'Riepiloghi delle attività disponibili.'}</p>}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {metrics.map(({label,value,unit,icon:Icon,color,detail})=><div key={label} className={`rounded-2xl border p-4 min-w-0 ${bgCard}`}><div className="flex items-center justify-between gap-2"><span className={`text-xs font-semibold uppercase ${textMuted}`}>{label}</span><Icon className="h-5 w-5 shrink-0" style={{color}}/></div><div className="mt-3 flex flex-wrap items-baseline gap-1"><span className="text-2xl font-extrabold">{value}</span><span className={`text-xs ${textMuted}`}>{unit}</span></div><p className={`text-xs mt-1 ${textMuted}`}>{detail}</p></div>)}
      </div>
      {rows.length>0?<><div className="flex justify-between items-center gap-2 flex-wrap"><h3 className="font-bold">Andamento delle corse</h3><label className={`text-xs flex items-center gap-2 ${textMuted}`}>Mostra<select value={limit} onChange={e=>setLimit(Number(e.target.value))} className={`rounded-lg border p-2 text-xs ${bgSubCard}`}>{[10,20,50,100].map(n=><option key={n} value={n}>{n===100?'Tutte le caricate':`Ultime ${n}`}</option>)}</select></label></div>
      <div className="grid lg:grid-cols-2 gap-4">
        {chart('km','Chilometraggio','km','#FC4C02','area',v=>decimal(v,2))}
        {chart('pace','Passo medio per corsa','min/km','#60a5fa','line',paceLabel)}
        {chart('hr','Frequenza cardiaca media','bpm','#fb7185','line',v=>decimal(v,0))}
        {chart('elevation','Dislivello positivo','m','#c084fc','bar',v=>decimal(v,0))}
      </div>
      <section className={`rounded-2xl border p-5 space-y-3 ${bgCard}`}><h3 className="font-extrabold">Ultime corse</h3><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{allRows.slice(-3).reverse().map(row=><a key={row.id} href={`https://www.strava.com/activities/${encodeURIComponent(row.id)}`} target="_blank" rel="noreferrer" className={`block rounded-xl border p-4 min-w-0 hover:border-[#FC4C02] ${bgSubCard}`}><div className={`text-xs flex justify-between ${textMuted}`}>{fullDate(row.date)}<span className="flex items-center gap-1 text-[#FC4C02] font-semibold">Vedi su Strava <ExternalLink className="w-3.5 h-3.5"/></span></div><h4 className="font-bold mt-2 truncate">{row.name}</h4><div className="flex justify-between items-baseline mt-3 gap-2 flex-wrap"><span className="font-extrabold text-lg">{decimal(row.km,2)} km</span><span className={`text-sm ${textMuted}`}>{paceLabel(row.pace)} /km</span></div></a>)}</div></section>
      </>:<div className={`rounded-2xl border p-7 text-center ${bgCard} ${textMuted}`}>{syncError?'Riprova la sincronizzazione.':'Non ci sono corse Strava disponibili.'}</div>}
    </>}
  </section>;
}
