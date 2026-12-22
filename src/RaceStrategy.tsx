import React,{useState} from 'react';
import {Flag,ChevronDown,Clock,Target,CheckCircle2} from 'lucide-react';
import {strategyDistance,initialRaceStrategy,parseStrategyTarget,computeRaceStrategy,racePaceText,clockText,kmText,raceChecklist,raceDayGuidance,RACE_STRATEGY_SOURCES} from '../shared/race-strategy.js';

const phaseNames=['Partenza','Parte centrale','Finale'];
const phaseNotes=['Prendi il tuo ritmo senza forzare.','Mantieni uno sforzo regolare, adattandolo alle condizioni.','Accelera solo se ti senti ancora in controllo.'];
function inputText(s){return s.target===null?'':s.mode==='pace'?racePaceText(s.target):clockText(s.target);}

export default function RaceStrategy({race,bgSubCard,inputBg,textMuted,onSave}:any){
  const settings=initialRaceStrategy(race);
  const km=strategyDistance(race.distance);
  const [open,setOpen]=useState(false);
  const [mode,setMode]=useState(settings.mode);
  const [target,setTarget]=useState(()=>inputText(settings));
  const [pacing,setPacing]=useState(settings.pacing);
  const [error,setError]=useState('');
  const [allKm,setAllKm]=useState(false);
  const plan=computeRaceStrategy(race.distance,settings);
  const checklist=raceChecklist(race.distance);
  const advice=raceDayGuidance(race.distance);
  const dirty=mode!==settings.mode||pacing!==settings.pacing||target!==inputText(settings);
  const save=(e)=>{e.preventDefault();const seconds=parseStrategyTarget(target,mode,km);
    if(seconds===null){setError(mode==='pace'?'Inserisci un passo valido, ad esempio 5:00.':'Inserisci un tempo valido, ad esempio 45:00 o 1:45:00 (1h45).');return;}
    setError('');const next={...settings,mode,target:seconds,pacing};onSave(next);setTarget(inputText(next));};
  const toggleItem=id=>onSave({...settings,checked:settings.checked.includes(id)?settings.checked.filter(x=>x!==id):[...settings.checked,id]});
  return <section className="w-full border-t border-slate-500/20 pt-3">
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)} className="flex items-center justify-between w-full rounded-lg text-left gap-2 py-1.5">
      <span className="flex items-center gap-2 min-w-0"><Flag className="h-4 w-4 text-[#FC4C02] shrink-0"/><span className="font-bold text-sm">Strategia di gara</span>{plan&&<span className={`text-xs ${textMuted} hidden sm:inline`}>· {clockText(plan.total)} · {racePaceText(plan.average)}/km</span>}</span><ChevronDown className={`w-4 h-4 shrink-0 ${textMuted} transition-transform ${open?'rotate-180':''}`}/>
    </button>
    {open&&<div className="space-y-4 mt-4">
      <p className={`text-xs ${textMuted}`}>Organizza il giorno della gara anche senza un piano di allenamento. Lo scenario cronometrico è indicativo, non una previsione di prestazione.</p>
      {km?<form onSubmit={save} className={`rounded-xl border p-3 sm:p-4 space-y-3 ${bgSubCard}`}>
        <div className="flex flex-wrap gap-2">
          {['time','pace'].map(m=><button type="button" key={m} aria-pressed={mode===m} onClick={()=>{if(mode===m)return;setMode(m);setTarget(plan?(m==='time'?clockText(plan.total):racePaceText(plan.average)):'');setError('');}} className={`px-3 py-2 rounded-lg text-xs font-bold border ${mode===m?'bg-[#FC4C02] text-white border-[#FC4C02]':inputBg}`}>{m==='time'?'Tempo finale':'Passo medio'}</button>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold">{mode==='time'?'Tempo obiettivo':'Passo obiettivo (min/km)'}
            <input value={target} onChange={e=>{setTarget(e.target.value);setError('');}} maxLength={60} placeholder={mode==='time'?'Es. 1h45 o 1:45:00':'Es. 5:00'} className={`block mt-1.5 w-full min-w-0 px-3 py-2.5 rounded-lg border font-normal text-sm ${inputBg}`}/>
          </label>
          <label className="block text-xs font-bold">Gestione del ritmo
            <select value={pacing} onChange={e=>setPacing(e.target.value)} className={`block mt-1.5 w-full min-w-0 px-3 py-2.5 rounded-lg border font-normal text-sm ${inputBg}`}>
              <option value="even">Ritmo regolare</option>
              <option value="controlled">Partenza controllata</option>
            </select>
          </label>
        </div>
        {race.target&&<p className={`text-xs ${textMuted}`}>Obiettivo registrato nella gara: {race.target}. Puoi usare un obiettivo diverso qui, senza cambiare il piano.</p>}
        <p className={`text-xs ${textMuted}`}>{pacing==='controlled'?'Simulazione con primo 20% un po’ più lento e finale leggermente più rapido, solo se sostenibile.':'Simulazione con passo medio uniforme su strada pianeggiante.'}</p>
        {error&&<p role="alert" className="text-sm text-red-500">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="px-4 py-2.5 rounded-lg bg-[#FC4C02] text-white text-xs font-bold">{plan?'Aggiorna strategia':'Calcola strategia'}</button>
          {plan&&<button type="button" onClick={()=>{onSave({...settings,target:null});setTarget('');setError('');}} className={`px-3 py-2 rounded-lg text-xs font-semibold ${textMuted}`}>Senza obiettivo tempo</button>}
          {dirty&&plan&&<span className={`text-xs ${textMuted}`}>Modifiche non ancora calcolate</span>}
        </div>
      </form>:<div className={`rounded-xl border p-3 text-sm ${bgSubCard}`}>Per trail o distanze non definite consigliamo una strategia per sforzo: senza distanza ufficiale, profilo altimetrico e fondo non stimiamo passaggi chilometrici.</div>}
      {plan&&<div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div className={`p-3 sm:p-4 rounded-xl border ${bgSubCard}`}><div className={`text-xs flex items-center gap-1.5 ${textMuted}`}><Clock className="w-4 h-4 text-[#FC4C02]"/>Tempo all’arrivo</div><div className="text-xl sm:text-2xl font-extrabold tabular-nums mt-2">{clockText(plan.total)}</div><p className={`mt-1 text-xs ${textMuted}`}>{kmText(plan.km)} km</p></div>
          <div className={`p-3 sm:p-4 rounded-xl border ${bgSubCard}`}><div className={`text-xs flex items-center gap-1.5 ${textMuted}`}><Target className="w-4 h-4 text-[#FC4C02]"/>Passo medio</div><div className="text-xl sm:text-2xl font-extrabold tabular-nums mt-2">{racePaceText(plan.average)} <span className="text-xs font-normal">/km</span></div><p className={`mt-1 text-xs ${textMuted}`}>{settings.pacing==='controlled'?'Partenza controllata':'Ritmo regolare'}</p></div>
        </div>
        <div className={`rounded-xl border p-3 sm:p-4 ${bgSubCard}`}>
          <h4 className="text-sm font-bold mb-3">Gestione del ritmo</h4>
          <div className="grid sm:grid-cols-3 gap-3">
            {plan.phases.map((p,i)=><div key={i} className="border-l-2 border-[#FC4C02]/70 pl-3"><div className={`text-xs ${textMuted}`}>{phaseNames[i]} · {kmText(Math.round(p.from*10)/10)}–{kmText(i===2?p.to:Math.round(p.to*10)/10)} km</div><p className="font-bold tabular-nums text-base mt-0.5">{racePaceText(p.pace)} /km</p><p className={`text-xs mt-1 ${textMuted}`}>{phaseNotes[i]}</p></div>)}
          </div>
          <div className={`text-xs mt-3 ${textMuted}`}>Prima metà: {clockText(plan.firstHalf)} · Seconda metà: {clockText(plan.secondHalf)}</div>
        </div>
        <div className={`rounded-xl border p-3 sm:p-4 ${bgSubCard}`}>
          <div className="flex items-center justify-between gap-2 flex-wrap mb-2"><h4 className="font-bold text-sm">Intertempi di gara</h4>{plan.rows.length>plan.keyRows.length&&<button type="button" aria-expanded={allKm} onClick={()=>setAllKm(!allKm)} className="text-xs text-[#FC4C02] font-bold">{allKm?'Passaggi chiave':'Tutti i chilometri'}</button>}</div>
          <table className="w-full text-xs sm:text-sm table-fixed"><thead className={textMuted}><tr><th className="text-left font-medium py-2 w-1/3">Passaggio</th><th className="text-right font-medium py-2">Tempo cumulativo</th>{allKm&&<th className="text-right font-medium py-2">Passo tratto</th>}</tr></thead><tbody>
            {(allKm?plan.rows:plan.keyRows).map(row=><tr key={row.km} className={`border-t border-slate-500/20 ${row.finish?'font-bold text-[#FC4C02]':''}`}><td className="py-2.5">{row.finish?'Arrivo':kmText(row.km)+' km'}</td><td className="py-2.5 text-right tabular-nums">{clockText(row.seconds)}</td>{allKm&&<td className="py-2.5 text-right tabular-nums">{racePaceText(row.segmentPace)} /km</td>}</tr>)}
          </tbody></table>
          <p className={`text-xs ${textMuted} mt-2`}>Tempi netti indicativi dalla partenza. Ultimo tratto calcolato sulla distanza esatta; tempi e passi visualizzati arrotondati.</p>
        </div>
      </div>}
      <details className={`rounded-xl border p-3 sm:p-4 ${bgSubCard}`} open>
        <summary className="font-bold text-sm cursor-pointer">Consigli per la gara</summary>
        <div className="mt-3 space-y-3 text-sm">
          {[['Prima della partenza',advice.before],['Partenza',advice.start],['Durante la gara',advice.middle],['Finale',advice.finish],['Dopo l’arrivo',advice.after]].map(([label,txt])=><div key={label}><h5 className="text-xs font-bold mb-1">{label}</h5><p className={`text-xs leading-relaxed ${textMuted}`}>{txt}</p></div>)}
        </div>
      </details>
      <details className={`rounded-xl border p-3 sm:p-4 ${bgSubCard}`} open>
        <summary className="font-bold text-sm cursor-pointer">Checklist · {settings.checked.length}/{checklist.length}</summary>
        <div className="mt-3 space-y-2">{checklist.map(item=><label key={item.id} className="flex gap-2.5 items-start rounded-lg px-1 py-1.5 cursor-pointer text-sm"><input type="checkbox" checked={settings.checked.includes(item.id)} onChange={()=>toggleItem(item.id)} className="mt-0.5 w-4 h-4 shrink-0 accent-[#FC4C02]"/><span className={settings.checked.includes(item.id)?`line-through ${textMuted}`:''}>{item.label}</span></label>)}</div>
        {settings.checked.length===checklist.length&&<p className="text-emerald-500 text-xs font-semibold flex items-center gap-1.5 mt-3"><CheckCircle2 className="w-4 h-4"/>Checklist completata</p>}
      </details>
      <details className={`text-xs ${textMuted}`}><summary className="cursor-pointer">Riferimenti e limiti</summary><p className="mt-2">Sono indicazioni generali e uno scenario matematico basato sull’obiettivo. Non valutano la preparazione effettiva, lo stato di salute o le condizioni reali. Nessun dato Strava viene elaborato.</p><ul className="mt-2 space-y-1">{RACE_STRATEGY_SOURCES.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="underline">{s.label}</a></li>)}</ul></details>
    </div>}
  </section>;
}
