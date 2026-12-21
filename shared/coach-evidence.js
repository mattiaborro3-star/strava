// Published aggregates and research summaries, not athlete-level records.
// The international report permits reuse of material with attribution.
// No external requests, raw race results, individual identifiers, or Strava data.
export const COACH_EVIDENCE = Object.freeze([
  Object.freeze({id:'global-participation',title:'The State of Running 2019 · RunRepeat',url:'https://runrepeat.com/state-of-running',
    resultCount:107900000,eventCount:70000,period:'1986–2018',
    description:'Rapporto internazionale su 107,9 milioni di risultati e oltre 70.000 eventi. Contesto storico di partecipazione, non dati longitudinali di allenamento.',
    limitation:'I risultati di gara non indicano le sedute svolte e non sono una norma individuale.'}),
  Object.freeze({id:'global-performance',title:'Scientific Reports · Dati internazionali 1999–2024',url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC13389287/',
    resultCount:152943,halfMarathonCount:44825,period:'1999–2024',
    description:'Analisi internazionale di 152.943 registrazioni su 5 km, 10 km, mezza e maratona; 44.825 per la mezza.',
    limitation:'Campione selezionato per prestazioni veloci (mezza entro 1h40); non rappresenta tutti gli amatori e non definisce ritmi personali.'}),
  Object.freeze({id:'half-age',title:'GöteborgsVarvet · Età e prestazione sulla mezza',url:'https://pubmed.ncbi.nlm.nih.gov/29067854/',
    resultCount:138616,period:'2014–2016',
    description:'138.616 partecipanti alla mezza di Göteborg, analizzati per gruppi di età.',
    limitation:'Distribuzioni di prestazione di gruppo, non prescrizioni né limiti individuali.'}),
  Object.freeze({id:'half-training',title:'Fokkema et al. · Carico e lungo nella preparazione',url:'https://pubmed.ncbi.nlm.nih.gov/32421886/',
    resultCount:997,halfMarathonCount:556,observedAboveWeeklyKm:32,observedAboveLongestKm:21,description:'Coorte di 556 runner della mezza e 441 della maratona: tra i partecipanti alla mezza, i gruppi oltre 32 km/settimana e con lungo oltre 21 km hanno ottenuto tempi mediamente migliori. Sono associazioni del campione, non target da raggiungere.',
    limitation:'Studio osservazionale; non dimostra che una soglia di km sia necessaria, sufficiente o sicura.'}),
  Object.freeze({id:'pacing',title:'Frontiers · Distribuzione del ritmo nelle gare',url:'https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2023.1273451/full',
    resultCount:208760,halfMarathonCount:133268,period:'2006–2018',
    description:'208.760 risultati a Vienna, di cui 133.268 in mezza: i gruppi più veloci tendevano a distribuire meglio il ritmo.',
    limitation:'Associazione osservata a una manifestazione, non prova del ritmo ottimale per ciascun atleta.'}),
  Object.freeze({id:'masters',title:'Willy e Paquette · Fisiologia del runner master',url:'https://pubmed.ncbi.nlm.nih.gov/30601395/',
    description:'La fisiologia e il recupero del runner possono cambiare con l’età, con grande variabilità individuale.',
    limitation:'Non consente di fissare un taglio di chilometri o di ritmo obbligatorio per età.'}),
  Object.freeze({id:'risk',title:'Revisioni sistematiche · Carico e infortuni nella corsa',url:'https://pubmed.ncbi.nlm.nih.gov/34478518/',
    resultCount:23047,description:'36 studi prospettici, 23.047 runner: risultati contrastanti sulle associazioni tra carico e infortuni.',
    limitation:'Nessuna singola percentuale di aumento certifica la sicurezza del piano.'}),
  Object.freeze({id:'body-mass',title:'Van Poppel et al. · Fattori associati agli infortuni',url:'https://pubmed.ncbi.nlm.nih.gov/32535271/',
    description:'I fattori di rischio sono molteplici e differiscono fra distanze; la storia personale è importante.',
    limitation:'Peso e BMI non sono test di idoneità, né basi sufficienti per calcolare il ritmo o prescrivere dimagrimento.'})
]);
const round=n=>Math.round(n*10)/10;
export function planEvidenceSummary(weeks,distance){
  const training=(w)=>w.workouts.filter(x=>x.type!=='Gara'&&x.type!=='Riposo'&&Number.isFinite(x.distanceKm));
  const peakKm=round(Math.max(0,...weeks.map(w=>training(w).reduce((n,x)=>n+x.distanceKm,0))));
  const longestKm=round(Math.max(0,...weeks.flatMap(w=>training(w).map(x=>x.distanceKm))));
  // Product review flag, deliberately not a study-derived requirement or a readiness certificate.
  const requiresReview=distance===21.1&&(longestKm<distance*.65||peakKm<distance);
  const statement=distance===21.1
    ?`Picco previsto: ${peakKm.toLocaleString('it-IT')} km di allenamento/settimana e seduta più lunga ${longestKm.toLocaleString('it-IT')} km. Nelle coorti amatoriali, volume e lungo sono associati alla prestazione; non costituiscono una soglia da forzare. ${requiresReview?'La distanza obiettivo rimane da rivalutare: il piano non certifica la preparazione alla mezza.':'La preparazione va comunque rivalutata in base alle sedute realmente sostenute.'}`
    :`Picco previsto: ${peakKm.toLocaleString('it-IT')} km/settimana. I risultati di gara aggregati non sostituiscono il riscontro individuale.`;
  return {peakKm,longestKm,requiresReview,statement};
}
