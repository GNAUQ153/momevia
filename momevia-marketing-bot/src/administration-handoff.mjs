// Phiếu chỉ giữ tham chiếu và dấu đối chiếu. Giá trị vẫn thuộc nháp web của đúng người.
import {config} from './config.mjs';
import {parseGrants} from './admin-grants.mjs';
import {all,first,stmt,json,reply} from './store.mjs';
import {digest,keys,snapshot} from './administration-read.mjs';
import {guard} from './administration-write.mjs';
import {acceptable,versionOf,planCalendar} from './administration-calendar.mjs';
import {groupEnvironment,realTarget} from './group-connections.mjs';

const ttl=300000;
const now=c=>c.env.CLOCK?.()??Date.now();
const ref=operation=>'web-review:'+operation;
const fail=()=>{throw Object.assign(Error('Unavailable'),{status:409})};
const shape=t=>({operation:t.operation,expires:t.expires,state:t.state,keys:t.keys});
const can=(grant,section)=>['profile','schedule','sources'].includes(section)&&
  ['open','status','content',section].every(key=>grant.permissions.includes(key));
const load=(c,operation)=>first(c.db,'SELECT key,body,at FROM previews WHERE g=? AND key=?',c.g,ref(operation));

function selected(c,section,names){
  const mode=config(c.env).mode;
  if(!can(c.grant,section)||!c.editable||!names.length||names.length>12||
    mode==='preview'||mode==='authorized'&&!realTarget(c.env,c.g))fail();
  const changes=names.map(key=>{
    const d=c.drafts[key];
    if(!keys[section].includes(key)||!d||d.base!==versionOf(c,key))fail();
    return {key,value:JSON.parse(d.value),base:d.base,draftRev:Number(d.token)};
  });
  const settings={...c.s,...Object.fromEntries(changes.map(v=>[v.key,v.value]))};
  if(changes.some(v=>!acceptable(c,v.key,v.value,settings)))fail();
  if(section==='schedule'&&planCalendar(c,settings,changes).issue)fail();
  if(c.schedule?.active&&c.schedule.owner!==c.grant.member)fail();
  return changes;
}

async function stamp(c,section,changes){
  const {bot,member,id,permissions}=c.grant;
  return digest([c.actorRef,bot,c.g,member,id,permissions,section,changes,c.target.topic,c.target.target_version,
    config(c.env).mode,c.schedule,c.pending,c.versions,c.campaignRevision,c.campaignVersion]);
}
async function verify(c,row,section,web=true){
  if(!row)fail();
  const ticket=JSON.parse(row.body);
  if(ticket.actor!==c.actorRef||ticket.section!==section||row.key!==ref(ticket.operation)||
     row.at+ttl!==ticket.expires||ticket.expires<=now(c)||web&&ticket.context!==c.context)fail();
  const changes=selected(c,section,ticket.keys);
  if(ticket.stamp!==await stamp(c,section,changes))fail();
  return {changes,ticket};
}

export async function currentTicket(c,section){
  const rows=await all(c.db,`SELECT key,body,at FROM previews WHERE g=? AND at>? AND key LIKE 'web-review:%'
    AND CASE WHEN json_valid(body) THEN json_extract(body,'$.actor')=? AND json_extract(body,'$.section')=? END
    ORDER BY at DESC,rowid DESC LIMIT 12`,c.g,now(c)-ttl,c.actorRef,section);
  for(const row of rows){
    try{return shape((await verify(c,row,section)).ticket)}
    catch(error){if(error.status!==409)throw error}
  }
}

// Không ghi lại dữ liệu trình duyệt. Chỉ tham chiếu đúng token và base đã được lưu.
export async function handoff(c,input){
  const {operation,section}=input;
  const names=input.changes.map(v=>v.key);
  const changes=selected(c,section,names);
  if(changes.some(({value,base,draftRev},i)=>{
    const v=input.changes[i];
    return base!==v.base||draftRev!==v.draftRev||json(value)!==json(v.value);
  }))fail();
  const prior=await currentTicket(c,section);
  if(prior?.operation===operation&&json(prior.keys)===json(names))return {ticket:prior};
  if(prior)fail();
  const ticket={operation,section,actor:c.actorRef,context:c.context,keys:names,state:'waiting',
    expires:c.now+ttl,stamp:await stamp(c,section,changes)};
  await c.check();
  if(ticket.expires<=now(c))fail();
  const extra={sql:`NOT EXISTS(SELECT 1 FROM operations WHERE g=? AND key=?)`,args:[c.g,'web:'+operation]};
  try{
    await c.db.batch([
      guard(c,input,extra,'web-offer:'+operation),
      stmt(c.db,'INSERT INTO previews(g,key,at,body) VALUES(?,?,?,?)',c.g,ref(operation),c.now,json(ticket))
    ]);
  }catch{fail()}
  const saved=await load(c,operation);
  if(saved?.body!==json(ticket))fail();
  return {ticket:shape(ticket)};
}

