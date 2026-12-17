import { config, json } from '../server/vercel-config.js';

export default function health(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return json(res, 405, { error: 'Metodo non consentito.' });
  }
  const c = config();
  return json(res, 200, {
    ok: true,
    version: '2.0.2',
    stravaConfigured: c.configured,
    missing: c.missing,
    invalid: c.invalid,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    platform: 'vercel'
  });
}
