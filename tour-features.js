let rideDetailVersion=0,rideProfileVersion=0,rideProfileOwner=null,ridePreferences=null;

function resetRideFeatures(){
  ++rideDetailVersion;
  ++rideProfileVersion;
  rideProfileOwner=null;
  ridePreferences=null;
  el('birthdayAllowed').checked=false;
  if(el('tourNavigationDialog').open)el('tourNavigationDialog').close();
  for(const id of ['rideCheckinRows','rideReviewRows','routeActions'])el(id).replaceChildren();
  ++routeDialogVersion;
  routeDialogData=null;
  for(const id of ['birthdayMonth','birthdayDay','birthdayYear','preferredNavigator'])el(id).value='';
  el('ridePrefsStatus').textContent='';
  el('ridePrefsFields').disabled=true;
  for(const option of el('statsYear').querySelectorAll('[data-ride-history-year]'))option.remove();
  el('statsYear').value=today().slice(0,4);
  el('routeEditor').hidden=true;
}

function setupRideFeatures(){
  for(const [key,provider] of Object.entries(TourNavigation)) {
    el('navigationProvider').append(new Option(provider.name,key));
    el('preferredNavigator').append(new Option(provider.name,key));
    if(key==='google')continue;
    const field=document.createElement('input');field.type='url';field.id='route-link-'+key;field.maxLength=2048;
    const label=textNode('label',provider.name+'-Freigabelink (optional)','field');
    label.htmlFor=field.id;el('routeProviderLinks').append(label,field);
  }
  el('navigationProvider').addEventListener('change',renderNavigationActions);
  el('birthdayForm').addEventListener('submit',saveRideBirthday);
  el('navigationPrefsForm').addEventListener('submit',saveRideNavigator);
  el('rideReviewForm').addEventListener('submit',saveRideReview);
  el('routeEditorForm').addEventListener('submit',saveTourRoute);
}

async function syncRideProfile(force=false){
  if(!db||!member||recoveryMode||recoveryPending)return;
  const owner=member.id;
  if(!force&&rideProfileOwner===owner)return;
  rideProfileOwner=owner;
  const version=++rideProfileVersion;
  el('ridePrefsFields').disabled=true;
  try{
    const [result,history]=await Promise.all([
      db.rpc('kug_my_ride_preferences'),
      approved?db.rpc('kug_my_ride_years'):Promise.resolve({data:[]})
    ]);
    const prefs=checked(result)||{};
    if(version!==rideProfileVersion||member?.id!==owner)return;
    ridePreferences=prefs;
    el('birthdayMonth').value=prefs.month??'';
    el('birthdayDay').value=prefs.day??'';
    el('birthdayYear').value=prefs.year??'';
    el('preferredNavigator').value=prefs.navigator||'';
    el('birthdayAllowed').checked=!!prefs.birthday_push;
    el('ridePrefsFields').disabled=false;
    const years=el('statsYear');
    for(const year of history.data||[]){
      if([...years.options].some(option=>option.value===String(year)))continue;
      const option=new Option(String(year),String(year));
      option.dataset.rideHistoryYear='';
      const next=[...years.options].find(item=>Number(item.value)<year);
      years.insertBefore(option,next||null);
    }
  }catch(error){
    if(version===rideProfileVersion){
      rideProfileOwner=null;message('ridePrefsStatus',error,'Einstellungen konnten nicht geladen werden.');
    }
  }
}

