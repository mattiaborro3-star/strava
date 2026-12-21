import React,{useState} from 'react';

// Only athlete-entered feedback. The form does not read connected activity data.
export function CoachFeedbackForm({workout,inputBg,textMuted,onSave,onCancel}) {
  const [status,setStatus]=useState(workout.feedback?.status||'');
  const [recovery,setRecovery]=useState(workout.feedback?.recovery||'');
  const [rpe,setRpe]=useState(workout.feedback?.rpe??'');
  const [actualKm,setActualKm]=useState(workout.feedback?.actualKm??'');
  const [ack,setAck]=useState(false);
  const oldStop=workout.feedback?.recovery==='stop';
  const canSave=Boolean(status&&recovery&&(status==='skipped'||Number.isInteger(Number(rpe))&&Number(rpe)>=1&&Number(rpe)<=10)&&
    (status==='skipped'||actualKm===''||Number.isFinite(Number(actualKm))&&Number(actualKm)>=0&&Number(actualKm)<=100)&&(!oldStop||recovery==='stop'||ack));
  return <form className="space-y-3 border-t border-slate-500/20 pt-3 mt-3" onSubmit={e=>{e.preventDefault();if(canSave)onSave({status,recovery,rpe:status==='skipped'?null:Number(rpe),actualKm:status==='skipped'?0:actualKm===''?null:Number(actualKm)});}}>
    <h5 className="text-sm font-bold">Come è andata la seduta?</h5>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-bold">Esito<select value={status} onChange={e=>setStatus(e.target.value)} className={`w-full mt-1 p-2 rounded-lg border font-normal ${inputBg}`} required>
        <option value="">Seleziona</option><option value="completed">Completata</option><option value="partial">Accorciata o interrotta</option><option value="skipped">Saltata</option>
      </select></label>
      <label className="text-xs font-bold">Come ti senti?<select value={recovery} onChange={e=>setRecovery(e.target.value)} className={`w-full mt-1 p-2 rounded-lg border font-normal ${inputBg}`} required>
        <option value="">Seleziona</option><option value="good">Bene, recupero normale</option><option value="tired">Più stanco del previsto</option><option value="poor">Molto affaticato, non recuperato</option><option value="stop">Devo interrompere e rivalutare</option>
      </select></label>
      {status!=='skipped'&&<>
        <label className="text-xs font-bold">Sforzo percepito (RPE)<select value={rpe} onChange={e=>setRpe(e.target.value)} className={`w-full mt-1 p-2 rounded-lg border font-normal ${inputBg}`} required><option value="">Da 1 a 10</option>{Array.from({length:10},(_,i)=><option key={i+1} value={i+1}>{i+1} {i===0?'· molto facile':i===9?'· massimo':''}</option>)}</select></label>
        <label className="text-xs font-bold">Km effettivi (facoltativi)<input type="number" step="0.1" min="0" max="100" placeholder="Es. 7,5" value={actualKm} onChange={e=>setActualKm(e.target.value)} className={`w-full mt-1 p-2 rounded-lg border font-normal ${inputBg}`}/></label>
      </>}
    </div>
    {recovery==='stop'&&<p className="text-xs text-amber-500">Sospendi le sedute; in presenza di dolore, malessere o altri sintomi insoliti, valuta la situazione con un professionista prima di riprendere.</p>}
    {oldStop&&recovery&&recovery!=='stop'&&<label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} className="mt-0.5 accent-[#FC4C02]"/>Ho rivalutato il problema e non sto chiedendo al coach di autorizzare la ripresa.</label>}
    <p className={`text-xs ${textMuted}`}>Il feedback è facoltativo e viene salvato con il tuo piano nell'account. Non inserire diagnosi o dettagli medici. Non cambia automaticamente gli allenamenti.</p>
    <div className="flex gap-2 justify-end"><button type="button" onClick={onCancel} className="px-3 py-2 rounded-lg border text-xs font-bold">Annulla</button><button type="submit" disabled={!canSave} className="px-3 py-2 rounded-lg bg-[#FC4C02] text-white text-xs font-bold disabled:opacity-40">Salva feedback</button></div>
  </form>;
}
export function FeedbackSummary({feedback,textMuted}) {
  if(!feedback)return null;
  const labels={completed:'Completata',partial:'Accorciata',skipped:'Saltata',good:'Recupero normale',tired:'Più stanco del previsto',poor:'Recupero insufficiente',stop:'Da rivalutare prima di riprendere'};
  return <p className={`text-xs mt-2 ${textMuted}`}>{labels[feedback.status]} · {labels[feedback.recovery]}{feedback.rpe? ` · RPE ${feedback.rpe}/10`:''}{feedback.actualKm!==null&&feedback.actualKm!==undefined?` · ${feedback.actualKm.toLocaleString('it-IT')} km effettivi`:''}</p>;
}
