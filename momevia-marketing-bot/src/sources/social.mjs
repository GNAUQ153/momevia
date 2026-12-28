import { first, run, stmt } from '../store.mjs';
import { defaults } from '../settings.mjs';
import { SourceError, retryTime, sourceNow, waiting } from './io.mjs';
import { normalizeQuery, page, validate } from './providers.mjs';

const social=['threads','tiktok','instagram','facebook','youtube'];
const day=86400000;
const ttl=15*60000;
export const automaticPageTTL=settings=>Math.max(ttl,Math.min(day,(settings.scanMinutes??60)*60000+ttl));
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
  new TextEncoder().encode(JSON.stringify(value)))),n=>n.toString(16).padStart(2,'0')).join('');
const quota=(message,seconds=60)=>new SourceError('quota',message,seconds);
const object=value=>value!=null&&typeof value==='object'&&!Array.isArray(value);
const own=(value,key)=>object(value)&&Object.hasOwn(value,key)?value[key]:undefined;
const technical={threads:['purpose','scopes'],instagram:['graphVersion','scopes'],
  facebook:['graphVersion','scopes'],tiktok:['scopes'],youtube:[]};
const readConfig=(env,g,name,mock)=>{
  if(mock&&typeof env.SOURCE_FIXTURE!=='function')throw waiting('Chưa gắn phản hồi HTTP giả (SOURCE_FIXTURE).');
  if(!mock&&env.SOURCE_NETWORK!=='authorized')throw waiting('Mạng nguồn đang tắt (SOURCE_NETWORK).');
  const field=mock?'SOCIAL_FIXTURES':'BOT_SOCIAL';
  if(env[field]==null||env[field]==='')throw waiting('Thiếu '+field+'. Nhờ quản trị hạ tầng thiết lập.');
  let grants;
  try {grants=mock?env[field]:JSON.parse(env[field])} catch {throw waiting(field+' sai định dạng JSON.');}
  if(!object(grants))throw waiting(field+' phải là đối tượng cấu hình.');
  const group=own(grants,g);
  if(!object(group))throw waiting('Chưa có hồ sơ riêng theo bot và nhóm trong '+field+'.');
  const provider=own(group,name);
  if(!object(provider))throw waiting('Chưa có hồ sơ nguồn riêng của nhóm trong '+field+'.');
  return {provider,shared:own(own(grants,'defaults'),name)};
};

// Chỉ dùng danh sách đã duyệt của đúng kết nối cho lần xem tay.
// Nhóm đã đặt [] hoặc đang chọn chiến dịch luôn giữ nguyên lựa chọn đó.
function choicesFor(c,name,provider){
  if(name==='tiktok')return {choices:['']};
  if(name==='facebook')return {choices:provider.pages};
  const field=name==='instagram'?'hashtags':'keywords';
  const choices=c.s[field];
  const versions=c.versions??c.s.versions;
  if(provider.useApprovedQueries!==true||!versions||Object.hasOwn(versions,field)||
      c.s.campaign||c.campaignFields?.includes(field)||!Array.isArray(choices)||choices.length)
    return {choices};
  if(!Array.isArray(provider.queries)||provider.queries.length>100||
      !provider.queries.every(q=>typeof q==='string'&&q.length<=160&&normalizeQuery(q)))
    throw waiting('Kiểm tra queries đã duyệt của nhóm. Tối đa 100 mục, mỗi mục 1–160 ký tự.');
  return {choices:[...new Set(provider.queries.map(normalizeQuery))],reused:field};
}

