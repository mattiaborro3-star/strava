// Inputs explicitly provided by the athlete, independent of connected services.
const number = (v, min, max, integer = false) => {
  if (v === '' || v === null || !['number','string'].includes(typeof v) || (typeof v==='string'&&!v.trim())) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)) ? n : null;
};
export function cleanCoachProfile(p) {
  if (!p || typeof p !== 'object') return null;
  const referenceDate = typeof p.referenceDate==='string' && /^\d{4}-\d{2}-\d{2}$/.test(p.referenceDate) && Number.isFinite(Date.parse(p.referenceDate+'T00:00:00Z')) && new Date(p.referenceDate+'T00:00:00Z').toISOString().slice(0,10)===p.referenceDate ? p.referenceDate : '';
  const easyPace = typeof p.easyPace === 'string' && /^(?:[3-9]|1[0-5]):[0-5]\d$/.test(p.easyPace.trim()) ? p.easyPace.trim() : '';
  return {
    weeklyKm: number(p.weeklyKm, 0, 180),
    usualRuns: number(p.usualRuns, 0, 7, true),
    longestKm: number(p.longestKm, 0, 100),
    qualityExperience: p.qualityExperience === true,
    easyPace,
    recent10kMinutes: number(p.recent10kMinutes, 25, 150),
    recent5kMinutes: number(p.recent5kMinutes, 13, 90),
    referenceDistance: Number(p.referenceDistance)===5?5:10,
    referenceEffort: ['race','controlled','unknown'].includes(p.referenceEffort)?p.referenceEffort:'unknown',
    referenceDate,
    // Optional self-reported data: age in years (not birth date); weight in kg.
    ageYears: number(p.ageYears, 1, 120, true),
    weightKg: number(p.weightKg, 25, 300),
    recoveryPattern: ['normal','slow','returning','unknown'].includes(p.recoveryPattern)?p.recoveryPattern:'unknown',
    massLoadContext: ['stable','changed_no_difference','changed_more_demanding','unknown'].includes(p.massLoadContext)?p.massLoadContext:'unknown'
  };
}
export function coachAgeIssue(raw) {
  const age=cleanCoachProfile(raw)?.ageYears;
  if(raw?.ageYears!==undefined&&raw.ageYears!==null&&raw.ageYears!==''&&age===null)return 'Inserisci un’età intera valida, oppure lascia il campo facoltativo vuoto.';
  if(age!==null&&age!==undefined&&age<18)return 'Il coach sperimentale è rivolto agli adulti. Per un atleta minorenne serve una preparazione adeguata all’età e seguita da un professionista.';
  return null;
}
export function coachProfileIssue(raw) {
  const ageIssue=coachAgeIssue(raw);
  if(ageIssue)return ageIssue;
  const p = cleanCoachProfile(raw);
  if(raw?.weightKg!==undefined&&raw.weightKg!==null&&raw.weightKg!==''&&p?.weightKg===null)return 'Inserisci un peso valido in kg, oppure lascia il campo facoltativo vuoto.';
  if (!p || p.weeklyKm === null || p.usualRuns === null || p.longestKm === null) {
    return 'Completa il profilo con i km settimanali, le uscite e il lungo abituale delle ultime quattro settimane.';
  }
  if (p.weeklyKm < 5 || p.usualRuns < 1 || p.longestKm < 1) {
    return 'Il carico recente è troppo basso per costruire un piano specifico affidabile. Serve prima una fase di avviamento alla corsa.';
  }
  if (p.longestKm > p.weeklyKm * 1.5 || p.weeklyKm > p.longestKm * p.usualRuns * 1.2) {
    return 'Verifica i valori del profilo: chilometraggio, uscite e lungo non sono coerenti fra loro.';
  }
  return null;
}

// The following adjustments are product heuristics to be validated. No age or
// weight alone is a medical screening test. A trained master reporting normal
// recovery retains the same plan as another runner with the same baseline.
export function coachRecoveryPolicy(p) {
  const slow=p.recoveryPattern==='slow';
  const returning=p.recoveryPattern==='returning';
  const loadChanged=p.massLoadContext==='changed_more_demanding';
  const masterUnknown=p.ageYears!==null&&p.ageYears>=50&&p.recoveryPattern==='unknown';
  const cautious=slow||returning||loadChanged;
  const contextual=masterUnknown&&!cautious;
  // Do not increase frequency and volume together. These factors are heuristics, not injury limits.
  return {cautious,contextual,returning,loadChanged,
    baseFactor:returning ? .85 : 1,
    growth:cautious ? .04 : contextual ? .05 : .07,
    peakFactor:cautious?1.2:contextual?1.3:1.45,
    allowHard:!cautious&&!contextual,
    notes:[
      ...(p.ageYears!==null?[p.ageYears>=50
        ?'Profilo master: verifica soprattutto il recupero tra sedute e la forza già abituale; l’età da sola non determina il ritmo.'
        :'L’età è un elemento di contesto, non un moltiplicatore del ritmo.']:[]),
      ...(contextual?['Recupero non ancora dichiarato: per ora progressione più moderata e qualità leggera. Conferma la tolleranza alle sedute per affinare il piano.']:[]),
      ...(p.weightKg!==null?['Peso dichiarato: viene considerato insieme alla risposta al carico, non usato per stimare ritmo, rischio individuale o peso ideale.']:[]),
      ...(loadChanged?['Hai indicato che il carico della corsa è diventato più impegnativo in un periodo di variazione del peso: consolida il volume e riduci la qualità finché il recupero è stabile.']:[]),
      ...(slow?['Recupero abitualmente lento: crescita più graduale del volume, nessuna seduta intensa programmata per ora.']:[]),
      ...(returning?['Ripresa dopo una pausa: partenza ridotta rispetto alla base dichiarata e consolidamento; niente recupero accelerato della preparazione.']:[])
    ]};
}
