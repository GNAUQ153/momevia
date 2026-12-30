import {config} from './config.mjs';
import {fields} from './admin-grants.mjs';
import {getSettings,validField} from './settings.mjs';
import {first,json,stmt} from './store.mjs';
import {aiReadiness} from './ai.mjs';
import {effective} from './team.mjs';
import * as providers from './administration-sources.mjs';
import {bindingKey,identityFor,permits,realTarget} from './group-connections.mjs';
import {groupAccess,rawEnvironment} from './connection-guard.mjs';
import {socialOptions} from './source-access.mjs';
import {digest} from './administration-read.mjs';

const fail=status=>{throw Object.assign(new Error('Unavailable'),{status})};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const operationKeys=['action','section','group','operation'];
const can=(grant,section)=>grant.permissions.includes('content')&&grant.permissions.includes(section);
export const canSetConnections=grant=>['sources','schedule','ai'].some(k=>can(grant,k));
const area=key=>key==='telegramMode'||key==='trendSummary'?'schedule':key==='aiMode'?'ai':'sources';
export const canReviewConnections=(grant,items)=>items.every(item=>can(grant,area(item.key)));
const enums=new Set(['off','manual','auto','stats','preview','authorized','read','workers','daily','weekly','both']);

function validate(input){
  if(input.action==='read')return;
  if(typeof input.operation!=='string'||!uuid.test(input.operation))fail(400);
  if(input.action==='result'&&fields(input,operationKeys))return;
  if(input.action==='probe'&&fields(input,[...operationKeys,'context','key','confirmed'])&&
    typeof input.key==='string'&&/^(rss|threads|instagram|facebook|tiktok|youtube)Mode\d*$/.test(input.key)&&
    input.confirmed===true&&typeof input.context==='string'&&/^[a-f0-9]{64}$/.test(input.context))return;
  if(!['preview','apply'].includes(input.action)||!fields(input,[...operationKeys,'context','changes'])||
    typeof input.context!=='string'||!/^[a-f0-9]{64}$/.test(input.context)||!Array.isArray(input.changes)||!input.changes.length||input.changes.length>12)fail(400);
  const seen=new Set();
  for(const change of input.changes){
    if(!fields(change,['key','value','base','draftRev'])||typeof change.key!=='string'||seen.has(change.key)||
      !Number.isSafeInteger(change.base)||change.base<0||change.draftRev!==0)fail(400);
    if(change.key==='sources'){
      if(!validField('sources',change.value)||new Set(change.value).size!==change.value.length)fail(400);
    }else if(!enums.has(change.value))fail(400);
    seen.add(change.key);
  }
}

async function workerOptions(c,s){
  const raw=rawEnvironment(c.env),k=config(c.env),mock=k.mode==='mock';
  const telegramAllowed=permits(raw.DELIVERY)&&realTarget(raw,c.g);
  const rssAllowed=permits(raw.SOURCE_NETWORK)&&
    (!raw.RSS_ENDPOINT||raw.RSS_ENDPOINT==='https://trends.google.com/trending/rss');
  const model=raw.AI_APPROVED_MODEL;
  const issue=mock||!can(c.grant,'ai')||!permits(raw.AI_ACCESS)?'aiLocked':
    !permits(raw.AI_RSS_ACCESS)?'aiRSS':!model||!validField('aiModel',model)?'aiModel':
    (await aiReadiness({...c,env:Object.assign(Object.create(raw),{AI_ACCESS:'authorized',AI_RSS_ACCESS:'authorized'}),
      s:{...s,ai:'workers',aiModel:model}})).issue;
  const aiAllowed=!issue;
  const aiEnabled=s.ai==='workers'&&c.env.AI_ACCESS==='authorized'&&
    (c.env.AI_RSS_ACCESS??c.env.SOURCE_NETWORK)==='authorized';
  return [
    {key:'telegramMode',value:mock||telegramAllowed?k.mode:'preview',options:mock?['mock']:telegramAllowed?['preview','authorized']:['preview'],
      reason:mock?'mock':!permits(raw.DELIVERY)?'locked':!telegramAllowed?'missing':undefined},
    {key:'rssMode',value:mock||c.env.SOURCE_NETWORK==='authorized'?'read':'off',
      options:mock?['read']:rssAllowed?['off','read']:['off'],reason:mock?'mock':!rssAllowed?'locked':undefined},
    {key:'aiMode',value:aiEnabled?'workers':'off',options:aiAllowed||aiEnabled?['off','workers']:['off'],issue,
      reason:mock?'mock':!permits(raw.AI_ACCESS)||!permits(raw.AI_RSS_ACCESS)?'locked':!aiAllowed?'missing':undefined}
  ];
}

