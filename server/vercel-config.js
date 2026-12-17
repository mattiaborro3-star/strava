export const REQUIRED_STRAVA_ENV = ['STRAVA_CLIENT_ID', 'STRAVA_CLIENT_SECRET', 'STRAVA_REDIRECT_URI', 'APP_ORIGIN', 'SESSION_SECRET'];

export function config() {
  const missing = REQUIRED_STRAVA_ENV.filter((key) => !process.env[key]?.trim());
  const invalid = [];
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length < 32) invalid.push('SESSION_SECRET (minimo 32 caratteri)');
  if (process.env.STRAVA_CLIENT_ID && !/^\d+$/.test(process.env.STRAVA_CLIENT_ID)) invalid.push('STRAVA_CLIENT_ID (deve essere numerico)');
  let appOrigin;
  try {
    if (process.env.APP_ORIGIN) {
      const url = new URL(process.env.APP_ORIGIN);
      if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error();
      appOrigin = url.origin;
    }
  } catch { invalid.push('APP_ORIGIN (origine HTTPS senza percorso)'); }
  if (appOrigin && process.env.STRAVA_REDIRECT_URI !== `${appOrigin}/api/strava/callback` && process.env.STRAVA_REDIRECT_URI) {
    invalid.push('STRAVA_REDIRECT_URI (deve coincidere con APP_ORIGIN + /api/strava/callback)');
  }
  return { configured: missing.length === 0 && invalid.length === 0, missing, invalid, appOrigin };
}

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}