async function saveRidePreferences(rpc,args){
  if(!db||!member||el('ridePrefsFields').disabled)return;
  const owner=member.id;
  el('ridePrefsFields').disabled=true;
  try{
    checked(await db.rpc(rpc,args));
    if(member?.id!==owner)return;
    await syncRideProfile(true);
    if(member?.id===owner&&!el('ridePrefsFields').disabled)el('ridePrefsStatus').textContent='Einstellung gespeichert.';
  }catch(error){
    if(member?.id===owner){
      el('ridePrefsFields').disabled=false;message('ridePrefsStatus',error,'Einstellung konnte nicht gespeichert werden.');
    }
  }
}
function saveRideBirthday(event){
  event.preventDefault();
  return saveRidePreferences('kug_save_birthday',{p_enabled:el('birthdayAllowed').checked,
    p_month:el('birthdayMonth').valueAsNumber||null,p_day:el('birthdayDay').valueAsNumber||null,
    p_year:el('birthdayYear').valueAsNumber||null
  });
}
function saveRideNavigator(event){
  event.preventDefault();
  return saveRidePreferences('kug_save_navigator',{p_provider:el('preferredNavigator').value||null});
}

function syncTourFeatures(tour){
  const previous=rideFeatureTour;
  if(previous?.id!==tour?.id||!member||tour?.cancelled_at){
    el('rideReviewForm').reset();
    el('routeEditor').hidden=true;
    if(el('tourNavigationDialog').open)el('tourNavigationDialog').close();
  }
  rideFeatureTour=tour||null;
  const version=++rideDetailVersion;
  const access=!!(tour&&member&&db&&!tour.cancelled_at);
  // Leave navigation discoverable to approved members even when only a GPX was uploaded.
  el('tourNavigation').hidden=!access||!approved;
  el('rideCheckin').hidden=!access||!isAdmin||tour.starts_on>today();
  el('rideReviews').hidden=!access||tour.ends_on>=today();
  if(!el('rideCheckin').hidden)loadRideCheckin(tour,version);
  else el('rideCheckinRows').replaceChildren();
  if(!el('rideReviews').hidden)loadRideReviews(version,0);
  else el('rideReviewRows').replaceChildren();
}

let rideFeatureTour=null;
async function loadRideCheckin(tour,version){
  const root=el('rideCheckinRows');
  root.replaceChildren();
  el('rideCheckinStatus').textContent='Teilnahmeliste wird geladen …';
  try{
    const roster=checked(await db.rpc('kug_checkin_roster',{p_tour:tour.id}))||[];
    if(version!==rideDetailVersion)return;
    el('rideCheckinStatus').textContent=roster.length?'':'Für diese Tour gibt es keine bestätigten Plätze.';
    for(const entry of roster){
      const label=textNode('label','','ride-check-row');
      const toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=!!entry.attended;
      toggle.addEventListener('change',async()=>{
        toggle.disabled=true;
        try{
          checked(await db.rpc('admin_confirm_attendance',{p_tour:tour.id,p_user:entry.member_id,p_attended:toggle.checked}));
          if(version===rideDetailVersion)await refreshMember();
        }catch(error){
          if(version===rideDetailVersion){
            toggle.checked=!toggle.checked;toggle.disabled=false;message('rideCheckinStatus',error,'Check-in konnte nicht gespeichert werden.');
          }
        }
      });
      label.append(toggle,textNode('span',entry.nickname));root.append(label);
    }
  }catch(error){
    if(version===rideDetailVersion)message('rideCheckinStatus',error,'Teilnahmeliste konnte nicht geladen werden.');
  }
}

