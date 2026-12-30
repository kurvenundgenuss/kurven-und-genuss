const tourGpxState={id:undefined,saved:false,file:null,version:0};
function parseTourGpx(bytes){
  const source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(/<!\s*(DOCTYPE|ENTITY)/i.test(source))throw Error('GPX mit externen Definitionen wird nicht unterstützt.');
  const doc=new DOMParser().parseFromString(source,'application/xml');
  if(doc.documentElement.localName!=='gpx'||doc.getElementsByTagName('parsererror').length)throw Error('Die Datei ist kein gültiges GPX.');
  const tracks=Array.from(doc.getElementsByTagNameNS('*','trkseg'));
  const groups=tracks.length?tracks:Array.from(doc.getElementsByTagNameNS('*','rte'));
  const segments=[];
  let meters=0;
  const distance=(a,b)=>{
    const rad=Math.PI/180;
    const h=Math.sin((b[0]-a[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;
    return 12742017.6*Math.asin(Math.sqrt(Math.min(1,h)));
  };
  for(const group of groups){
    let active=[];
    for(const node of group.children){
      if(node.localName!==(tracks.length?'trkpt':'rtept'))continue;
      const rawLat=node.getAttribute('lat'),rawLon=node.getAttribute('lon');
      const lat=Number(rawLat),lon=Number(rawLon);
      if(!rawLat?.trim()||!rawLon?.trim()||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180){
        if(active.length>1)segments.push(active);active=[];continue;
      }
      const point=[lat,lon];
      if(active.length)meters+=distance(active.at(-1),point);
      active.push(point);
    }
    if(active.length>1)segments.push(active);
  }
  if(!segments.length||Math.round(meters/10)<=0)throw Error('Die GPX-Datei braucht mindestens zwei unterschiedliche, gültige Streckenpunkte.');
  return {segments,km:Math.round(meters/10)/100};
}

function clearTourMap(id){
  el(id).replaceChildren();
  el(id).hidden=true;
}

function drawTourMap(id,segments){
  clearTourMap(id);
  const root=el(id);
  root.hidden=false;
  const all=segments.flat();
  const bounds=all.reduce(([south,west,north,east],[lat,lon])=>[
    Math.min(south,lat),Math.min(west,lon),Math.max(north,lat),Math.max(east,lon)
  ],[90,180,-90,-180]);
  const [south,west,north,east]=bounds;
  const scaleLon=Math.max(0.01,Math.cos((south+north)*Math.PI/360));
  const scale=Math.min(546/Math.max((east-west)*scaleLon,0.00001),246/Math.max(north-south,0.00001));
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 600 300');svg.setAttribute('role','img');
  svg.setAttribute('aria-label','GPX-Streckenverlauf, Norden oben');
  for(const line of segments){
    const poly=document.createElementNS(svg.namespaceURI,'polyline');
    poly.setAttribute('points',line.map(([lat,lon])=>[300+(lon-(east+west)/2)*scaleLon*scale,150+((south+north)/2-lat)*scale].join(',')).join(' '));
    poly.setAttribute('fill','none');poly.setAttribute('stroke','#ffcf69');poly.setAttribute('stroke-width','4');
    poly.setAttribute('stroke-linejoin','round');svg.append(poly);
  }
  root.append(svg);
}

function displayTourGpx(prefix,bytes,label,serverKm){
  const route=parseTourGpx(bytes);
  el(prefix+'Summary').textContent=label+' · '+new Intl.NumberFormat('de-AT',{maximumFractionDigits:2}).format(serverKm??route.km)+' km';
  drawTourMap(prefix+'Map',route.segments);
}

const decodeTourGpx=base64=>Uint8Array.from(atob(base64),char=>char.charCodeAt(0));
function encodeTourGpx(bytes){
  const pieces=[];
  for(let i=0;i<bytes.length;i+=8192)pieces.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
  return btoa(pieces.join(''));
}

async function loadAdminTourGpx(id,force=false){
  if(tourGpxState.id===(id||'')&&!force)return;
  const revision=++tourGpxState.version;
  Object.assign(tourGpxState,{id:id||'',saved:false,file:null});
  el('adminGpxFile').value='';
  el('adminGpxFile').required=true;
  el('removeAdminGpx').hidden=true;
  clearTourMap('adminGpxMap');
  el('adminGpxSummary').textContent=id?'GPX-Datei wird gesucht …':'GPX-Datei auswählen.';
  if(!id||!isAdmin||!db)return;
  try{
    const result=checked(await db.rpc('kug_admin_tour_gpx',{p_tour:id}));
    if(revision!==tourGpxState.version)return;
    if(!result?.gpx){el('adminGpxSummary').textContent='Für diese Tour ist noch keine GPX-Datei hinterlegt.';return;}
    tourGpxState.saved=true;el('adminGpxFile').required=false;el('removeAdminGpx').hidden=false;
    displayTourGpx('adminGpx',decodeTourGpx(result.gpx),result.name,result.km);
  }catch(error){if(revision===tourGpxState.version)message('adminGpxSummary',error,'GPX-Datei konnte nicht geladen werden.');}
}

async function pickAdminTourGpx(){
  const file=el('adminGpxFile').files[0];
  if(!file){await loadAdminTourGpx(tourGpxState.id,true);return;}
  const revision=++tourGpxState.version;
  tourGpxState.file=null;
  el('adminGpxSummary').textContent='GPX-Datei wird geprüft …';
  try{
    if(file.size>524288)throw Error('Die GPX-Datei darf höchstens 512 KiB groß sein.');
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(revision!==tourGpxState.version)return;
    displayTourGpx('adminGpx',bytes,file.name);
    tourGpxState.file={name:file.name,base64:encodeTourGpx(bytes)};
  }catch(error){
    if(revision!==tourGpxState.version)return;
    clearTourMap('adminGpxMap');
    message('adminGpxSummary',error,'GPX-Datei konnte nicht gelesen werden.');
  }
}

async function removeAdminTourGpx(){
  const id=tourGpxState.id;
  if(!id||!isAdmin||!tourGpxState.saved||!confirm('GPX-Datei entfernen und die Online-Anmeldung schließen? Bestehende Anmeldungen bleiben erhalten.'))return;
  el('removeAdminGpx').disabled=true;
  try{
    checked(await db.rpc('kug_remove_tour_gpx',{p_tour:id}));
    if(tourGpxState.id!==id)return;
    el('tourOpen').checked=false;
    await loadAdminTourGpx(id,true);
    el('tourAdminMsg').textContent='GPX-Datei entfernt. Die Online-Anmeldung ist geschlossen.';
    await refreshMember();
  }catch(error){message('adminGpxSummary',error,'GPX-Datei konnte nicht entfernt werden.');}
  finally{el('removeAdminGpx').disabled=false;}
}

let detailGpxRequest=0,lastGpxTour=null;
function clearPrivateTourGpx(){
  loadAdminTourGpx(null,true);
  lastGpxTour=null;
  ++detailGpxRequest;
  clearTourMap('detailGpxMap');
  el('detailGpxCard').hidden=true;
  el('detailGpxSummary').textContent='';
}
async function loadDetailTourGpx(tour){
  const id=member&&approved&&!tour?.cancelled_at?tour?.id:null;
  if(id===lastGpxTour)return;
  lastGpxTour=id;
  const request=++detailGpxRequest;
  clearTourMap('detailGpxMap');el('detailGpxSummary').textContent='';el('detailGpxCard').hidden=true;
  if(!id||!db)return;
  try{
    const route=checked(await db.rpc('kug_tour_gpx',{p_tour:id}));
    if(request!==detailGpxRequest||!route)return;
    el('detailGpxCard').hidden=false;
    displayTourGpx('detailGpx',decodeTourGpx(route),'GPX-Strecke');
  }catch{if(request===detailGpxRequest)lastGpxTour=null;}
}

function bindTourGpxEditor(){
  el('adminGpxFile').addEventListener('change',pickAdminTourGpx);
  el('removeAdminGpx').addEventListener('click',removeAdminTourGpx);
}
