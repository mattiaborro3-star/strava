import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { cleanAccountState, legacyState } from '../shared/account-state.js';
import { createAccountStore } from '../server/account-store.js';
import { buildFreePlan } from '../shared/race-plan.js';

const manual={id:'manual_1',name:'Corsa manuale',start_date:'2026-12-17T10:00:00Z',distance:5000,moving_time:1500};
const imported={...manual,id:'strava_1',stravaId:'1',gear_id:'g1',name:'Do not persist'};
test('cloud sanitizer excludes Strava data, legacy AI plans and tokens',()=>{
  const state=cleanAccountState({activities:[manual,imported],shoes:[{id:'shoe_1',brand:'A'},{id:'strava-gear_g1',stravaGearId:'g1'}],races:[{id:'race_1',name:'10K',date:'2027-01-03',plan:{source:'ai'}}],trainingPlan:{source:'ai'},token:'secret'});
  assert.equal(state.activities.length,1);assert.equal(state.shoes.length,1);assert.equal(state.races[0].plan,null);assert.equal(state.trainingPlan,null);
  assert.equal(JSON.stringify(state).includes('secret'),false);assert.equal(JSON.stringify(state).includes('Do not persist'),false);
});
test('migration requires matching prior account name and explicit manual data',()=>{
  const storage=new Map([['runcoach_strava_config',JSON.stringify({athleteName:'Mattia Test'})],['runcoach_activities',JSON.stringify([manual,imported])],['runcoach_ai_plan',JSON.stringify({source:'ai'})]]);
  assert.equal(legacyState({getItem:k=>storage.get(k)},'Other User'),null);
  const own=legacyState({getItem:k=>storage.get(k)},'Mattia Test');assert.equal(own.activities.length,1);assert.equal(own.trainingPlan,null);
});
test('free plan uses exact final date and contains no imagined race day',()=>{
  const goal={raceDate:'2026-12-27',targetDistance:'10K',daysPerWeek:3};
  const p=buildFreePlan(goal,[manual],'2026-12-18');
  assert.equal(p.inputSource,'manual');assert.equal(p.raceId,null);
  const days=p.weeks.flatMap(w=>w.workouts);assert.equal(days.length,10);assert.equal(days.at(-1).date,goal.raceDate);assert.equal(days.at(-1).type,'Riposo');
  assert.equal(cleanAccountState({trainingPlan:p}).trainingPlan.weeks.flatMap(w=>w.workouts).length,10);
});
test('actual PostgreSQL RLS denies cross-athlete access; transactional store isolates and detects stale writes',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE runcoach_app LOGIN NOINHERIT;");
  await db.exec(await readFile(new URL('../supabase/migrations/003_multiuser.sql',import.meta.url),'utf8'));
  // Idempotent setup.
  await db.exec(await readFile(new URL('../supabase/migrations/003_multiuser.sql',import.meta.url),'utf8'));
  await db.exec('SET ROLE runcoach_app');
  const store=createAccountStore({connect:async()=>({query:(q,params)=>db.query(q,params),release:()=>{}})});
  assert.equal((await store.load('123')).revision,0);
  assert.equal((await store.save('123',0,{activities:[manual]})).revision,1);
  assert.equal((await store.load('456')).revision,0);
  assert.equal((await store.save('456',0,{activities:[{...manual,name:'Different user'}]})).revision,1);
  assert.equal((await store.load('123')).state.activities[0].name,manual.name);
  assert.equal(await store.save('123',0,{}),null);
  assert.equal((await store.save('123',1,{activities:[manual]})).revision,2);
  // Transaction-local identity is cleared by COMMIT; no context sees no records.
  assert.equal((await db.query('SELECT * FROM runcoach.account_state')).rows.length,0);
  await db.exec("BEGIN; SELECT set_config('runcoach.athlete_id','456',true);");
  assert.equal((await db.query("SELECT * FROM runcoach.account_state WHERE athlete_id='123'")).rows.length,0);
  assert.equal((await db.query("DELETE FROM runcoach.account_state WHERE athlete_id='123' RETURNING athlete_id")).rows.length,0);
  await db.exec('COMMIT');
  await store.remove('456');
  assert.equal((await store.load('456')).revision,0);
  assert.equal((await store.load('123')).revision,2);
  await db.exec('RESET ROLE; SET ROLE anon');
  await assert.rejects(()=>db.query('SELECT * FROM runcoach.account_state'));
});
test('database diagnostics classify known failures and never copy upstream text or credentials',async()=>{
  const {databaseDiagnostic,databaseOptions}=await import('../server/account-store.js');
  const cases=[
    [{code:'28P01',message:'password authentication failed for user SECRET'},'DB_AUTH'],
    [{message:'Tenant or user not found super-secret'},'DB_TENANT'],
    [{code:'SELF_SIGNED_CERT_IN_CHAIN',message:'super-secret'},'DB_TLS'],
    [{code:'42501',message:'permission denied super-secret'},'DB_PERMISSION'],
    [{code:'42P01',message:'relation missing super-secret'},'DB_SCHEMA'],
    [{message:'timeout expired super-secret'},'DB_TIMEOUT'],
    [{code:'ENOTFOUND',message:'dns super-secret'},'DB_NETWORK'],
    [{message:'unexpected super-secret'},'DB_UNKNOWN']
  ];
  for(const [err,expected] of cases){
    const d=databaseDiagnostic(err);assert.equal(d.code,expected);assert.ok(!d.message.includes('super-secret'));assert.ok(!d.message.includes('SECRET'));
  }
  const opts=databaseOptions('postgresql://runcoach_app.abcdefghijklmnopqrst:secret@aws-1-eu-west-1.pooler.supabase.com:6543/postgres?sslmode=disable&statement_timeout=1000');
  assert.equal(opts.ssl.rejectUnauthorized,true);assert.ok(!opts.connectionString.includes('sslmode'));assert.ok(!opts.connectionString.includes('statement_timeout'));assert.equal(opts.statement_timeout,undefined);
  assert.throws(()=>databaseOptions('postgresql://runcoach_app.abcdefghijklmnopqrst:PASSWORD@aws-1-eu-west-1.pooler.supabase.com:6543/postgres'),{code:'DB_URI_INVALID'});
  assert.throws(()=>databaseOptions('postgresql://postgres.abcdefghijklmnopqrst:secret@aws-1-eu-west-1.pooler.supabase.com:6543/postgres'),{code:'DB_POOLER_CONFIG'});
  assert.throws(()=>databaseOptions('postgresql://runcoach_app.abcdefghijklmnopqrst:secret@aws-1-eu-west-1.pooler.supabase.com:6543/postgres','not a certificate'),{code:'DB_CA_INVALID'});
});