let reviewOffset=0;
async function loadRideReviews(version=rideDetailVersion,offset=0){
  const tour=rideFeatureTour;
  if(!tour||!member||el('rideReviews').hidden)return;
  const root=el('rideReviewRows');
  if(!offset){root.replaceChildren();el('rideReviewForm').hidden=true;reviewOffset=0;}
  el('rideReviewsMore').hidden=true;
  try{
    const review=checked(await db.rpc('kug_tour_reviews',{p_tour:tour.id,p_offset:offset}))||{};
    if(version!==rideDetailVersion)return;
    if(!review.completed){el('rideReviews').hidden=true;return;}
    const rows=review.rows||[];
    el('rideReviewForm').hidden=!review.eligible||review.written;
    el('rideReviewStatus').textContent=review.written?'Du hast diese Tour bereits bewertet.':'';
    for(const row of rows.slice(0,20)){
      const card=textNode('div','','member-entry');
      const stars=textNode('span','★'.repeat(row.stars)+'☆'.repeat(5-row.stars),'ride-stars');
      stars.setAttribute('aria-label',row.stars+' von 5 Sternen');
      card.append(textNode('strong',row.nickname),stars);
      if(row.review_text)card.append(textNode('span',row.review_text,'ride-review-text'));
      root.append(card);
    }
    if(!rows.length&&!offset)blank('rideReviewRows','Für diese Tour gibt es noch keine Bewertungen.');
    reviewOffset=offset+Math.min(rows.length,20);
    el('rideReviewsMore').hidden=rows.length<=20;
  }catch(error){
    if(version===rideDetailVersion){
      el('rideReviewsMore').hidden=!offset;
      message('rideReviewStatus',error,'Bewertungen konnten nicht geladen werden.');
    }
  }
}
async function saveRideReview(event){
  event.preventDefault();
  if(!rideFeatureTour||!member||el('rideReviewForm').hidden||el('rideReviewSave').disabled)return;
  const version=rideDetailVersion;
  el('rideReviewSave').disabled=true;
  try{
    checked(await db.rpc('kug_add_tour_review',{p_tour:rideFeatureTour.id,p_stars:Number(el('rideStars').value),p_comment:el('rideComment').value}));
    if(version===rideDetailVersion){el('rideReviewForm').reset();await loadRideReviews(version,0);}
  }catch(error){
    if(version===rideDetailVersion){
      if(error?.code==='23505')await loadRideReviews(version,0);
      else message('rideReviewStatus',error,'Bewertung konnte nicht gespeichert werden.');
    }
  }finally{el('rideReviewSave').disabled=false;}
}

let routeDialogVersion=0,routeDialogData=null;
async function openTourNavigation(){
  if(!rideFeatureTour||!approved||!member||rideFeatureTour.cancelled_at)return;
  const tour=rideFeatureTour,owner=member.id,request=++routeDialogVersion;
  routeDialogData=null;
  el('routeActions').replaceChildren();
  el('routeDistance').textContent='';
  el('routeStatus').textContent='Routendaten werden geladen …';
  el('routeEditor').hidden=true;
  el('routeEditorToggle').hidden=true;
  const modal=el('tourNavigationDialog');
  if(!modal.open)modal.showModal();
  try{
    const [route,prefs]=await Promise.all([
      db.rpc('kug_tour_route',{p_tour:tour.id}),
      ridePreferences?Promise.resolve({data:ridePreferences}):db.rpc('kug_my_ride_preferences')
    ]);
    if(request!==routeDialogVersion||member?.id!==owner||rideFeatureTour?.id!==tour.id||!modal.open)return;
    routeDialogData={tour,route:checked(route)||{},file:null};
    el('navigationProvider').value=checked(prefs)?.navigator||'';
    el('routeEditorToggle').hidden=!isAdmin;
    renderNavigationActions();
    if(routeDialogData.route.has_gpx)await loadNavigationGpx(routeDialogData,request);
  }catch(error){
    if(request===routeDialogVersion&&modal.open)message('routeStatus',error,'Route konnte nicht geladen werden.');
  }
}
function renderNavigationActions(){
  const menu=el('routeActions');menu.replaceChildren();
  if(!routeDialogData)return;
  const {tour,route}=routeDialogData;
  const km=route.manual_km??route.gpx_km;
  el('routeDistance').textContent=km==null?'':new Intl.NumberFormat('de-AT',{maximumFractionDigits:2}).format(km)
    +' km · '+(route.manual_km==null?'aus GPX-Punkten berechnet':'manuell eingetragen');
  const provider=TourNavigation[el('navigationProvider').value];
  if(!provider){el('routeStatus').textContent='Bitte wähle deine Navigations-App.';return;}
  const action=provider.action(tour,route);
  el('routeStatus').textContent=provider.help+(!action&&!route.has_gpx?' Für diese Tour wurde noch keine passende Route hinterlegt.':'');
  if(action){
    const a=textNode('a',action.label,'primary');
    a.href=action.href;a.target='_blank';a.rel='noopener noreferrer';menu.append(a);
  }
  if(route.has_gpx){
    if(!routeDialogData.file){
      menu.append(textNode('p',routeDialogData.fileError||'Original-GPX wird geladen …','form-note'));
      return;
    }
    if(el('navigationProvider').value!=='google'&&navigator.canShare?.({files:[routeDialogData.file]})){
      menu.append(button('GPX für '+provider.name+' teilen',()=>shareTourGpx(provider)));
    }
    menu.append(button('Original-GPX herunterladen',downloadTourGpx));
  }
}
async function loadNavigationGpx(data,version){
  try{
    const encoded=checked(await db.rpc('kug_tour_gpx',{p_tour:data.tour.id}));
    if(version!==routeDialogVersion||data!==routeDialogData||!el('tourNavigationDialog').open)return;
    if(!encoded)throw Error('Keine GPX-Datei verfügbar.');
    const content=decodeTourGpx(encoded);
    const name=(data.tour.title.replace(/[^\p{L}\p{N}-]+/gu,'-').slice(0,80)||'tour')+'.gpx';
    data.file=new File([content],name,{type:'application/gpx+xml'});
    try {data.route.gpxSegments=parseTourGpx(content).segments;} catch {/* Original remains available. */}
    renderNavigationActions();
  }catch{
    if(data===routeDialogData){data.fileError='GPX-Datei konnte nicht geladen werden. Öffne die Navigation erneut.';renderNavigationActions();}
  }
}
function downloadTourGpx(){
  const file=routeDialogData?.file;
  if(!file||!approved)return;
  const href=URL.createObjectURL(file);
  const a=document.createElement('a');a.href=href;a.download=file.name;
  el('tourNavigationDialog').append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}
