import {authorizedShoeMarket} from './shoe-market-feed.js';
import { accountStore, athleteKey, databaseDiagnostic } from './account-store.js';
import { collectStravaGear } from './strava-gear.js';
import { collectStravaRunTotals } from './strava-stats.js';
import {activityQuery,displayActivities} from './strava-range.js';
import { randomBytes } from 'node:crypto';
import express from 'express';
import session from 'express-session';
import dotenv from 'dotenv';

dotenv.config();
const app = express();
const PORT = Number(process.env.PORT || 8787);
if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) throw new Error('SESSION_SECRET è obbligatorio in produzione.');
const required = ['STRAVA_CLIENT_ID', 'STRAVA_CLIENT_SECRET', 'STRAVA_REDIRECT_URI'];
const configured = required.every((key) => process.env[key]);
app.set('trust proxy', 1);
app.use(session({
  name: 'runcoach.sid',
  secret: process.env.SESSION_SECRET || 'replace-this-development-secret-before-deploy',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 30 * 24 * 60 * 60 * 1000 }
}));
app.use(express.json({limit:'1200kb'}));

app.get('/api/strava/auth', (req, res) => {
  if (!configured) return res.status(503).json({ error: 'Configura STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET e STRAVA_REDIRECT_URI nel file .env del server.' });
  const state = cryptoRandom();
  req.session.stravaState = state;
  const url = new URL('https://www.strava.com/oauth/authorize');
  url.search = new URLSearchParams({ client_id: process.env.STRAVA_CLIENT_ID, response_type: 'code', redirect_uri: process.env.STRAVA_REDIRECT_URI, approval_prompt: 'auto', scope: 'read,activity:read_all', state }).toString();
  res.json({ url: url.toString() });
});

app.get('/api/strava/callback', async (req, res) => {
  const { code, state, error } = req.query;
  const front = process.env.APP_ORIGIN || 'http://localhost:5173';
  if (error) return res.redirect(`${front}/?strava=error&reason=${encodeURIComponent(String(error))}`);
  if (!code || !state || state !== req.session.stravaState) return res.redirect(`${front}/?strava=error&reason=state_non_valido`);
  delete req.session.stravaState;
  try {
    const response = await fetch('https://www.strava.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: process.env.STRAVA_CLIENT_ID, client_secret: process.env.STRAVA_CLIENT_SECRET, code, grant_type: 'authorization_code' }) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Scambio del codice OAuth non riuscito');
    req.session.strava = { accessToken: data.access_token, refreshToken: data.refresh_token, expiresAt: data.expires_at, athlete: data.athlete };
    req.session.save(() => res.redirect(`${front}/?strava=connected`));
  } catch (e) {
    console.error('Strava OAuth callback:', e.message);
    res.redirect(`${front}/?strava=error&reason=token_exchange`);
  }
});

async function getValidToken(req) {
  const auth = req.session.strava;
  if (!auth) return null;
  if (auth.expiresAt * 1000 > Date.now() + 60_000) return auth.accessToken;
  const response = await fetch('https://www.strava.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: process.env.STRAVA_CLIENT_ID, client_secret: process.env.STRAVA_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: auth.refreshToken }) });
  const data = await response.json();
  if (!response.ok) { req.session.strava = null; throw new Error('Sessione Strava scaduta: riconnetti l’account.'); }
  req.session.strava = { ...auth, accessToken: data.access_token, refreshToken: data.refresh_token, expiresAt: data.expires_at };
  return data.access_token;
}

app.get('/api/strava/activities', async (req, res) => {
  try {
    res.set('Cache-Control','no-store');
    const id=athleteKey(req.session.strava?.athlete);
    if(req.headers['x-runcoach-account']!==undefined&&req.headers['x-runcoach-account']!==id)return res.status(409).json({error:'Account cambiato.'});
    const requested=activityQuery(req.query.after,req.query.before);
    if(!requested)return res.status(400).json({error:'Intervallo date non valido.'});
    const token = await getValidToken(req);
    if (!token) return res.status(401).json({ error: 'Account Strava non collegato.' });
    const response = await fetch('https://www.strava.com/api/v3/athlete/activities?'+requested.params.toString(), { headers: { Authorization: `Bearer ${token}` } });
    const activities = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: activities.message || 'Errore API Strava.' });
    if (!Array.isArray(activities)) return res.status(502).json({error: 'Risposta attività Strava non valida.'});
    const pageLimited=activities.length>=100;
    if(requested.rangeOnly)return res.json({activities:displayActivities(activities),athlete:req.session.strava.athlete||null,pageLimited});
    const [gearData,totals] = await Promise.all([collectStravaGear(activities,token),collectStravaRunTotals(athleteKey(req.session.strava?.athlete),token)]);
    res.json({ activities:displayActivities(activities), athlete: req.session.strava.athlete || null,pageLimited,...gearData,...totals });
  } catch (e) { res.status(502).json({ error: e.message || 'Errore di sincronizzazione.' }); }
});

