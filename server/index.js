import { collectStravaGear } from './strava-gear.js';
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
app.use(express.json());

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
    const token = await getValidToken(req);
    if (!token) return res.status(401).json({ error: 'Account Strava non collegato.' });
    const response = await fetch('https://www.strava.com/api/v3/athlete/activities?per_page=100&page=1', { headers: { Authorization: `Bearer ${token}` } });
    const activities = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: activities.message || 'Errore API Strava.' });
    if (!Array.isArray(activities)) return res.status(502).json({error: 'Risposta attività Strava non valida.'});
    const gearData = await collectStravaGear(activities, token);
    res.json({ activities, athlete: req.session.strava.athlete || null, ...gearData });
  } catch (e) { res.status(502).json({ error: e.message || 'Errore di sincronizzazione.' }); }
});

app.post('/api/strava/disconnect', (req, res) => { req.session.strava = null; req.session.save(() => res.json({ ok: true })); });
app.get('/api/strava/status', (req, res) => res.json({ connected: Boolean(req.session.strava), athlete: req.session.strava?.athlete || null }));
app.post('/api/coach/generate', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'Configura GEMINI_API_KEY nel file .env del server per attivare l’Allenatore AI.' });
  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY }, body: JSON.stringify(req.body) });
    const data = await response.json();
    res.status(response.status).json(data);
  } catch (e) { res.status(502).json({ error: 'Servizio AI temporaneamente non disponibile.' }); }
});
app.get('/api/health', (_req, res) => res.json({ ok: true, stravaConfigured: configured, geminiConfigured: Boolean(process.env.GEMINI_API_KEY) }));
app.listen(PORT, () => console.log(`RunCoach API server in ascolto su http://localhost:${PORT}`));

function cryptoRandom() { return randomBytes(24).toString('hex'); }
