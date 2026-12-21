import React from 'react';
import {summarizeCoachPlan,getRaceGuide} from '../shared/coach-overview.js';
import {buildRacePlan,localDate,dateAfter,raceDistance} from '../shared/race-plan.js';
import {coachPaces} from '../shared/coach-paces.js';
const num=(n:number)=>n.toLocaleString('it-IT',{maximumFractionDigits:1});

export function CoachOverview({plan,bgSubCard,textMuted}:any) {
  const s=summarizeCoachPlan(plan), guide=getRaceGuide(plan);
  const p=coachPaces(plan.goal.coachProfile||{},raceDistance(plan.goal.targetDistance),plan.goal.targetTimeOrPace,plan.startDate);
  return <div className="space-y-3">
    <div className="grid grid-cols-3 gap-2">
      {[[s.totalKm,'Km allenamento'],[s.peakKm,'Picco settimanale (km)'],[s.longest,'Uscita più lunga (km)']].map(([value,label])=><div key={label} className={`p-3 rounded-xl border ${bgSubCard}`}><p className="font-extrabold text-lg text-[#FC4C02]">{num(Number(value))}</p><p className={`text-[11px] leading-tight ${textMuted}`}>{label}</p></div>)}
    </div>
    <details open className={`rounded-xl border p-3 ${bgSubCard}`}>
      <summary className="cursor-pointer font-bold text-sm">Tabella della preparazione</summary>
      <p className={`text-xs mt-1 ${textMuted}`}>Volume senza gara · i giorni effettivi sono nel calendario sotto.</p>
      <div className="overflow-x-auto mt-3 max-h-[440px] overflow-y-auto"><table className="w-full text-xs text-left"><thead><tr className={textMuted}><th className="p-1.5">Sett.</th><th className="p-1.5">Fase</th><th className="p-1.5">Km</th><th className="p-1.5">Uscite</th><th className="p-1.5">Seduta max</th><th className="p-1.5">Qualità</th></tr></thead><tbody>{s.weeks.map(w=><tr key={w.week} className="border-t border-slate-500/20"><td className="p-1.5 font-bold">{w.week}</td><td className="p-1.5">{w.theme}</td><td className="p-1.5 min-w-14"><span className="font-bold">{num(w.km)}</span><div className="h-1 rounded bg-slate-500/20 mt-1"><div className="h-full rounded bg-[#FC4C02]" style={{ width: `${s.peakKm?w.km/s.peakKm*100:0}%` }}/></div></td><td className="p-1.5">{w.runs}</td><td className="p-1.5">{num(w.longest)} km</td><td className="p-1.5">{w.quality}</td></tr>)}</tbody></table></div>
    </details>
    <details className={`rounded-xl border p-3 ${bgSubCard}`}><summary className="cursor-pointer font-bold text-sm">Ritmi di riferimento</summary><p className={`text-xs mt-2 ${textMuted}`}>Indicativi, non soglie misurate. Lo sforzo percepito prevale sul ritmo.</p><dl className="mt-2 text-xs grid grid-cols-2 gap-2">{[['Facile',p.easy||'RPE 3–4 / 10'],['Lungo',p.long||'Conversazionale'],['Medio',p.moderate||'RPE 5–7 / 10'],['Intervalli',p.interval||'RPE 6–7 / 10'],['Specifico',p.specific||'RPE 5–6 / 10']].map(([label,pace])=><React.Fragment key={label}><dt>{label}</dt><dd className="font-bold">{pace}</dd></React.Fragment>)}</dl></details>
    {guide&&<details className={`rounded-xl border p-3 ${bgSubCard}`}><summary className="cursor-pointer font-bold text-sm">Strategia per il giorno della gara</summary>
      <ul className="list-disc ml-4 mt-2 space-y-1 text-xs"><li>Nei giorni precedenti rispetta lo scarico, niente recuperi dell'ultimo momento.</li><li>Usa scarpe, colazione e routine già sperimentate; considera meteo e percorso.</li><li>Parti controllato e non inseguire il cronometro; rivaluta lo sforzo lungo il percorso. Se compaiono sintomi insoliti, fermati.</li><li>Dopo la gara, recupero e ritorno graduale in base alle sensazioni.</li></ul>
      <p className={`mt-3 text-xs ${guide.goalStatus==='ambitious'?'text-amber-500':textMuted}`}>{guide.note}</p>
      {guide.splits.length>0&&<><p className="mt-2 text-xs font-bold">Passaggi teorici a {guide.pace} min/km</p><div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">{guide.splits.map(x=><div key={x.km} className="border border-slate-500/20 p-2 rounded-lg text-xs"><span className={textMuted}>{num(x.km)} km</span><p className="font-bold tabular-nums">{x.time}</p></div>)}</div></>}
    </details>}
  </div>;
}
export function ExampleCoach({bgCard,bgSubCard,textMuted}:any) {
  const plan=React.useMemo(()=>{const today=localDate();return buildRacePlan({id:'race_example',name:'Mezza maratona · esempio',date:dateAfter(83,today),distance:'Mezza Maratona',target:'1h50'},[],{daysPerWeek:3,coachProfile:{weeklyKm:24,usualRuns:3,longestKm:10,qualityExperience:true,easyPace:'6:00',recent10kMinutes:50,referenceEffort:'race',referenceDate:today,recoveryPattern:'normal'}},today);},[]);
  return <details className={`rounded-2xl border p-4 ${bgCard}`}><summary className="cursor-pointer font-bold text-sm">Esempio: mezza in 12 settimane, 3 uscite</summary><p className={`text-xs mt-2 mb-3 ${textMuted}`}>Profilo fittizio: 24 km a settimana, lungo di 10 km, 10 km in 50 minuti in gara. Illustrazione, non un piano personale; non viene salvato.</p><CoachOverview plan={plan} bgSubCard={bgSubCard} textMuted={textMuted}/></details>;
}
