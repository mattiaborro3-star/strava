import React,{useState} from 'react';
import {Award,ChevronDown,Plus,Trash2} from 'lucide-react';
import {PERFORMANCE_DISTANCES,performanceLabel,bestDeclaredRecords,parsePerformanceTime,formatPerformanceTime,profileFromPerformance,recordFromProfile} from '../shared/coach-records.js';
const displayDate=date=>new Date(date+'T12:00:00').toLocaleDateString('it-IT');
export default function PerformanceRecords({records,profile,today,bgCard,bgSubCard,inputBg,textMuted,onAdd,onRemove,onReference}:any){
 const [adding,setAdding]=useState(false);
 const [form,setForm]=useState({distance:10,time:'',date:today,kind:'race'});
 const [error,setError]=useState('');
 const best=bestDeclaredRecords(records,today);
 const reference=recordFromProfile(profile,today);
 const referenceSaved=reference&&records.some(r=>r.date===reference.date&&r.distance===reference.distance&&r.timeSeconds===reference.timeSeconds);
 const tryAction=fn=>{try{fn();setError('');}catch(e){setError(e.message||'Operazione non riuscita.');}};
 return <details className={`border rounded-2xl p-4 ${bgCard}`}>
   <summary className="cursor-pointer font-bold text-sm flex items-center justify-between gap-2"><span className="flex items-center gap-2"><Award className="w-4 h-4 text-[#FC4C02]"/>Record e test personali</span><ChevronDown className="w-4 h-4"/></summary>
   <div className="space-y-3 mt-4">
     <p className={`text-xs ${textMuted}`}>Risultati dichiarati da fonti indipendenti. Condivisi tra tutti i tuoi piani, non importati da Strava.</p>
     <div className="grid grid-cols-2 gap-2">{best.map(({distance,record})=><div key={distance} className={`p-3 border rounded-xl ${bgSubCard}`}><p className={`text-xs ${textMuted}`}>{performanceLabel(distance)}</p><p className="font-extrabold text-lg tabular-nums">{record?formatPerformanceTime(record.timeSeconds):'—'}</p>{record&&<p className={`text-[11px] ${textMuted}`}>{displayDate(record.date)}</p>}</div>)}</div>
     <div className="flex flex-wrap gap-2"><button type="button" className="flex gap-1 items-center px-3 py-2 rounded-lg text-xs font-bold bg-[#FC4C02] text-white" onClick={()=>{setAdding(v=>!v);setError('')}}><Plus className="w-3.5 h-3.5"/>Aggiungi risultato</button>{reference&&!referenceSaved&&<button type="button" className="border rounded-lg px-3 py-2 text-xs font-bold" onClick={()=>tryAction(()=>onAdd(reference))}>Salva il riferimento attuale</button>}</div>
     {adding&&<form className="space-y-3 border-t border-slate-500/20 pt-3" onSubmit={e=>{e.preventDefault();tryAction(()=>{onAdd({distance:form.distance,timeSeconds:parsePerformanceTime(form.time),date:form.date,kind:form.kind});setAdding(false);setForm({...form,time:''});});}}>
       <div className="grid grid-cols-2 gap-2">
         <label className="text-xs font-bold">Distanza<select value={form.distance} onChange={e=>setForm({...form,distance:Number(e.target.value)})} className={`w-full mt-1 p-2 rounded-lg border font-normal ${inputBg}`}>{PERFORMANCE_DISTANCES.map(d=><option key={d} value={d}>{performanceLabel(d)}</option>)}</select></label>
         <label className="text-xs font-bold">Tempo<input required value={form.time} placeholder="49:00 o 1:50:00" onChange={e=>setForm({...form,time:e.target.value})} className={`w-full mt-1 p-2 rounded-lg border font-normal ${inputBg}`}/></label>
         <label className="text-xs font-bold">Data<input required type="date" max={today} value={form.date} onChange={e=>setForm({...form,date:e.target.value})} className={`w-full mt-1 p-2 rounded-lg border font-normal ${inputBg}`}/></label>
         <label className="text-xs font-bold">Tipo<select value={form.kind} onChange={e=>setForm({...form,kind:e.target.value})} className={`w-full mt-1 p-2 rounded-lg border font-normal ${inputBg}`}><option value="race">Gara</option><option value="test">Test competitivo</option></select></label>
       </div>
       <button className="px-3 py-2 bg-[#FC4C02] text-white rounded-lg text-xs font-bold">Salva risultato</button>
     </form>}
     {error&&<p role="alert" className="text-xs text-red-400">{error}</p>}
     {records.length>0&&<div className="space-y-2 border-t border-slate-500/20 pt-3"><h4 className="font-bold text-xs">Storico</h4><div className="max-h-64 overflow-y-auto space-y-2">{records.map(r=>{
       let canUse=false;try{profileFromPerformance(profile,r,today);canUse=true;}catch{}
       const active=reference&&reference.distance===r.distance&&reference.date===r.date&&reference.timeSeconds===r.timeSeconds;
       return <div key={r.id} className={`p-2.5 rounded-lg border ${bgSubCard}`}><div className="flex items-center justify-between gap-2"><div><p className="text-sm font-bold">{performanceLabel(r.distance)} · {formatPerformanceTime(r.timeSeconds)}</p><p className={`text-xs ${textMuted}`}>{displayDate(r.date)} · {r.kind==='race'?'Gara':r.kind==='test'?'Test':'Riferimento confermato'}</p></div><button type="button" title="Rimuovi risultato" aria-label="Rimuovi risultato" onClick={()=>{if(window.confirm('Rimuovere questa prestazione dallo storico? Eventuali piani già generati restano invariati.'))onRemove(r.id)}} className={`p-2 ${textMuted}`}><Trash2 className="w-3.5 h-3.5"/></button></div>{canUse&&<button type="button" disabled={active} onClick={()=>tryAction(()=>onReference(r))} className={`mt-2 text-xs font-bold ${active?'text-emerald-500':'text-[#FC4C02]'}`}>{active?'✓ Riferimento attuale':'Usa come riferimento nel coach'}</button>}</div>;
     })}</div><p className={`text-xs ${textMuted}`}>Solo risultati recenti sui 5 o 10 km possono aggiornare il riferimento. I piani già creati non cambiano senza rigenerazione.</p></div>}
   </div>
 </details>;
}