function specification(c,name,index,auto,saved=false,connection) {
  const mock=c.env.DELIVERY==='mock';
  const {provider,shared}=connection??readConfig(c.env,c.g,name,mock);
  const {choices,reused}=choicesFor(c,name,provider);
  if(!Array.isArray(choices)||choices.length===0)throw waiting(name==='facebook'?'Thiếu danh sách pages của nhóm.':
    'Thiếu '+(name==='instagram'?'hashtags':'keywords')+' trong /settings.');
  // Mỗi lượt quét tự động lấy một mục. Luân phiên để một mục lỗi không chặn toàn danh sách.
  const slot=auto?Math.floor(c.now/(Math.max(1,c.s.scanMinutes??60)*60000))%choices.length:index-1;
  const entry=choices[slot];
  if(entry==null)throw waiting('Chọn số thứ tự đang có trong cấu hình nhóm.');
  const query=reused?entry:normalizeQuery(entry);
  const direct=name==='facebook'?entry:provider;
  if(!object(direct))throw waiting('Mục Page cần một hồ sơ riêng của nhóm.');
  const inherited=own(direct,'useDefaults')===true&&object(shared)
    ?Object.fromEntries(technical[name].filter(key=>Object.hasOwn(shared,key)).map(key=>[key,shared[key]])):{};
  const grant={...inherited,...direct};
  if(grant.approved!==true||grant.read===false)throw waiting('Chưa xác nhận quyền đọc (approved, read).');
  if(typeof grant.account!=='string'||!grant.account||typeof grant.token!=='string'||!grant.token.trim())
    throw waiting('Thiếu hoặc sai định dạng account hay token trong hồ sơ nguồn.');
  if(grant.storage!==true)throw waiting('Chưa có quyền lưu vào D1 (storage). Có thể nhập ghi chú riêng.');
  if(grant.telegram!==true)throw waiting('Chưa có quyền chuyển tới Telegram (telegram). Có thể nhập ghi chú riêng.');
  if(grant.free!==true)throw waiting('Chưa xác minh nguồn miễn phí (free). Vẫn có thể nhập tay.');
  if(!saved&&(!Number.isSafeInteger(grant.daily)||grant.daily<=0))throw quota('Cần hạn mức dương đã được duyệt (daily).');
  const spec={name,grant,query,reused,mock,region:c.s.region,index:slot+1,now:c.now,clock:()=>sourceNow(c),
    request:mock?c.env.SOURCE_FIXTURE:globalThis.fetch};
  validate(spec);
  return spec;
}

// Khóa nút với lựa chọn đã xem. Không đưa truy vấn, tài khoản hoặc thông tin xác thực vào nút.
export async function socialChoice(c,name,index){
  try{
    const o=specification(c,name,index,false);
    const key=await digest([c.g,name,o.mock,o.grant.account,o.query,o.reused,o.region,c.s.lookbackHours,o.grant.graphVersion]);
    return key.slice(0,16);
  }catch{return null}
}

// Chỉ kiểm mẫu cục bộ. Không lưu bài, không gọi nhà cung cấp thật hoặc ghi hạn mức.
export async function sampleSocial(c, name, index, check) {
  if (c.env.DELIVERY !== 'mock' || typeof c.env.SOURCE_FIXTURE !== 'function') throw waiting('Thiếu mẫu.');
  const sample = specification(c, name, index, false);
  sample.start = c.now - c.s.lookbackHours * 3600000;
  sample.reserve = check;
  sample.check = check;
  return (await page(sample)).rows.length;
}

export function inspectSocial(c,name){
  try {
    const connection=readConfig(c.env,c.g,name,c.env.DELIVERY==='mock');
    const {choices,reused}=choicesFor(c,name,connection.provider);
    const total=Array.isArray(choices)?Math.min(100,choices.length):0;
    let firstIssue, index, available=0, auto=0;
    for(let i=1;i<=Math.max(total,1);i++){
      try {
        const spec=specification(c,name,i,false,false,connection);
        index??=i;
        available++;
        if(!reused&&spec.grant.auto===true)auto++;
      } catch(error) {
        if(!(error instanceof SourceError))throw error;
        firstIssue??=error.message;
      }
    }
    return {index,available,auto,total,reused,detail:firstIssue};
  } catch(error) {
    return {detail:error instanceof SourceError?error.message:'Kiểm tra cấu trúc hồ sơ nguồn.'};
  }
}

