'use strict';

const broadcastRoles={head:'HEAD OF K&G',orga:'Orga-Team',vip:'VIP',merch:'Merch-Shop','tour-security':'Tour-Security',paid:'Bezahlmitglied'};
let broadcastRevision=0,broadcastPeopleRevision=0,broadcastCatalog=null,broadcastPreview=null,broadcastRequest=null,broadcastBusy=false,broadcastHistoryPage=0;
let focusedNotificationEvent=null, pendingNotificationLink=null, notificationLinkBusy=false;

function broadcastAllowed(){return !!(db&&member&&approved&&isAdmin&&!recoveryMode&&!recoveryPending);}
function syncBroadcastAccess(){
 el('broadcastOpenCard').hidden=!broadcastAllowed();
 if(!broadcastAllowed()&&el('broadcastDialog').open)clearBroadcast();
}
function clearBroadcast(){
 broadcastRevision++;broadcastPeopleRevision++;broadcastCatalog=null;broadcastPreview=null;broadcastRequest=null;broadcastBusy=false;
 const history=el('broadcastHistory');history.dataset.request=String(Number(history.dataset.request||0)+1);
 el('broadcastForm').reset();el('broadcastDialog').close();el('broadcastPeople').replaceChildren();el('broadcastHistory').replaceChildren();
 el('broadcastHistoryPanel').open=false;
 el('broadcastTarget').replaceChildren();el('broadcastPreviewCard').hidden=true;el('broadcastSend').disabled=true;el('broadcastClose').disabled=false;
}
function invalidateBroadcast(){
 broadcastPreview=null;broadcastRequest=null;el('broadcastPreviewCard').hidden=true;el('broadcastSend').disabled=true;
 el('broadcastStatus').textContent='';
}
function broadcastOptions(select,rows,empty){
 select.replaceChildren(new Option(empty,''));
 for(const row of rows)select.add(new Option(row.name+(row.date?' · '+dateLabel(row.date):''),row.id));
}
function broadcastChoices(parent,rows){
 parent.replaceChildren();
 for(const row of rows){
  const label=textNode('label','','checkrow'),input=document.createElement('input');
  input.type='checkbox';input.value=row.id;
  label.append(input,document.createTextNode(row.name+(row.status==='waitlist'?' · Warteliste':'')));
  parent.append(label);
 }
 if(!rows.length)parent.append(textNode('p','Keine freigeschalteten Personen für diese Auswahl.','form-note'));
}
function broadcastIsTarget(scope){return scope==='tour'||scope==='event';}
function refreshBroadcastFields(){
 const scope=el('broadcastScope').value,targeted=broadcastIsTarget(scope);
 el('broadcastTargetBox').hidden=!targeted;el('broadcastTarget').required=targeted;
 el('broadcastModeBox').hidden=!targeted;
 el('broadcastRolesBox').hidden=scope!=='roles';
 el('broadcastPeopleBox').hidden=scope!=='people'&&!(targeted&&el('broadcastMode').value==='people');
}
async function loadBroadcastPeople(){
 const scope=el('broadcastScope').value,target=el('broadcastTarget').value;
 const tick=++broadcastPeopleRevision;
 refreshBroadcastFields();el('broadcastPeople').replaceChildren();
 if(scope==='people'){broadcastChoices(el('broadcastPeople'),broadcastCatalog?.members||[]);return;}
 if(!broadcastIsTarget(scope)||el('broadcastMode').value!=='people'||!target)return;
 const user=member?.id;
 el('broadcastPeople').textContent='Teilnahmeliste wird geladen …';
 try{
  const list=checked(await db.rpc('kug_broadcast_options',{p_scope:scope,p_target:target}));
  if(tick!==broadcastPeopleRevision||member?.id!==user||!broadcastAllowed())return;
  broadcastChoices(el('broadcastPeople'),list.members);
 }catch(e){if(tick===broadcastPeopleRevision)el('broadcastPeople').textContent=e.message||'Teilnahmeliste konnte nicht geladen werden.';}
}
function setBroadcastScope(target=''){
 const scope=el('broadcastScope').value;
 invalidateBroadcast();
 if(broadcastIsTarget(scope)){
  broadcastOptions(el('broadcastTarget'),broadcastCatalog?.[scope==='tour'?'tours':'events']||[],
    scope==='tour'?'Tour auswählen':'Event auswählen');
  const modes=[['registered','Alle angemeldeten Teilnehmenden']];
  if(scope==='tour')modes.push(['waitlist','Nur Warteliste'],['both','Teilnehmende inklusive Warteliste']);
  modes.push(['people','Einzelne Personen']);
  el('broadcastMode').replaceChildren(...modes.map(([value,name])=>new Option(name,value)));
  if(target)el('broadcastTarget').value=target;
 }
 refreshBroadcastFields();loadBroadcastPeople();
}
async function openBroadcast(scope='all',target=''){
 if(!broadcastAllowed()||el('broadcastDialog').open)return;
 clearBroadcast();el('broadcastMessageTitle').textContent='Mitteilung erstellen';
 el('broadcastScope').value=scope;el('broadcastHistoryStatus').textContent='';
 el('broadcastDialog').showModal();setBroadcastScope();
 const user=member.id,tick=++broadcastRevision;
 el('broadcastCompose').disabled=true;el('broadcastStatus').textContent='Empfänger:innen werden geladen …';
 try{
  const data=checked(await db.rpc('kug_broadcast_options',{}));
  if(tick!==broadcastRevision||member?.id!==user||!broadcastAllowed())return;
  broadcastCatalog=data;broadcastChoices(el('broadcastRoles'),Object.entries(broadcastRoles).map(([id,name])=>({id,name})));
  setBroadcastScope(target);el('broadcastCompose').disabled=false;
 }catch(e){if(tick===broadcastRevision)el('broadcastStatus').textContent=e.message||'Empfänger:innen konnten nicht geladen werden.';}
}
function getBroadcastArgs(){
 const scope=el('broadcastScope').value,targeted=broadcastIsTarget(scope);
 const mode=targeted?el('broadcastMode').value:null;
 const selected=id=>[...el(id).querySelectorAll('input:checked')].map(input=>input.value);
 return {p_scope:scope,p_target:targeted?el('broadcastTarget').value:null,p_mode:mode,
  p_roles:scope==='roles'?selected('broadcastRoles'):[],p_users:scope==='people'||mode==='people'?selected('broadcastPeople'):[],
  p_title:el('broadcastSubject').value,p_body:el('broadcastBody').value};
}
async function previewBroadcast(event){
 event.preventDefault();
 if(!broadcastAllowed()||broadcastBusy||!broadcastCatalog)return;
 invalidateBroadcast();
 const user=member.id,tick=++broadcastRevision,args=getBroadcastArgs();
 el('broadcastStatus').textContent='Empfänger:innen werden geprüft …';
 try{
  const result=checked(await db.rpc('kug_broadcast_preview',args));
  if(tick!==broadcastRevision||member?.id!==user||!broadcastAllowed())return;
  broadcastPreview={result,args};broadcastRequest=crypto.randomUUID();
  el('broadcastPreviewTitle').textContent=result.title;el('broadcastPreviewBody').textContent=result.body;
  el('broadcastPreviewCount').textContent=result.audience+' · '+result.count+' Empfänger:innen';
  el('broadcastPreviewCard').hidden=false;el('broadcastSend').disabled=result.count===0;
  el('broadcastStatus').textContent=result.count?'Vorschau bereit.':'Für diese Auswahl gibt es keine freigeschalteten Empfänger:innen.';
 }catch(e){if(tick===broadcastRevision)el('broadcastStatus').textContent=e.message||'Vorschau konnte nicht erstellt werden.';}
}
async function sendBroadcast(){
 if(!broadcastAllowed()||broadcastBusy||!broadcastPreview?.result.count)return;
 const {result,args}=broadcastPreview;
 if(!confirm('Diese Nachricht jetzt an '+result.count+' Empfänger:innen senden?'))return;
 const user=member.id,tick=++broadcastRevision;
 broadcastBusy=true;el('broadcastCompose').disabled=true;
 el('broadcastClose').disabled=true;el('broadcastSend').disabled=true;
 el('broadcastStatus').textContent='Nachricht wird eingereiht …';
 try{
  const sent=checked(await db.rpc('kug_broadcast_send',{p_request:broadcastRequest,p_preview:result.fingerprint,...args}));
  if(tick!==broadcastRevision||member?.id!==user||!broadcastAllowed())return;
  invalidateBroadcast();
  el('broadcastSubject').value='';el('broadcastBody').value='';
  el('broadcastStatus').textContent=sent.duplicate?'Diese Mitteilung wurde bereits eingereiht.':
    'Für '+sent.count+' Empfänger:innen im Nachrichteneingang gespeichert. Push wird über die Zustellwarteschlange verarbeitet.';
  loadBroadcastHistory();
 }catch(e){
  if(tick===broadcastRevision){
   if(e?.code==='22023')invalidateBroadcast();
   el('broadcastStatus').textContent=e.message||'Versand konnte nicht bestätigt werden. Bitte prüfe den Verlauf oder wiederhole den Versand.';
  }
 }finally{
  if(tick===broadcastRevision){
   broadcastBusy=false;el('broadcastCompose').disabled=false;
   el('broadcastClose').disabled=false;el('broadcastSend').disabled=!broadcastPreview?.result.count;
  }
 }
}
async function loadBroadcastHistory(page=0){
 if(!broadcastAllowed()||page<0)return;
 const user=member.id,dialog=el('broadcastDialog'),listing=el('broadcastHistory');
 const tick=Number(listing.dataset.request||0)+1;listing.dataset.request=String(tick);
 el('broadcastHistoryStatus').textContent='Versandverlauf wird geladen …';
 el('broadcastHistoryPrevious').disabled=true;el('broadcastHistoryNext').disabled=true;
 try{
  const rows=checked(await db.rpc('kug_broadcast_history',{p_offset:page*25}));
  if(!dialog.open||member?.id!==user||!broadcastAllowed()||Number(listing.dataset.request)!==tick)return;
  listing.replaceChildren();
  for(const row of rows){
   const card=textNode('article','','list-card');
   const date=new Date(row.created_at).toLocaleString('de-AT',{timeZone:'Europe/Vienna',dateStyle:'medium',timeStyle:'short'});
   const status=row.push_job_count?
    'Push-Aufträge: '+row.sent+' zugestellt · '+row.pending+' ausstehend · '+row.failed+' fehlgeschlagen · '+row.skipped+' übersprungen'+(row.unavailable?' · '+row.unavailable+' nicht mehr nachverfolgbar':''):
    'Kein Push-Auftrag (kein registriertes Gerät)';
   card.append(textNode('h3',row.title),textNode('p',row.body,'news-copy'),
    textNode('p','Gesendet von '+(row.sender_name||'Mitglied ohne Anzeigenamen'),'meta'),
    textNode('p',date+' · '+row.audience+' · '+row.recipient_count+' Empfänger:innen','meta'),
    textNode('p','Im Nachrichteneingang gespeichert. '+status,'meta'));
   for(const error of row.errors||[])card.append(textNode('p',error,'form-note'));
   listing.append(card);
  }
  broadcastHistoryPage=page;
  el('broadcastHistoryStatus').textContent=rows.length?'':page?'Keine älteren Mitteilungen.':'Noch keine Mitteilungen versendet.';
  el('broadcastHistoryPrevious').disabled=page===0;el('broadcastHistoryNext').disabled=rows.length<25;
 }catch(e){if(dialog.open&&member?.id===user&&Number(listing.dataset.request)===tick)el('broadcastHistoryStatus').textContent=e.message||'Versandverlauf konnte nicht geladen werden.';}
}
function setupBroadcast(){
 el('broadcastOpen').onclick=()=>openBroadcast();
 el('broadcastClose').onclick=clearBroadcast;
 el('broadcastDialog').addEventListener('cancel',e=>{e.preventDefault();if(!broadcastBusy)clearBroadcast();});
 el('broadcastForm').addEventListener('submit',previewBroadcast);
 el('broadcastForm').addEventListener('input',()=>{if(!broadcastBusy){broadcastRevision++;invalidateBroadcast();}});
 el('broadcastScope').onchange=()=>setBroadcastScope();
 el('broadcastTarget').onchange=loadBroadcastPeople;el('broadcastMode').onchange=loadBroadcastPeople;
 el('broadcastSend').onclick=sendBroadcast;
 el('broadcastHistoryPanel').addEventListener('toggle',event=>{
  if(event.target.open&&el('broadcastDialog').open)loadBroadcastHistory();
 });
 el('broadcastHistoryReload').onclick=()=>loadBroadcastHistory();
 el('broadcastHistoryPrevious').onclick=()=>loadBroadcastHistory(broadcastHistoryPage-1);
 el('broadcastHistoryNext').onclick=()=>loadBroadcastHistory(broadcastHistoryPage+1);
}

