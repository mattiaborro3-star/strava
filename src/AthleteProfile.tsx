import React from 'react';
import {UserRound} from 'lucide-react';
import {ageFromBirthDate,cleanCoachProfile} from '../shared/coach-profile.js';

// Both account and coach edit the same self-declared profile via the existing
// cloud state. No authenticated athlete object or Strava payload enters here.
export default function AthleteProfile({profile,onChange,coachToday,bgCard,bgSubCard,inputBg,textMuted,inAccount=false}:any){
  const age=cleanCoachProfile(profile,coachToday)?.ageYears;
  const invalidDate=Boolean(profile?.birthDate)&&ageFromBirthDate(profile.birthDate,coachToday)===null;
  return <section className={`space-y-4 rounded-2xl border ${inAccount?'p-5 sm:p-6 '+bgCard:'p-3 '+bgSubCard}`}>
    <div className="flex items-start gap-3">
      {inAccount&&<span className="p-2.5 rounded-xl bg-[#FC4C02]/10 text-[#FC4C02]"><UserRound className="w-5 h-5"/></span>}
      <div><h3 className={inAccount?'text-lg font-extrabold':'text-sm font-bold'}>Profilo atleta</h3>
      <p className={`text-xs leading-relaxed mt-1 ${textMuted}`}>Un solo profilo per allenatore, gare e consulente scarpe. I dati dichiarati vengono salvati nel tuo account; i piani già generati restano invariati.</p></div>
    </div>
    <div>
      <h4 className="text-sm font-bold mb-2">Dati personali (facoltativi)</h4>
      <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-3">
        <label className="block min-w-0 text-xs font-bold col-span-full max-w-sm">Data di nascita<input type="date" max={coachToday} value={profile?.birthDate??''} aria-invalid={invalidDate} onChange={e=>onChange('birthDate',e.target.value||null)} className={`mt-1 w-full min-w-0 px-3 py-2.5 rounded-lg border font-normal ${inputBg}`}/></label>
        <div className="block min-w-0 text-xs font-bold">Età (anni)<output className={`block mt-1 min-h-10 rounded-lg border px-3 py-2.5 text-sm font-normal ${inputBg}`}>{age??'—'}</output><span className={`font-normal block mt-1 ${textMuted}`}>{profile?.birthDate?'Calcolata automaticamente':age!=null?'Età precedente: aggiungi la data':'Inserisci la data di nascita'}</span></div>
        {[
          ['heightCm','Altezza (cm)',100,250,1,'Es. 178'],
          ['weightKg','Peso (kg)',25,300,0.1,'Es. 72']
        ].map(([field,label,min,max,step,placeholder])=><label key={String(field)} className="block min-w-0 text-xs font-bold">{label}<input type="number" min={min} max={max} step={step} placeholder={String(placeholder)} value={profile?.[field]??''} onChange={e=>onChange(field,e.target.value===''?null:Number(e.target.value))} className={`mt-1 w-full min-w-0 px-3 py-2.5 rounded-lg border font-normal ${inputBg}`}/></label>)}
      </div>
      {invalidDate&&<p className="text-xs text-red-400 mt-2">Inserisci una data di nascita valida.</p>}
      <p className={`text-xs leading-relaxed mt-2 ${textMuted}`}>Fonte: dati inseriti da te, indipendenti da Strava. Puoi correggerli o lasciarli vuoti. Altezza, età e peso non determinano da soli ritmo, supporto o ammortizzazione.</p>
    </div>
    <details className="border-t border-slate-500/20 pt-3" open={!inAccount}>
      <summary className="cursor-pointer text-sm font-bold">Abitudini di allenamento</summary>
      <p className={`text-xs mt-2 mb-3 ${textMuted}`}>Indica le abitudini effettive delle ultime quattro settimane.</p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ['weeklyKm','Km medi / settimana','0','180','0.5','Es. 24'],
                      ['usualRuns','Uscite abituali / sett.','0','7','1','Es. 3'],
                      ['longestKm','Lungo recente (km)','0','100','0.5','Es. 10']
                    ].map(([field,label,min,max,step,placeholder])=><label key={field} className="text-xs font-bold">{label}<input type="number" min={min} max={max} step={step} placeholder={placeholder} value={profile?.[field] ?? ''} onChange={e=>onChange(field,e.target.value===''?null:Number(e.target.value))} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}/></label>)}
                    <label className="text-xs font-bold col-span-2">Recupero abituale<select value={profile?.recoveryPattern??'unknown'} onChange={e=>onChange('recoveryPattern',e.target.value)} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}><option value="unknown">Non specificato</option><option value="normal">Mi riprendo bene tra le uscite</option><option value="slow">Mi serve più tempo per recuperare</option><option value="returning">Sto riprendendo dopo una pausa</option></select></label>
                    <label className="text-xs font-bold col-span-2">Peso e risposta al carico (facoltativo)<select value={profile?.massLoadContext??'unknown'} onChange={e=>onChange('massLoadContext',e.target.value)} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}><option value="unknown">Non specificato</option><option value="stable">Situazione stabile</option><option value="changed_no_difference">Peso variato, corsa percepita invariata</option><option value="changed_more_demanding">Peso variato, corsa percepita più impegnativa</option></select><span className={`font-normal block mt-1 ${textMuted}`}>Il ritmo dipende dalla preparazione effettiva, insieme al recupero.</span></label>
                    <label className="text-xs font-bold">Passo facile (facoltativo)<input type="text" placeholder="Es. 6:00" value={profile?.easyPace ?? ''} onChange={e=>onChange('easyPace',e.target.value)} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}/></label>
                    <label className="text-xs font-bold">Distanza di riferimento<select value={profile?.referenceDistance??10} onChange={e=>onChange('referenceDistance',Number(e.target.value))} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}><option value={5}>5 km</option><option value={10}>10 km</option></select></label>
                    <label className="text-xs font-bold">Tempo recente (minuti)<input type="number" min={(profile?.referenceDistance??10)===5?13:25} max={(profile?.referenceDistance??10)===5?90:150} step="0.1" placeholder="Facoltativo" value={(profile?.referenceDistance??10)===5?profile?.recent5kMinutes??'':profile?.recent10kMinutes??''} onChange={e=>onChange((profile?.referenceDistance??10)===5?'recent5kMinutes':'recent10kMinutes',e.target.value===''?null:Number(e.target.value))} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}/></label>
                    <label className="text-xs font-bold col-span-2">Tipo di prestazione<select value={profile?.referenceEffort??'unknown'} onChange={e=>onChange('referenceEffort',e.target.value)} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}><option value="unknown">Non specificato</option><option value="controlled">Allenamento controllato</option><option value="race">Gara o test recente a sforzo competitivo</option></select><span className={`font-normal block mt-1 ${textMuted}`}>Solo una gara/test confermato permette di stimare un'equivalenza teorica.</span></label>
                    <label className="text-xs font-bold col-span-2">Data della prestazione (facoltativa)<input type="date" max={coachToday} value={profile?.referenceDate??''} onChange={e=>onChange('referenceDate',e.target.value)} className={`mt-1 w-full px-3 py-2 rounded-lg border font-normal ${inputBg}`}/></label>
                    <label className="col-span-2 flex gap-2 items-start text-xs"><input type="checkbox" checked={Boolean(profile?.qualityExperience)} onChange={e=>onChange('qualityExperience',e.target.checked)} className="mt-0.5 accent-[#FC4C02]"/>Sono già abituato a medi, ripetute o altri lavori di qualità.</label>
                  </div>
    </details>
  </section>;
}