function actor(c,readDeadline) {
  // Đọc hạn từ chính hàng đã kiểm quyền. Khi ghi vẫn dùng EXISTS trong câu lệnh ghi.
  const select=(field,from)=>readDeadline?'SELECT '+field+' AS deadline '+from:'EXISTS(SELECT 1 '+from+')';
  const now=c.env.CLOCK?.()??Date.now();
  if(c.scheduleClaim)return {
    sql:select('s.lease',`FROM schedules s JOIN members m ON m.g=s.g AND m.user=s.owner
      WHERE s.g=? AND s.owner=? AND s.claim=? AND s.lease>? AND s.scan=1
      AND (s.stop_scan=0 OR s.paused_until<=?) AND m.role='admin'`),
    params:[c.g,c.user,c.scheduleClaim,now,now]
  };
  if(!c.claim)return {sql:'1',params:[]};
  return {
    sql:select('u.due',`FROM updates u JOIN members m ON m.g=u.g AND m.user=u.user
      WHERE u.g=? AND u.user=? AND u.claim=? AND u.state='working' AND u.due>? AND m.role=?`),
    params:[c.g,c.user,c.claim,now,c.role??'']
  };
}
// Dùng lại bộ định dạng của cùng hồ sơ, không lưu thời gian, kết quả hay quyền.
const calendarFormats=new WeakMap();
function dateInGroup(settings,now){
  const zone=settings.timezone??defaults.timezone;
  let entry=calendarFormats.get(settings);
  if(entry?.zone!==zone){
    entry={zone,format:new Intl.DateTimeFormat('sv-SE',{
      year:'numeric',month:'2-digit',day:'2-digit',timeZone:zone
    })};
    calendarFormats.set(settings,entry);
  }
  return entry.format.format(now);
}
export function guard(c,name) {
  return sourceGuard(c,name,false);
}
function sourceGuard(c,name,readDeadline){
  const permit=actor(c,readDeadline);
  if(!name||name==='manual'||!(c.claim||c.scheduleClaim))return permit;
  const fields=name==='calendar'?['region','timezone','holidays']:name==='rss'?['region']:
    ['region','lookbackHours',...(name==='instagram'?['hashtags']:['threads','youtube'].includes(name)?['keywords']:[])];
  const actual=Object.fromEntries(fields.map(k=>[k,c.s[k]??defaults[k]]));
  // Hồ sơ từ getSettings luôn có phiên bản, kể cả khi nhóm chưa lưu trường nào.
  // Với giao diện đọc trực tiếp chưa có hồ sơ, truy vấn được truyền theo danh sách đã duyệt.
  const profile=c.versions??c.s.versions;
  const fallback=Object.fromEntries(fields.map(k=>[k,
    !profile&&!c.s.campaign&&['keywords','hashtags'].includes(k)?actual[k]:defaults[k]]));
  // Đối chiếu các trường thực dùng, kể cả từ khóa và hashtag của chiến dịch đang hiệu lực.
  const campaign=fields.find(k=>['keywords','hashtags'].includes(k));
  const now=c.env.CLOCK?.()??Date.now();
  // Chọn phiên bản mới nhất trước khi xét hạn hoặc trường ghi đè.
  const currentCampaign=`FROM campaigns p WHERE p.g=? AND p.name=(SELECT json_extract(value,'$') FROM settings_versions
    WHERE g=? AND field='campaign' ORDER BY rev DESC LIMIT 1)
    ORDER BY p.rev DESC LIMIT 1`;
  // Đổi múi giờ chỉ có thể ảnh hưởng ngày hết hạn sát mốc UTC và trường do chiến dịch đặt.
  const utcDay=offset=>new Date(now+offset).toISOString().slice(0,10);
  const zoneGuard=campaign?` AND (coalesce((SELECT json_extract(value,'$') FROM settings_versions
      WHERE g=? AND field='timezone' ORDER BY rev DESC LIMIT 1),?)=?
    OR (?=0 AND coalesce((SELECT json_type(p.body,?) IS NULL OR p.expires NOT BETWEEN ? AND ?
      ${currentCampaign}),1)))`:'';
  const zoneArgs=campaign?[c.g,defaults.timezone,c.s.timezone??defaults.timezone,
    Number(!!c.approvedQueryField),'$.'+campaign,utcDay(-day),utcDay(day),c.g,c.g]:[];
  const date=campaign?dateInGroup(c.s,now):'';
  const noOverride=c.approvedQueryField?` AND NOT EXISTS(
    SELECT 1 FROM settings_versions WHERE g=? AND field=?
  ) AND coalesce((SELECT p.expires<? ${currentCampaign}),1)`:'';
  const override=campaign?`(SELECT CASE WHEN p.expires>=? THEN json_extract(p.body,'$.'||field.key) END
      ${currentCampaign}),`:'';
  return {
    sql:permit.sql+` AND EXISTS(SELECT 1 FROM json_each(coalesce((
      SELECT value FROM settings_versions WHERE g=? AND field='sources' ORDER BY rev DESC LIMIT 1
    ),?)) WHERE value=?)${noOverride}${zoneGuard}
    AND NOT EXISTS(SELECT 1 FROM json_each(?) field WHERE field.value IS NOT coalesce(
      ${override}
      (SELECT json_extract(v.value,'$') FROM settings_versions v WHERE v.g=? AND v.field=field.key
        ORDER BY v.rev DESC LIMIT 1),json_extract(?,'$.'||field.key)))`,
    params:[...permit.params,c.g,JSON.stringify(defaults.sources),name,
      ...(noOverride?[c.g,c.approvedQueryField,date,c.g,c.g]:[]),...zoneArgs,JSON.stringify(actual),
      ...(campaign?[date,c.g,c.g]:[]),c.g,JSON.stringify(fallback)],
  };
}
export async function requireSource(c,name) {
  if(!(c.claim||c.scheduleClaim))return;
  const permit=sourceGuard(c,name,true);
  const row=await first(c.db,permit.sql,...permit.params);
  if(!row||row.deadline<=(c.env.CLOCK?.()??Date.now()))
    throw waiting('Nguồn, quyền hoặc lịch đã thay đổi. Xem /status, vẫn có thể nhập tay.');
}
async function reserveCall(c,o) {
  const {account,grant,name,tag}=o;
  const cap=Math.min(grant.daily,name==='threads'?2200:name==='youtube'?100:10000);
  const now=sourceNow(c);
  const permit=guard(c,name);
  const auth=' AND '+permit.sql;
  const args=permit.params;
  const reserve=stmt(c.db,`INSERT INTO social_calls(g,source,account,at,tag)
    SELECT ?,?,?,?,? WHERE
      (SELECT COUNT(*) FROM social_calls WHERE source=? AND account=? AND at>?)<?
      AND NOT EXISTS(SELECT 1 FROM social_cooldowns WHERE account=? AND retry>?)
      AND NOT EXISTS(SELECT 1 FROM social_calls WHERE source=? AND account=? AND at>?)
      AND (? IS NULL OR EXISTS(SELECT 1 FROM social_tags WHERE account=? AND tag=? AND since>?))
      ${auth} RETURNING id`,c.g,name,account,now,tag,name,account,now-day,cap,
    account,now,name,account,now-(o.started?0:1000),tag,account,tag,now-7*day,...args);
  // Ràng buộc duy nhất theo tài khoản giữ nguyên đầu cửa sổ khi hỏi lại hashtag.
  const before=tag?[stmt(c.db,`INSERT INTO social_tags(account,tag,since)
    SELECT ?,?,? WHERE (SELECT COUNT(*) FROM social_tags WHERE account=? AND since>?)<30 ${auth}
    ON CONFLICT(account,tag) DO UPDATE SET since=excluded.since WHERE since<=?`,
    account,tag,now,account,now-7*day,...args,now-7*day)]:[];
  const result=await c.db.batch([...before,reserve]);
  if(!result.at(-1).results.length){
    await o.check();
    const state=await first(c.db,`SELECT count(*) used,max(at) recent,
      (SELECT retry FROM social_cooldowns WHERE account=?) retry
      FROM social_calls WHERE source=? AND account=? AND at>?`,account,name,account,now-day);
    if(state.retry>now)throw new SourceError('quota','Tài khoản đang chờ theo yêu cầu API.',
      (state.retry-now)/1000,state.retry);
    if(state.used>=cap)throw quota('Đã đủ số lượt trong 24 giờ. Thử lại khi có lượt.');
    if(!o.started&&state.recent!=null&&state.recent>now-1000)
      throw new SourceError('busy','Vừa truy vấn tài khoản này. Chờ một giây rồi thử lại.',1);
    throw quota('Kiểm tra hạn mức hashtag trong 7 ngày rồi thử lại.');
  }
  o.started=true;
}

