import {config,privateRole} from '../config.mjs';
import {socialNetwork} from '../connection-guard.mjs';
import {mastodonRoot,sourceGrant,sourceProfile} from '../source-access.mjs';
import {all,first,run,stmt} from '../store.mjs';
import {guard} from './social.mjs';
import {invalid,read,retryTime,sourceNow,SourceError,waiting} from './io.mjs';

const day=86400000;
const permissions=['approved','read','auto','aggregate','storage','telegram','free'];
const changed='Quyền, máy chủ hoặc lịch quét Mastodon đã thay đổi.';
const upgrade='Cần migration 0002_trend_statistics.sql để dùng thống kê Mastodon.';
const errors={waiting:'thiếu quyền tại nguồn',busy:'nguồn bận',quota:'đợi hạn mức',error:'lỗi HTTP hoặc dữ liệu',
  empty:'nguồn trả 0 hashtag',missing:'thiếu số liệu ngày',partial:'một số mục thiếu hoặc sai dữ liệu'};
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
  new TextEncoder().encode(JSON.stringify(value)))),n=>n.toString(16).padStart(2,'0')).join('');
const own=(obj,key)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.hasOwn(obj,key)?obj[key]:undefined;

export async function mastodonSchema(db){
  const row=await first(db,`SELECT count(*) n FROM sqlite_schema WHERE type='table'
    AND name IN ('mastodon_scans','mastodon_days')`);
  return row?.n===2;
}

function connection(c){
  if(!c.s.sources.includes('mastodon'))throw waiting('Nguồn Mastodon đang tắt.');
  const k=config(c.env),mock=k.mode==='mock',chat=c.g.split(':')[1];
  if(c.g!==k.bot+':'+chat||k.live&&!k.confirmedChats.includes(chat)||
     !chat.startsWith('-')&&(chat!==c.user||privateRole(k,c.user)!==c.role))throw waiting(changed);
  if(!mock&&!socialNetwork(c.env,'mastodon'))throw waiting('Chưa cấp quyền đọc mạng cho Mastodon.');
  const request=mock?c.env.SOURCE_FIXTURE:globalThis.fetch;
  if(typeof request!=='function')throw waiting('Thiếu bộ mô phỏng Mastodon.');
  const {provider}=sourceProfile(c.env,c.g,'mastodon');
  const {grant}=sourceGrant(c.env,'mastodon',provider);
  if(!permissions.every(key=>own(grant,key)===true))throw waiting('Chưa đủ quyền đọc, tổng hợp, lưu và chuyển tới nhóm.');
  const root=mastodonRoot(own(grant,'server'));
  if(!root)throw waiting('Cần địa chỉ gốc HTTPS công khai của máy chủ đã duyệt.');
  const host=new URL(root).hostname,daily=own(grant,'daily'),minutes=own(grant,'ttlMinutes');
  if(!Number.isSafeInteger(daily)||daily<1||!Number.isSafeInteger(minutes)||minutes<1||minutes>1440)
    throw waiting('Kiểm tra hạn mức ngày và hạn lưu từ 1 đến 1.440 phút.');
  const versions=c.versions??c.s.versions??{};
  const sources=versions.sources??0,region=versions.region??0;
  const scope=JSON.stringify(['tags-v1',k.mode,host,c.s.region,region,sources,daily,minutes]);
  return {scope,root,host,request,mode:k.mode,mock,daily,ttl:minutes*60000,sources,region};
}

function check(c,o){
  const current=connection(c);
  if(current.scope!==o.scope||current.request!==o.request)throw waiting(changed);
}

// Đọc và ghi đều kiểm người nhận việc và phiên bản danh sách nguồn đã áp dụng.
function permit(c,o,slot){
  const p=guard(c,'mastodon');
  const sql=p.sql+` AND EXISTS(SELECT 1 FROM members WHERE g=? AND user=? AND role=?)
    AND coalesce((SELECT max(rev) FROM settings_versions WHERE g=? AND field='region'),0)=?
    AND (SELECT max(rev) FROM settings_versions WHERE g=? AND field='sources')=?
    AND EXISTS(SELECT 1 FROM settings_versions v JOIN json_each(v.value) j
      WHERE v.g=? AND v.field='sources' AND v.rev=? AND j.value='mastodon')`;
  const params=[...p.params,c.g,c.user,c.role,c.g,o.region,c.g,o.sources,c.g,o.sources];
  if(slot==null)return {sql,params};
  return {sql:sql+` AND EXISTS(SELECT 1 FROM schedules s JOIN groups t ON t.g=s.g AND t.target_version=s.target
    WHERE s.g=? AND s.claim=? AND s.next_scan=? AND coalesce(t.topic,0)=?)`,
    params:[...params,c.g,c.scheduleClaim,slot,c.topic]};
}

