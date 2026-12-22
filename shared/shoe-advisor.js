import {SHOE_CATALOG} from './shoe-catalog.js';

// A new, separate adviser: it accepts explicit user selections and a static
// catalog only. No activities, Strava gear, athlete ID or coach history.
export const SHOE_USES={daily:'Allenamento quotidiano',easy:'Lento e recupero',long:'Lunghi',speed:'Medi e ripetute',race:'Gara'};
export const SHOE_FEEL={any:'Indifferente',balanced:'Equilibrata',soft:'Morbida',responsive:'Reattiva'};
export const SHOE_SUPPORT={any:'Non ho preferenze',neutral:'Neutra / equilibrata',guided:'Supporto aggiuntivo'};
export const SHOE_PLATES={any:'Indifferente',none:'Senza piastra propulsiva',carbon:'Piastra in carbonio'};
export const DEFAULT_SHOE_PROFILE={surface:'road',use:'daily',feel:'any',support:'any',width:'any',budget:0,plate:'any'};
const pick=(v,options,fallback)=>options.includes(v)?v:fallback;
export function cleanShoeQuery(raw={}){
  raw=raw&&typeof raw==='object'?raw:{};
  const use=pick(raw.use,Object.keys(SHOE_USES),'daily');
  const budget=Number(raw.budget)||0;
  return {
    surface:pick(raw.surface,['road','trail'],'road'),use,
    feel:pick(raw.feel,Object.keys(SHOE_FEEL),'any'),
    support:pick(raw.support,Object.keys(SHOE_SUPPORT),'any'),
    width:pick(raw.width,['any','wide'],'any'),
    budget:[0,100,120,150,160,180,200,300].includes(budget)?budget:0,
    plate:['speed','race'].includes(use)?pick(raw.plate,Object.keys(SHOE_PLATES),'any'):'any'
  };
}
const uses=(shoe,use)=>shoe.uses.includes(use);
function priceOrder(a,b){return (a.price??Infinity)-(b.price??Infinity)||a.id.localeCompare(b.id);}
export function adviseShoes(input,catalog=SHOE_CATALOG){
  const q=cleanShoeQuery(input);
  const surface=catalog.filter(s=>s.surface===q.surface);
  const purpose=surface.filter(s=>uses(s,q.use));
  const support=purpose.filter(s=>q.support==='any'||s.support===q.support);
  const width=support.filter(s=>q.width==='any'||s.wide===true);
  const plate=width.filter(s=>q.plate==='any'||s.plate===q.plate);
  const budget=plate.filter(s=>q.budget===0||(typeof s.price==='number'&&s.price<=q.budget));
  const choices=budget.map(s=>{
    const reasons=[SHOE_USES[q.use],q.surface==='trail'?'Sentieri':'Strada'];
    if(q.support!=='any')reasons.push('Supporto richiesto');
    if(q.width==='wide')reasons.push('Variante larga documentata');
    if(q.plate!=='any')reasons.push(SHOE_PLATES[q.plate]);
    if(q.budget)reasons.push('Nel budget di listino');
    if(q.feel!=='any'&&s.feel===q.feel)reasons.push('Sensazione richiesta');
    return {...s,score:(s.uses[0]===q.use?3:1)+(q.feel!=='any'&&s.feel===q.feel?4:0),reasons,
      caveat:q.feel!=='any'&&s.feel!==q.feel?'Sensazione diversa da quella preferita: da provare.':null};
  }).sort((a,b)=>b.score-a.score||priceOrder(a,b));
  // Do not loosen a user's width, support, plate, price or surface constraints.
  let blocked='';
  if(!purpose.length)blocked='Il catalogo non contiene un modello per questo terreno e utilizzo.';
  else if(!support.length)blocked='Non abbiamo verificato un modello con il supporto richiesto per questo utilizzo.';
  else if(!width.length)blocked='Non ci sono varianti larghe documentate per queste esigenze nel catalogo.';
  else if(!plate.length)blocked='Non ci sono modelli con la piastra richiesta per questi criteri.';
  else if(!budget.length)blocked='Nessun modello con listino verificato rientra nel budget scelto. Controlla eventuali offerte o modifica il budget.';
  let advice=q.surface==='trail'?'Privilegia grip e protezione adatti al terreno. Prova la scarpa su una superficie simile a quella prevista.':q.use==='race'?'Una scarpa da gara non è indispensabile: scegli un modello già provato in allenamento, confortevole anche sulla distanza.':q.use==='speed'?'Cerca una transizione dinamica e una calzata stabile quando aumenti il ritmo. Una piastra non è obbligatoria.':q.use==='long'?'Dai priorità al comfort dopo molti chilometri, alla tenuta del tallone e allo spazio per le dita.':'Una scarpa versatile e comoda può coprire la maggior parte degli allenamenti.';
  return {query:q,choices,blocked,advice};
}
export function checkShoeCondition({km='',sole=false,deformed=false,comfort=false,damaged=false}={}){
  const hadKm=km!==''&&km!=null;
  const n=hadKm?Number(km):null;
  if(hadKm&&(!Number.isFinite(n)||n<0||n>10000))return {level:'invalid',title:'Controlla i chilometri',detail:'Inserisci una stima compresa tra 0 e 10.000 km.'};
  if(damaged||deformed)return {level:'stop',title:'Verifica il paio prima di correre',detail:'Hai segnalato un danno o una deformazione. Non basarti sul chilometraggio: evita di utilizzare il paio per correre finché non ne hai verificato le condizioni.'};
  if(sole||comfort)return {level:'check',title:'Valuta la sostituzione',detail:'Hai segnalato aderenza ridotta o perdita di comfort. Confronta il paio con uno in buone condizioni e considera la sostituzione anche se i km sono pochi.'};
  if(n!==null&&n>=800)return {level:'check',title:'Intervallo indicativo superato',detail:'Hai raggiunto o superato il limite superiore del riferimento generale. Ispeziona attentamente il paio e valuta di sostituirlo.'};
  if(n!==null&&n>=500)return {level:'watch',title:'Controlla più spesso',detail:'Sei nell’intervallo in cui normalmente si valuta la sostituzione. Aspetto, grip e comfort sono più informativi di una soglia rigida.'};
  return {level:'unknown',title:hadKm?'Nessun segnale dichiarato':'Chilometraggio non dichiarato',detail:'Non è possibile certificare lo stato di una scarpa da un questionario. Controlla la suola e le sensazioni regolarmente; nessuna decisione di sicurezza si basa solo sui km.'};
}
export const ROTATION_ROLES={
  daily:'Versatile da allenamento',
  long:'Comoda per i lunghi',
  speed:'Reattiva per qualità',
  race:'Scarpa da gara già provata',
  trail:'Scarpa da trail'
};
const name=v=>typeof v==='string'?v.trim().slice(0,100):'';
export function rotationAdvice({surface='road',use='daily',pairs={}}={}){
  const u=pick(use,Object.keys(SHOE_USES),'daily');
  const roles=surface==='trail'?['trail']:u==='race'?['race','speed','daily']:u==='speed'?['speed','daily']:u==='long'?['long','daily']:['daily','long'];
  const selected=roles.find(role=>name(pairs?.[role]));
  const preferred=roles[0];
  const advice=surface==='trail'?'Scegli una scarpa da sentiero adatta al fondo; una scarpa da strada non è un sostituto automatico.':u==='race'?'Usa un paio già collaudato alla distanza prevista. Non serve per forza una scarpa in carbonio.':u==='speed'?'Una scarpa reattiva può essere utile, ma una daily trainer confortevole può già bastare.':u==='long'?'Privilegia comfort e calzata che conosci. Non è obbligatorio avere un secondo paio dedicato.':'Una daily trainer versatile può bastare per i tuoi allenamenti.';
  return {role:ROTATION_ROLES[preferred],selectedRole:selected?ROTATION_ROLES[selected]:null,shoe:selected?name(pairs[selected]):null,advice};
}