function output(o,result) {
  const rows=result.rows.map(row=>[
    row.title||'Xem bài tại nguồn',
    row.published==null?'Không rõ ngày đăng':new Date(row.published).toISOString(),
    row.url??'Tham chiếu hashtag '+row.id
  ].join('\n'));
  const label=o.mock?'MÔ PHỎNG · ':'';
  return [label+o.name+' · '+result.scope,'Thu lúc '+new Date(o.now).toISOString(),
    'Chỉ xem nguồn riêng. Chưa đánh giá mức phù hợp hay tăng trưởng.',
    ...rows,!rows.length?'Trang này chưa có mục phù hợp. Thử truy vấn khác.':'',
    result.full?'Phiên đã đạt giới hạn lưu dấu. Dùng /trend '+o.name+' '+o.index+' để mở phiên mới.':'',
    result.loop?'Nguồn lặp mã trang. Đã giữ kết quả, dùng /trend '+o.name+' '+o.index+' để bắt đầu lại.':'',
    result.next?'/trend '+o.name+' '+o.index+' next':''].filter(Boolean).join('\n\n');
}

// Chỉ phiên xem thủ công dùng summary cho dấu trang. Bản tự động có scope riêng.
async function pageHistory(prev,result){
  if(!prev?.cursor||!result.next)return null;
  const seen=prev.summary?JSON.parse(prev.summary):[];
  const [current,next]=await Promise.all([digest(prev.cursor),digest(result.next)]);
  if(current===next||seen.includes(next)){
    result.next=null;
    result.loop=true;
    return null;
  }
  // D1 giới hạn 2 MB mỗi hàng. Dành 4 KiB cho cột khác, gồm cursor tối đa 1.024 ký tự.
  // Chuỗi chỉ chứa dấu hex và ký tự JSON ASCII nên độ dài bằng số byte UTF-8.
  const history=JSON.stringify([...seen,current]);
  if(history.length>2_000_000-4096){
    result.next=null;
    result.full=true;
    return null;
  }
  return history;
}