// Giữ lượt trước HTTP, kể cả khi phản hồi lỗi hoặc D1 mất xác nhận.
async function reserve(c,o,slot){
  const account=await digest(['mastodon',o.mock,o.host]);
  check(c,o);
  const now=sourceNow(c),p=permit(c,o,slot),{db,g}=c;
  const [result]=await db.batch([
    stmt(db,`INSERT INTO social_calls(g,source,account,at,tag)
      SELECT ?,'mastodon',?,?,? WHERE ${p.sql}
        AND NOT EXISTS(SELECT 1 FROM social_cooldowns WHERE account=? AND retry>?)
        AND NOT EXISTS(SELECT 1 FROM social_calls WHERE source='mastodon' AND account=? AND at>?)
        AND NOT EXISTS(SELECT 1 FROM social_calls WHERE source='mastodon' AND account=? AND at>? AND g=? AND tag=?)
        AND (SELECT count(*) FROM social_calls WHERE source='mastodon' AND account=? AND at>?)<?
        AND NOT EXISTS(SELECT 1 FROM mastodon_scans WHERE g=? AND scope=? AND slot>=?) RETURNING id`,
      g,account,now,c.key,...p.params,account,now,account,now-1000,account,now-day,g,c.key,
      account,now-day,Math.min(10000,o.daily),g,o.scope,slot),
    stmt(db,`DELETE FROM social_calls WHERE id IN (SELECT id FROM social_calls
      WHERE source='mastodon' AND account=? AND at<=? LIMIT 100) AND ${p.sql}`,account,now-day,...p.params)
  ]);
  if(!result.results.length)throw waiting('Chưa quét. Kiểm tra hạn mức máy chủ, quyền hoặc mốc đã xử lý.');
  const fresh=permit(c,o,slot);
  if(!await first(db,'SELECT 1 WHERE '+fresh.sql,...fresh.params))throw waiting(changed);
  check(c,o);
  return account;
}

const integer=v=>{
  const n=typeof v==='string'&&/^\d+$/.test(v)?Number(v):v;
  return Number.isSafeInteger(n)&&n>=0?n:null;
};
function history(body,now){
  if(!Array.isArray(body)||body.length>100)throw invalid('Sai cấu trúc danh sách hashtag.');
  const days=new Map();
  let partial=false;
  for(const tag of body){
    const name=typeof tag?.name==='string'?tag.name.toLowerCase().normalize('NFC'):'';
    if(!/^[\p{L}\p{N}_][\p{L}\p{N}\p{M}_]{0,99}$/u.test(name)||
        !Array.isArray(tag.history)||!tag.history.length||tag.history.length>31){
      partial=true;continue;
    }
    for(const item of tag.history){
      const seconds=integer(item?.day),uses=integer(item?.uses),accounts=integer(item?.accounts);
      if(seconds==null||seconds%86400||seconds>now/1000||uses==null&&accounts==null){
        partial=true;continue;
      }
      if(uses==null||accounts==null)partial=true;
      days.set(name+':'+seconds,[name,seconds*1000,uses,accounts]);
    }
  }
  const state=!body.length?'empty':!days.size?'missing':partial?'partial':'ok';
  return {state,rows:[...days.values()]};
}

async function persist(c,o,slot,{rows,state}){
  const {db,g}=c,checked=sourceNow(c),expires=checked+o.ttl,ticket=crypto.randomUUID();
  const p=permit(c,o,slot);
  check(c,o);
  const [result]=await db.batch([
    stmt(db,`INSERT INTO mastodon_scans(g,scope,job,slot,checked,expires,state,ticket)
      SELECT ?,?,?,?,?,?,?,? WHERE ${p.sql} AND NOT EXISTS
        (SELECT 1 FROM mastodon_scans WHERE g=? AND scope=? AND slot>=?)`,
      g,o.scope,c.key,slot,checked,expires,state,ticket,...p.params,g,o.scope,slot),
    stmt(db,`INSERT INTO mastodon_days(g,scope,tag,day,uses,accounts,slot,checked,expires)
      SELECT m.g,m.scope,json_extract(j.value,'$[0]'),json_extract(j.value,'$[1]'),
        json_extract(j.value,'$[2]'),json_extract(j.value,'$[3]'),m.slot,m.checked,m.expires
      FROM mastodon_scans m CROSS JOIN json_each(?) j WHERE m.g=? AND m.scope=? AND m.job=? AND m.ticket=?
      ON CONFLICT(g,scope,tag,day) DO UPDATE SET uses=excluded.uses,accounts=excluded.accounts,
        slot=excluded.slot,checked=excluded.checked,
        expires=CASE WHEN mastodon_days.expires<=excluded.checked THEN excluded.expires
          ELSE min(mastodon_days.expires,excluded.expires) END
      WHERE excluded.slot>mastodon_days.slot`,JSON.stringify(rows),g,o.scope,c.key,ticket)
  ]);
  if(!result.meta.changes)throw waiting(changed);
}

