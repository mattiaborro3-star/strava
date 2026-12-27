import React,{useState} from 'react';
import {CalendarDays} from 'lucide-react';
import {moveWorkoutIssue,workoutOn} from '../shared/coach-calendar.js';

const label=(date:string)=>new Intl.DateTimeFormat('it-IT',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
export default function WorkoutMoveControl({plan,workout,today,paused,inputBg,textMuted,onMove}:any){
 const [open,setOpen]=useState(false),[date,setDate]=useState(''),[error,setError]=useState('');
 const logged=Boolean(workout.completed||workout.feedback);
 if(workout.type==='Gara'||workout.type==='Riposo'&&!logged)return null;
 const issue=date?moveWorkoutIssue(plan,workout.date,date,today,paused):null;
 const target=date?workoutOn(plan,date):null;
 return <div className="space-y-2">
  <button type="button" onClick={()=>{setOpen(v=>!v);setDate('');setError('')}} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold border"><CalendarDays className="w-4 h-4"/>{open?'Annulla spostamento':'Sposta data'}</button>
  {open&&<form className="space-y-2 rounded-xl border border-slate-500/25 p-3" onSubmit={e=>{e.preventDefault();if(!date||issue)return;try{onMove(date);setOpen(false);setError('')}catch(e){setError(e.message||'Spostamento non riuscito.')}}}>
    <label className="block text-xs font-bold">Nuova data<input type="date" min={plan.startDate} max={logged&&today<plan.raceDate?today:plan.raceDate} value={date} required onChange={e=>{setDate(e.target.value);setError('')}} className={`mt-1 block w-full min-w-0 p-2.5 rounded-lg border font-normal ${inputBg}`}/></label>
    {issue?<p className="text-xs text-amber-500" role="status">{issue}</p>:date&&target?.type!=='Riposo'?<p className={`text-xs ${textMuted}`}>Scambia le due sedute: «{target.title}» passerà al {label(workout.date)}.</p>:<p className={`text-xs ${textMuted}`}>{logged?'Correggi la data effettiva: il feedback rimane associato alla seduta.':'Puoi scegliere una data anche passata, oppure rinviare la seduta. Dopo lo spostamento registra quello che hai svolto.'}</p>}
    {error&&<p role="alert" className="text-xs text-red-400">{error}</p>}
    <button type="submit" disabled={!date||Boolean(issue)} className="rounded-lg px-3 py-2 bg-[#FC4C02] text-white text-xs font-bold disabled:opacity-40">Conferma spostamento</button>
  </form>}
 </div>;
}
