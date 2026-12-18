import pg from 'pg';
import { rootCertificates } from 'node:tls';
import { X509Certificate } from 'node:crypto';
import { cleanAccountState } from '../shared/account-state.js';
const {Pool}=pg;
let pool;
export function athleteKey(athlete) {
  const id=String(athlete?.id??'');
  return /^[1-9][0-9]{0,19}$/.test(id)?id:null;
}
export function createAccountStore(db){
  async function within(id, work){
    if(!athleteKey({id}))throw new Error('Invalid athlete');
    const cx=await db.connect();
    try{
      await cx.query('BEGIN');
      // Transaction poolers may reject session startup parameters. Scope the timeout to this transaction.
      await cx.query("SET LOCAL statement_timeout = '8s'");
      await cx.query("SELECT set_config('runcoach.athlete_id', $1, true)",[id]);
      const result=await work(cx);
      await cx.query('COMMIT');
      return result;
    }catch(error){try{await cx.query('ROLLBACK')}catch{} throw error;}
    finally{cx.release();}
  }
  return {
    load:id=>within(id,async cx=>{
      const {rows}=await cx.query('SELECT state, revision FROM runcoach.account_state WHERE athlete_id=$1',[id]);
      return rows.length?{state:cleanAccountState(rows[0].state),revision:Number(rows[0].revision)}:{state:cleanAccountState(),revision:0};
    }),
    save:(id,revision,state)=>within(id,async cx=>{
      const safe=cleanAccountState(state);
      const encoded=JSON.stringify(safe);
      if(Buffer.byteLength(encoded)>1200000)throw new Error('Account state too large');
      const sql=revision===0
        ? 'INSERT INTO runcoach.account_state (athlete_id,state) VALUES ($1,$2::jsonb) ON CONFLICT DO NOTHING RETURNING revision'
        : 'UPDATE runcoach.account_state SET state=$2::jsonb,revision=revision+1,updated_at=now() WHERE athlete_id=$1 AND revision=$3 RETURNING revision';
      const {rows}=await cx.query(sql,revision===0?[id,encoded]:[id,encoded,revision]);
      return rows.length?{revision:Number(rows[0].revision)}:null;
    }),
    remove:id=>within(id,async cx=>{await cx.query('DELETE FROM runcoach.account_state WHERE athlete_id=$1',[id]);})
  };
}
function configError(code){return Object.assign(new Error('Database configuration error'),{code});}
export function databaseOptions(raw, certificate){
  let url;
  try {url=new URL(String(raw||'').trim());}catch{throw configError('DB_URI_INVALID');}
  if(!['postgresql:','postgres:'].includes(url.protocol)||!url.hostname||!url.username||!url.password)throw configError('DB_URI_INVALID');
  let password;try{password=decodeURIComponent(url.password);}catch{throw configError('DB_URI_INVALID');}
  if(/^(PASSWORD|YOUR[-_ ]?DATABASE[-_ ]?PASSWORD|\[YOUR[-_ ]?DATABASE[-_ ]?PASSWORD\])$/i.test(password))throw configError('DB_URI_INVALID');
  if(url.hostname.endsWith('.pooler.supabase.com')&&(!/^runcoach_app\.[a-z0-9]{20}$/.test(url.username)||!['5432','6543'].includes(url.port)||url.pathname!=='/postgres'))throw configError('DB_POOLER_CONFIG');
  // Never weaken verification. Trust the official project CA as an additional
  // trust anchor only if the administrator explicitly configures it.
  let ssl={rejectUnauthorized:true};
  if(certificate){
    try{
      const pem=String(certificate).trim().replace(/\\n/g,'\n');
      new X509Certificate(pem);
      ssl={...ssl,ca:[...rootCertificates,pem]};
    }catch{throw configError('DB_CA_INVALID');}
  }
  for(const k of ['sslmode','sslcert','sslkey','sslrootcert','ssl','options','statement_timeout'])url.searchParams.delete(k);
  return {connectionString:url.toString(),ssl,max:2,connectionTimeoutMillis:10000,idleTimeoutMillis:10000,query_timeout:12000};
}
export function databaseDiagnostic(error){
  const code=String(error?.code||'');
  // Inspect upstream text only for fixed classifications. Never return or log
  // the raw message, connection string, username, host or credential.
  const message=String(error?.message||'').toLowerCase();
  if(code==='DB_URI_INVALID')return {code:'DB_URI_INVALID',message:'DATABASE_URL non valida: controlla formato, password effettiva e caratteri speciali.'};
  if(code==='DB_POOLER_CONFIG')return {code:'DB_POOLER_CONFIG',message:'Controlla username runcoach_app con Project ID, host e porta del pooler Supabase.'};
  if(code==='DB_CA_INVALID')return {code:'DB_CA_INVALID',message:'Certificato Supabase non valido: controlla DATABASE_CA_CERT.'};
  if(/tenant or user not found|tenant.{0,80}not found|user.{0,80}not found/.test(message))return {code:'DB_TENANT',message:'Supabase non riconosce il ruolo o il progetto. Verifica username e host del pooler.'};
  if(['28P01','28000'].includes(code)||/password authentication failed|wrong password|authentication failed|sasl|scram/.test(message))return {code:'DB_AUTH',message:'Supabase rifiuta le credenziali. Verifica la password del ruolo runcoach_app in DATABASE_URL.'};
  if(['SELF_SIGNED_CERT_IN_CHAIN','DEPTH_ZERO_SELF_SIGNED_CERT','UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY','UNABLE_TO_GET_ISSUER_CERT','CERT_HAS_EXPIRED','ERR_TLS_CERT_ALTNAME_INVALID'].includes(code)||/certificate|self.signed|tls handshake/.test(message))return {code:'DB_TLS',message:'Verifica TLS del database non riuscita. Configura il certificato CA ufficiale di Supabase senza disattivare TLS.'};
  if(code==='42P01'||code==='3F000'||/relation.{0,80}does not exist|schema.{0,80}does not exist/.test(message))return {code:'DB_SCHEMA',message:'Struttura del database non trovata. Verifica il progetto e l’esecuzione di 003_multiuser.sql.'};
  if(code==='42501'||/permission denied|row.level security/.test(message))return {code:'DB_PERMISSION',message:'Permessi database insufficienti. Verifica ruolo runcoach_app e script SQL della 3.0.'};
  if(code==='57014'||code==='ETIMEDOUT'||/timeout|timed out/.test(message))return {code:'DB_TIMEOUT',message:'Supabase non risponde in tempo. Controlla che il progetto sia attivo e riprova.'};
  if(['ENOTFOUND','ECONNREFUSED','ECONNRESET','EAI_AGAIN','ENETUNREACH','EHOSTUNREACH'].includes(code)||/connection terminated|connection refused|connection closed/.test(message))return {code:'DB_NETWORK',message:'Connessione al pooler Supabase non riuscita. Verifica host e stato del progetto.'};
  if(/startup parameter|prepared statement|unsupported|pooler/.test(message))return {code:'DB_POOLER',message:'Il pooler Supabase ha rifiutato la connessione o la configurazione.'};
  return {code:'DB_UNKNOWN',message:'Errore database non classificato. Verifica la configurazione Supabase.'};
}
export function accountStore(){
  if(!process.env.DATABASE_URL) return null;
  if(!pool){
    pool=new Pool(databaseOptions(process.env.DATABASE_URL,process.env.DATABASE_CA_CERT));
    pool.on('error',error=>console.error('RunCoach database idle connection failed:',databaseDiagnostic(error).code));
  }
  return createAccountStore(pool);
}