// Gắn xác nhận với phiên, nhóm, quyền, phiên bản và đích.
// Không trả bí mật hoặc mã tài khoản nguồn cho trình duyệt.
async function snapshot(c){
  const {db,g,grant,env}=c,raw=rawEnvironment(env),s=await getSettings(db,g);
  const rev=s.connectionRecord?.rev??0;
  if(env[groupAccess].rev!==rev)fail(409);
  const options=can(grant,'sources')?socialOptions(raw,g):[];
  const live=can(grant,'sources')?socialOptions(env,g):[];
  c.connections=live;
  c.group=s;
  c.s=s;
  c.s=await effective(c);
  const values=[...await workerOptions(c,c.s),...options.map((option,i)=>{
    const name=option.key.split('Mode')[0];
    const locked=!permits(raw.SOURCE_NETWORK)&&raw.DELIVERY!=='mock';
    return {...option,value:live[i].value,options:locked?['off']:option.options,
      reason:locked?'locked':option.reason??(!s.sources.includes(name)?'unselected':undefined)};
  }),{key:'sources',value:s.sources},{key:'trendSummary',value:s.trendSummary,options:['off','daily','weekly','both']}];
  const list=values.filter(f=>can(grant,area(f.key))).map(({key,value,options,reason,issue})=>{
    const version=['sources','trendSummary'].includes(key)?s.versions[key]??0:rev;
    const info=area(key)==='sources'&&key!=='sources'?providers.probeOptions(c,key):{};
    return {key,value,effective:value,rev:version,draftRev:0,source:version?'group':'default',issue,...info,
      editable:!options||options.length>1,confirmation:false,options,reason};
  });
  const binding=Object.fromEntries(await Promise.all(list.map(async f=>
    [f.key,await bindingKey(g,f.key,identityFor(raw,f.key,options))])));
  const schedule=await first(db,'SELECT rev,active,scan,action,target FROM schedules WHERE g=?',g);
  const context=await digest(['connections-read',grant,c.target,s.versions,schedule,list,binding,
    raw.DELIVERY,raw.SOURCE_NETWORK,raw.AI_ACCESS,raw.AI_RSS_ACCESS,raw.AI_PRICES_UNTIL,
    raw.AI_ACCOUNT_CALLS,raw.AI_ACCOUNT_MICROS,c.campaignVersion,c.campaignFields]);
  return {s,list,binding,context,schedule};
}

async function receipt(c,input,fingerprint){
  const record=await first(c.db,`SELECT a.event FROM operations o JOIN audit a ON a.g=o.g AND a.at=o.at
    WHERE o.g=? AND o.key=? AND CASE WHEN json_valid(a.event) THEN
      json_extract(a.event,'$.actor')=? AND json_extract(a.event,'$.operation')=?
      AND json_extract(a.event,'$.section')='connections' END`,c.g,'web:'+input.operation,c.actorRef,input.operation);
  if(!record)return null;
  const event=JSON.parse(record.event);
  if(fingerprint&&event.fingerprint!==fingerprint)fail(409);
  if(!canReviewConnections(c.grant,event.items))fail(403);
  if(event.action==='probe'){
    const snap=await snapshot(c);
    const key=event.items[0].key;
    if(!snap.list.find(f=>f.key===key)?.testCalls||event.binding!==await probeScope(c,snap,key))fail(409);
    if(event.probe.count!=null && !(event.expires>c.now))return {at:event.at,items:event.items,
      probe:{state:'stale',count:null,checked:event.probe.checked,retry:null}};
    return {at:event.at,items:event.items,probe:event.probe};
  }
  return {at:event.at,items:event.items};
}