const failure=e=>'Mastodon · '+(e instanceof SourceError?e.message:'Chưa xác nhận kết quả. Kiểm tra nguồn và kho dữ liệu.');
export async function mastodonScan(c){
  try{
    const match=c.scheduleClaim&&/^scan-(\d+)$/.exec(c.key);
    if(!match||c.role!=='admin')throw waiting('Chỉ quét Mastodon theo lịch đã cấp quyền.');
    const slot=Number(match[1]),o=connection(c);
    if(!Number.isSafeInteger(slot)||slot>sourceNow(c))throw waiting(changed);
    if(!await mastodonSchema(c.db))throw waiting(upgrade);
    const account=await reserve(c,o,slot);
    let result;
    try{
      const url=new URL('/api/v1/trends/tags',o.root),request=o.request;
      const body=await read(url,[o.host],{clock:()=>sourceNow(c),
        request:(href,options)=>request(href,{...options,method:'GET'})});
      result=history(body,sourceNow(c));
    }catch(e){
      if(e instanceof SourceError&&e.state==='quota')
        await run(c.db,`INSERT INTO social_cooldowns(account,retry) VALUES(?,?)
          ON CONFLICT(account) DO UPDATE SET retry=max(retry,excluded.retry)`,account,retryTime(c,e));
      result={state:e instanceof SourceError?e.state:'error',rows:[]};
    }
    await persist(c,o,slot,result);
    return 'Mastodon · '+(errors[result.state]??'đã cập nhật thống kê ngày')+'.';
  }catch(e){return failure(e)}
}

async function latest(c,o){
  const p=permit(c,o),now=sourceNow(c);
  const rows=await all(c.db,`WITH latest AS (
    SELECT * FROM mastodon_scans WHERE g=? AND scope=? AND ${p.sql} ORDER BY slot DESC LIMIT 1
  )
  SELECT m.state,m.slot,m.checked,m.expires,m.ticket,d.day,d.tag,d.uses,d.accounts,d.expires item_expiry
  FROM latest m LEFT JOIN mastodon_days d ON d.g=m.g AND d.scope=m.scope AND d.slot=m.slot AND d.expires>?
  WHERE m.expires>? ORDER BY d.day DESC,d.uses DESC,d.tag LIMIT 10`,c.g,o.scope,...p.params,now,now);
  check(c,o);
  return rows;
}

// Màn hình quản trị chỉ nhận trạng thái và thời điểm kiểm tra.
export async function mastodonStatus(c){
  try{
    const o=connection(c);
    if(!await mastodonSchema(c.db))return {state:'unconfigured'};
    const latest=await first(c.db,`SELECT checked,state,expires FROM mastodon_scans
      WHERE g=? AND scope=? ORDER BY slot DESC LIMIT 1`,c.g,o.scope);
    check(c,o);
    if(!latest)return {state:'never'};
    const state=latest.expires<=sourceNow(c)?'stale':
      ['ok','partial'].includes(latest.state)?'ready':
        latest.state==='waiting'?'restricted':['quota','empty'].includes(latest.state)?latest.state:'error';
    return {state,checked:latest.checked};
  }catch{return {state:'restricted'}}
}

export async function mastodonReport(c){
  try{
    const o=connection(c);
    if(!await mastodonSchema(c.db))throw waiting(upgrade);
    const rows=await latest(c,o),head=rows[0];
    if(!head)throw waiting('Chưa có lượt quét còn hạn của máy chủ này.');
    const until=Math.min(head.expires,...rows.map(r=>r.item_expiry??head.expires));
    if(until<=sourceNow(c))throw waiting('Dữ liệu đã hết hạn.');
    const guard={kind:'mastodon',g:c.g,topic:c.topic,mode:o.mode,scope:o.scope,
      timezone:c.s.timezone,slot:head.slot,ticket:head.ticket,until};
    const text=[(o.mock?'MÔ PHỎNG · ':'')+'Mastodon · '+o.host,
      'Thống kê của riêng máy chủ này. Tối đa 10 dòng theo ngày nguồn UTC.',
      'Thu lúc '+new Intl.DateTimeFormat('vi-VN',{timeZone:c.s.timezone,dateStyle:'short',timeStyle:'short'}).format(head.checked)+' · '+c.s.timezone,
      errors[head.state]??'',head.day==null&&['ok','partial'].includes(head.state)?'Dữ liệu ngày đã hết hạn.':'',
      ...rows.filter(r=>r.day!=null).map(r=>new Date(r.day).toISOString().slice(0,10)+' · #'+r.tag+
        ' · lượt dùng '+(r.uses??'thiếu')+' · tài khoản trong ngày '+(r.accounts??'thiếu')),
      'Một tài khoản có thể xuất hiện nhiều ngày.'].filter(Boolean).join('\n');
    return {text,guard};
  }catch(e){return {text:failure(e)}}
}

export async function validMastodon(c,g){
  try{
    const o=connection(c);
    if(g?.kind!=='mastodon'||g.g!==c.g||g.topic!==c.topic||g.mode!==o.mode||g.scope!==o.scope||g.timezone!==c.s.timezone||
      !Number.isSafeInteger(g.until)||g.until<=sourceNow(c))return false;
    const rows=await latest(c,o),head=rows[0];
    return !!head&&g.ticket===head.ticket&&g.slot===head.slot&&g.until>sourceNow(c)&&
      g.until<=Math.min(head.expires,...rows.map(r=>r.item_expiry??head.expires));
  }catch{return false}
}