export async function cancelTicket(c,{operation,section}){
  const row=await load(c,operation);
  if(!row)fail();
  const t=JSON.parse(row.body);
  if(t.actor!==c.actorRef||t.section!==section||t.context!==c.context)fail();
  await c.check();
  const result=await stmt(c.db,`DELETE FROM previews WHERE g=? AND key=? AND body=? AND EXISTS(
    SELECT 1 FROM members m JOIN groups t ON t.g=m.g WHERE m.g=? AND m.user=? AND m.role='admin'
      AND t.topic IS ? AND t.target_version=?)`,c.g,row.key,row.body,c.g,c.grant.member,c.target.topic,c.target.target_version).run();
  if(result.meta?.changes!==1)fail();
  return {cancelled:true};
}

export async function finalTicket(c,input){
  const row=await load(c,input.operation);
  const {ticket,changes}=await verify(c,row,input.section);
  if(ticket.state!=='confirmed')fail();
  return {ticket:row,changes};
}

// Tham chiếu công khai không cấp quyền. Chỉ nhận người đã liên kết và còn quyền.
export async function decideTicket(c,command,operation){
  const refused=()=>reply('Không thể xử lý phiếu này. Kiểm tra người xác nhận, nhóm, chủ đề và thời hạn trên web.');
  if(c.priv||c.callback||c.role!=='admin'||!/^[a-f0-9-]{36}$/.test(operation))return refused();
  const row=await load(c,operation);
  if(!row||row.at+ttl<=now(c))return refused();
  const ticket=JSON.parse(row.body);
  if(ticket.state!=='waiting')return refused();
  const source=c.env.MARKETING_ADMIN_GRANTS;
  const grants=parseGrants(source)??[];
  const target=await first(c.db,'SELECT topic,target_version FROM groups WHERE g=? AND bot=? AND g=bot||\':\'||chat',c.g,c.bot);
  if(!target||(target.topic??0)!==c.topic)return refused();
  for(const grant of grants){
    if(grant.member!==c.user||c.bot+':'+grant.chat!==c.g||(grant.topic??0)!==c.topic||!can(grant,ticket.section))continue;
    const actorRef=await digest(['live',grant.actor]);
    if(actorRef!==ticket.actor)continue;
    const admin={db:c.db,g:c.g,env:await groupEnvironment(c.env,c.g),now:now(c),target,actorRef,
      grant:{...grant,bot:c.bot,g:c.g,revision:target.target_version,topic:target.topic}};
    await snapshot(admin,ticket.section);
    try{
      const {changes}=await verify(admin,row,ticket.section,false);
      if(source!==c.env.MARKETING_ADMIN_GRANTS||config(c.env).mode!==config(admin.env).mode)return refused();
      const accept=command==='/confirm';
      const mutation=accept?stmt(c.db,'UPDATE previews SET body=? WHERE g=? AND key=? AND body=?',
        json({...ticket,state:'confirmed'}),c.g,row.key,row.body):
        stmt(c.db,'DELETE FROM previews WHERE g=? AND key=? AND body=?',c.g,row.key,row.body);
      const extra={sql:`EXISTS(SELECT 1 FROM previews WHERE g=? AND key=? AND body=? AND at>?)
        AND EXISTS(SELECT 1 FROM updates WHERE g=? AND user=? AND claim=? AND state='working' AND due>?)`,
        args:[c.g,row.key,row.body,now(c)-ttl,c.g,c.user,c.claim,now(c)]};
      const done=await c.db.batch([guard(admin,{changes},extra,'web-decision:'+operation),mutation]);
      if(done[1].meta?.changes!==1)return refused();
      const area={profile:'hồ sơ',schedule:'lịch',sources:'bộ lọc nguồn'}[ticket.section];
      return reply(accept?'Đã xác nhận '+changes.length+' thay đổi '+area+'. Quay lại web để xem và chốt. Chưa áp dụng.':
        'Đã từ chối. Nháp riêng vẫn được giữ.');
    }catch(error){
      if(error.status===409||/constraint/i.test(error.message))return refused();
      throw error;
    }
  }
  return refused();
}