function eventsWithNotificationFocus(){
 return focusedNotificationEvent?[focusedNotificationEvent,...eventRows.filter(row=>row.id!==focusedNotificationEvent.id)]:eventRows;
}
async function openNotificationEvent(id){
 if(!db||!member||!approved)return;
 const user=member.id;
 try{
  const row=checked(await db.from('kug_events').select(EVENT_FIELDS).eq('id',id).maybeSingle());
  if(member?.id!==user||!approved)return;
  if(!row){showNotifications();el('notificationStatus').textContent='Dieses Event ist nicht mehr verfügbar.';return;}
  focusedNotificationEvent=row;showPage('events');
  if(!el('events').classList.contains('active'))focusedNotificationEvent=null;
 }catch{if(member?.id===user){showNotifications();el('notificationStatus').textContent='Das Event konnte nicht geladen werden.';}}
}
function queueNotificationLink(id){
 pendingNotificationLink=typeof id==='string'&&/^[1-9][0-9]{0,17}$/.test(id)?id:null;
 if(!pendingNotificationLink){showNotifications();return;}
 if(member&&approved)openPendingNotification();else showNotifications();
}
async function openPendingNotification(){
 if(!pendingNotificationLink||notificationLinkBusy||!db||!member||!approved||recoveryMode||recoveryPending)return;
 const user=member.id,id=pendingNotificationLink;
 notificationLinkBusy=true;pendingNotificationLink=null;
 try{
  const row=checked(await db.from('kug_notifications').select('id,user_id,tour_id,event_id,kind,read_at')
    .eq('id',id).eq('user_id',user).maybeSingle());
  if(member?.id!==user||!approved)return;
  if(['head_broadcast','tour_details_changed','tour_day_before'].includes(row?.kind)&&(row.tour_id||row.event_id)){
   if(!row.read_at)await markNotificationRead(row.id);
   if(member?.id!==user||!approved)return;
   if(row.event_id){await openNotificationEvent(row.event_id);return;}
   if(tours.some(t=>t.id===row.tour_id)){openTour(row.tour_id);return;}
  }
  showNotifications();
 }catch{if(member?.id===user)showNotifications();}
 finally{notificationLinkBusy=false;if(member?.id===user&&pendingNotificationLink)openPendingNotification();}
}