function probeScope(c,snap,key){
  return digest([snap.binding[key],c.grant.member,c.target,c.campaignVersion,config(c.env).mode,
    ...['sources','keywords','hashtags','campaign','region','timezone','connectionModes'].map(k=>c.versions[k]??0)]);
}

// Giữ mã một lần trước khi gọi. Nếu mất phản hồi, tra result thay vì gọi lại.
async function probe(c,input,snap,fingerprint){
  const {key,operation,context}=input,{db,g,grant,now,target}=c;
  const field=snap.list.find(f=>f.key===key);
  if(!can(grant,'sources')||!field?.testCalls)fail(403);
  if(snap.context!==context)fail(409);
  const check=async()=>{
    await c.check();
    const fresh=await getSettings(db,g);
    const current={...c,s:fresh};
    await effective(current);
    if(json(fresh.versions)!==json(snap.s.versions)||current.campaignVersion!==c.campaignVersion)fail(409);
    const raw=rawEnvironment(c.env);
    if(await bindingKey(g,key,identityFor(raw,key,socialOptions(raw,g)))!==snap.binding[key])fail(409);
    await c.check();
  };
  await check();
  const hold=await stmt(db,`INSERT OR IGNORE INTO operations(g,key,at)
    SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM groups t JOIN members m ON m.g=t.g
      WHERE t.g=? AND t.bot=? AND t.topic IS ? AND t.target_version=? AND m.user=? AND m.role='admin')
      AND NOT EXISTS (SELECT 1 FROM settings_versions WHERE g=? GROUP BY field
        HAVING max(rev)<>coalesce(json_extract(?,'$.'||field),0))`,
    g,'web:'+operation,now,g,grant.bot,target.topic,target.target_version,grant.member,g,json(snap.s.versions)).run();
  if(hold.meta?.changes!==1)fail(409);
  await check();
  const {expires,...result}=await providers.probeSource({...c,check,user:grant.member,role:'admin',topic:target.topic??0,key:'web:'+operation},key);
  await check();
  const event={at:now,channel:'web',actor:c.actorRef,operation,section:'connections',action:'probe',
    items:[{key,status:'checked'}],binding:await probeScope(c,snap,key),fingerprint,expires,probe:result};
  const saved=await stmt(db,`INSERT INTO audit SELECT ?,?,? WHERE EXISTS(
    SELECT 1 FROM groups t JOIN members m ON m.g=t.g WHERE t.g=? AND t.topic IS ? AND t.target_version=?
      AND m.user=? AND m.role='admin') AND NOT EXISTS(SELECT 1 FROM settings_versions WHERE g=?
      GROUP BY field HAVING max(rev)<>coalesce(json_extract(?,'$.'||field),0))`,
    g,now,json(event),g,target.topic,target.target_version,grant.member,g,json(snap.s.versions)).run();
  if(saved.meta?.changes!==1)fail(409);
  return result;
}

