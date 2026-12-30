import { all, first, run } from './store.mjs';
import { evidenceCounts, readAttempt } from './sources/index.mjs';
import { inspectSocial, isSocial, probeSocial } from './sources/social.mjs';
import { mastodonStatus } from './sources/mastodon.mjs';
import { socialOptions, sourceProfile } from './source-access.mjs';
import { groupAccess, rawEnvironment } from './connection-guard.mjs';
import { rss } from './sources/rss.mjs';
import { sourceNow, retryTime, SourceError } from './sources/io.mjs';
import { modeOf } from './sources/rss-buffer.mjs';


const providers = ['rss', 'manual', 'calendar', 'threads', 'instagram', 'facebook', 'tiktok', 'youtube', 'mastodon'];
const googleTrends = 'https://trends.google.com/trending/rss';

// Chỉ trả mã công khai và nhãn Page đã kiểm tra cho trình duyệt.
function plan(c,key){
  const name=key.split('Mode')[0], mock=c.env.DELIVERY==='mock';
  const selected=c.s.sources.includes(name);
  if(key==='rssMode'){
    if(!/^[A-Z]{2}$/.test(c.s.region))return {issue:'region'};
    if((c.env.RSS_ENDPOINT??googleTrends)!==googleTrends)return {issue:'server'};
    if(!mock&&c.env.SOURCE_NETWORK!=='authorized')return {issue:'network'};
    return selected?{testCalls:2}:{issue:'unselected'};
  }
  const option=(c.connections??socialOptions(c.env,c.g)).find(item=>item.key===key);
  if(!option)return {};
  const {issue,pageLabel}=option;
  if(option.reason==='missing')return {issue,pageLabel};
  const network=rawEnvironment(c.env).SOURCE_NETWORK;
  if(!mock&&network!=null&&network!=='authorized')return {issue:'network',pageLabel};
  const saved=c.group?.connectionRecord??c.s.connectionRecord;
  if(option.value==='off'){
    const prior=saved?JSON.parse(saved.value)[key]:null;
    return {issue:issue??(prior&&prior.level!=='off'?'binding':!selected?'unselected':undefined),pageLabel};
  }
  if(!selected)return {issue:issue??'unselected',pageLabel};
  if(!isSocial(name))return {issue};
  let index=1;
  if(name==='facebook')index=Number(key.slice('facebookMode'.length));
  else{
    const checked=inspectSocial(c,name);
    if(!checked.available){
      if(['youtube','tiktok'].includes(name)){
        const {provider}=sourceProfile(c.env,c.g,name);
        if(provider.regions&&!provider.regions.includes(c.s.region))return {issue:'region'};
      }
      const field=name==='instagram'?'hashtags':'keywords';
      if(name!=='tiktok'&&!c.s[field].length)return {
        issue:(c.versions??c.s.versions)?.[field]||c.campaignFields?.includes(field)?'savedEmpty':'queries'
      };
      return {issue:name==='tiktok'?'access':'queryMismatch'};
    }
    index=checked.index;
  }
  return {issue,pageLabel,index,testCalls:name==='instagram'?2:1};
}

export function probeOptions(c,key){
  const {issue,pageLabel,testCalls=0}=plan(c,key);
  return {testCalls,...(issue?{issue}:{}),...(pageLabel?{pageLabel}:{})};
}

function fail(status){throw Object.assign(new Error('Unavailable'),{status})}

// Giữ đúng quyền nhóm và phiên bản ngay trong thao tác giữ lượt đọc.
function authority(c){
  const {g,grant,target,env}=c;
  const versions=c.versions??c.s.versions;
  if(!versions||env[groupAccess]?.g!==g||grant.g!==g||grant.bot!==env.BOT_ID||
    !['content','sources'].every(k=>grant.permissions.includes(k)))fail(403);
  const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:c.s.timezone,year:'numeric',month:'2-digit',day:'2-digit'});
  const permit=()=>({
    sql:`EXISTS(SELECT 1 FROM groups t JOIN members m ON t.g=m.g
      WHERE t.g=? AND t.bot=? AND t.topic IS ? AND t.target_version=? AND t.g=t.bot||':'||t.chat
      AND m.user=? AND m.role='admin')
      AND NOT EXISTS(SELECT 1 FROM settings_versions WHERE g=? GROUP BY field
        HAVING max(rev)<>coalesce(json_extract(?,'$.'||field),0))
      AND NOT EXISTS(SELECT 1 FROM json_each(?) v WHERE coalesce(
        (SELECT max(rev) FROM settings_versions WHERE g=? AND field=v.key),0)<>v.value)
      AND (SELECT CASE WHEN p.expires>=? THEN p.rev END FROM campaigns p
        WHERE p.g=? AND p.name=(SELECT json_extract(value,'$') FROM settings_versions
          WHERE g=? AND field='campaign' ORDER BY rev DESC LIMIT 1)
        ORDER BY p.rev DESC LIMIT 1) IS ?`,
    params:[g,grant.bot,target.topic,target.target_version,grant.member,g,JSON.stringify(versions),
      JSON.stringify(versions),g,clock.format(sourceNow(c)),g,g,c.campaignVersion??null]
  });
  const check=async()=>{
    await c.check();
    const p=permit();
    if(!await first(c.db,'SELECT 1 WHERE '+p.sql,...p.params))fail(409);
  };
  return {permit,check};
}

