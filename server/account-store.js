import pg from 'pg';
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
export function accountStore(){
  if(!process.env.DATABASE_URL) return null;
  if(!pool){
    const url=new URL(process.env.DATABASE_URL);
    if(!['postgresql:','postgres:'].includes(url.protocol))throw new Error('Invalid database URL');
    // TLS verification is mandatory. Remove URL SSL overrides so they cannot
    // silently disable certificate verification in node-postgres.
    for(const k of ['sslmode','sslcert','sslkey','sslrootcert','ssl'])url.searchParams.delete(k);
    pool=new Pool({connectionString:url.toString(),ssl:{rejectUnauthorized:true},max:2,connectionTimeoutMillis:6000,idleTimeoutMillis:10000,statement_timeout:8000});
    pool.on('error',()=>console.error('RunCoach database idle connection failed'));
  }
  return createAccountStore(pool);
}
