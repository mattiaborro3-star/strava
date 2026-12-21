import React from 'react';
import {Activity, Award, Calendar, CalendarDays, ChevronRight, Compass, Home, MoreHorizontal, Settings, Share, Smartphone, Sparkles} from 'lucide-react';

const coachTabs=['planner','race_planner'];
const mainTabs=['dashboard','activities','calendar',...coachTabs];

export function MobileNavigation({activeTab,onNavigate,darkMode}:any){
  const tabs=[
    {id:'dashboard',label:'Home',icon:Home,active:activeTab==='dashboard'},
    {id:'activities',label:'Attività',icon:Activity,active:activeTab==='activities'},
    {id:'calendar',label:'Calendario',icon:CalendarDays,active:activeTab==='calendar'},
    {id:'planner',label:'Coach',icon:Sparkles,active:coachTabs.includes(activeTab)},
    {id:'more',label:'Altro',icon:MoreHorizontal,active:!mainTabs.includes(activeTab)}
  ];
  return <nav className={`mobile-bottom-nav ${darkMode?'mobile-nav-dark':'mobile-nav-light'}`} aria-label="Navigazione mobile">
    {tabs.map(({id,label,icon:Icon,active})=><button type="button" key={id} aria-current={active?'page':undefined} className={`mobile-nav-item ${active?'mobile-nav-current':''}`} onClick={()=>onNavigate(id==='planner'&&activeTab==='race_planner'?'race_planner':id)}>
      <span className="mobile-nav-icon"><Icon size={22} strokeWidth={active?2.5:2}/></span><span>{label}</span>
    </button>)}
  </nav>;
}

export function MobileCoachTabs({activeTab,onNavigate,bgCard}:any){
  return <nav aria-label="Tipo di piano" className={`mobile-coach-tabs rounded-2xl border p-1 gap-1 ${bgCard}`}>
    {[{id:'planner',label:'Piano libero',icon:Sparkles},{id:'race_planner',label:'Piani gara',icon:Compass}].map(({id,label,icon:Icon})=><button type="button" key={id} aria-pressed={activeTab===id} onClick={()=>onNavigate(id)} className={`flex flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold ${activeTab===id?'bg-[#FC4C02] text-white':''}`}><Icon size={17}/>{label}</button>)}
  </nav>;
}

export function InstallHelp({bgCard='',textMuted='text-slate-400'}:any){
  const installed=typeof window!=='undefined'&&(window.matchMedia?.('(display-mode: standalone)').matches||(navigator as any).standalone===true);
  if(installed)return null;
  return <details className={`mobile-install-help rounded-2xl border p-4 ${bgCard}`}>
    <summary className="cursor-pointer font-bold text-sm flex items-center gap-2"><Smartphone size={19} className="text-[#FC4C02] shrink-0"/>Installa sul tuo iPhone<ChevronRight size={17} className="install-chevron ml-auto shrink-0"/></summary>
    <div className={`text-sm leading-relaxed mt-3 ${textMuted}`}>
      <ol className="list-decimal pl-5 space-y-2"><li>Apri RunCoach AI in Safari.</li><li>Tocca Condividi <Share className="inline w-4 h-4 align-text-bottom"/> (può trovarsi nel menu della pagina).</li><li>Seleziona <strong>Aggiungi alla schermata Home</strong>.</li><li>Se disponibile, attiva Apri come app web. Tocca Aggiungi.</li></ol>
      <p className="mt-3">Apri l'icona dalla Home e accedi con il tuo account Strava. È necessaria una connessione internet.</p>
    </div>
  </details>;
}

export function MobileMore({onNavigate,bgCard,textMuted}:any){
  return <div className="max-w-3xl mx-auto space-y-4">
    <h2 className="font-extrabold text-xl">Altro</h2>
    <div className={`rounded-2xl border divide-y divide-slate-500/20 overflow-hidden ${bgCard}`}>
      {[{id:'races',title:'Gare',description:'Iscrizioni, obiettivi e priorità',icon:Calendar},{id:'shoes',title:'Le mie scarpe',description:'Chilometraggio e usura',icon:Award},{id:'strava_settings',title:'Account',description:'Profilo, accesso e privacy',icon:Settings}].map(({id,title,description,icon:Icon})=><button type="button" key={id} onClick={()=>onNavigate(id)} className="w-full flex items-center gap-3 p-4 text-left hover:bg-slate-500/10">
        <span className="p-3 rounded-xl bg-[#FC4C02]/10 text-[#FC4C02] shrink-0"><Icon size={20}/></span><span className="min-w-0 flex-1"><span className="block font-bold">{title}</span><span className={`block text-xs mt-1 ${textMuted}`}>{description}</span></span><ChevronRight size={19} className={textMuted}/>
      </button>)}
    </div>
    <InstallHelp bgCard={bgCard} textMuted={textMuted}/>
  </div>;
}
