/* Kurven & Genuss: installation shell only. Member and tour data are never cached by this worker. */
'use strict';
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || (url.pathname !== scope.pathname && url.pathname !== scope.pathname+'index.html')) return;
  // Network-first, no application caches. New GitHub versions become visible on reload.
  event.respondWith(fetch(request, {cache:'no-store'}).catch(() => new Response(`<!DOCTYPE html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kurven &amp; Genuss</title><style>body{background:#07192a;color:#fff;font:17px system-ui;margin:0;padding:40px 22px;max-width:520px;margin-inline:auto}a{display:block;color:white;text-decoration:none;background:#0876b5;padding:14px;border:1px solid #409fde;border-radius:12px;text-align:center;margin-top:24px}p{line-height:1.55;color:#c5dbea}</style><h1>Kurven &amp; Genuss</h1><p>Für deine Touren und den Mitgliederbereich benötigen wir eine Internetverbindung. Bitte prüfe deine Verbindung und versuche es erneut.</p><a href="${scope.pathname}">Erneut versuchen</a></html>`,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