app.post('/api/strava/disconnect', (req, res) => { req.session.strava = null; req.session.save(() => res.json({ ok: true })); });
app.get('/api/strava/status', (req, res) => res.json({ connected: Boolean(req.session.strava), athlete: req.session.strava?.athlete || null }));
const localOrigin=process.env.APP_ORIGIN||'http://localhost:5173';
app.all('/api/account/state',async(req,res)=>{
  res.set('Cache-Control','no-store');
  const id=athleteKey(req.session.strava?.athlete);
  if(!id)return res.status(401).json({error:'Accedi con Strava.'});
  if(req.headers['x-runcoach-account']!==id)return res.status(409).json({error:'Account cambiato.'});
  if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'Metodo non consentito.'});
  if(req.method==='POST'&&req.headers.origin!==localOrigin)return res.status(403).json({error:'Origine non autorizzata.'});
  try{
    const store=accountStore();if(!store)return res.status(503).json({error:'Database non configurato.'});
    if(req.method==='GET')return res.json({athleteId:id,...await store.load(id)});
    if(!Number.isSafeInteger(req.body.revision)||req.body.revision<0||!req.body.state)return res.status(400).json({error:'Richiesta non valida.'});
    const saved=await store.save(id,req.body.revision,req.body.state);
    return saved?res.json({athleteId:id,...saved}):res.status(409).json({error:'Dati modificati da un altro dispositivo.'});
  }catch(error){const d=databaseDiagnostic(error);return res.status(502).json({error:d.message+' ('+d.code+')',code:d.code});}
});
app.post('/api/account/delete',async(req,res)=>{
  const id=athleteKey(req.session.strava?.athlete);
  if(!id)return res.status(401).json({error:'Accedi con Strava.'});
  if(req.headers.origin!==localOrigin||req.headers['x-runcoach-account']!==id)return res.status(403).json({error:'Richiesta non autorizzata.'});
  try{const store=accountStore();if(!store)return res.status(503).json({error:'Database non configurato.'});await store.remove(id);req.session.destroy(()=>res.json({ok:true}));}
  catch(error){const d=databaseDiagnostic(error);return res.status(502).json({error:d.message+' ('+d.code+')',code:d.code});}
});
app.post('/api/coach/generate',(_req,res)=>res.status(410).json({error:'Gemini disabilitato. Usa il piano automatico.'}));
app.get('/api/shoe-market',async(_req,res)=>{res.set('Cache-Control','public, max-age=300');res.json({items:await authorizedShoeMarket()});});
app.get('/api/health', (_req, res) => res.json({ ok: true,version:'3.8.0',stravaConfigured:configured,geminiConfigured:false,databaseConfigured:Boolean(process.env.DATABASE_URL) }));
app.listen(PORT, () => console.log(`RunCoach API server in ascolto su http://localhost:${PORT}`));

function cryptoRandom() { return randomBytes(24).toString('hex'); }