async function commit(c,input,snap,items,fingerprint){
  const {g,db,grant,now,target}=c, {s,binding,schedule}=snap;
  const stored=JSON.parse(s.connectionRecord?.value??'{}'),changes=new Map();
  let updateModes=false;
  for(const [i,item] of items.entries()){
    if(item.status==='unchanged')continue;
    const {key,value}=input.changes[i];
    if(key==='sources'||key==='trendSummary')changes.set(key,value);
    else{
      stored[key]={level:value,binding:binding[key]};
      updateModes=true;
      if(key==='aiMode'){
        changes.set('ai',value);
        if(value==='workers'&&s.aiModel!==c.env.AI_APPROVED_MODEL)changes.set('aiModel',c.env.AI_APPROVED_MODEL);
      }
    }
    item.rev++;
    item.status='applied';
  }
  if(updateModes)changes.set('connectionModes',stored);
  const action='web:'+input.operation;
  const hold=stmt(db,`INSERT INTO operations(g,key,at)
    SELECT ?,CASE WHEN EXISTS(SELECT 1 FROM groups t JOIN members m ON t.g=m.g
      WHERE t.g=? AND t.bot=? AND t.topic IS ? AND t.target_version=? AND t.g=t.bot||':'||t.chat
      AND m.user=? AND m.role='admin')
      AND NOT EXISTS(SELECT 1 FROM settings_versions WHERE g=? GROUP BY field
        HAVING max(rev)<>coalesce(json_extract(?,'$.'||field),0))
      AND NOT EXISTS(SELECT 1 FROM json_each(?) v WHERE coalesce(
        (SELECT max(rev) FROM settings_versions WHERE g=? AND field=v.key),0)<>v.value)
      AND (SELECT json_array(rev,active,scan,action,target) FROM schedules WHERE g=?) IS ?
      THEN ? END,?`,g,g,grant.bot,target.topic,target.target_version,grant.member,
    g,json(s.versions),json(s.versions),g,g,schedule?json([schedule.rev,schedule.active,schedule.scan,schedule.action,schedule.target]):null,action,now);
  const writes=[...changes].map(([field,value])=>stmt(db,'INSERT INTO settings_versions(g,field,rev,value,user,at,action) VALUES(?,?,?,?,?,?,?)',
    g,field,(s.versions[field]??0)+1,json(value),'web:'+c.actorRef,now,action));
  const event={channel:'web',actor:c.actorRef,operation:input.operation,section:'connections',action:'apply',at:now,items,fingerprint};
  const audit=stmt(db,`INSERT INTO audit SELECT ?,?,CASE WHEN
    (SELECT count(*) FROM settings_versions WHERE g=? AND action=?)=? THEN ? END`,g,now,g,action,writes.length,json(event));
  await c.check();
  try{
    const done=await db.batch([hold,...writes,audit]);
    if(done.length!==writes.length+2||done.some(row=>!row.success||row.meta?.changes<1))fail(503);
  }catch(error){
    const previous=await receipt(c,input,fingerprint);
    if(previous)return previous;
    fail(/constraint/i.test(error.message)?409:503);
  }
  return {at:now,items};
}

export async function connections(c,input){
  validate(input);
  if(!canSetConnections(c.grant)||!await first(c.db,"SELECT 1 FROM members WHERE g=? AND user=? AND role='admin'",
    c.g,c.grant.member))fail(403);
  if(input.action==='result')return await receipt(c,input)??fail(409);
  const fingerprint=['apply','probe'].includes(input.action)?await digest([c.grant.actor,input]):null;
  if(fingerprint){
    const prior=await receipt(c,input,fingerprint);
    if(prior)return input.action==='probe'?prior.probe:prior;
  }
  const snap=await snapshot(c);
  if(input.action==='probe')return probe(c,input,snap,fingerprint);
  if(input.action==='read')return {at:c.now,fields:snap.list,context:snap.context};
  const proof=await digest(['connections-apply',c.grant.session,snap.context,input.changes]);
  if(input.context!==(input.action==='preview'?snap.context:proof))fail(409);
  const items=input.changes.map(({key,value,base})=>{
    const field=snap.list.find(f=>f.key===key);
    if(!field?.editable||!can(c.grant,area(key)))fail(403);
    if(field.rev!==base)fail(409);
    if(field.options&&!field.options.includes(value))fail(400);
    return {key,rev:base,draftRev:0,status:json(value)===json(field.value)?'unchanged':'preview'};
  });
  const sources=input.changes.find(v=>v.key==='sources');
  if(sources&&!sources.value.includes('rss')&&input.changes.some(v=>v.key==='aiMode'&&v.value==='workers'))fail(409);
  if(input.action==='preview')return {at:c.now,items,context:proof};
  return commit(c,input,snap,items,fingerprint);
}