async function execute(c,name,index,mode) {
  const auto=mode==='auto';
  const o=specification(c,name,index,auto,mode==='saved');
  if(o.reused){
    if(auto)return {state:'manual',detail:'Dùng /trend '+name+' để xem riêng. Quét nền cần danh sách nhóm đã áp dụng.'};
    c={...c,approvedQueryField:o.reused};
  }
  const grant=JSON.stringify(o.grant);
  const checkGrant=()=>{
    const live=specification(c,name,index,auto,mode==='saved');
    if(live.mock!==o.mock||live.reused!==o.reused||live.query!==o.query||live.region!==o.region||
        live.request!==o.request||JSON.stringify(live.grant)!==grant)
      throw waiting('Kết nối đã thay đổi. Mở lại truy vấn theo cấu hình mới.');
  };
  const checkExpiry=()=>{
    if(mode==='next'&&o.after&&prev.expires<=sourceNow(c))
      throw new SourceError('expired','Trang đang xem thuộc phiên đã hết hạn sau 15 phút. Dùng /trend '+name+' '+index+' để mở lại.');
  };
  o.check=async()=>{await requireSource(c,name);checkGrant();checkExpiry()};
  if(auto&&o.grant.auto!==true)return {state:'manual',detail:'Chỉ quét khi hỏi /trend '+name};
  o.account=await digest([o.mock,name,o.grant.account]);
  o.tag=name==='instagram'?await digest(o.query.toLowerCase()):null;
  const scope=await digest([o.account,o.query,o.region,c.s.lookbackHours,o.grant.graphVersion,
    mode==='saved'||auto?'auto':c.user]);
  let prev;
  if(mode==='saved'||mode==='next'){
    checkGrant();
    const permit=guard(c,name);
    prev=await first(c.db,`SELECT * FROM social_pages WHERE g=? AND source=? AND scope=? AND ${permit.sql}`,
      c.g,name,scope,...permit.params);
    await o.check();
    const refresh=' Dùng /trend '+name+' '+index+'.';
    if(!prev)return {state:'missing',detail:(mode==='saved'?'Chưa có bản lưu tự động cho lựa chọn này.':
      'Chưa có bản lưu phiên xem tay cho lựa chọn, vùng và khoảng thời gian hiện tại.')+refresh};
    if(prev.expires<=(c.env.CLOCK?.()??c.now))
      return {state:'expired',detail:(mode==='saved'?'Chưa có bản lưu tự động còn hạn.':
        'Trang đang xem thuộc phiên đã hết hạn sau 15 phút.')+refresh};
    if(mode==='saved')return prev.summary?{text:prev.summary,state:'saved',expires:prev.expires}:
      {state:'missing',detail:'Chưa có bản lưu tự động.'+refresh};
    if(!prev.cursor)return {state:'end',detail:'Đã xem hết kết quả.'+refresh};
  }
  if(mode==='next'){
    o.after=prev.cursor;
    o.start=prev.start;
  } else o.start=c.now-(c.s.lookbackHours??72)*3600000;
  o.reserve=()=>{checkGrant();return reserveCall(c,o)};
  let result;
  try {result=await page(o)} catch(error) {
    if(error instanceof SourceError&&error.state==='quota'&&o.started)
      await run(c.db,`INSERT INTO social_cooldowns VALUES(?,?) ON CONFLICT(account) DO UPDATE
        SET retry=MAX(retry,excluded.retry)`,o.account,retryTime(c,error));
    throw error;
  }
  const history=mode==='next'?await pageHistory(prev,result):null;
  checkGrant();
  const text=output(o,auto?{...result,next:null}:result);
  const expiry=c.now+(auto?automaticPageTTL(c.s):ttl);
  const permit=guard(c,name);
  checkExpiry();
  const saved=mode==='next'?await run(c.db,`UPDATE social_pages SET cursor=?,checked=?,expires=?,summary=?
    WHERE g=? AND source=? AND scope=? AND checked=? AND cursor=? AND start=? AND expires>?
      AND ${permit.sql}`,result.next,c.now,expiry,history,c.g,name,scope,prev.checked,
    prev.cursor,prev.start,sourceNow(c),...permit.params):
    await run(c.db,`INSERT INTO social_pages SELECT ?,?,?,?,?,?,?,? WHERE ${permit.sql}
    ON CONFLICT(g,source,scope) DO UPDATE SET cursor=excluded.cursor,checked=excluded.checked,
      expires=excluded.expires,start=excluded.start,summary=excluded.summary
    WHERE excluded.checked>=social_pages.checked`,
    c.g,name,scope,auto?null:result.next,c.now,expiry,o.start,auto?text:null,...permit.params);
  if(!saved.meta.changes)throw waiting('Quyền hoặc lịch đã thay đổi. Mở lại kết quả.');
  checkGrant();
  return {text,count:result.rows.length,index:o.index,state:o.mock?'mock':'active',detail:'Xem riêng /trend '+name+' '+o.index+
    (auto?' saved':'')+' · Dùng /analyze với mô tả do đội tự viết.'};
}

