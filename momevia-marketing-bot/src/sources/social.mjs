import { all, first, run, stmt } from '../store.mjs';
import { config } from '../config.mjs';
import { connectionGuard, socialNetwork } from '../connection-guard.mjs';
import { sourceProfile, sourceGrant, useApprovedQueries } from '../source-access.mjs';
import { scheduleTime } from '../schedule.mjs';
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
const readConfig=(env,g,name,mock)=>{
  if(mock&&typeof env.SOURCE_FIXTURE!=='function')throw waiting('Chưa gắn phản hồi HTTP giả (SOURCE_FIXTURE).');
  if(!mock&&!socialNetwork(env,name))throw waiting('Mạng nguồn đang tắt. Kiểm tra quyền kết nối của nhóm.');
  return sourceProfile(env,g,name);
};

// Chỉ dùng danh sách đã duyệt của đúng kết nối cho lần xem tay.
// Nhóm đã đặt [] hoặc đang chọn chiến dịch luôn giữ nguyên lựa chọn đó.
function choicesFor(c,name,provider){
  if(name==='tiktok')return {choices:['']};
  if(name==='facebook')return {choices:provider.pages};
  const field=name==='instagram'?'hashtags':'keywords';
  const choices=c.s[field];
  const versions=c.versions??c.s.versions;
  if(!useApprovedQueries(provider)||!versions||Object.hasOwn(versions,field)||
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
  const {grant,inherited}=sourceGrant(c.env,name,direct,shared,slot+1);
  if(grant.approved!==true||grant.read!==true)throw waiting('Chưa xác nhận quyền đọc, lưu và chuyển tới nhóm.');
  if(![grant.account,grant.token].every(value=>typeof value==='string'&&value.trim()&&!/[\r\n\0]/.test(value)))
    throw waiting('Thiếu hoặc sai định dạng account hay token trong hồ sơ nguồn.');
  if(grant.storage!==true)throw waiting('Chưa có quyền lưu vào D1 (storage). Có thể nhập ghi chú riêng.');
  if(grant.telegram!==true)throw waiting('Chưa có quyền chuyển tới Telegram (telegram). Có thể nhập ghi chú riêng.');
  if(grant.free!==true)throw waiting('Chưa xác minh nguồn miễn phí (free). Vẫn có thể nhập tay.');
  if(!Number.isSafeInteger(grant.daily)||grant.daily<=0)throw quota('Cần hạn mức dương đã được duyệt (daily).');
  if(saved&&(grant.auto!==true||reused))throw waiting('Cần quyền quét tự động để đọc trang đã lưu.');
  if(grant.ttlMinutes!=null&&(!Number.isSafeInteger(grant.ttlMinutes)||grant.ttlMinutes<=0))
    throw waiting('Thời hạn lưu của nguồn không hợp lệ.');
  const spec={name,grant,inherited,query,reused,mock,region:c.s.region,index:slot+1,now:c.now,clock:()=>sourceNow(c),
    request:mock?c.env.SOURCE_FIXTURE:globalThis.fetch};
  validate(spec);
  return spec;
}

// Không dùng văn bản Telegram để lấy số liệu. Phiên bản tài khoản, mục đích,
// truy vấn, Page, chế độ và chiến dịch nằm trong phạm vi đã băm, không chứa token.
function pageScope(c,o,session){
  const v=c.versions??c.s.versions??{};
  const {account,graphVersion,purpose,ttlMinutes}=o.grant;
  return digest(['social-v3',config(c.env).mode,o.name,account,o.query,o.region,o.index,
    o.grant.scopes,o.grant.queries,o.grant.regions,o.grant.daily,
    graphVersion,purpose,ttlMinutes,session,c.s.lookbackHours,c.s.campaign,c.campaignVersion,
    v.campaign,v.sources,v.region,v.lookbackHours,
    o.name==='instagram'?v.hashtags:['threads','youtube'].includes(o.name)?v.keywords:null]);
}
function aggregateAllowed(o){
  return !o.reused&&o.grant.auto===true&&o.grant.aggregate===true&&o.grant.read===true&&
    (o.name!=='youtube'||o.grant.archiveGrant===true&&o.grant.derivedMetrics===true);
}
const lifetime=(c,o,auto)=>Math.min(auto?automaticPageTTL(c.s):ttl,(o.grant.ttlMinutes??1440)*60000);
export const socialStatsSchema=async db=>!!await first(db,
  "SELECT 1 FROM sqlite_schema WHERE type='table' AND name='social_stats'");

function socialGuard(c,entries){
  return {kind:'social',g:c.g,topic:c.topic,mode:config(c.env).mode,
    until:Math.min(...entries.map(e=>e.expires)),entries};
}
export async function validSocialGuard(c,token){
  if(!Array.isArray(token.entries)||!token.entries.length)return false;
  for(const entry of token.entries){
    const {name,index,scope,auto,aggregate,checked,expires}=entry;
    if(!social.includes(name)||!c.s.sources.includes(name)||expires<=sourceNow(c))return false;
    try{
      const o=specification(c,name,index,false,auto);
      if(aggregate&&!aggregateAllowed(o)||auto&&o.grant.auto!==true||
         checked+lifetime(c,o,auto)<expires||entry.user&&entry.user!==c.user||
         scope!==await pageScope(c,o,auto?'auto':c.user))return false;
    }catch{return false}
  }
  return true;
}

const socialLabels={threads:'Threads',facebook:'Facebook Page',instagram:'Instagram',tiktok:'TikTok Discovery',youtube:'YouTube'};
export async function socialStats(c){
  const lines=[(c.env.DELIVERY==='mock'?'MÔ PHỎNG · ':'')+'Mẫu mạng xã hội · lượt tự động gần nhất còn hạn'];
  const entries=[],enabled=social.filter(name=>c.s.sources.includes(name));
  if(!enabled.length)return {text:'Chưa chọn nguồn xã hội. Vẫn soạn được bài cho cả bốn kênh.'};
  if(!await socialStatsSchema(c.db))return {text:'Thống kê xã hội cần migration 0002_trend_statistics.sql.'};
  const rows=await all(c.db,`SELECT source,idx,scope,sample_size,expires,max(checked) checked
    FROM social_stats WHERE g=? AND expires>? AND checked<=?
    GROUP BY source,idx,scope ORDER BY checked DESC`,c.g,c.now,c.now);
  for(const name of enabled){
    const label=socialLabels[name];
    let shown=false;
    const seen=new Set();
    for(const row of rows){
      if(row.source!==name||seen.has(row.idx))continue;
      const entry={name,index:row.idx,scope:row.scope,auto:true,aggregate:true,checked:row.checked,expires:row.expires};
      if(!await validSocialGuard(c,{entries:[entry]}))continue;
      seen.add(row.idx);
      shown=true;
      entries.push(entry);
      const what=name==='facebook'?'Page':name==='tiktok'?'vùng '+c.s.region+' · 7 ngày · lựa chọn':'truy vấn';
      lines.push(label+' · '+what+' '+row.idx+' · mẫu '+row.sample_size+'/5 · '+scheduleTime(c.s,row.checked));
    }
    if(!shown){
      let why;
      try{
        const o=specification(c,name,1,false);
        why=aggregateAllowed(o)?'chưa quét đúng phạm vi hoặc mẫu hết hạn':
          o.grant.auto!==true||o.reused?'chỉ xem tay':'thiếu quyền tổng hợp'+
          (name==='youtube'?' hoặc quyền lưu và tính chỉ số dẫn xuất':'');
      }catch(e){why=e instanceof SourceError?e.message:'thiếu quyền đọc'}
      lines.push(label+' · '+why+'.');
    }
  }
  lines.push('Mỗi mẫu chỉ tính các mục hợp lệ trong một trang. Không có tổng số bài, lượt xem, chia sẻ, tiếp cận hoặc chuyển đổi.');
  return {text:lines.join('\n'),guard:entries.length?socialGuard(c,entries):undefined};
}

// Khóa nút với lựa chọn đã xem. Không đưa truy vấn, tài khoản hoặc thông tin xác thực vào nút.
export async function socialChoice(c,name,index){
  try{
    const o=specification(c,name,index,false);
    const key=await pageScope(c,o,'button-'+c.g);
    return key.slice(0,16);
  }catch{return null}
}

export function inspectSocial(c,name){
  try {
    const connection=readConfig(c.env,c.g,name,c.env.DELIVERY==='mock');
    const {choices,reused}=choicesFor(c,name,connection.provider);
    const total=Array.isArray(choices)?Math.min(100,choices.length):0;
    let firstIssue, index, inherited=false,available=0, auto=0;
    for(let i=1;i<=Math.max(total,1);i++){
      try {
        const spec=specification(c,name,i,false,false,connection);
        if(spec.inherited)inherited=true;
        index??=i;
        available++;
        if(!reused&&spec.grant.auto===true)auto++;
      } catch(error) {
        if(!(error instanceof SourceError))throw error;
        firstIssue??=error.message;
      }
    }
    return {index,available,auto,total,reused,inherited,detail:firstIssue};
  } catch(error) {
    return {detail:error instanceof SourceError?error.message:'Kiểm tra cấu trúc hồ sơ nguồn.'};
  }
}

function actor(c,readDeadline) {
  // Đọc hạn từ chính hàng đã kiểm quyền. Khi ghi vẫn dùng EXISTS trong câu lệnh ghi.
  const select=(field,from)=>readDeadline?'SELECT '+field+' AS deadline '+from:'EXISTS(SELECT 1 '+from+')';
  const now=c.env.CLOCK?.()??Date.now();
  const access=connectionGuard(c);
  if(c.scheduleClaim)return {
    sql:select('s.lease',`FROM schedules s JOIN members m ON m.g=s.g AND m.user=s.owner
      JOIN groups t ON t.g=s.g AND s.target=t.target_version
      WHERE s.g=? AND s.owner=? AND s.claim=? AND s.lease>? AND s.scan=1
      AND coalesce(t.topic,0)=? AND 'scan-'||s.next_scan=?
      AND (s.stop_scan=0 OR s.paused_until<=?) AND m.role='admin' AND (${access.sql})`),
    params:[c.g,c.user,c.scheduleClaim,now,c.topic??0,c.key,now,...access.params]
  };
  if(!c.claim)return {sql:'1',params:[]};
  return {
    sql:select('u.due',`FROM updates u JOIN members m ON m.g=u.g AND m.user=u.user
      WHERE u.g=? AND u.user=? AND u.claim=? AND u.state='working' AND u.due>? AND m.role=? AND (${access.sql})`),
    params:[c.g,c.user,c.claim,now,c.role??'',...access.params]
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
  if(c.probe)return c.probe.permit();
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
    if(c.probe&&c.now+lifetime(c,o,false)<=sourceNow(c))
      throw new SourceError('expired','Đã hết thời hạn thử nguồn.');
    if(mode==='next'&&o.after&&prev.expires<=sourceNow(c))
      throw new SourceError('expired','Trang đang xem thuộc phiên đã hết hạn sau 15 phút. Dùng /trend '+name+' '+index+' để mở lại.');
  };
  o.check=async()=>{
    if(c.probe)await c.probe.check();
    else await requireSource(c,name);
    checkGrant();
    checkExpiry();
  };
  if(auto&&o.grant.auto!==true)return {state:'manual',detail:'Chỉ quét khi hỏi /trend '+name};
  o.account=await digest([o.mock,name,o.grant.account]);
  o.tag=name==='instagram'?await digest(o.query.toLowerCase()):null;
  const automatic=mode==='saved'||auto;
  const scope=await pageScope(c,o,automatic?'auto':c.user);
  const permission=(checked,expires)=>socialGuard(c,[{name,index:o.index,scope,checked,expires,
    auto:automatic,...(!automatic?{user:c.user}:{})}]);
  const collect=auto&&c.scheduleClaim&&aggregateAllowed(o)&&await socialStatsSchema(c.db);
  if(collect&&await first(c.db,'SELECT 1 FROM social_stats WHERE g=? AND source=? AND scope=? AND job=?',
    c.g,name,scope,c.key))return {state:o.mock?'mock':'active',detail:'Đã chốt mẫu trong lượt quét này.'};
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
    if(prev.expires<=sourceNow(c)||prev.expires>prev.checked+lifetime(c,o,automatic))
      return {state:'expired',detail:(mode==='saved'?'Chưa có bản lưu tự động còn hạn.':
        'Trang đang xem thuộc phiên đã hết hạn sau 15 phút.')+refresh};
    if(mode==='saved')return prev.summary?{text:prev.summary,state:'saved',expires:prev.expires,
      guard:permission(prev.checked,prev.expires)}:
      {state:'missing',detail:'Chưa có bản lưu tự động.'+refresh};
    if(!prev.cursor)return {state:'end',detail:'Đã xem hết kết quả.'+refresh};
  }
  if(mode==='next'){
    o.after=prev.cursor;
    o.start=prev.start;
  } else o.start=c.now-(c.s.lookbackHours??72)*3600000;
  o.reserve=async()=>{
    if(c.probe)await o.check();
    checkGrant();
    return reserveCall(c,o);
  };
  let result;
  try {result=await page(o)} catch(error) {
    if(error instanceof SourceError&&error.state==='quota'&&o.started){
      if(c.probe)await o.check();
      const allow=c.probe?guard(c,name):{sql:'1',params:[]};
      await run(c.db,`INSERT INTO social_cooldowns SELECT ?,? WHERE ${allow.sql} ON CONFLICT(account) DO UPDATE
        SET retry=MAX(retry,excluded.retry)`,o.account,retryTime(c,error),...allow.params);
    }
    throw error;
  }
  // Thử kết nối không lưu trang, con trỏ hay mẫu tự động.
  if(c.probe)return {count:result.rows.length,stale:result.stale,expires:c.now+lifetime(c,o,false)};
  const history=mode==='next'?await pageHistory(prev,result):null;
  checkGrant();
  const text=output(o,auto?{...result,next:null}:result);
  const expiry=c.now+lifetime(c,o,auto);
  if(expiry<=sourceNow(c))throw waiting('Phản hồi đã quá hạn lưu.');
  const permit=guard(c,name);
  checkExpiry();
  const savePage=mode==='next'?stmt(c.db,`UPDATE social_pages SET cursor=?,checked=?,expires=?,summary=?
    WHERE g=? AND source=? AND scope=? AND checked=? AND cursor=? AND start=? AND expires>?
      AND ${permit.sql}`,result.next,c.now,expiry,history,c.g,name,scope,prev.checked,
    prev.cursor,prev.start,sourceNow(c),...permit.params):
    stmt(c.db,`INSERT INTO social_pages SELECT ?,?,?,?,?,?,?,? WHERE ${permit.sql}
    ON CONFLICT(g,source,scope) DO UPDATE SET cursor=excluded.cursor,checked=excluded.checked,
      expires=excluded.expires,start=excluded.start,summary=excluded.summary
    WHERE excluded.checked>=social_pages.checked`,
    c.g,name,scope,auto?null:result.next,c.now,expiry,o.start,auto?text:null,...permit.params);
  // Chỉ chốt kích thước mẫu trong cùng giao dịch với trang tự động vừa được phép ghi.
  const saved=collect?(await c.db.batch([savePage,stmt(c.db,`INSERT OR IGNORE INTO social_stats
      (g,source,scope,job,checked,expires,idx,sample_size)
      SELECT ?,?,?,?,?,?,?,? WHERE changes()>0 AND ${permit.sql}
      AND EXISTS(SELECT 1 FROM social_pages WHERE g=? AND source=? AND scope=? AND checked=? AND expires=?)`,
      c.g,name,scope,c.key,c.now,expiry,o.index,result.rows.length,...permit.params,c.g,name,scope,c.now,expiry)]))[0]:
    await savePage.run();
  if(!saved.meta.changes)throw waiting('Quyền hoặc lịch đã thay đổi. Mở lại kết quả.');
  checkGrant();
  return {text,guard:permission(c.now,expiry),count:result.rows.length,index:o.index,state:o.mock?'mock':'active',detail:'Xem riêng /trend '+name+' '+o.index+
    (auto?' saved':'')+' · Dùng /analyze với mô tả do đội tự viết.'};
}

export function isSocial(name) { return social.includes(name) }
export async function probeSocial(c,name,index){
  if(!c.probe||!isSocial(name))throw waiting('Chưa xác nhận quyền thử nguồn.');
  return execute(c,name,index,'first');
}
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
    ...(await socialStatsSchema(c.db)?[stmt(c.db,'DELETE FROM social_stats WHERE rowid IN (SELECT rowid FROM social_stats WHERE g=? AND expires<=? LIMIT 100)',c.g,c.now)]:[]),
    stmt(c.db,'DELETE FROM social_pages WHERE g=? AND expires<=?',c.g,c.now),
    stmt(c.db,'DELETE FROM social_calls WHERE id IN (SELECT id FROM social_calls WHERE at<=? LIMIT 100)',c.now-day),
    stmt(c.db,'DELETE FROM social_tags WHERE rowid IN (SELECT rowid FROM social_tags WHERE since<=? LIMIT 100)',c.now-7*day)
  ]);
}
