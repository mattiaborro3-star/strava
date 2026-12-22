import React,{useState,useMemo,useEffect} from 'react';
import {ChevronDown,ExternalLink,Footprints,Sparkles} from 'lucide-react';
import {SHOE_USES,SHOE_FEEL,SHOE_SUPPORT} from '../shared/shoe-advisor.js';
import {GOALS,initialReplacementProfile,independentRaceOptions,recommendReplacement,recentIndependentTraining,REPLACEMENT_CATALOG,ownedReplacementOptions} from '../shared/shoe-replacement.js';
import {MARKET_CHECKED} from '../shared/shoe-market.js';
import {attachMarket} from '../shared/shoe-market-feed.js';

const formatEuro=(n:number)=>new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(n);
const pairs=(obj:any)=>Object.entries(obj);
const Field=({label,value,onChange,items,inputBg}:any)=><label className="block min-w-0 space-y-1"><span className="text-xs font-bold">{label}</span><select value={value} onChange={e=>onChange(e.target.value)} className={`w-full rounded-xl border p-2.5 text-sm ${inputBg}`}>{items.map(([id,text])=><option key={id} value={id}>{text}</option>)}</select></label>;
const NumberField=({label,value,onChange,min,max,step,inputBg,readOnly=false}:any)=><label className="block min-w-0 space-y-1"><span className="text-xs font-bold">{label}</span><input type="number" readOnly={readOnly} value={value} onChange={e=>onChange(e.target.value)} min={min} max={max} step={step} placeholder="Facoltativo" className={`w-full rounded-xl border p-2.5 text-sm ${inputBg}`}/></label>;
const Link=({url,children}:any)=><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-[#FC4C02] min-h-9">{children}<ExternalLink className="w-3 h-3 shrink-0"/></a>;

function ShoePhoto({shoe}:any){
 const [failed,setFailed]=useState(false);
 const alt=`${shoe.brand} ${shoe.model}, foto di prodotto (colore indicativo)`;
 const display=shoe.market.imageAuthorized===true&&shoe.market.imageUrl&&!failed;
 return <a href={shoe.market.imageSource} target="_blank" rel="noopener noreferrer" aria-label={`Foto di ${shoe.brand} ${shoe.model} sul sito della fonte`} className={`flex items-center justify-center gap-2 rounded-xl bg-slate-500/10 text-[#FC4C02] ${display?'aspect-[16/10] bg-[#f7f7f8] overflow-hidden':'min-h-12 px-3 py-2'}`}>
 {display?<img referrerPolicy="no-referrer" loading="lazy" src={shoe.market.imageUrl} alt={alt} onError={()=>setFailed(true)} className="object-contain w-full h-full" />:<><Footprints className="w-5 h-5"/><span className="text-xs font-bold">Vedi foto del modello</span><ExternalLink className="w-3 h-3"/></>}
 </a>;
}
function ShoeCard({shoe,index,bgSubCard,textMuted}:any){
 const {market}=shoe;
 return <article className={`rounded-2xl border p-3 flex flex-col gap-3 min-w-0 ${bgSubCard}`}>
   <ShoePhoto shoe={shoe} textMuted={textMuted}/>
   <div className="flex items-start gap-2 justify-between"><div className="min-w-0"><p className={`text-xs ${textMuted}`}>{shoe.brand}</p><h4 className="font-extrabold break-words">{shoe.model}</h4></div>{index===0&&<span className="shrink-0 rounded-lg bg-[#FC4C02]/10 text-[#FC4C02] text-[10px] font-bold px-2 py-1">Prima scelta</span>}</div>
   <div><p className="text-lg font-extrabold text-[#FC4C02] tabular-nums">{market.min===market.max?formatEuro(market.max):`${formatEuro(market.min)}–${formatEuro(market.max)}`}</p><p className={`text-[11px] ${textMuted}`}>{market.min===market.max?'Prezzo rilevato':'Offerta rilevata – prezzo di riferimento'}</p></div>
   <p className="text-sm leading-relaxed">{shoe.note}</p><p className={`text-[11px] ${textMuted}`}>Prezzi al {(market.checkedAt||'2026-12-22').split('-').reverse().join('/')}{market.source==='feed'?' · feed commerciale':' · rilevazione online'}</p>
   <div className="flex flex-wrap gap-1.5">{shoe.reasons.map(reason=><span key={reason} className="rounded-lg px-2 py-1 text-[11px] bg-[#FC4C02]/10 text-[#FC4C02]">{reason}</span>)}</div>
   <p className={`text-xs ${textMuted}`}>{SHOE_FEEL[shoe.feel]} · {shoe.support==='guided'?'Supporto aggiuntivo':'Neutra'}{shoe.drop!==null?` · drop ${shoe.drop} mm`:''}{shoe.plate==='carbon'||shoe.plate==='carbon-rods'?' · struttura propulsiva in carbonio':''}</p>
   <div className="flex flex-wrap gap-x-3 items-center mt-auto border-t border-slate-500/20"><Link url={market.priceSource}>Fonte prezzo</Link><Link url={shoe.source}>Scheda modello</Link></div>
 </article>
}
export default function ShoeAdvisor({bgCard,bgSubCard,inputBg,textMuted,profile,races,today,manualShoes,activities=[]}:any){
 const raceOptions=useMemo(()=>independentRaceOptions(races,today),[races,today]);
 const ownedOptions=useMemo(()=>ownedReplacementOptions(manualShoes),[manualShoes]);
 const [selectedShoeId,setSelectedShoeId]=useState(()=>ownedOptions.length===1?ownedOptions[0].id:'');
 const selectedShoe=ownedOptions.find(s=>s.id===selectedShoeId);
 const [query,setQuery]=useState(()=>initialReplacementProfile(profile,raceOptions,manualShoes,today));
 const [selectedRace,setSelectedRace]=useState(raceOptions[0]?.id||'');
 const [open,setOpen]=useState(false);
 const [submitted,setSubmitted]=useState(false);
 const [useObserved,setUseObserved]=useState(true);
 const [marketOverrides,setMarketOverrides]=useState({});
 const sharedAge=initialReplacementProfile(profile,[],[],today).ageYears;
 const observed=useMemo(()=>recentIndependentTraining(activities,today),[activities,today]);
 const auto=Boolean(useObserved&&observed);
 const effectiveQuery={...query,current:selectedShoe?.title||'',ageYears:sharedAge,...(auto?{weeklyKm:observed.weeklyKm,usualRuns:observed.usualRuns,longestKm:observed.longestKm}:{})};
 const catalog=useMemo(()=>attachMarket(REPLACEMENT_CATALOG,marketOverrides),[marketOverrides]);
 const result=submitted&&selectedShoe?recommendReplacement(effectiveQuery,catalog):null;
 useEffect(()=>{
  if(!open)return;
  let active=true;
  const refresh=async()=>{try{const r=await fetch('/api/shoe-market',{credentials:'omit'});if(!r.ok)return;const data=await r.json();if(active&&data?.items&&typeof data.items==='object'&&!Array.isArray(data.items))setMarketOverrides(data.items);}catch{}};
  refresh();const timer=setInterval(refresh,3600000);
  return ()=>{active=false;clearInterval(timer);};
 },[open]);
 useEffect(()=>{
  if(!selectedRace||raceOptions.some(r=>r.id===selectedRace))return;
  const next=raceOptions[0];
  setSelectedRace(next?.id||'');
  setQuery(q=>({...q,goal:next?.category||'none'}));
 },[selectedRace,raceOptions]);
 useEffect(()=>{
  if(selectedShoeId&&!selectedShoe){setSelectedShoeId('');setSubmitted(false);return;}
  if(!selectedShoeId&&ownedOptions.length===1)setSelectedShoeId(ownedOptions[0].id);
 },[selectedShoeId,selectedShoe,ownedOptions]);
 const update=(field,value)=>setQuery(q=>({...q,[field]:value}));
 const reset=()=>{setQuery(initialReplacementProfile(profile,raceOptions,manualShoes,today));setSelectedRace(raceOptions[0]?.id||'');setUseObserved(true);};
 const sourceSummary=[effectiveQuery.weeklyKm!==''&&effectiveQuery.weeklyKm!=null?`${effectiveQuery.weeklyKm} km/sett.`:null,effectiveQuery.usualRuns!==''&&effectiveQuery.usualRuns!=null?`${effectiveQuery.usualRuns} uscite`:null,effectiveQuery.longestKm!==''&&effectiveQuery.longestKm!=null?`lungo ${effectiveQuery.longestKm} km`:null].filter(Boolean).join(' · ');
 return <section className={`rounded-2xl border p-4 sm:p-5 ${bgCard}`}>
  <button type="button" onClick={()=>setOpen(!open)} aria-expanded={open} className="flex items-center justify-between w-full text-left gap-3"><span className="flex items-center gap-3 min-w-0"><span className="p-2.5 rounded-xl bg-[#FC4C02]/10 text-[#FC4C02]"><Sparkles className="w-5 h-5"/></span><span className="min-w-0"><span className="block text-lg font-extrabold">Consulente scarpe</span><span className={`block text-xs ${textMuted} mt-1`}>Trova cinque alternative al tuo paio attuale</span></span></span><ChevronDown className={`w-5 h-5 shrink-0 ${textMuted} ${open?'rotate-180':''}`}/></button>
  {open&&<div className="space-y-4 mt-4">
    <form className="space-y-3" onSubmit={e=>{e.preventDefault();if(selectedShoe)setSubmitted(true);}}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-bold">Paio da sostituire
          <select required disabled={ownedOptions.length===0} value={selectedShoe?.id||''} onChange={e=>{setSelectedShoeId(e.target.value);if(!e.target.value)setSubmitted(false);}} className={`mt-1 block w-full min-w-0 rounded-xl p-2.5 border text-sm font-normal disabled:opacity-60 ${inputBg}`}>
            <option value="">{ownedOptions.length?'Seleziona un tuo paio':'Nessun paio disponibile'}</option>
            {ownedOptions.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <span className={`font-normal block mt-1 ${textMuted}`}>{ownedOptions.length?'Paia dichiarati nelle tue scarpe, non modelli del catalogo.':'Registra manualmente un paio che possiedi per usarlo nel consulente. Le scarpe Strava restano nel monitoraggio usura.'} <a href="#shoe-add-form" className="text-[#FC4C02] underline font-bold">Aggiungi un paio</a></span>
        </label>
        <Field label="Uso principale" value={query.use} onChange={v=>update('use',v)} items={pairs(SHOE_USES)} inputBg={inputBg}/>
        <Field label="Terreno" value={query.surface} onChange={v=>update('surface',v)} items={ [['road','Strada e asfalto'],['trail','Sentieri e trail']] } inputBg={inputBg}/>
        <Field label="Gara o obiettivo" value={selectedRace?'race:'+selectedRace:query.goal} onChange={v=>{const r=raceOptions.find(r=>'race:'+r.id===v);setSelectedRace(r?.id||'');update('goal',r?.category||v);if((r?.category||v)==='trail')update('surface','trail');}} items={[...raceOptions.map(r=>['race:'+r.id,`${r.name||GOALS[r.category]} · ${r.date.split('-').reverse().join('/')}`]),...pairs(GOALS)]} inputBg={inputBg}/>
      </div>
      <details className={`rounded-xl border p-3 ${bgSubCard}`}>
        <summary className="cursor-pointer font-bold text-sm">Profilo atleta {sourceSummary&&<span className={`font-normal text-xs ${textMuted} block mt-1`}>{sourceSummary}</span>}</summary>
        {observed&&<label className="flex items-start gap-2 text-xs mt-3"><input type="checkbox" checked={useObserved} onChange={e=>setUseObserved(e.target.checked)} className="accent-[#FC4C02] mt-0.5"/><span><b>Usa le attività indipendenti</b><span className={`block ${textMuted}`}>{observed.count} corse registrate negli ultimi 28 giorni. Il profilo salvato non cambia.</span></span></label>}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
          { [['weeklyKm','Km settimanali',0,250,1],['usualRuns','Uscite / settimana',1,7,1],['longestKm','Lungo abituale (km)',0,150,.5],['heightCm','Altezza (cm, facoltativa)',100,250,1],['weightKg','Peso in kg (facoltativo)',25,300,.1]].map(([key,label,min,max,step])=><NumberField key={String(key)} label={label} value={effectiveQuery[key]} readOnly={auto&&['weeklyKm','usualRuns','longestKm'].includes(String(key))} onChange={v=>update(key,v)} min={min} max={max} step={step} inputBg={inputBg}/>)}
        </div>
        <p className={`text-xs ${textMuted} mt-2`}>Età dal profilo: {sharedAge===''?'non impostata':sharedAge+' anni'}</p>
        <p className={`text-xs ${textMuted} mt-2`}>Dati condivisi da Account oppure dalle attività indipendenti. Le modifiche qui valgono solo per la ricerca; per aggiornare il profilo condiviso usa Account. Altezza, età e peso non determinano da soli il supporto.</p>
        <button type="button" onClick={reset} className="mt-2 text-xs font-bold text-[#FC4C02]">Ripristina dati del profilo</button>
      </details>
      <details className={`rounded-xl border p-3 ${bgSubCard}`}><summary className="cursor-pointer font-bold text-sm">Preferenze e budget</summary><div className="grid gap-3 sm:grid-cols-2 mt-3">
        <Field label="Rispetto al paio attuale" value={query.experience} onChange={v=>update('experience',v)} items={ [['unknown','Nessuna preferenza'],['like','Mi trovo bene'],['softer','Vorrei più morbidezza'],['responsive','Vorrei più reattività']] } inputBg={inputBg}/>
        <Field label="Sensazione desiderata" value={query.feel} onChange={v=>update('feel',v)} items={pairs(SHOE_FEEL)} inputBg={inputBg}/>
        <Field label="Risposta al carico" value={query.load} onChange={v=>update('load',v)} items={ [['unknown','Non specificata'],['comfortable','Mi trovo bene'],['comfort','Cerco più comfort']] } inputBg={inputBg}/>
        <Field label="Supporto desiderato" value={query.support} onChange={v=>update('support',v)} items={pairs(SHOE_SUPPORT)} inputBg={inputBg}/>
        <Field label="Calzata" value={query.width} onChange={v=>update('width',v)} items={ [['any','Indifferente'],['wide','Variante larga']] } inputBg={inputBg}/>
        <Field label="Budget di listino" value={query.budget} onChange={v=>update('budget',Number(v))} items={[[0,'Nessun limite'],...[100,120,150,160,180,200,250,300].map(n=>[n,'Fino a '+n+' €'])]} inputBg={inputBg}/>
      </div></details>
      <button type="submit" disabled={!selectedShoe} className="disabled:opacity-50 disabled:cursor-not-allowed w-full sm:w-auto flex justify-center items-center gap-2 rounded-xl bg-[#FC4C02] text-white px-5 py-3 text-sm font-bold"><Sparkles className="h-4 w-4"/>{submitted?'Aggiorna suggerimenti':'Trova le mie cinque alternative'}</button>
    </form>
    {result&&<div aria-live="polite" className="space-y-3">
      <p className={`text-xs ${textMuted}`}>Suggerimenti aggiornati automaticamente con le scelte e i dati disponibili.</p>
      <div className={`rounded-xl border p-3 ${bgSubCard}`}><p className="font-bold text-sm">Il consiglio del coach</p>{result.context.length>0&&<p className={`text-xs ${textMuted} mt-1`}>{result.context.join(' · ')}</p>}<p className="text-sm mt-2 leading-relaxed">{result.advice}</p></div>
      {result.warning&&<p className="text-sm text-amber-500">{result.warning}</p>}
      {result.choices.length>0&&<><h3 className="font-extrabold">{result.choices.length===5?'Le 5 alternative per te':result.choices.length+' alternative verificate'}</h3><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{result.choices.map((shoe,index)=><ShoeCard key={shoe.id} shoe={shoe} index={index} bgSubCard={bgSubCard} textMuted={textMuted}/>)}</div></>}
      <p className={`text-xs leading-relaxed ${textMuted}`}>Catalogo di riferimento rilevato il {MARKET_CHECKED}. Ogni prezzo ha la data della rilevazione; taglie, disponibilità e spedizione possono variare. Per vedere la foto apri la scheda originale; le immagini in app si mostrano solo da feed autorizzati. Verifica calzata e comfort prima dell'acquisto. Le preferenze di questa ricerca restano locali alla schermata.</p>
      <details className={`text-xs ${textMuted}`}><summary>Come vengono scelti i modelli</summary><p className="mt-2">Il consulente confronta il catalogo verificato con il profilo dichiarato, le gare inserite e, se presente uno storico sufficiente, le attività indipendenti. Non usa le attività o le scarpe sincronizzate via Strava; non diagnostica l'appoggio e non promette prevenzione degli infortuni.</p><Link url="https://www.cochrane.org/evidence/CD013368_running-shoes-preventing-lower-limb-running-injuries-adults">Riferimenti sulla scelta della scarpa</Link></details>
    </div>}
  </div>}
 </section>
}
