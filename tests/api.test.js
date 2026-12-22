import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import health from '../api/health.js';
import auth from '../api/strava/auth.js';
import callback from '../api/strava/callback.js';
import status from '../api/strava/status.js';
import activities from '../api/strava/activities.js';
import disconnect from '../api/strava/disconnect.js';
import coach from '../api/coach/generate.js';
import { handle } from '../server/vercel-handler.js';

const origin = 'https://runcoach-test.example';
const realFetch = globalThis.fetch;
const records=new Map();
const store={load:async id=>records.get(id)||{state:{},revision:0},save:async(id,revision,state)=>{const old=records.get(id);if((old?.revision||0)!==revision)return null;records.set(id,{state,revision:revision+1});return {revision:revision+1};},remove:async id=>records.delete(id)};
const routeHandlers = {
  '/api/account/state':(req,res)=>handle('/account/state',req,res,{store}), '/api/account/delete':(req,res)=>handle('/account/delete',req,res,{store}),
  '/api/health': health, '/api/strava/auth': auth, '/api/strava/callback': callback,
  '/api/strava/status': status, '/api/strava/activities': activities,
  '/api/strava/disconnect': disconnect, '/api/coach/generate': coach
};
const server = createServer(async (req, res) => {
  const handler = routeHandlers[new URL(req.url, origin).pathname];
  if (!handler) { res.statusCode = 404; return res.end(); }
  if (req.method === 'POST') {
    let chunks = '';
    for await (const chunk of req) chunks += chunk;
    req.body = chunks ? JSON.parse(chunks) : {};
  }
  // Simulate Vercel's production Host on the local HTTP test server.
  req.headers.host = new URL(origin).host;
  await handler(req, res);
});
const env = {
  STRAVA_CLIENT_ID: '12345', STRAVA_CLIENT_SECRET: 'fake-secret-only-for-test',
  STRAVA_REDIRECT_URI: origin + '/api/strava/callback', APP_ORIGIN: origin,
  SESSION_SECRET: 'fake-session-key-for-tests-only-1234567890', GEMINI_API_KEY: 'fake-gemini-key'
};
test('explicit Vercel routes, OAuth, refresh, health, and error handling', async (t) => {
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    globalThis.fetch = realFetch;
    server.close();
    for (const [k,v] of Object.entries(previous)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  let tokenRequests = 0;
  let exchangeFailure = null;
  let athleteId=5;
  let activityRequests = 0;const queriedActivityURLs=[];
  let statsFailure=false;const queriedStats=[];
  globalThis.fetch = async (url, opts = {}) => {
    const address = String(url);
    if (address === 'https://www.strava.com/oauth/token') {
      tokenRequests++;
      assert.equal(opts.body.get('client_secret'), env.STRAVA_CLIENT_SECRET);
      if (opts.body.get('grant_type') === 'authorization_code') {
        assert.equal(opts.body.get('code'), 'test-code');
        if (exchangeFailure) return exchangeFailure();
        return Response.json({ access_token: 'old-token', refresh_token: 'refresh-1', expires_at: 1, athlete: { id: athleteId, firstname: 'Test', lastname: 'Runner', private_field: 'do-not-keep' } });
      }
      assert.equal(opts.body.get('refresh_token'), 'refresh-1');
      return Response.json({ access_token: 'new-token', refresh_token: 'refresh-2', expires_at: Math.floor(Date.now()/1000)+3600 });
    }
    if (address.startsWith('https://www.strava.com/api/v3/athlete/activities')) {
      activityRequests++;queriedActivityURLs.push(address);
      assert.equal(opts.headers.Authorization, 'Bearer new-token');
      return Response.json([{ id: 9, type: 'Run', distance: 5000, gear_id: 'g42' }]);
    }
    if (address.match(/^https:\/\/www\.strava\.com\/api\/v3\/athletes\/\d+\/stats$/)) {
      queriedStats.push(address.split('/').at(-2));
      assert.equal(opts.headers.Authorization,'Bearer new-token');
      return statsFailure?Response.json({}, {status:403}):Response.json({recent_run_totals:{count:7,distance:52000,moving_time:15000,elevation_gain:320,private_extra:'excluded'},recent_ride_totals:{count:99}});
    }
    if(address==='https://www.strava.com/api/v3/gear/g42') { assert.equal(opts.headers.Authorization,'Bearer new-token'); return Response.json({id:'g42',brand_name:'Example',model_name:'Runner',distance:202000}); }
    if (address.startsWith('https://generativelanguage.googleapis.com/')) return Response.json({ candidates: [] });
    throw new Error('Unexpected upstream request');
  };
  const request = (path, opts = {}) => realFetch(base+path, { redirect: 'manual', ...opts });
  const cookie = (response) => response.headers.get('set-cookie')?.split(';')[0];
  const get = async (path, c) => request(path, { headers: c ? { cookie: c } : {} });
  const post = (path, c, withOrigin = true) => request(path, { method: 'POST', headers: { ...(c ? { cookie: c } : {}), ...(withOrigin ? { origin } : {}), 'content-type': 'application/json' }, body: JSON.stringify({ contents: [] }) });

  await t.test('health independent of credentials and no secrets', async () => {
    delete process.env.STRAVA_CLIENT_SECRET;
    const h = await get('/api/health');
    const data = await h.json();
    assert.equal(h.status, 200);
    assert.equal(data.stravaConfigured, false);
    assert.deepEqual(data.missing, ['STRAVA_CLIENT_SECRET']);
    assert.equal((await get('/api/strava/auth')).status, 503);
    process.env.STRAVA_CLIENT_SECRET = env.STRAVA_CLIENT_SECRET;
    const ok = await get('/api/health');
    assert.equal(ok.headers.get('cache-control'), 'no-store');
    const body = await ok.text();
    assert.equal(JSON.parse(body).stravaConfigured, true);
    assert.ok(!body.includes(env.STRAVA_CLIENT_SECRET));
    assert.equal(JSON.parse(body).version, '3.8.2');
  });
  await t.test('requires session and correct HTTP methods', async () => {
    assert.equal((await get('/api/strava/activities')).status, 401);
    assert.equal((await get('/api/strava/disconnect')).status, 405);
    assert.equal((await post('/api/coach/generate')).status, 401);
    assert.equal((await post('/api/coach/generate', undefined, false)).status, 403);
  });
  let sessionCookie;
  await t.test('OAuth authorization URL and signed state', async () => {
    const start = await get('/api/strava/auth');
    assert.equal(start.status, 200);
    const setCookie = start.headers.get('set-cookie');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /Secure/i);
    assert.match(setCookie, /SameSite=Lax/i);
    const url = new URL((await start.json()).url);
    assert.equal(url.origin, 'https://www.strava.com');
    assert.equal(url.searchParams.get('redirect_uri'), env.STRAVA_REDIRECT_URI);
    assert.equal(url.searchParams.get('client_id'), env.STRAVA_CLIENT_ID);
    const bad = await get('/api/strava/callback?code=test-code&state=wrong&scope=read,activity:read_all', cookie(start));
    assert.match(bad.headers.get('location'), /state_non_valido/);
    assert.equal(tokenRequests, 0);
    const fresh = await get('/api/strava/auth');
    const validUrl = new URL((await fresh.json()).url);
    const denied = await get('/api/strava/callback?code=test-code&state='+validUrl.searchParams.get('state')+'&scope=read', cookie(fresh));
    assert.match(denied.headers.get('location'), /permesso_attivita_mancante/);
    assert.equal(tokenRequests, 0);
    const active = await get('/api/strava/auth');
    const activeUrl = new URL((await active.json()).url);
    const result = await get('/api/strava/callback?code=test-code&state='+activeUrl.searchParams.get('state')+'&scope=read,activity:read_all', cookie(active));
    assert.equal(result.status, 302);
    assert.equal(result.headers.get('location'), origin+'/?strava=connected');
    sessionCookie = cookie(result);
    assert.ok(sessionCookie);
    const info = await (await get('/api/strava/status', sessionCookie)).json();
    assert.equal(info.connected, true);
    assert.deepEqual(info.athlete, { id: 5, firstname: 'Test', lastname: 'Runner' });
    assert.equal(tokenRequests, 1);
  });
  await t.test('refresh token is persisted and subsequent sync does not refresh again', async () => {
    const r = await get('/api/strava/activities', sessionCookie);
    assert.equal(r.status, 200);
    const synced = await r.json();
    assert.equal(synced.activities[0].distance,5000);
    assert.equal(synced.gear[0].distanceKm,202);
    assert.deepEqual(synced.runTotals,{recent_run_totals:{count:7,distance:52000,moving_time:15000,elevation_gain:320}});
    assert.equal(synced.runTotalsUnavailable,false);assert.deepEqual(queriedStats,['5']);
    sessionCookie = cookie(r);
    assert.ok(sessionCookie);
    assert.equal((await get('/api/strava/activities', sessionCookie)).status, 200);
    assert.equal(tokenRequests, 2);
    assert.equal(activityRequests, 2);
  });
  await t.test('stats are session-bound and denial does not break activity sync',async()=>{
    statsFailure=true;
    const r=await get('/api/strava/activities?athleteId=999',sessionCookie);
    assert.equal(r.status,200);const data=await r.json();assert.equal(data.activities[0].distance,5000);
    assert.equal(data.runTotals,null);assert.equal(data.runTotalsUnavailable,true);assert.equal(queriedStats.at(-1),'5');
    const wrong=await request('/api/strava/activities',{headers:{cookie:sessionCookie,'x-runcoach-account':'999'}});
    assert.equal(wrong.status,409);
    statsFailure=false;
  });
  await t.test('custom date range is validated and forwards only one activity page, without extra stats requests',async()=>{
    const initialStats=queriedStats.length,initialActivity=activityRequests;
    const after='1704067199',before='1706745600';
    const result=await request('/api/strava/activities?after='+after+'&before='+before,{headers:{cookie:sessionCookie,'x-runcoach-account':'5'}});
    assert.equal(result.status,200);const data=await result.json();assert.equal(data.activities[0].distance,5000);
    assert.equal(data.gear,undefined);assert.equal(data.runTotals,undefined);assert.equal(data.pageLimited,false);
    const query=new URL(queriedActivityURLs.at(-1)).searchParams;
    assert.equal(query.get('after'),after);assert.equal(query.get('before'),before);assert.equal(query.get('per_page'),'100');assert.equal(query.get('page'),'1');
    assert.equal(queriedStats.length,initialStats);assert.equal(activityRequests,initialActivity+1);
    assert.equal((await get('/api/strava/activities?after='+after,sessionCookie)).status,400);
    assert.equal((await get('/api/strava/activities?after=abc&before='+before,sessionCookie)).status,400);
    assert.equal((await get('/api/strava/activities?after='+before+'&before='+after,sessionCookie)).status,400);
    assert.equal(activityRequests,initialActivity+1);
  });
  await t.test('failed exchanges report safe, precise diagnostics without exposing response secrets', async () => {
    const cases = [
      [() => Response.json({message:'Authorization Error', errors:[{resource:'Application',field:'client_secret',code:'invalid'}], secret:'never-leak-value'}, {status:401}), 'credenziali_app_strava_non_valide'],
      [() => Response.json({errors:[{resource:'Application',field:'code',code:'invalid'}]}, {status:400}), 'codice_autorizzazione_scaduto_o_non_valido'],
      [() => Response.json({error:'server_error'}, {status:500}), 'servizio_strava_temporaneamente_non_disponibile'],
      [() => Response.json({access_token:'never-leak-value'}), 'risposta_token_non_valida'],
      [() => { throw new Error('never-leak-value'); }, 'connessione_token_strava']
    ];
    try {
      process.env.STRAVA_CLIENT_SECRET = '  '+env.STRAVA_CLIENT_SECRET+'\n';
      for (const [failure, expected] of cases) {
        exchangeFailure = failure;
        const start = await get('/api/strava/auth');
        const url = new URL((await start.json()).url);
        const result = await get('/api/strava/callback?code=test-code&state='+url.searchParams.get('state')+'&scope=read,activity:read_all', cookie(start));
        assert.equal(result.status, 302);
        const redirect = new URL(result.headers.get('location'));
        assert.equal(redirect.searchParams.get('reason'), expected);
        assert.ok(!result.headers.get('location').includes('never-leak-value'));
      }
    } finally { exchangeFailure = null; process.env.STRAVA_CLIENT_SECRET = env.STRAVA_CLIENT_SECRET; }
  });
  await t.test('two athletes cannot read, write or delete another athlete’s cloud records',async()=>{
    const statePath='/api/account/state';
    const load=(c,id)=>request(statePath,{headers:{cookie:c,'x-runcoach-account':id}});
    const write=(c,id,revision,state)=>request(statePath,{method:'POST',headers:{cookie:c,origin,'x-runcoach-account':id,'content-type':'application/json'},body:JSON.stringify({revision,state})});
    assert.equal((await get(statePath)).status,401);
    assert.equal((await load(sessionCookie,'6')).status,409);
    assert.equal((await write(sessionCookie,'5',0,{races:[{name:'Only 5'}]})).status,200);
    athleteId=6;
    const start=await get('/api/strava/auth');
    const url=new URL((await start.json()).url);
    const cb=await get('/api/strava/callback?code=test-code&state='+url.searchParams.get('state')+'&scope=read,activity:read_all',cookie(start));
    const other=cookie(cb);
    assert.equal((await (await load(other,'6')).json()).revision,0);
    assert.equal((await load(other,'5')).status,409);
    assert.equal((await write(other,'5',1,{races:[]})).status,409);
    assert.equal((await write(other,'6',0,{races:[{name:'Only 6'}]})).status,200);
    assert.equal((await write(other,'6',0,{races:[]})).status,409);
    assert.equal((await (await load(sessionCookie,'5')).json()).state.races[0].name,'Only 5');
    const deleteReq=await request('/api/account/delete',{method:'POST',headers:{cookie:other,origin,'x-runcoach-account':'6','content-type':'application/json'},body:'{}'});
    assert.equal(deleteReq.status,200);assert.equal(records.has('6'),false);assert.equal(records.has('5'),true);
  });
  await t.test('AI disabled even for authenticated requests; disconnect clears cookie', async () => {
    assert.equal((await post('/api/coach/generate', sessionCookie)).status, 410);
    const logout = await post('/api/strava/disconnect', sessionCookie);
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get('set-cookie'), /Max-Age=0/i);
    assert.equal((await (await get('/api/strava/status')).json()).connected, false);
  });
});
