import React,{useEffect,useMemo,useState} from 'react';
import {ChevronLeft,ChevronRight,CheckCircle2,Clock,Flag,ArrowRight,CalendarCheck,AlertCircle} from 'lucide-react';
import {calendarDay,calendarWeekSummary,calendarMoveTargets,monthDates,weekDates,shiftCalendarDate,shiftCalendarMonth,suggestedCalendarPlan,priorityText,isCalendarRun,workoutOn} from '../shared/coach-calendar.js';
import {reviewCoachPlan,proposeCoachAdaptation} from '../shared/coach-feedback.js';
import {CoachFeedbackForm,FeedbackSummary} from './CoachFeedback';
const dateLabel=(date,opts)=>new Intl.DateTimeFormat('it-IT',{...opts,timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
const dayLabel=d=>dateLabel(d,{weekday:'long',day:'numeric',month:'long'});
const compact=d=>dateLabel(d,{day:'numeric',month:'short'});
const num=n=>Number(n).toLocaleString('it-IT',{maximumFractionDigits:1});
const isRest=w=>w?.type==='Riposo';
function workoutStatus(w,paused,today){
 if(!w)return '';
 if(w.feedback?.status==='skipped')return 'Saltata';
 if(w.feedback?.status==='partial')return 'Parziale';
 if(w.completed)return 'Completata';
 if(paused&&w.date>=today&&!isRest(w))return 'Sospesa';
 if(isRest(w))return 'Recupero';
 if(w.date<today)return 'Da registrare';
 return 'Programmata';
}
const dotColor=(w,paused,today)=>!w?'bg-slate-500/30':w.completed?'bg-emerald-500':paused&&w.date>=today&&!isRest(w)?'bg-amber-500':isRest(w)?'bg-slate-500/60':w.type==='Gara'?'bg-purple-400':'bg-[#FC4C02]';

export function TodayWorkout({entries,primary,paused,today,bgCard,textMuted,onCalendar}:any){
 if(!entries.length)return null;
 const w=workoutOn(primary?.plan,today);
 const description=paused?'Sospendi le sedute e rivaluta il recupero.':!primary?'Scegli il piano da seguire.':!w?'Nessuna seduta nel piano scelto.':isRest(w)?w.title:`${w.title}${w.distanceOrDuration?' · '+w.distanceOrDuration:''}`;
 return <button type="button" onClick={onCalendar} className={`w-full text-left flex items-center justify-between gap-3 p-4 rounded-2xl border ${bgCard} hover:border-[#FC4C02]/50 transition`}>
   <div className="flex items-center gap-3 min-w-0"><div className="p-3 rounded-xl bg-[#FC4C02]/15 text-[#FC4C02] shrink-0"><CalendarCheck className="w-5 h-5"/></div><div className="min-w-0"><div className={`text-xs font-semibold ${textMuted}`}>Allenamento di oggi{primary?` · ${primary.name}`:''}</div><h3 className="text-sm sm:text-base font-extrabold break-words">{description}</h3>{w&&<p className={`text-xs ${textMuted}`}>{workoutStatus(w,paused,today)}{w.completed?' ✓':''}</p>}</div></div><ChevronRight className="w-5 h-5 text-[#FC4C02] shrink-0"/>
 </button>;
}

export default function CoachCalendar({entries,primary,races,today,paused,pausedEntries,bgCard,bgSubCard,inputBg,textMuted,onSelect,onOpen,onFeedback,onComplete,onMove,onAdapt,onCreatePlan}:any) {
 const [selectedDate,setSelectedDate]=useState(today);
 const [view,setView]=useState('week');
 const [showOthers,setShowOthers]=useState(false);
 const [showAllRaces,setShowAllRaces]=useState(false);
 const upcoming=[...races].filter(r=>r.date>=today).sort((a,b)=>a.date.localeCompare(b.date));
 const [feedbackOpen,setFeedbackOpen]=useState(false);
 const [moving,setMoving]=useState(false);
 const [destination,setDestination]=useState('');
 const [error,setError]=useState('');
 const primaryKey=primary?.key||null;
 useEffect(()=>{setFeedbackOpen(false);setMoving(false);setDestination('');setError('');},[selectedDate,primaryKey,view]);
 const suggested=suggestedCalendarPlan(entries,today);
 const dates=view==='month'?monthDates(selectedDate):view==='week'?weekDates(selectedDate):[selectedDate];
 const dayInfo=useMemo(()=>new Map(dates.map(date=>[date,calendarDay(entries,races,primaryKey,date)])),[entries,races,primaryKey,selectedDate,view]);
 const chosen=dayInfo.get(selectedDate)||calendarDay(entries,races,primaryKey,selectedDate);
 const w=chosen.main;
 const summary=calendarWeekSummary(primary?.plan,selectedDate,today);
 const moveDates=w?calendarMoveTargets(primary?.plan,w.date,today,paused):[];
 const review=reviewCoachPlan(primary?.plan,today);
 const proposal=!paused?proposeCoachAdaptation(primary?.plan,today):null;
 const changePeriod=n=>setSelectedDate(d=>view==='month'?shiftCalendarMonth(d,n):shiftCalendarDate(d,view==='week'?n*7:n));
 const heading=view==='month'?dateLabel(selectedDate,{month:'long',year:'numeric'}):view==='week'?`${compact(dates[0])}${dates[0].slice(0,4)!==dates.at(-1).slice(0,4)?' '+dates[0].slice(0,4):''} – ${compact(dates.at(-1))} ${dates.at(-1).slice(0,4)}`:dayLabel(selectedDate);
 function commit(action){
  try{action();setFeedbackOpen(false);setMoving(false);setError('');}catch(e){setError(e.message||'Modifica non riuscita.');}
 }
 return <div className="space-y-4">
  <div className={`border rounded-2xl p-4 sm:p-5 ${bgCard}`}>
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
      <div><h2 className="text-xl font-extrabold">Calendario</h2><p className={`text-xs mt-1 ${textMuted}`}>Le tue sedute e le tue gare, in un unico posto.</p></div>
      {entries.length>0&&<label className="block text-xs font-bold sm:min-w-[220px] sm:max-w-[340px]">Piano da seguire<select value={primaryKey||''} onChange={e=>onSelect(e.target.value||null)} className={`block mt-1 w-full px-3 py-2.5 rounded-xl border text-sm font-normal ${inputBg}`}><option value="" disabled>Scegli il piano</option>{entries.map(e=><option key={e.key} value={e.key}>{e.name}{e.priority?` · ${e.priority}`:''}{e.plan.raceDate<today?' · concluso':''}</option>)}</select></label>}
    </div>
    {!entries.length&&<div className="mt-4"><p className={`text-sm ${textMuted}`}>Crea il tuo primo piano per vedere il calendario delle sedute.</p><button type="button" onClick={onCreatePlan} className="mt-3 px-4 py-2 bg-[#FC4C02] rounded-lg text-white text-sm font-bold">Vai all'allenatore</button></div>}
    {entries.length>1&&!primary&&<div className="mt-3 text-xs rounded-xl p-3 border border-amber-500/40 text-amber-500">Hai più piani: scegli quello da seguire. {suggested&&<button type="button" onClick={()=>onSelect(suggested.key)} className="underline font-bold">Usa {suggested.name} (priorità A)</button>}</div>}
    {primary&&entries.length>1&&<div className="flex flex-wrap gap-2 items-center justify-between mt-3"><p className={`text-xs ${textMuted}`}>Segui un solo piano: non sommare gli allenamenti degli altri.</p><label className="text-xs font-bold flex items-center gap-2"><input type="checkbox" checked={showOthers} onChange={e=>setShowOthers(e.target.checked)} className="accent-[#FC4C02]"/>Mostra alternative</label></div>}
  </div>
  {upcoming.length>0&&<section className={`border rounded-2xl p-4 ${bgCard} space-y-2`}><div className="flex items-center justify-between gap-2"><h3 className="font-bold text-sm flex items-center gap-2"><Flag className="w-4 h-4 text-purple-400"/>Prossime gare ({upcoming.length})</h3>{upcoming.length>3&&<button type="button" onClick={()=>setShowAllRaces(x=>!x)} className="text-xs font-bold text-[#FC4C02]">{showAllRaces?'Mostra meno':'Mostra tutte'}</button>}</div><div className="space-y-1">{(showAllRaces?upcoming:upcoming.slice(0,3)).map(r=><button type="button" key={r.id} onClick={()=>{setSelectedDate(r.date);setView('week')}} className={`w-full rounded-lg border ${bgSubCard} px-3 py-2 flex items-center gap-3 text-left`}><span className="text-xs font-bold text-purple-400 shrink-0">{dateLabel(r.date,{day:'2-digit',month:'short',year:'2-digit'})}</span><span className="text-xs font-bold flex-1 min-w-0 break-words">{r.name} <span className={`font-normal ${textMuted}`}>· {r.distance}</span></span>{r.priority&&<span className="text-xs font-bold text-[#FC4C02]">{r.priority}</span>}<ChevronRight className="w-4 h-4 shrink-0"/></button>)}</div></section>}
  {paused&&<div className="p-3 rounded-xl border border-amber-500/50 text-amber-500 text-xs flex items-start gap-2"><AlertCircle className="w-4 h-4 shrink-0"/><div>Interruzione segnalata. Sospendi tutte le sedute e rivaluta la situazione prima di riprendere.{pausedEntries?.length>0&&<button type="button" className="underline font-bold block mt-1" onClick={()=>onOpen(pausedEntries[0].key,today)}>Apri piano interessato</button>}</div></div>}
  <section className={`p-4 sm:p-5 rounded-2xl border ${bgCard} space-y-4`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="calendar-controls flex items-center gap-2"><button type="button" aria-label="Periodo precedente" onClick={()=>changePeriod(-1)} className={`border rounded-lg p-2 ${bgSubCard}`}><ChevronLeft className="w-4 h-4"/></button><h3 className="font-bold text-sm sm:text-base capitalize">{heading}</h3><button type="button" aria-label="Periodo successivo" onClick={()=>changePeriod(1)} className={`border rounded-lg p-2 ${bgSubCard}`}><ChevronRight className="w-4 h-4"/></button><button type="button" onClick={()=>setSelectedDate(today)} className="text-xs text-[#FC4C02] font-bold p-2">Oggi</button></div>
      <div className={`calendar-view-tabs flex p-1 rounded-xl border ${bgSubCard}`}>{[['day','Giorno'],['week','Settimana'],['month','Mese']].map(([value,label])=><button type="button" key={value} aria-pressed={view===value} onClick={()=>setView(value)} className={`rounded-lg px-3 py-1.5 font-bold text-xs ${view===value?'bg-[#FC4C02] text-white':textMuted}`}>{label}</button>)}</div>
    </div>
    {view==='month'&&<div className="grid grid-cols-7 gap-1">{['Lun','Mar','Mer','Gio','Ven','Sab','Dom'].map(d=><div key={d} className={`text-xs font-semibold text-center py-1 ${textMuted}`}>{d}</div>)}
      {dates.map(d=>{const data=dayInfo.get(d),active=d===selectedDate,inMonth=d.slice(0,7)===selectedDate.slice(0,7),event=data.events.length>0||data.main?.type==='Gara';return <button type="button" key={d} onClick={()=>setSelectedDate(d)} aria-label={`${dayLabel(d)}${data.main?', '+data.main.title:''}${event?', gara':''}`} aria-pressed={active} className={`border rounded-lg min-h-[50px] sm:min-h-[78px] px-1.5 py-1 text-left flex flex-col gap-1 ${active?'border-[#FC4C02] bg-[#FC4C02]/10':bgSubCard} ${inMonth?'':'opacity-45'}`}><span className={`font-bold text-xs ${d===today?'text-[#FC4C02]':''}`}>{Number(d.slice(8))}</span><div className="flex gap-1">{data.main&&<span className={`w-2 h-2 rounded-full ${dotColor(data.main,paused,today)}`}/>}{data.events.length>0&&<span className="w-2 h-2 rounded-full bg-purple-400"/>}{showOthers&&data.alternatives.length>0&&<span className="w-2 h-2 rounded-full border border-slate-400"/>}</div>{data.main&&<span className={`hidden sm:block text-[10px] truncate max-w-full ${textMuted}`}>{data.main.type}</span>}</button>})}
    </div>}
    {view==='week'&&<div className="calendar-week grid grid-cols-7 gap-1 sm:gap-1.5">
      {dates.map(d=>{const data=dayInfo.get(d),active=d===selectedDate;return <button type="button" key={d} aria-pressed={active} aria-label={`${dayLabel(d)}${data.main?', '+data.main.title:''}`} onClick={()=>setSelectedDate(d)} className={`border rounded-xl px-1 sm:px-2.5 py-2 min-w-0 text-left flex flex-col items-center sm:items-start justify-between gap-1 sm:gap-2 ${active?'border-[#FC4C02] bg-[#FC4C02]/10':bgSubCard}`}>
       <div className="flex flex-col items-center sm:items-start gap-1 shrink-0"><span className={`text-xs capitalize ${textMuted}`}>{dateLabel(d,{weekday:'short'})}</span><span className={`font-extrabold text-base ${d===today?'text-[#FC4C02]':''}`}>{Number(d.slice(8))}</span></div>
       <div className="flex items-center justify-center sm:justify-start gap-1.5 min-w-0 flex-1 sm:w-full"><span className={`shrink-0 w-2 h-2 rounded-full ${dotColor(data.main,paused,today)}`}/><span className="hidden sm:block text-xs font-semibold truncate">{data.main?.type||(data.events.length?'Gara':'—')}</span></div>
       <span className={`hidden sm:block text-[11px] shrink-0 ${textMuted}`}>{data.main&&anyDistance(data.main)?data.main.distanceOrDuration:''}{data.main?.completed?' ✓':''}</span>{(data.events.length>0||showOthers&&data.alternatives.length>0)&&<span className="text-[10px] flex items-center gap-1 shrink-0">{data.events.length>0&&<Flag className="w-3 h-3 text-purple-400"/>}{showOthers&&data.alternatives.length>0&&<span className={textMuted}>+{data.alternatives.length}</span>}</span>}
      </button>})}
    </div>}
    {view!=='day'&&<div className={`flex flex-wrap gap-x-3 gap-y-1 text-[11px] ${textMuted}`}>
      {[['bg-[#FC4C02]','Seduta'],['bg-slate-500/60','Recupero'],['bg-emerald-500','Completata'],['bg-purple-400','Gara'],...(paused?[['bg-amber-500','Sospesa']]:[])].map(([color,label])=><span key={label} className="flex items-center gap-1"><span className={`w-2 h-2 rounded-full ${color}`}/>{label}</span>)}
    </div>}
    {view==='week'&&primary&&<div className={`flex flex-wrap items-center justify-between gap-2 p-3 border rounded-xl ${bgSubCard}`}><div className="text-xs"><strong>{summary.completed}/{summary.sessions}</strong> sedute completate</div>{summary.reported>0&&<div className={`text-xs ${textMuted}`}>Sedute con km dichiarati ({summary.reported}): <strong>{num(summary.reportedActualKm)} / {num(summary.reportedPlannedKm)} km</strong></div>}</div>}
  </section>
  <section className={`border rounded-2xl p-4 sm:p-5 space-y-3 ${bgCard}`}>
    <div className="flex items-center justify-between flex-wrap gap-2"><h3 className="font-extrabold capitalize">{dayLabel(selectedDate)}{selectedDate===today?' · Oggi':''}</h3>{primary&&<button type="button" onClick={()=>onOpen(primary.key,selectedDate)} className="text-[#FC4C02] text-xs font-bold flex items-center gap-1">Apri piano <ArrowRight className="w-3.5 h-3.5"/></button>}</div>
    {primary&&!w&&<p className={`text-sm ${textMuted}`}>Nessun allenamento previsto nel piano scelto per questa data.</p>}
    {!primary&&entries.length>0&&<p className={`text-sm ${textMuted}`}>Seleziona un piano per visualizzare gli allenamenti.</p>}
    {w&&<div className={`rounded-xl border p-4 ${bgSubCard}`}>
      <div className="flex items-start gap-3 justify-between"><div><p className={`text-xs font-bold ${textMuted}`}>{primary.name} · {w.type}</p><h4 className="font-extrabold mt-1">{w.title}</h4></div><span className={`text-xs font-bold px-2 py-1 rounded-lg shrink-0 ${w.completed?'text-emerald-500 bg-emerald-500/10':paused&&w.date>=today?'text-amber-500 bg-amber-500/10':'text-[#FC4C02] bg-[#FC4C02]/10'}`}>{workoutStatus(w,paused,today)}</span></div>
      {!isRest(w)&&<div className="flex flex-wrap gap-3 text-sm font-bold mt-3"><span>{w.distanceOrDuration}</span><span className={`text-xs font-normal ${textMuted}`}>{w.targetPace}</span></div>}
      {paused&&w.date>=today&&!isRest(w)?<p className="text-xs text-amber-500 mt-3">Seduta sospesa: non seguire le indicazioni di questo allenamento finché il recupero non è stato rivalutato.</p>:<p className={`text-sm mt-2 leading-relaxed ${textMuted}`}>{w.description}</p>}
      {primary.plan.adaptation&&w.date>primary.plan.adaptation.reviewOn&&!w.completed&&<p className="text-xs mt-2 text-amber-500">Seduta indicativa: rivaluta il recupero prima di continuare.</p>}
      {w.feedback&&<FeedbackSummary feedback={w.feedback} textMuted={textMuted}/>}
      {selectedDate<=today&&!isRest(w)&&<div className="mt-3">{primary.plan.inputSource==='profile'&&isCalendarRun(w)?<button type="button" onClick={()=>{setFeedbackOpen(x=>!x);setMoving(false)}} className="rounded-lg px-3 py-2 text-sm border border-[#FC4C02] text-[#FC4C02] font-bold">{w.feedback?'Modifica feedback':'Dai feedback'}</button>:<button type="button" onClick={()=>commit(()=>onComplete(primary.key,w.date))} className="rounded-lg px-3 py-2 text-xs font-bold border flex items-center gap-2"><CheckCircle2 className="w-4 h-4"/>{w.completed?'Annulla completamento':'Segna completata'}</button>}</div>}
      {feedbackOpen&&<CoachFeedbackForm key={primary.key+'_'+w.id} workout={w} inputBg={inputBg} textMuted={textMuted} onSave={value=>commit(()=>onFeedback(primary.key,w.id,value))} onCancel={()=>setFeedbackOpen(false)}/>}
      {moveDates.length>0&&<button type="button" className="mt-3 rounded-lg px-3 py-2 text-xs font-bold border flex items-center gap-2" onClick={()=>{setMoving(x=>!x);setDestination('');setFeedbackOpen(false)}}><Clock className="w-4 h-4"/>Sposta seduta</button>}
      {moving&&<div className="mt-3 space-y-2 border-t border-slate-500/20 pt-3"><label className="text-xs font-bold block">Nuova data<select value={destination} onChange={e=>setDestination(e.target.value)} className={`block w-full mt-1 p-2 rounded-lg border font-normal ${inputBg}`}><option value="">Scegli un giorno di recupero compatibile</option>{moveDates.map(d=><option key={d} value={d}>{dayLabel(d)}</option>)}</select></label><p className={`text-xs ${textMuted}`}>Spostamento nella stessa settimana di piano, solo se la seduta non è stata svolta. I km non cambiano.</p><button type="button" disabled={!destination} onClick={()=>commit(()=>{onMove(primary.key,w.date,destination);setSelectedDate(destination);})} className="rounded-lg px-3 py-2 bg-[#FC4C02] text-white font-bold text-xs disabled:opacity-40">Conferma spostamento</button></div>}
    </div>}
    {error&&<p role="alert" className="text-xs mt-3 text-red-400">{error}</p>}
    {primary&&['reduce','caution'].includes(review.mode)&&<div className="rounded-xl border border-amber-500/40 text-amber-500 p-3 text-xs space-y-2"><p>{review.message}</p>{proposal&&proposal.mode==='reduce'?<><p className="font-bold">Proposta prossimi 7 giorni: {num(proposal.beforeKm)} → {num(proposal.afterKm)} km · {proposal.affected} sedute</p><button type="button" className="px-3 py-2 rounded-lg text-white bg-[#FC4C02] font-bold" onClick={()=>commit(()=>onAdapt(primary.key))}>Applica recupero consigliato</button></>:<button type="button" className="underline font-bold" onClick={()=>onOpen(primary.key,selectedDate)}>Valuta recupero nel piano</button>}</div>}
    {chosen.events.length>0&&w&&!isRest(w)&&<p className="text-xs text-amber-500">Hai anche una gara in questa data. Non sommare la gara al carico della seduta del piano scelto.</p>}
    {chosen.events.map(r=><button type="button" key={r.id} onClick={()=>onOpen(r.id,selectedDate)} className={`text-left w-full rounded-xl border p-3 flex items-center justify-between gap-2 ${bgSubCard}`}><div className="flex items-center gap-2"><Flag className="w-4 h-4 text-purple-400"/><div><span className="font-bold text-sm">{r.name}</span><p className={`text-xs ${textMuted}`}>{r.distance}{r.priority?` · ${priorityText(r.priority)}`:''}</p></div></div><ChevronRight className="w-4 h-4"/></button>)}
    {showOthers&&chosen.alternatives.length>0&&<details className={`rounded-xl border p-3 ${bgSubCard}`}><summary className="cursor-pointer font-bold text-xs">Altri piani · {chosen.alternatives.length} sedute alternative (non da sommare)</summary><div className="mt-2 space-y-2">{chosen.alternatives.map(a=><button key={a.key} type="button" onClick={()=>onOpen(a.key,selectedDate)} className="text-left w-full flex justify-between items-center gap-3 border-t border-slate-500/20 pt-2"><div><p className={`text-xs ${textMuted}`}>{a.name}</p><p className="text-sm font-bold">{a.workout.title}</p></div><ChevronRight className="w-4 h-4 shrink-0"/></button>)}</div></details>}
  </section>
 </div>;
}
const anyDistance=w=>w&&w.distanceOrDuration&&w.distanceOrDuration!=='—';
