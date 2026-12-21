import React from 'react';
import {CalendarRange,Flag,ChevronRight} from 'lucide-react';
import {orderedUpcomingRaces,seasonRaceEligible} from '../shared/season-plan.js';
const dateLabel=date=>new Date(date+'T12:00:00').toLocaleDateString('it-IT',{day:'numeric',month:'short',year:'numeric'});
export function SeasonLaunch({races,seasonPlan,today,bgCard,bgSubCard,textMuted,onRace,onSeason}:any){
 const upcoming=orderedUpcomingRaces(races,today),next=upcoming[0],eligible=upcoming.filter(r=>seasonRaceEligible(r,today));
 return <div className={`p-4 sm:p-5 border rounded-2xl ${bgCard} grid gap-3 sm:grid-cols-2`}>
  {next&&<button type="button" className={`text-left p-3 rounded-xl border ${bgSubCard} hover:border-[#FC4C02]/50 flex items-center gap-3 min-w-0`} onClick={()=>onRace(next)}><Flag className="w-5 h-5 text-[#FC4C02] shrink-0"/><div className="flex-1 min-w-0"><p className="font-bold text-sm">Prepara la prossima gara</p><p className={`text-xs break-words ${textMuted}`}>{dateLabel(next.date)} · {next.name}</p></div><ChevronRight className="w-4 h-4 shrink-0"/></button>}
  {(seasonPlan||eligible.length>=2)&&<button type="button" className={`text-left p-3 rounded-xl border ${bgSubCard} hover:border-[#FC4C02]/50 flex items-center gap-3 min-w-0`} onClick={onSeason}><CalendarRange className="w-5 h-5 text-[#FC4C02] shrink-0"/><div className="flex-1 min-w-0"><p className="font-bold text-sm">{seasonPlan?'Apri piano stagionale':'Pianifica la stagione'}</p><p className={`text-xs ${textMuted}`}>{seasonPlan?`${seasonPlan.seasonRaces.length} gare · ${dateLabel(seasonPlan.raceDate)}`:'Un programma per più gare su strada'}</p></div><ChevronRight className="w-4 h-4 shrink-0"/></button>}
  {next&&eligible.length<2&&!seasonPlan&&<p className={`text-xs self-center ${textMuted}`}>Per la stagione, aggiungi almeno due gare da 5 km, 10 km o mezza maratona.</p>}
 </div>;
}
export function SeasonRacePicker({races,selected,today,seasonPlan,onChange,bgSubCard,textMuted}:any){
 const upcoming=orderedUpcomingRaces(races,today),eligible=upcoming.filter(r=>seasonRaceEligible(r,today));
 const count=eligible.filter(r=>selected.includes(r.id)).length;
 return <div className={`rounded-xl border p-3 space-y-3 ${bgSubCard}`}>
  <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold">Gare da preparare ({count})</h3><button type="button" className="text-xs font-bold text-[#FC4C02]" onClick={()=>onChange(count===eligible.length?[]:eligible.map(r=>r.id))}>{count===eligible.length&&count>0?'Deseleziona tutte':'Seleziona tutte'}</button></div>
  <div className="space-y-2 max-h-64 overflow-y-auto">{upcoming.map(r=>{const enabled=seasonRaceEligible(r,today);return <label key={r.id} className={`flex items-start gap-2 p-2 rounded-lg border border-slate-500/20 ${enabled?'cursor-pointer':'opacity-50'}`}><input className="accent-[#FC4C02] mt-1" type="checkbox" disabled={!enabled} checked={enabled&&selected.includes(r.id)} onChange={e=>onChange(e.target.checked?[...selected,r.id]:selected.filter(id=>id!==r.id))}/><div className="min-w-0"><p className="font-bold text-xs break-words">{r.name}</p><p className={`text-xs ${textMuted}`}>{dateLabel(r.date)} · {r.distance}{r.priority?` · ${r.priority}`:''}</p>{!enabled&&<p className={`text-[11px] ${textMuted}`}>Piano singolo disponibile; non incluso nel coach stagionale.</p>}</div></label>})}</div>
  {count<2&&<p className={`text-xs ${textMuted}`}>Seleziona almeno due gare su strada: 5 km, 10 km o mezza.</p>}
  {seasonPlan&&<p className={`text-xs ${textMuted}`}>Le gare già incluse nel piano restano invariate fino a una rigenerazione esplicita, anche se modifichi la selezione o le priorità.</p>}
 </div>;
}
export function SeasonMilestones({plan,bgSubCard,textMuted}:any){
 if(!plan?.seasonRaces?.length)return null;
 return <details className={`rounded-xl border p-3 ${bgSubCard}`} open><summary className="text-sm font-bold cursor-pointer">Gare incluse nel piano ({plan.seasonRaces.length})</summary><div className="mt-3 space-y-2 max-h-64 overflow-y-auto">{plan.seasonRaces.map(r=><div key={r.id} className="flex items-center gap-3 border-t border-slate-500/20 pt-2"><Flag className="w-4 h-4 text-purple-400 shrink-0"/><div className="flex-1 min-w-0"><p className="text-xs font-bold break-words">{r.name}</p><p className={`text-xs ${textMuted}`}>{dateLabel(r.date)} · {r.distance}{r.target?` · ${r.target}`:''}</p></div>{r.priority&&<span className="text-xs text-[#FC4C02] font-bold">{r.priority}</span>}</div>)}</div></details>;
}