async function shareTourGpx(provider){
  const file=routeDialogData?.file;
  if(!file||!approved)return;
  try{
    await navigator.share({files:[file]});
  }catch(error){
    if(error.name!=='AbortError')message('routeStatus',error,'GPX konnte nicht geteilt werden. Lade die Datei für '+provider.name+' herunter.');
  }
}
function showTourRouteEditor(){
  if(!routeDialogData||!isAdmin)return;
  const route=routeDialogData.route;
  el('routeEditorForm').reset();
  el('routeManualKm').value=route.manual_km??'';
  for(const key of Object.keys(TourNavigation).filter(key=>key!=='google'))el('route-link-'+key).value=route.links?.[key]||'';
  el('routeEditor').hidden=false;
  el('route-link-calimoto').focus();
}
async function saveTourRoute(event){
  event.preventDefault();
  const data=routeDialogData;
  if(!data||!isAdmin||el('routeEditorSave').disabled)return;
  el('routeEditorSave').disabled=true;
  try{
    if(data!==routeDialogData||!el('tourNavigationDialog').open)return;
    const links=data.route.links?.google?{google:data.route.links.google}:{};
    for(const [key,provider] of Object.entries(TourNavigation)){
      if(key==='google')continue;
      const value=el('route-link-'+key).value.trim();
      if(!value)continue;
      if(!provider.action({route_url:value},{}))throw Error('Bitte einen gültigen '+provider.name+'-Freigabelink angeben.');
      links[key]=value;
    }
    checked(await db.rpc('kug_save_tour_route_and_distance',{
      p_tour:data.tour.id,p_destination:data.route.destination??null,
      p_waypoints:data.route.waypoints||[],
      p_gpx:null,p_remove_gpx:false,p_links:links,
      p_km:Number.isFinite(el('routeManualKm').valueAsNumber)?el('routeManualKm').valueAsNumber:null
    }));
    if(data===routeDialogData&&el('tourNavigationDialog').open)await openTourNavigation();
  }catch(error){
    if(data===routeDialogData)message('routeEditStatus',error,'Route konnte nicht gespeichert werden.');
  }finally{el('routeEditorSave').disabled=false;}
}
