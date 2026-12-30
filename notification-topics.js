let pushTopicsRevision=0;

function clearPushTopics(){
 pushTopicsRevision++;
 el('pushTopicCard').hidden=true;
 el('pushTopicFields').disabled=true;
 el('pushTopicStatus').textContent='';
 el('pushTopicForm').reset();
}
async function loadPushTopics(){
 el('pushTopicCard').hidden=!approved;
 if(!db||!member||!approved)return;
 const owner=member.id,tick=++pushTopicsRevision,fields=el('pushTopicFields');
 fields.disabled=true;
 try{
  const topics=checked(await db.rpc('kug_my_push_topics'))||{};
  if(tick!==pushTopicsRevision||member?.id!==owner||!approved)return;
  for(const field of fields.querySelectorAll('input[type=checkbox]'))field.checked=topics[field.name]!==false;
  fields.disabled=false;
 }catch(error){
  if(tick===pushTopicsRevision)message('pushTopicStatus',error,'Push-Themen konnten nicht geladen werden.');
 }
}
function bindPushTopics(){
 el('pushTopicForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const fields=el('pushTopicFields');
  if(!db||!member||!approved||fields.disabled)return;
  const owner=member.id,tick=++pushTopicsRevision;
  const settings=Object.fromEntries([...fields.querySelectorAll('input[type=checkbox]')].map(field=>[field.name,field.checked]));
  fields.disabled=true;el('pushTopicStatus').textContent='';
  try{
   checked(await db.rpc('kug_save_my_push_topics',{p_settings:settings}));
   if(tick===pushTopicsRevision&&member?.id===owner)el('pushTopicStatus').textContent='Push-Themen gespeichert.';
  }catch(error){
   if(tick===pushTopicsRevision&&member?.id===owner)message('pushTopicStatus',error,'Push-Themen konnten nicht gespeichert werden.');
  }finally{if(tick===pushTopicsRevision&&member?.id===owner)fields.disabled=false;}
 });
}
