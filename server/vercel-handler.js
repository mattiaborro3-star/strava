import { accountStore, athleteKey, databaseDiagnostic } from './account-store.js';
import { collectStravaGear } from './strava-gear.js';
import { collectStravaRunTotals } from './strava-stats.js';
import {activityQuery,displayActivities} from './strava-range.js';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { getIronSession } from 'iron-session';
import { config, json } from './vercel-config.js';

const scopes = 'read,activity:read_all';
const sessionTtl = 60 * 60 * 24 * 30;
const allowedMethods = {
  '/strava/auth': 'GET', '/strava/callback': 'GET', '/strava/status': 'GET',
  '/strava/activities': 'GET', '/strava/disconnect': 'POST', '/coach/generate': 'POST', '/account/state': 'GET, POST', '/account/delete': 'POST'
};

async function sessionFor(req, res) {
  return getIronSession(req, res, {
    cookieName: 'runcoach_session',
    password: process.env.SESSION_SECRET,
    ttl: sessionTtl,
    cookieOptions: { httpOnly: true, secure: true, sameSite: 'lax', path: '/' }
  });
}
function redirect(res, url) {
  res.statusCode = 302;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', url);
  res.end();
}
function query(req, name) {
  return new URL(req.url || '/', 'https://runcoach.invalid').searchParams.get(name);
}
function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  const aa = Buffer.from(a), bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
function athleteProfile(athlete) {
  if (!athlete || typeof athlete !== 'object') return null;
  return { id: athlete.id, firstname: String(athlete.firstname || '').slice(0, 100), lastname: String(athlete.lastname || '').slice(0, 100) };
}
function tokenData(data) {
  if (!data || typeof data.access_token !== 'string' || typeof data.refresh_token !== 'string' || !Number.isFinite(data.expires_at)) throw new Error('Risposta token non valida');
  return { accessToken: data.access_token, refreshToken: data.refresh_token, expiresAt: data.expires_at };
}
async function requestToken(values) {
  return fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.STRAVA_CLIENT_ID, client_secret: process.env.STRAVA_CLIENT_SECRET.trim(), ...values }),
    signal: AbortSignal.timeout(15000)
  });
}
// Only fixed, allowlisted diagnostics leave the server: no raw OAuth response,
// authorization code, secret or token is ever logged or sent to the browser.
async function exchangeError(response) {
  const data = await response.json().catch(() => null);
  const fields = Array.isArray(data?.errors) ? data.errors.map(e => String(e?.field || '').toLowerCase()) : [];
  if (fields.includes('client_secret') || fields.includes('client_id') || ['invalid_client', 'unauthorized_client'].includes(data?.error) || response.status === 401) return 'credenziali_app_strava_non_valide';
  if (fields.includes('code') || ['invalid_grant', 'expired_token'].includes(data?.error)) return 'codice_autorizzazione_scaduto_o_non_valido';
  if (response.status === 429) return 'limite_richieste_strava';
  if (response.status >= 500) return 'servizio_strava_temporaneamente_non_disponibile';
  return `scambio_token_http_${response.status}`;
}

