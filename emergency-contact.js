let emergencyOwner=null,emergencyRevision=0,emergencyDialogRevision=0;

function readEmergencyContact(prefix){
 const name=el(prefix+'EmergencyName').value.trim();
 const phone=el(prefix+'EmergencyPhone').value.replace(/[\s().-]/g,'');
 if(!name&&!phone)return null;
 if(!name||name.length>120||!/^\+[1-9][0-9]{6,14}$/.test(phone)){
  el(prefix+(!name?'EmergencyName':'EmergencyPhone')).focus();
  throw Error('Bitte gib Namen und Telefonnummer mit Ländervorwahl an, zum Beispiel +43.');
 }
 return {name,phone};
}
function clearEmergencyContact(){
 emergencyOwner=null;emergencyRevision++;emergencyDialogRevision++;
 el('profileEmergency').hidden=true;el('emergencyFields').disabled=true;
 el('profileEmergencyName').value='';el('profileEmergencyPhone').value='';
 el('removeEmergency').hidden=true;el('emergencyProfileStatus').textContent='';
 if(el('emergencyDialog').open)el('emergencyDialog').close();
}
async function loadEmergencyContact(force=false){
 if(!db||!member||recoveryMode||recoveryPending)return;
 const owner=member.id;
 el('profileEmergency').hidden=false;
 if(emergencyOwner===owner&&!force)return;
 emergencyOwner=owner;
 const tick=++emergencyRevision;
 el('emergencyFields').disabled=true;
 try{
  const data=checked(await db.rpc('kug_my_emergency_contact'));
  if(tick!==emergencyRevision||member?.id!==owner)return;
  el('profileEmergencyName').value=data?.name||'';el('profileEmergencyPhone').value=data?.phone||'';
  el('removeEmergency').hidden=!data;
  el('emergencyFields').disabled=false;
 }catch(error){
  if(tick===emergencyRevision){emergencyOwner=null;message('emergencyProfileStatus',error,'Notfallkontakt konnte nicht geladen werden.');}
 }
}
async function saveEmergencyContact(data){
 if(!db||!member||el('emergencyFields').disabled)return;
 const owner=member.id;
 el('emergencyFields').disabled=true;
 try{
  checked(await db.rpc('kug_save_my_emergency_contact',{p_name:data?.name??null,p_phone:data?.phone??null}));
  if(member?.id!==owner)return;
  await loadEmergencyContact(true);
  if(member?.id===owner&&!el('emergencyFields').disabled)el('emergencyProfileStatus').textContent=data?'Notfallkontakt gespeichert.':'Notfallkontakt gelöscht.';
 }catch(error){
  if(member?.id===owner){el('emergencyFields').disabled=false;message('emergencyProfileStatus',error,'Notfallkontakt konnte nicht gespeichert werden.');}
 }
}
async function showAdminEmergency(id,nickname){
 if(!db||!isAdmin||!member)return;
 const owner=member.id,tick=++emergencyDialogRevision,dialog=el('emergencyDialog'),phone=el('emergencyDialogPhone');
 el('emergencyDialogTitle').textContent=nickname?'Notfallkontakt · '+nickname:'Notfallkontakt';
 el('emergencyDialogName').textContent='Notfallkontakt wird geladen …';phone.hidden=true;phone.textContent='';phone.removeAttribute('href');
 if(!dialog.open)dialog.showModal();
 try{
  const data=checked(await db.rpc('kug_admin_emergency_contact',{p_member:id}));
  if(!dialog.open||tick!==emergencyDialogRevision||!isAdmin||member?.id!==owner)return;
  el('emergencyDialogName').textContent=data?.name||'Kein Notfallkontakt hinterlegt.';
  if(data&&/^\+[1-9][0-9]{6,14}$/.test(data.phone)){phone.textContent=data.phone;phone.href='tel:'+data.phone;phone.hidden=false;}
 }catch(error){
  if(dialog.open&&tick===emergencyDialogRevision&&member?.id===owner)message('emergencyDialogName',error,'Notfallkontakt konnte nicht geladen werden.');
 }
}
function bindEmergencyContact(){
 el('emergencyForm').onsubmit=event=>{
  event.preventDefault();
  try{const data=readEmergencyContact('profile');if(data)saveEmergencyContact(data);else el('emergencyProfileStatus').textContent='Bitte fülle beide Felder aus oder nutze „Notfallkontakt löschen“. ';}
  catch(error){el('emergencyProfileStatus').textContent=error.message;}
 };
 el('removeEmergency').onclick=()=>saveEmergencyContact(null);
 const dialog=el('emergencyDialog');
 el('closeEmergencyDialog').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{
  emergencyDialogRevision++;
  for(const id of ['emergencyDialogTitle','emergencyDialogName','emergencyDialogPhone'])el(id).textContent='';
  el('emergencyDialogPhone').removeAttribute('href');
 });
}
