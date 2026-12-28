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

// Push permission is granted by each member. Do not fetch any protected data here.
self.addEventListener('push', event => {
 let data={};try{data=event.data?.json()||{};}catch{}
 const title=typeof data.title==='string'?data.title.slice(0,100):'Kurven & Genuss';
 const body=typeof data.body==='string'?data.body.slice(0,160):'Du hast eine neue persönliche Mitteilung.';
 const tag=typeof data.tag==='string'?data.tag.slice(0,80):'kug-notification';
 const notification=/^kug-([1-9][0-9]{0,17})$/.exec(tag)?.[1]||null;
 event.waitUntil((async()=>{
  await self.registration.showNotification(title,{body,tag,icon:'./icon-192.png',badge:'./icon-192.png',data:{type:'KUG_OPEN_NOTIFICATIONS',notification}});
  try {
    if('setAppBadge' in self.navigator && Number.isInteger(data.unread_count) && data.unread_count>=0){
      if(data.unread_count===0 && 'clearAppBadge' in self.navigator)await self.navigator.clearAppBadge();
      else await self.navigator.setAppBadge(data.unread_count);
    }
  } catch {}
  for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
    client.postMessage({type:'KUG_NOTIFICATION_CHANGED'});
  }
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const scope=new URL(self.registration.scope);
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const notification=event.notification.data?.notification;
  const id=typeof notification==='string'&&/^[1-9][0-9]{0,17}$/.test(notification)?notification:null;
  for(const client of clients){const u=new URL(client.url);if(u.origin===scope.origin&&u.pathname.startsWith(scope.pathname)){await client.focus();client.postMessage({type:'KUG_OPEN_NOTIFICATIONS',notification:id});return;}}
  const target=new URL('./?notifications=1',scope);
  if(id)target.searchParams.set('notification',id);
  await self.clients.openWindow(target.href);
 })());
});