export function isSocial(name) { return social.includes(name) }
export async function socialResult(c,name,index=1,mode='auto') {
  try {
    return await execute(c,name,index,mode);
  } catch(e) {
    const error=e instanceof SourceError?e:new SourceError('error','Kiểm tra mạng, cấu hình API và thử lại.');
    return {state:error.state,detail:error.message,waitSeconds:error.waitSeconds,retryAt:retryTime(c,error)};
  }
}

// Nguồn khác nhau có hợp đồng và sổ lượt riêng. Mỗi tác vụ tự kiểm quyền
// khi đến lượt. Hai HTTP phụ thuộc của Instagram vẫn nằm trong cùng tác vụ.
export async function runSocialBatch(c,names,checkSocial){
  const pending=[...new Set(names.filter(isSocial))];
  const results=new Map(pending.map(name=>[name,null]));
  async function consumeSource(){
    while(pending.length){
      const name=pending.shift();
      try{
        results.set(name,await checkSocial(c,name,1,'auto'));
      }catch{
        // Ghi trạng thái D1 có thể thất bại sau khi API đã xử lý yêu cầu.
        results.set(name,{state:'error',detail:'Chưa xác nhận trạng thái nguồn. Xem /status trước khi quét lại.'});
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(3,pending.length)},consumeSource));
  return results;
}

export async function compactSocial(c) {
  await c.db.batch([
    stmt(c.db,'DELETE FROM social_pages WHERE g=? AND expires<=?',c.g,c.now),
    stmt(c.db,'DELETE FROM social_calls WHERE id IN (SELECT id FROM social_calls WHERE at<=? LIMIT 100)',c.now-day),
    stmt(c.db,'DELETE FROM social_tags WHERE rowid IN (SELECT rowid FROM social_tags WHERE since<=? LIMIT 100)',c.now-7*day)
  ]);
}
