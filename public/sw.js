/*
 * Network-first, no application/account cache. The only intercepted requests
 * are same-origin top-level navigations to the app home. OAuth, API requests,
 * assets and all other destinations are handled by the browser as before.
 */
const offlinePage = `<!doctype html><html lang="it"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#0B0D11"><title>RunCoach AI – Offline</title><style>html{background:#0b0d11;color:#f1f5f9;font-family:system-ui,sans-serif;color-scheme:dark}body{margin:0;padding:max(24px,env(safe-area-inset-top)) 24px max(24px,env(safe-area-inset-bottom));display:grid;min-height:80vh;place-items:center}main{max-width:400px;border:1px solid #293140;border-radius:20px;padding:24px;background:#141820}h1{font-size:24px}strong{color:#fc4c02}p{line-height:1.55;color:#b8c2d0}a{display:block;text-align:center;padding:14px;border-radius:12px;background:#fc4c02;color:white;font-weight:700;text-decoration:none}</style></head><body><main><h1>RunCoach <strong>AI</strong></h1><p>Non sei connesso a internet. I tuoi dati personali non vengono conservati nella cache dell'app.</p><a href="/">Riprova</a></main></body></html>`;

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      url.origin !== self.location.origin || url.pathname !== '/' ||
      url.search || url.hash) return;
  event.respondWith(fetch(request, {cache:'no-store'}).catch(() => new Response(offlinePage, {
    status: 503,
    headers: {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}
  })));
});
