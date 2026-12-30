const tourPeriodButtons=[['tourUpcoming','upcoming'],['tourPast','past'],['tourDrafts','drafts']];
let tourDraftId=null,tourDraftRows=[],tourDraftListRevision=0,tourDraftOpenRevision=0,tourDraftListStatus='';

function resetTourDraftEditor(){
 tourDraftId=null;
 tourDraftOpenRevision++;
}
function clearTourDrafts(){
 resetTourDraftEditor();
 tourDraftListRevision++;
 tourDraftRows=[];
 tourDraftListStatus='';
 if(el('tourPreviewDialog').open)el('tourPreviewDialog').close();
}
function syncTourDraftTab(root){
 el('tourDrafts').hidden=!isAdmin;
 el('tourPeriodTabs').classList.toggle('has-drafts',isAdmin);
 el('tourDraftCount').textContent=tourDraftRows.length;
 for(const [id,key] of tourPeriodButtons){
  const active=key===tourListPeriod;
  el(id).setAttribute('aria-selected',String(active));el(id).tabIndex=active?0:-1;
  if(active)root.setAttribute('aria-labelledby',id);
 }
}
function renderTourDraftCards(root){
 for(const draft of tourDraftRows){
  const item=textNode('button','','secondary tour-overview-draft');
  item.type='button';
  item.append(textNode('strong',draft.title||'Unbenannter Entwurf'),
   textNode('span','Bearbeitet '+new Date(draft.updated_at).toLocaleString('de-AT'),'meta'));
  item.onclick=()=>openTourDraft(draft.id);
  root.append(item);
 }
 el('tourListStatus').textContent=tourDraftListStatus||(tourDraftRows.length?'':'Keine Entwürfe vorhanden.');
}
async function loadTourDrafts(){
 if(!db||!member||!isAdmin)return;
 const owner=member.id,tick=++tourDraftListRevision;
 try{
  const result=checked(await db.rpc('kug_list_tour_drafts'));
  if(member?.id!==owner||!isAdmin||tick!==tourDraftListRevision)return;
  tourDraftRows=result||[];tourDraftListStatus='';
 }catch{
  if(member?.id!==owner||!isAdmin||tick!==tourDraftListRevision)return;
  tourDraftListStatus='Entwürfe konnten nicht geladen werden.';
 }
 el('tourDraftCount').textContent=tourDraftRows.length;
 if(tourListPeriod==='drafts'&&el('tours').classList.contains('active'))renderTourCards();
}
async function uploadTourFormImage(){
 if(!formImageBlob)return formImageRef;
 if(!formImageUploadedRef){
  const path=crypto.randomUUID()+'.jpg';
  checked(await db.storage.from(tourImageBucket).upload(path,formImageBlob,{contentType:'image/jpeg',cacheControl:'3600',upsert:false}));
  formImageUploadedRef=imageRefPrefix+path;
 }
 return formImageUploadedRef;
}
function tourDraftPayload(imageUrl=formImageRef){
 return {
  title:el('tourName').value.trim(),description:el('tourDescription').value.trim()||null,
  starts_on:el('tourStart').value||null,ends_on:el('tourEnd').value||null,
  departure_time:el('tourDepartureTime').value||null,meeting_point:el('tourMeetingPoint').value.trim()||null,
  capacity:el('tourCapacity').value?Number(el('tourCapacity').value):null,open:el('tourOpen').checked,
  hotel_information:el('tourHotel').value.trim()||null,image_url:imageUrl,
  gpx:tourGpxState.file?.base64||null,gpx_name:tourGpxState.file?.name||null
 };
}
function syncTourDraftActions(t){
 el('saveTourDraftBtn').hidden=!!t;
 el('duplicateTourBtn').hidden=!t;
 el('tourSaveBtn').textContent=t?'Änderungen speichern':'Tour veröffentlichen';
 if(tourDraftId)el('tourFormHeading').textContent='Entwurf bearbeiten';
}
async function openTourDraft(id){
 if(!db||!isAdmin||tourSaving)return;
 const owner=member?.id,tick=++tourDraftOpenRevision;
 try{
  const data=checked(await db.rpc('kug_get_tour_draft',{p_id:id}));
  if(tick!==tourDraftOpenRevision||member?.id!==owner||!isAdmin)return;
  if(!data)throw Error('Dieser Entwurf ist nicht mehr verfügbar.');
  newAdminTour();
  tourDraftId=id;el('tourFormHeading').textContent='Entwurf bearbeiten';
  const fields={tourName:'title',tourDescription:'description',tourStart:'starts_on',tourEnd:'ends_on',
   tourDepartureTime:'departure_time',tourMeetingPoint:'meeting_point',tourCapacity:'capacity',tourHotel:'hotel_information'};
  for(const [field,key] of Object.entries(fields))el(field).value=data[key]??'';
  el('tourDepartureTime').value=(data.departure_time||'').slice(0,5);
  el('tourStart').dataset.previousStart=el('tourStart').value;
  el('tourOpen').checked=data.open===true;
  setMapLink('tourMeetingPreview',data.meeting_point,false);
  resetTourImage(data.image_url);
  updateDateLimits();updateCapacitySummary();
  if(data.gpx){
   try{
    displayTourGpx('adminGpx',decodeTourGpx(data.gpx),data.gpx_name||'Route.gpx');
    tourGpxState.file={base64:data.gpx,name:data.gpx_name||'Route.gpx'};
    el('adminGpxFile').required=false;el('removeAdminGpx').hidden=false;
   }catch(error){message('adminGpxSummary',error,'Bitte ersetze die ungültige GPX-Datei.');}
  }
 }catch(error){
  if(el('tours').classList.contains('active'))message('tourListStatus',error,'Entwurf konnte nicht geöffnet werden.');
  else message('tourAdminMsg',error,'Entwurf konnte nicht geöffnet werden.');
 }
}
async function saveTourDraftFromEditor(){
 if(!db||!isAdmin||currentAdminTour()||tourSaving||imageProcessing)return;
 if(el('adminGpxFile').files.length&&!tourGpxState.file){
  el('tourAdminMsg').textContent='Bitte korrigiere oder entferne zuerst die ausgewählte GPX-Datei.';return;
 }
 const owner=member?.id;
 tourSaving=true;setImageFormBusy();
 try{
  const image=await uploadTourFormImage();
  if(member?.id!==owner||!isAdmin)return;
  tourDraftId=checked(await db.rpc('kug_save_tour_draft',{p_id:tourDraftId,p_payload:tourDraftPayload(image)}));
  syncTourDraftActions(null);
  el('tourAdminMsg').textContent='Entwurf gespeichert. Er ist nur für das Orga-Team und HEAD OF K&G sichtbar.';
  loadTourDrafts();
 }catch(error){message('tourAdminMsg',error,'Entwurf konnte nicht gespeichert werden.');}
 finally{tourSaving=false;setImageFormBusy();}
}
async function duplicateTourFromEditor(){
 const source=currentAdminTour();
 if(!db||!isAdmin||!source||tourSaving)return;
 try{
  const id=checked(await db.rpc('kug_duplicate_tour',{p_id:source.id}));
  await openTourDraft(id);
  if(tourDraftId===id)el('tourAdminMsg').textContent='Entwurf erstellt. Lege Datum und Abfahrtszeit neu fest.';
 }catch(error){message('tourAdminMsg',error,'Tour konnte nicht dupliziert werden.');}
}
async function openTourPreview(){
 if(!isAdmin||tourSaving||imageProcessing)return;
 const data=tourDraftPayload(),source=currentAdminTour(),dialog=el('tourPreviewDialog');
 if(dialog.open)return;
 el('previewTourTag').textContent=source?.cancelled_at?'ABGESAGT':'Gemeinsame Ausfahrt';
 el('previewTourTag').className=source?.cancelled_at?'tag cancelled':'tag';
 el('previewTourTitle').textContent=data.title||'Unbenannter Entwurf';
 el('previewTourDates').textContent=tourFacts(data);
 el('previewTourDescription').textContent=data.description||'Eine gemeinsame Ausfahrt von Kurven & Genuss.';
 const img=el('previewTourImage');
 const formImage=el('tourImagePreview');
 if(!formImage.hidden&&formImage.src){img.src=formImage.src;img.hidden=false;}
 else useDefaultDetailImage(img);
 el('previewRegistration').textContent=source?.cancelled_at?'Tour abgesagt':data.open?'Zur Tour anmelden':'Anmeldung geschlossen';
 el('previewGpxCard').hidden=true;el('previewNavigation').hidden=true;
 dialog.showModal();
 try{
  const gpx=data.gpx||(source&&db?checked(await db.rpc('kug_tour_gpx',{p_tour:source.id})):null);
  if(!gpx||!dialog.open||source?.cancelled_at)return;
  el('previewGpxCard').hidden=false;
  displayTourGpx('previewGpx',decodeTourGpx(gpx),'GPX-Strecke');
  el('previewNavigation').hidden=false;
 }catch(error){el('previewGpxSummary').textContent='GPX-Strecke derzeit nicht verfügbar.';}
}
function bindTourDrafts(){
 el('saveTourDraftBtn').onclick=saveTourDraftFromEditor;
 el('duplicateTourBtn').onclick=duplicateTourFromEditor;
 el('tourPreviewBtn').onclick=openTourPreview;
 const dialog=el('tourPreviewDialog');
 el('closeTourPreview').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>clearTourMap('previewGpxMap'));
}