async function readFeed(c){
  const {db,g,probe}=c;
  const retry=(await first(db,"SELECT retry FROM sources WHERE g=? AND source='rss'",g))?.retry;
  if(retry>sourceNow(c))throw new SourceError('quota','',0,retry);
  await probe.check();
  try{
    const items=await rss(c,probe.check);
    const fresh=items.filter(item=>item.published==null||item.published>=sourceNow(c)-c.s.lookbackHours*3600000);
    return {count:new Set(fresh.map(item=>item.ref)).size,stale:items.length>0&&!fresh.length};
  }catch(error){
    if(error instanceof SourceError&&error.state==='quota'){
      await probe.check();
      const p=probe.permit();
      const detail=JSON.stringify({attempt:1,detail:error.message,region:c.s.region,mode:modeOf(c)});
      await run(db,`INSERT INTO sources SELECT ?,'rss','quota',?,?,NULL,? WHERE ${p.sql}
        ON CONFLICT(g,source) DO UPDATE SET retry=max(coalesce(retry,0),excluded.retry)`,
        g,detail,sourceNow(c),retryTime(c,error),...p.params);
    }
    throw error;
  }
}

export async function probeSource(c,key){
  const probe=authority(c);
  await probe.check();
  const {testCalls,index}=plan({...c,connections:undefined},key);
  if(!testCalls)fail(403);
  const current={...c,probe};
  const name=key.split('Mode')[0];
  try{
    const value=name==='rss'?await readFeed(current):await probeSocial(current,name,index);
    await probe.check();
    const checked=sourceNow(c);
    if(value.stale||value.expires<=checked)return {state:'stale',count:null,checked,retry:null};
    return {state:value.count?'ready':'empty',count:value.count,checked,retry:null,
      expires:value.expires??checked+c.s.lookbackHours*3600000};
  }catch(error){
    if(error?.status)throw error;
    await probe.check();
    if(error?.state==='expired')return {state:'stale',count:null,checked:sourceNow(c),retry:null};
    const state=error?.state==='quota'?'quota':error?.state==='waiting'?'restricted':'error';
    const issue=['unauthorized','forbidden'].includes(error?.issue)?error.issue:
      state==='quota'?'quota':state==='restricted'?'access':
      error?.name==='AbortError'||error?.name==='TimeoutError'?'timeout':error?.state==='busy'?'busy':'malformed';
    return {state,count:null,checked:sourceNow(c),retry:error instanceof SourceError?retryTime(c,error):null,issue};
  }
}

function permissions(c, key, connections) {
  if (key === 'mastodon') {
    const access = connections.find(o => o.key === 'mastodonMode');
    return {configured: access?.reason !== 'missing', allowed: access?.value === 'stats',
      useDefaults: false, useApprovedQueries: false};
  }
  if (isSocial(key)) {
    const checked = inspectSocial(c, key);
    return {
      configured: connections.some(o => o.key.startsWith(key + 'Mode') && o.reason !== 'missing'),
      allowed: Boolean(checked.available), useDefaults: Boolean(checked.inherited),
      useApprovedQueries: Boolean(checked.available && checked.reused)
    };
  }
  const configured = key === 'rss'
    ? (c.env.RSS_ENDPOINT ?? googleTrends) === googleTrends && /^[A-Z]{2}$/.test(c.s.region)
    : key === 'manual' || Boolean(c.s.holidays.length);
  const allowed = configured && (key !== 'rss' || c.env.DELIVERY==='mock' || c.env.SOURCE_NETWORK === 'authorized');
  return { configured, allowed, useDefaults: false, useApprovedQueries: false };
}

export async function sources(c) {
  const rows = await all(c.db, 'SELECT source,state,checked,retry,detail FROM sources WHERE g=?', c.g);
  const counts = await evidenceCounts({ ...c, s: { ...c.s, allowStale: false } });
  const connections = socialOptions(c.env,c.g);
  const mastodon = c.s.sources.includes('mastodon') && connections.some(o => o.key==='mastodonMode' && o.value==='stats')
    ? await mastodonStatus(c) : null;
  return providers.map(key => {
    const permission = permissions(c, key, connections);
    const selected = c.s.sources.includes(key);
    if(key==='mastodon')return {key, selected, ...permission, count:null, checked:mastodon?.checked??null,
      state:!permission.configured?'unconfigured':!permission.allowed?'restricted':mastodon?.state??'never',
      retry:null,inspectable:false,stale:mastodon?.state==='stale'};
    const row = rows.find(r => r.source === key);
    const sample = counts.find(r => r.source === key);
    const attempt = readAttempt(row);
    const current = attempt.mode === modeOf(c) && attempt.region === c.s.region;
    const count = isSocial(key) ? null
      : row || sample ? sample?.included ?? 0 : null;
    let state;
    if (!permission.configured) state = 'unconfigured';
    else if (!permission.allowed) state = 'restricted';
    else if (!row) state = count ? 'ready' : sample ? 'stale' : 'never';
    else if (!current) state = 'stale';
    else if (row.state === 'waiting') state = 'restricted';
    else if (row.state === 'quota') state = 'quota';
    else if (row.state !== 'active' && row.state !== 'mock') state = 'error';
    else if (attempt.expires<=c.now) state = 'stale';
    else if (attempt.received === 0) state = 'empty';
    else if (isSocial(key) ? row.checked < c.now - c.s.lookbackHours * 3600000 : !count) state = 'stale';
    else state = 'ready';
    return { key, selected, ...permission, count, state, checked: row?.checked ?? null, retry: row?.retry ?? null,
      inspectable: false, stale: Boolean(sample?.total > 0 && !sample.included) };
  });
}
