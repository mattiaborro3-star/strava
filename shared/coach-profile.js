// Inputs explicitly provided by the athlete, independent of connected services.
const number = (v, min, max, integer = false) => {
  if (v === '' || v === null || !['number','string'].includes(typeof v) || (typeof v==='string'&&!v.trim())) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max && (!integer || Number.isInteger(n)) ? n : null;
};
const dateOnly=v=>typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const todayLocal=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};

// A birthday is a calendar date, not a timestamp. Treat Feb 29 as reached
// on Mar 1 in non-leap years; no timezone conversion of the birth date.
export function ageFromBirthDate(birthDate,today=todayLocal()){
  if(!dateOnly(birthDate)||!dateOnly(today)||birthDate>today)return null;
  const age=Number(today.slice(0,4))-Number(birthDate.slice(0,4))-(today.slice(5)<birthDate.slice(5)?1:0);
  return age>=0&&age<=120?age:null;
}
export function cleanCoachProfile(p,today=todayLocal()) {
  if (!p || typeof p !== 'object' || p.source==='strava' || p.stravaId || p.stravaAthleteId) return null;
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
    // Coach snapshots contain only age at the relevant date, not birth date.
    ageYears: p.birthDate ? ageFromBirthDate(p.birthDate,today) : number(p.ageYears, 0, 120, true),
    weightKg: number(p.weightKg, 25, 300),
    heightCm: number(p.heightCm, 100, 250),
    recoveryPattern: ['normal','slow','returning','unknown'].includes(p.recoveryPattern)?p.recoveryPattern:'unknown',
    massLoadContext: ['stable','changed_no_difference','changed_more_demanding','unknown'].includes(p.massLoadContext)?p.massLoadContext:'unknown'
  };
}
// Persist the birth date in the one live account profile only, never a
// redundant cached age. Old profiles without a date retain their declared age.
export function cleanAccountProfile(raw,today=todayLocal()){
  const profile=cleanCoachProfile(raw,today);
  if(!profile)return null;
  const birthDate=raw.birthDate;
  return birthDate&&ageFromBirthDate(birthDate,today)!==null?{...profile,ageYears:null,birthDate}:profile;
}
export function coachAgeIssue(raw,today=todayLocal()) {
  const age=cleanCoachProfile(raw,today)?.ageYears;
  if(raw?.birthDate && age===null)return 'Inserisci una data di nascita valida, oppure lascia il campo facoltativo vuoto.';
  if(raw?.ageYears!==undefined&&raw.ageYears!==null&&raw.ageYears!==''&&age===null)return 'Inserisci un’età intera valida, oppure lascia il campo facoltativo vuoto.';
  if(age!==null&&age!==undefined&&age<18)return 'Il coach sperimentale è rivolto agli adulti. Per un atleta minorenne serve una preparazione adeguata all’età e seguita da un professionista.';
  return null;
}
export function coachProfileIssue(raw,today=todayLocal()) {
  const ageIssue=coachAgeIssue(raw,today);
  if(ageIssue)return ageIssue;
  const p = cleanCoachProfile(raw,today);
  if(raw?.weightKg!==undefined&&raw.weightKg!==null&&raw.weightKg!==''&&p?.weightKg===null)return 'Inserisci un peso valido in kg, oppure lascia il campo facoltativo vuoto.';
  if(raw?.heightCm!==undefined&&raw.heightCm!==null&&raw.heightCm!==''&&p?.heightCm===null)return 'Inserisci un’altezza valida in cm, oppure lascia il campo facoltativo vuoto.';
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