export async function handle(path, req, res, services = {}) {
  res.setHeader('Cache-Control', 'no-store');
  if (!allowedMethods[path]) return json(res, 404, { error: 'Endpoint API non trovato.' });
  if (!allowedMethods[path].split(', ').includes(req.method)) {
    res.setHeader('Allow', allowedMethods[path]);
    return json(res, 405, { error: 'Metodo non consentito.' });
  }
  const c = config();
  if (!c.configured) {
    if (path === '/strava/status') return json(res, 200, { connected: false, athlete: null, configured: false });
    return json(res, 503, { error: `Configurazione Vercel incompleta: ${[...c.missing, ...c.invalid].join(', ')}.` });
  }
  // Il cookie non attraversa domini diversi: usare l'indirizzo di produzione configurato.
  if (path === '/strava/auth' && req.headers.host !== new URL(c.appOrigin).host) {
    return json(res, 400, { error: `Apri RunCoach AI su ${c.appOrigin} per collegare Strava.` });
  }
  if (req.method === 'POST' && req.headers.origin !== c.appOrigin) {
    return json(res, 403, { error: 'Origine della richiesta non autorizzata.' });
  }
  try {
    const session = await sessionFor(req, res);
    if (path === '/strava/auth') {
      const state = randomBytes(24).toString('hex');
      session.stravaState = state;
      session.stravaStateAt = Date.now();
      await session.save();
      const url = new URL('https://www.strava.com/oauth/authorize');
      url.search = new URLSearchParams({
        client_id: process.env.STRAVA_CLIENT_ID,
        response_type: 'code', redirect_uri: process.env.STRAVA_REDIRECT_URI,
        approval_prompt: 'auto', scope: scopes, state
      }).toString();
      return json(res, 200, { url: url.toString() });
    }

    if (path === '/strava/callback') {
      const code = query(req, 'code'), state = query(req, 'state'), error = query(req, 'error');
      const validState = equal(state, session.stravaState) && Date.now() - session.stravaStateAt <= 15 * 60 * 1000;
      delete session.stravaState;
      delete session.stravaStateAt;
      if (!validState || error || !code) {
        await session.save();
        return redirect(res, `${c.appOrigin}/?strava=error&reason=${validState && error ? 'accesso_negato' : 'state_non_valido'}`);
      }
      const accepted = (query(req, 'scope') || '').split(',');
      if (!accepted.some(scope => ['activity:read', 'activity:read_all'].includes(scope))) {
        await session.save();
        return redirect(res, `${c.appOrigin}/?strava=error&reason=permesso_attivita_mancante`);
      }
      let stage = 'connessione_token_strava';
      let reason;
      try {
        const response = await requestToken({ code, grant_type: 'authorization_code' });
        if (!response.ok) {
          reason = await exchangeError(response);
          throw new Error('Rejected token exchange');
        }
        stage = 'risposta_token_non_valida';
        const data = await response.json();
        if (!athleteKey(data.athlete)) throw new Error('Identità atleta non valida');
        session.strava = { ...tokenData(data), athlete: athleteProfile(data.athlete) };
        stage = 'salvataggio_sessione_non_riuscito';
        await session.save();
        return redirect(res, `${c.appOrigin}/?strava=connected`);
      } catch {
        reason ||= stage;
        console.warn('Strava OAuth exchange failed:', reason);
        delete session.strava;
        try { await session.save(); } catch { session.destroy(); }
        return redirect(res, `${c.appOrigin}/?strava=error&reason=${encodeURIComponent(reason)}`);
      }
    }

    const id = athleteKey(session.strava?.athlete);
    const expected = req.headers['x-runcoach-account'];
    if (expected !== undefined && expected !== id) return json(res,409,{error:'Account cambiato. Accedi nuovamente.'});
    if (path === '/account/state' || path === '/account/delete') {
      if (!id) return json(res,401,{error:'Accedi con il tuo account Strava.'});
      if (expected !== id) return json(res,409,{error:'Account non verificato. Ricarica la pagina.'});
      const store=services.store || accountStore();
      if (!store) return json(res,503,{error:'Database non configurato.'});
      if (path === '/account/delete') {
        await store.remove(id);
        session.destroy();
        return json(res,200,{ok:true});
      }
      if(req.method==='GET') return json(res,200,{athleteId:id,...await store.load(id)});
      const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
      if(!body || !Number.isSafeInteger(body.revision) || body.revision<0 || !body.state || typeof body.state!=='object' || Array.isArray(body.state) || JSON.stringify(body).length>1200000) return json(res,400,{error:'Dati account non validi o troppo grandi.'});
      const saved=await store.save(id,body.revision,body.state);
      if(!saved) return json(res,409,{error:'Dati aggiornati da un altro dispositivo. Ricarica prima di modificare.'});
      return json(res,200,{athleteId:id,...saved});
    }
    if (path === '/strava/status') {
      return json(res, 200, { connected: Boolean(session.strava), athlete: session.strava?.athlete || null });
    }
    if (path === '/strava/disconnect') {
      session.destroy();
      return json(res, 200, { ok: true });
    }
    if (path === '/strava/activities') {
      if (!session.strava) return json(res, 401, { error: 'Account Strava non collegato.' });
      const requested=activityQuery(query(req,'after'),query(req,'before'));
      if(!requested)return json(res,400,{error:'Intervallo date non valido.'});
      let auth = session.strava;
      if (auth.expiresAt * 1000 <= Date.now() + 60000) {
        const response = await requestToken({ grant_type: 'refresh_token', refresh_token: auth.refreshToken });
        if (!response.ok) {
          if ([400, 401, 403].includes(response.status)) {
            session.destroy();
            return json(res, 401, { error: 'Sessione Strava scaduta: riconnetti l’account.' });
          }
          return json(res, 502, { error: 'Rinnovo Strava temporaneamente non disponibile.' });
        }
        auth = { ...auth, ...tokenData(await response.json()) };
        session.strava = auth;
        await session.save();
      }
      const response = await fetch('https://www.strava.com/api/v3/athlete/activities?'+requested.params.toString(), {
        headers: { Authorization: `Bearer ${auth.accessToken}` }, signal: AbortSignal.timeout(15000)
      });
      if ([401, 403].includes(response.status)) {
        session.destroy();
        return json(res, 401, { error: 'Autorizzazione Strava non più valida: riconnetti l’account.' });
      }
      if (!response.ok) return json(res, response.status, { error: 'Errore API Strava. Riprova più tardi.' });
      const activities = await response.json();
      if (!Array.isArray(activities)) return json(res, 502, { error: 'Risposta attività Strava non valida.' });
      const pageLimited=activities.length>=100;
      if(requested.rangeOnly)return json(res,200,{activities:displayActivities(activities),athlete:auth.athlete||null,pageLimited});
      const [gearData,totals] = await Promise.all([collectStravaGear(activities,auth.accessToken),collectStravaRunTotals(id,auth.accessToken)]);
      return json(res,200,{activities:displayActivities(activities),athlete:auth.athlete||null,pageLimited,...gearData,...totals});
    }
    if (path === '/coach/generate') {
      if (!id) return json(res,401,{error:'Accedi con Strava.'});
      return json(res,410,{error:'Generazione AI disabilitata. Usa il piano automatico basato su dati inseriti manualmente.'});
    }
  } catch (error) {
    if(path==='/account/state'||path==='/account/delete'){
      const diagnostic=databaseDiagnostic(error);
      console.warn('RunCoach database failure:',diagnostic.code);
      return json(res,502,{error:diagnostic.message+' ('+diagnostic.code+')',code:diagnostic.code});
    }
    console.error('RunCoach API failure:', path, error?.name || 'Error');
    return json(res, 502, { error: 'Servizio temporaneamente non disponibile. Riprova.' });
  }
}
