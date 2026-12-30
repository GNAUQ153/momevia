import { all, button, run, stmt } from '../store.mjs';
import { config } from '../config.mjs';
import {socialNetwork} from '../connection-guard.mjs';
import { available } from '../exposure.mjs';
import { compact, fold, reference, retryTime, sourceNow, SourceError, waiting } from './io.mjs';
import { rss } from './rss.mjs';
import {checkpoint,modeOf,reload,rssBatch,rssGuard,snapshot} from './rss-buffer.mjs';
import {trendJob,previousRun,pendingJob,newsKeys,trendBatch} from '../trend-store.mjs';
import {findEvidence} from './search.mjs';
import {mastodonScan} from './mastodon.mjs';
import { automaticPageTTL, compactSocial, inspectSocial, socialChoice, isSocial, socialResult, guard, requireSource, runSocialBatch } from './social.mjs';

const labels={rss:'Google Trends',calendar:'Lịch dịp',manual:'Đội gửi',threads:'Threads',
  tiktok:'TikTok',instagram:'Instagram',facebook:'Facebook',youtube:'YouTube'};
const states={active:'đang hoạt động',mock:'mô phỏng',error:'tạm lỗi',quota:'hết hạn mức',waiting:'chờ quyền',manual:'theo yêu cầu',
  busy:'tạm quá tải',missing:'thiếu bản lưu',expired:'hết hạn',end:'hết trang'};
const hour=3600000;

function dayInGroup(c,time=c.now){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:c.s.timezone??'Asia/Ho_Chi_Minh',
    year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(time);
  const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return Date.UTC(+v.year,+v.month-1,+v.day);
}
function occasions(c) {
  const today=dayInGroup(c);
  return (c.s.holidays??[]).flatMap(({date,title,remindDays})=>{
    const days=(Date.parse(date)-today)/86400000;
    if (days<0 || (Array.isArray(remindDays)?!remindDays.includes(days):days>30)) return [];
    return [{source:'calendar',kind:'season',title:compact(title),event_date:date,
      scope:'Dịp theo lịch nhóm · '+date,region:c.s.region,ref:JSON.stringify([date,title])}];
  });
}
// Mỗi ref đã thu là mốc bền. Khi đổi danh sách, chỉ xét lại các dịp còn hợp lệ.
async function calendarBatch(c,items,size) {
  const today=dayInGroup(c);
  const seen=new Map();
  if(items.length>size){
    const rows=await all(c.db,`SELECT ref,last_seen FROM evidence
      WHERE g=? AND source='calendar' AND ref IN (SELECT value FROM json_each(?))`,
      c.g,JSON.stringify(items.map(i=>i.ref)));
    for(const row of rows)if(dayInGroup(c,row.last_seen)===today)seen.set(row.ref,row.last_seen);
  }
  const pending=items.filter(i=>!seen.has(i.ref)).length;
  items.sort((a,b)=>Number(seen.has(a.ref))-Number(seen.has(b.ref)) ||
    a.event_date.localeCompare(b.event_date) || (seen.get(a.ref)??0)-(seen.get(b.ref)??0) ||
    a.ref.localeCompare(b.ref));
  return {distinct:items.slice(0,Math.min(size,pending||size)),remaining:Math.max(0,pending-size)};
}

function save(c,item) {
  const {source,ref,title,kind,scope,region,published,url,metric,unit,language,event_date}=item;
  // Ref giữ bài gốc, topic chỉ dùng gộp khi xem. Không làm mới tuổi một bài thiếu ngày đăng.
  const topic=JSON.stringify([kind,region??null,event_date??null,fold(title)||title]);
  const permit=source==='rss'?rssGuard(c):guard(c,source);
  const firstMetric=Object.hasOwn(item,'firstMetric')?item.firstMetric:metric??null;
  // Giữ ref và id của hàng đã tồn tại. Khi hai chế độ trùng ref, cấp khóa riêng cho hàng mới.
  const simulated=scope.includes('MÔ PHỎNG');
  const prefix=simulated?'mock:':'rss:';
  const refSQL=source==='rss'?`coalesce((SELECT ref FROM evidence WHERE g=? AND source='rss'
    AND ref IN (?,?) AND title=? AND (scope LIKE '%MÔ PHỎNG%')=? LIMIT 1),?)`:'?';
  const refs=source==='rss'?[c.g,item.legacyRef,prefix+item.legacyRef,item.legacyTitle??title,Number(simulated),prefix+ref]:[ref];
  const newer=`excluded.metric IS NOT NULL AND (evidence.metric IS NULL
    OR excluded.metric_at>=coalesce(evidence.metric_at,evidence.last_seen))`;
  // Nhiều ghi chú cho một URL cùng giữ chủ đề và trạng thái tách của tham chiếu đầu tiên.
  return stmt(c.db,`INSERT INTO evidence(g,source,ref,topic,detached,title,search,url,kind,scope,published,
    collected,last_seen,region,language,metric,unit,event_date,first_metric,first_unit,metric_at)
    SELECT ?,?,${refSQL},coalesce(old.topic,?),coalesce(old.detached,0),?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?
    FROM (SELECT 1) LEFT JOIN
      (SELECT topic,detached FROM evidence WHERE g=? AND source='manual' AND url=? ORDER BY id LIMIT 1) old
    ON 1 WHERE ${permit.sql}
    ON CONFLICT(g,source,ref) DO UPDATE SET last_seen=MAX(last_seen,excluded.last_seen),
      first_metric=CASE WHEN excluded.collected<collected THEN excluded.first_metric ELSE first_metric END,
      first_unit=CASE WHEN excluded.collected<collected THEN excluded.first_unit ELSE first_unit END,
      collected=MIN(collected,excluded.collected),
      metric=CASE WHEN ${newer} THEN excluded.metric ELSE metric END,
      unit=CASE WHEN ${newer} THEN excluded.unit ELSE unit END,
      metric_at=CASE WHEN ${newer} THEN excluded.metric_at ELSE metric_at END RETURNING id`,
    c.g,source,...refs,topic,title,fold(title),url??null,kind,scope,published??null,
    item.collected??c.now,item.lastSeen??c.now,region??null,language??null,metric??null,unit??null,event_date??null,
    firstMetric,firstMetric==null?null:unit??null,metric==null?null:item.metricAt??c.now,
    c.g,source==='manual'?url??null:null,...permit.params);
}

function view(c,row) {
  const {id,source,title,url,published,collected,kind,scope,region,language,metric,unit,event_date}=row;
  const ageHours=Math.max(0,(c.now-(published??collected))/hour);
  const stale=kind!=='season' && ageHours>(c.s.lookbackHours??72);
  return {id,source,title,url,published,collected,kind,scope,region,language,metric,unit,
    eventDate:event_date,ageHours,stale,identityId:row.identity_id??id,lastSeen:row.last_seen,
    firstMetric:row.first_metric,firstUnit:row.first_unit,metricAt:row.metric_at,
    detached:!!row.detached,simulated:source==='rss'&&scope.includes('MÔ PHỎNG'),
    future:published!=null&&published>c.now,
    daysUntil:event_date?(Date.parse(event_date)-dayInGroup(c))/86400000:null};
}
const bareLink='Liên kết đội gửi · cần bổ sung mô tả';
function counts(item,total,links,notes,countsComplete){
  const providerCount=Number(item.source==='rss'&&!item.simulated);
  return {total,linkCount:links,noteCount:notes,providerCount,
    independentCount:links+providerCount,countsComplete};
}
function group(c,rows,complete) {
  const groups=new Map();
  for(const row of rows) {
    const item=view(c,row);
    // Không gộp hai URL trần chỉ vì chúng có cùng lời nhắc nhập mô tả.
    const separate=row.detached||row.source==='rss'||row.anchor_title===bareLink;
    const key=separate?item.identityId:JSON.stringify([row.source,row.topic,row.anchor_title]);
    if(!groups.has(key))groups.set(key,{...item,provenance:[]});
    groups.get(key).provenance.push(item);
  }
  return [...groups.values()].map(item=>{
    const links=new Set(),notes=item.provenance.filter(p=>p.source==='manual'&&!p.url);
    for(const p of item.provenance)if(p.source==='manual'&&p.url)links.add(p.identityId);
    return {...item,...counts(item,item.provenance.length,links.size,notes.length,complete)};
  });
}

// Giữ từng ghi chú khi mở lại, nhưng mọi ghi chú cùng URL chỉ có một định danh.
const identity=`CASE WHEN e.source='manual' AND e.url IS NOT NULL THEN
  (SELECT min(id) FROM evidence WHERE g=e.g AND source='manual' AND url=e.url)
  ELSE e.id END AS identity_id,
  CASE WHEN e.source='manual' AND e.url IS NOT NULL THEN
    (SELECT title FROM evidence WHERE g=e.g AND source='manual' AND url=e.url ORDER BY id LIMIT 1)
  ELSE e.title END AS anchor_title`;

function evidenceFilters(c,enabled){
  const dates=enabled.includes('calendar')?occasions(c).map(i=>i.ref):[];
  const excluded=(c.s.exclude??[]).map(fold).filter(Boolean);
  const rssEnabled=enabled.includes('rss');
  const regional=rssEnabled?{sql:"(e.source!='rss' OR e.region=?)",params:[c.s.region??null]}:null;
  const calendar=enabled.includes('calendar')?{
    sql:"(e.source!='calendar' OR e.ref IN (SELECT value FROM json_each(?)))",params:[JSON.stringify(dates)]}:null;
  const mode=rssEnabled?"(e.source!='rss' OR (e.scope LIKE '%MÔ PHỎNG%')=?)":null;
  return {dates,excluded,steps:[
    {sql:'e.source IN (SELECT value FROM json_each(?))',params:[JSON.stringify(enabled)]},
    regional,calendar,mode?{sql:mode,params:[Number(modeOf(c)==='mock')]}:null,
    c.s.allowStale===false?{sql:"(e.kind='season' OR coalesce(e.published,e.collected)>=?)",
      params:[c.now-(c.s.lookbackHours??72)*hour]}:null,
    excluded.length?{sql:'NOT EXISTS (SELECT 1 FROM json_each(?) WHERE instr(e.search,value)>0)',
      params:[JSON.stringify(excluded)]}:null
  ]};
}

export async function list(c,{source,query,limit=20,auto=false}={}) {
  if(source==='rss'&&!c.s.sources.includes('rss'))return [];
  const enabled=(source?[source]:c.s.sources).filter(s=>Object.hasOwn(labels,s)&&!isSocial(s));
  if (!enabled.length || limit<=0)return [];
  const {dates,excluded,steps}=evidenceFilters(c,enabled);
  // Đưa tất cả điều kiện lọc vào D1 trước giới hạn để Cron không phải chờ người dùng bấm tiếp.
  const where=['e.g=?'],args=[c.g];
  for(const step of steps.filter(Boolean)){
    where.push(step.sql);
    args.push(...step.params);
  }
  if(auto&&c.s.dedupHours>0){
    const unseen=available(c);
    where.push(unseen.sql);
    args.push(...unseen.params);
  }
  const term=fold(query);
  const priority=dates.length?'e.event_date IS NULL,e.event_date,':'';
  const rows=await findEvidence(c.db,where,args,priority,term,identity);
  const complete=rows.length<200&&!term&&!(auto&&c.s.dedupHours>0)&&!excluded.length&&c.s.allowStale!==false;
  return group(c,rows,complete).slice(0,Math.min(100,limit));
}

async function related(c,id,page,pageSize){
  if(!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(page)||page<1||
      !Number.isSafeInteger((page-1)*pageSize))return null;
  // Nếu đã tách thì chỉ lấy cùng tham chiếu, kể cả khi có nhiều bài tách riêng cùng chủ đề.
  const rows=await all(c.db,`WITH candidates AS MATERIALIZED (
    SELECT e.*, ${identity} FROM evidence a JOIN evidence e
      ON e.g=a.g AND e.topic=a.topic AND e.detached=a.detached AND e.source=a.source
    WHERE a.g=? AND a.id=? AND a.source IN ('manual','calendar','rss')
      AND (a.source!='rss' OR e.id=a.id)
      AND (a.source!='rss' OR (?=1 AND a.region=? AND (a.scope LIKE '%MÔ PHỎNG%')=?))
      AND (a.detached=0 OR e.id=a.id OR (a.source='manual' AND e.url=a.url))
  ), matches AS (
    SELECT e.* FROM candidates e JOIN candidates a ON a.id=?
      AND e.anchor_title=a.anchor_title
      AND (a.anchor_title<>? OR a.identity_id=e.identity_id)
  ), totals AS (
    SELECT count(*) total,count(DISTINCT CASE WHEN source='manual' AND url IS NOT NULL THEN identity_id END) links,
      sum(source='manual' AND url IS NULL) notes FROM matches
  )
  SELECT * FROM matches CROSS JOIN totals ORDER BY id=? DESC,id ASC LIMIT ? OFFSET ?`,
    c.g,id,Number(c.s.sources?.includes('rss')??false),c.s.region??null,
    Number(modeOf(c)==='mock'),id,bareLink,id,pageSize,(page-1)*pageSize);
  if(!rows.length)return null;
  const {total,links,notes}=rows[0],provenance=rows.map(row=>view(c,row));
  return {provenance,...counts(provenance[0],total,links,notes,true),
    page,pageSize,pages:Math.ceil(total/pageSize)};
}
export const evidencePage=(c,id,page=1)=>related(c,id,page,5);

export async function findItem(c,id) {
  const data=await related(c,id,1,64);
  return data?{...data.provenance[0],...data}:null;
}
export async function split(c,id) {
  if(!['admin','editor'].includes(c.role))return 'Nhờ biên tập viên tách chủ đề. Bạn vẫn có thể lưu riêng ý tưởng.';
  if(!Number.isSafeInteger(id))return 'Chọn lại nguồn trong nhóm.';
  const permit=guard(c);
  const result=await run(c.db,`UPDATE evidence SET detached=1 WHERE g=? AND (id=? OR
    (source='manual' AND url=(SELECT url FROM evidence WHERE g=? AND source='manual' AND id=?)))
    AND ${permit.sql}`,c.g,id,c.g,id,...permit.params);
  return result.meta.changes?'Đã tách nguồn. Xem lại bằng /trends.':'Không tìm thấy nguồn trong nhóm.';
}
export async function manual(c,text) {
  const addresses=/\b(?:https?|file|ftp):\/\/\S+/giu;
  const raw=text.match(addresses)?.[0]?.replace(/[.,;:!?…]+$/u,'').replace(/\)$/,v=>
    text.match(addresses)[0].includes('(')?v:'');
  const url=reference(raw);
  const note=compact(text.replace(addresses,' ')).normalize('NFC');
  const title=note||(url?bareLink:'Cần bổ sung mô tả hoặc liên kết HTTPS công khai');
  const scope='Đội gửi · chưa đọc trang hoặc xác minh nội dung'+(raw&&!url?' · đã bỏ URL không phù hợp':'');
  const item={source:'manual',kind:'manual',title,url,scope,ref:JSON.stringify([url,title])};
  const result=await save(c,item).first();
  if(!result)throw Error('Không còn quyền ghi hoặc việc đã hết hạn.');
  return findItem(c,result.id);
}
const attemptPrefix='{"attempt":1,';
export function readAttempt(row){
  if(row?.detail?.startsWith(attemptPrefix)){
    try {return JSON.parse(row.detail)} catch {}
  }
  return {detail:row?.detail??''};
}

function record(c,source,state,detail,retry=null,info={}) {
  const success=['active','mock'].includes(state)?c.now:null;
  const permit=source==='rss'?rssGuard(c):guard(c,source);
  // Khi quét RSS chồng nhau, một phản hồi thành công không được rút ngắn thời gian chờ.
  const keep=`(sources.retry>excluded.checked AND sources.retry>=coalesce(excluded.retry,0))
    OR (sources.checked>excluded.checked AND coalesce(excluded.retry,0)<=sources.checked)`;
  const update=source==='rss'?`
    state=CASE WHEN ${keep} THEN sources.state ELSE excluded.state END,
    detail=CASE WHEN ${keep} THEN sources.detail ELSE excluded.detail END,
    retry=CASE WHEN ${keep} THEN sources.retry ELSE excluded.retry END,
    checked=max(sources.checked,excluded.checked),
    success=CASE WHEN sources.success>coalesce(excluded.success,-1) THEN sources.success ELSE excluded.success END`:`
    state=excluded.state,detail=excluded.detail,checked=excluded.checked,
    success=coalesce(excluded.success,sources.success),retry=excluded.retry
    WHERE excluded.checked>=sources.checked`;
  const attempt=JSON.stringify({attempt:1,detail,region:c.s.region??null,
    mode:modeOf(c),...info});
  return stmt(c.db,`INSERT INTO sources SELECT ?,?,?,?,?,?,? WHERE ${permit.sql}
    ON CONFLICT(g,source) DO UPDATE SET ${update}`,c.g,source,state,attempt,c.now,success,retry,...permit.params);
}

async function checkSocial(c,name,index,mode) {
  const result=await socialResult(c,name,index,mode);
  const {state,detail}=result;
  if(!['saved','missing','expired','end'].includes(state)){
    const retry=retryTime(c,result);
    await record(c,name,state,detail,retry,{index:result.index,method:mode,
      received:result.count,expires:result.guard?.until}).run();
  }
  return result;
}
export async function socialPreview(c,arg) {
  const [name,...parts]=arg.toLowerCase().trim().split(/\s+/);
  if(!isSocial(name))return null;
  if(!c.s.sources.includes(name))return labels[name]+' · tắt. Bật trong /settings hoặc dùng /analyze kèm mô tả.';
  const index=/^\d+$/.test(parts[0]??'')?Number(parts.shift()):1;
  if(parts[0]==='check'&&parts.length===2&&index>=1&&index<=100){
    if(parts[1]!==await socialChoice(c,name,index))
      return 'Lựa chọn hoặc quyền đã thay đổi. Mở /setup social để kiểm tra lại.';
    parts.length=0;
  }
  const mode=parts[0]??'first';
  if(parts.length>1||!['first','next','saved'].includes(mode)||index<1||index>100)
    return 'Dùng /trend '+name+' hoặc /trend '+name+' 2 next.';
  const result=await checkSocial(c,name,index,mode);
  if(result.guard)c.trendGuard=result.guard;
  return result.text??(labels[name]+' · '+states[result.state]+' · '+result.detail+' Có thể dùng /analyze với ghi chú của đội.');
}

const rssConnection=c=>JSON.stringify([c.g,c.s.region,c.env.DELIVERY,modeOf(c),c.env.SOURCE_NETWORK,c.env.RSS_ENDPOINT]);
const itemsPerScan=20;
const pendingRSS=n=>n?' · còn '+n+' bài đã giữ để xử lý tiếp. Dùng /trends refresh hoặc đợi lịch.':'';
function repeatedRSS(c,run){
  const ok=run.state==='ok';
  return {state:ok?(modeOf(c)==='mock'?'mock':'active'):run.state,usable:ok,
    detail:'Đã ghi nhận lượt này'+(ok?' · '+run.received+' mục.':'.')};
}
async function scanRSS(c,previous,connection){
  const unchanged=()=>rssConnection(c)===connection;
  const changed={state:'waiting',detail:'Kết nối RSS đã thay đổi. Chưa lưu lô này, hãy quét lại.'};
  if(!unchanged())return changed;
  const job=await trendJob(c);
  if(!unchanged())return changed;
  if(job?.existing)return repeatedRSS(c,job.existing);
  let buffer=snapshot(c,previous);
  const cooling=previous?.retry>sourceNow(c);
  const deferred=buffer.full||cooling;
  let error,collected,links;
  const rawLinks=job?new Map():null;
  const unique=new Map();
  if(!deferred){
    try{
      await requireSource(c,'rss');
      if(!unchanged())return changed;
      const items=await rss(c,()=>requireSource(c,'rss'),rawLinks);
      collected=sourceNow(c);
      await requireSource(c,'rss');
      for(const item of items){
        const old=unique.get(item.ref);
        if(!old||(old.metric==null&&item.metric!=null))unique.set(item.ref,item);
      }
    }catch(e){
      collected=sourceNow(c);
      error=e instanceof SourceError?e:new SourceError('error','Kiểm tra mạng hoặc định dạng rồi quét lại.');
    }
    if(job)links=await newsKeys(rawLinks);
  }
  if(!unchanged())return changed;
  const retry=error?retryTime(c,error):null;
  const state=cooling?previous.state:error?.state??(modeOf(c)==='mock'?'mock':'active');
  const note=cooling?readAttempt(previous).detail:error?.message??(deferred?'Đang xử lý lô đã nhận trước khi quét tiếp.':'');
  const blocked=(modeOf(c)!=='mock'&&c.env.SOURCE_NETWORK!=='authorized')||error?.state==='waiting';
  if(blocked&&!error)return {state,detail:note||'Chưa cấp quyền đọc RSS. Kho cũ vẫn dùng được.'};
  // Nếu một lượt khác đã chốt trước, tính lại trên dữ liệu đã nhận mà không gọi thêm HTTP.
  for(let attempt=0;attempt<3;attempt++){
    if(!unchanged())return changed;
    const {distinct,waiting}=blocked?{distinct:[],waiting:buffer.entries}:
      await rssBatch(c,[...unique.values()],itemsPerScan,buffer);
    if(!unchanged())return changed;
    if(deferred&&!distinct.length)return {state,detail:note};
    const saved=buffer.entries.length>0;
    const total=!saved&&unique.size>distinct.length?' trong '+unique.size+' mục của nguồn':'';
    const count=distinct.length+' tham chiếu'+total;
    const fromBuffer=Math.min(distinct.length,buffer.entries.length);
    const stored=saved?' · gồm '+fromBuffer+' bài từ lô đã giữ':'';
    const received=!error&&!deferred?' · vừa đọc '+unique.size+' mục từ '+(modeOf(c)==='mock'?'nguồn mô phỏng':'nguồn HTTP'):'';
    const updates=waiting.filter(i=>i.update).length;
    const detail=[note,distinct.length||!error?count+stored:''].filter(Boolean).join(' ')+received+
      pendingRSS(waiting.length-updates)+(updates?' · Đã giữ '+updates+' cập nhật cho bài cũ.':'');
    const mustLock=!blocked&&(saved||waiting.length);
    if(mustLock){
      try{await requireSource(c,'rss')}catch(e){
        if(e instanceof SourceError)return {state:e.state,detail:e.message};
        throw e;
      }
    }
    if(!unchanged())return changed;
    const permit=pendingJob(c,job,rssGuard(c));
    const lock=mustLock?checkpoint({...c,rssPermit:permit},buffer,waiting):null;
    const locked=lock?rssGuard({...c,rssVersion:lock.version}):permit;
    // Lô cũ chỉ cập nhật kho. Mẫu chỉ lấy từ lần đọc mới, trước khi trộn với hàng chờ.
    const batch=job&&!deferred?trendBatch(c,job,locked,{
      collected,state:error?state:'ok',items:unique,links,pending:waiting.length
    }):null;
    const ctx={...c,rssPermit:batch?.inserted??locked};
    const statements=[];
    if(lock)statements.push(lock.operation);
    if(batch)statements.push(batch.run);
    statements.push(...distinct.map(item=>save(ctx,item)));
    if(!deferred)statements.push(record(ctx,'rss',state,error?note:count,retry,
      {received:error?undefined:unique.size,written:distinct.length,fromBuffer}));
    const checkedIndex=statements.length-1;
    if(batch)statements.push(...batch.samples);
    const written=await c.db.batch(statements);
    if(job&&!written[checkedIndex].meta.changes){
      const prior=await previousRun(c,job);
      if(prior)return repeatedRSS(c,prior);
    }
    if(lock&&!written[0].meta.changes){
      buffer=await reload(c);
      continue;
    }
    if(!written[checkedIndex].meta.changes)return {state:'waiting',detail:'Không lưu. Kiểm tra quyền và cấu hình mới.'};
    return {state,detail:detail+(job?'':' · Cần migration 0002 để lưu thống kê.'),usable:distinct.length>0||(!error&&!deferred)};
  }
  return {state:'error',detail:'Lô RSS đã đổi hoặc mất quyền. Chưa xác nhận lưu, xem /status rồi quét lại.'};
}

export async function scan(c,{only}={}) {
  if(only&&!['rss','calendar'].includes(only))return 'Chọn RSS hoặc lịch dịp. Với nguồn xã hội, dùng /trend tên_nguồn.';
  if(only&&!c.s.sources.includes(only))return labels[only]+' · tắt. Chọn nguồn trước khi kiểm.';
  const names=only?[only]:[...new Set(c.s.sources)].filter(name=>name!=='manual'&&Object.hasOwn(labels,name));
  const reports=[];
  if(!only&&c.s.sources.includes('mastodon')){
    reports.push(c.scheduleClaim?await mastodonScan(c):'Mastodon · chỉ đọc tự động theo lịch đã cấp quyền.');
  }
  if(!names.length)return reports.join('\n')||'Chưa chọn nguồn quét tự động. Có thể nhập mô tả bằng /analyze.';
  if(names.some(isSocial))await compactSocial(c);
  const connection=names.includes('rss')?rssConnection(c):null;
  const current=names.includes('rss')
    ?await all(c.db,`SELECT s.*,b.payload,b.version FROM sources s LEFT JOIN rss_buffer b
      ON s.source='rss' AND b.g=s.g AND b.region=? AND b.mode=? WHERE s.g=?`,c.s.region??'',modeOf(c),c.g)
    :await all(c.db,'SELECT * FROM sources WHERE g=?',c.g);
  let successful=0,social;
  for(const name of names) {
    const previous=current.find(r=>r.source===name);
    if(name==='rss'){
      const result=await scanRSS(c,previous,connection);
      reports.push(labels.rss+' · '+states[result.state]+' · '+result.detail);
      if(result.usable)successful++;
      continue;
    }
    if(previous?.retry>sourceNow(c)&&!isSocial(name)) {
      reports.push(labels[name]+' · '+states[previous.state]+' · '+readAttempt(previous).detail);
      continue;
    }
    if(isSocial(name)){
      social??=await runSocialBatch(c,names,checkSocial);
      const result=social.get(name);
      reports.push(labels[name]+' · '+states[result.state]+' · '+result.detail);
      if(['active','mock'].includes(result.state))successful++;
      continue;
    }
    const unique=new Map(occasions(c).map(item=>[item.ref,item]));
    const {distinct,remaining}=await calendarBatch(c,[...unique.values()],itemsPerScan);
    const state='active';
    const detail=distinct.length+' tham chiếu'+(remaining?' · còn '+remaining+' dịp cho lượt quét tiếp theo':'');
    const written=await c.db.batch([...distinct.map(i=>save(c,i)),
      record(c,name,state,detail,null,{received:distinct.length})]);
    if(!written.at(-1).meta.changes) {
      reports.push(labels[name]+' · không lưu. Kiểm tra quyền và cấu hình mới.');
      continue;
    }
    reports.push(labels[name]+' · '+states[state]+' · '+detail);
    successful++;
  }
  if(!successful)reports.unshift('Không quét được nguồn bản tin đã chọn. Vẫn dùng được kho cũ và nhập tay.');
  return reports.join('\n');
}

const timeLabel=value=>new Date(value).toISOString();
const lastGood=row=>row?.success!=null?' · lần tốt gần nhất trong lịch sử nhóm '+timeLabel(row.success):'';

function history(c,row){
  if(!row)return '';
  const attempt=readAttempt(row);
  if(attempt.mode&&(attempt.mode!==modeOf(c)||attempt.region!==(c.s.region??null)))
    return 'Có lần quét trước ở vùng hoặc chế độ khác'+lastGood(row);
  const checked='lần kiểm '+timeLabel(row.checked);
  const detail=isSocial(row.source)?'Xem quyền hiện tại tại /setup social và mẫu còn hạn tại /stats social.':
    attempt.received===0?'quét được 0 mục. '+attempt.detail:
    attempt.received>0?'nhận '+attempt.received+' mục. '+attempt.detail:attempt.detail;
  const buffer=attempt.fromBuffer?' · '+attempt.fromBuffer+' mục đã ghi từ lô giữ trước':'';
  const resume=row.retry>c.now?' · thử lại từ '+timeLabel(row.retry):'';
  return ['Lượt trước '+states[row.state],detail,checked+(attempt.mode?'':' (lịch sử chưa phân loại vùng và chế độ)')]
    .filter(Boolean).join(' · ')+buffer+lastGood(row)+resume;
}

export async function socialSetup(c){
  const rows=await all(c.db,'SELECT * FROM sources WHERE g=?',c.g);
  const lines=['Nguồn mạng xã hội',c.env.DELIVERY==='mock'?'Chế độ mô phỏng.':
    c.s.sources.some(name=>isSocial(name)&&socialNetwork(c.env,name))?'Có nguồn được phép gọi HTTP thật. Chế độ giao nhận '+config(c.env).mode+'.':'Chưa có quyền mạng cho các nguồn xã hội đã chọn.',
  'Kiểm riêng bằng /trend tên_nguồn. Lệnh này có thể gọi API và tính vào hạn mức, giữ nguyên cài đặt quét định kỳ.'];
  const buttons=[];
  for(const [name,label] of Object.entries(labels).filter(([name])=>isSocial(name))){
    const row=rows.find(value=>value.source===name);
    if(!c.s.sources.includes(name)){
      lines.push(label+' · Chưa chọn nguồn.'+lastGood(row));
      continue;
    }
    const audit=inspectSocial(c,name);
    const ready=audit.available?audit.available+'/'+audit.total+' lựa chọn đủ cấu hình kiểm tay'+
      (audit.auto?' · '+audit.auto+' lựa chọn cho phép quét định kỳ.':' · Chưa cho phép quét định kỳ.'):
      'Chưa đủ điều kiện kiểm tay.';
    const choice=audit.index??1;
    const saved=audit.total?await socialResult(c,name,choice,'saved'):null;
    const cached=saved?.state==='saved'?'Bản tự động cho lựa chọn '+choice+' còn hạn đến '+timeLabel(saved.expires)+'.':
      ['missing','expired'].includes(saved?.state)?'Lựa chọn '+choice+' chưa có bản tự động còn hạn.':'';
    const preset=audit.reused&&audit.available?'Xem tay dùng danh sách đã duyệt của kết nối này. Không cần nhập lại.':'';
    lines.push([label+' · Đã chọn. '+ready,preset,audit.detail,history(c,row)||'Chưa quét.',cached].filter(Boolean).join(' '));
    const key=audit.index&&await socialChoice(c,name,audit.index);
    if(key)buttons.push([button('Kiểm '+label,'/trend '+name+' '+audit.index+' check '+key)]);
  }
  buttons.push([button('Chọn nguồn','/settings source')]);
  lines.push('Phiên xem tay có hạn 15 phút. Bản tự động theo chu kỳ hiện tại có hạn '+
    automaticPageTTL(c.s)/60000+' phút. Hết hạn xem hoặc tắt nguồn không thu hồi nội dung đã gửi sang Telegram.');
  return {text:lines.join('\n\n'),buttons};
}

export async function evidenceCounts(c){
  const enabled=c.s.sources.filter(name=>['rss','calendar','manual'].includes(name));
  const {steps}=evidenceFilters(c,enabled);
  const names=['selected','region_ok','date_ok','mode_ok','fresh','included'];
  const projection=names.map((name,index)=>(steps[index]?.sql??'1')+' AS '+name);
  const totals=names.map((name,index)=>'SUM('+names.slice(0,index+1).join(' AND ')+') AS '+name);
  return all(c.db,`WITH candidates AS (SELECT e.source,${projection.join(',')}
    FROM evidence e WHERE e.g=? AND e.source IN ('rss','calendar','manual'))
    SELECT source,count(*) total,${totals.join(',')} FROM candidates GROUP BY source`,
    ...steps.flatMap(step=>step?.params??[]),c.g);
}

export async function status(c,{diagnostic=false}={}) {
  const rows=c.s.sources.includes('rss')?
    await all(c.db,`SELECT s.*,json_array_length(b.payload) remaining FROM sources s LEFT JOIN rss_buffer b
      ON s.source='rss' AND b.g=s.g AND b.region=? AND b.mode=? WHERE s.g=?`,c.s.region??'',modeOf(c),c.g)
    :await all(c.db,'SELECT * FROM sources WHERE g=?',c.g);
  const counts=diagnostic?await evidenceCounts(c):[];
  const lines=Object.entries(labels).map(([name,label])=>{
    const row=rows.find(r=>r.source===name);
    const count=counts.find(value=>value.source===name);
    const usable=diagnostic&&!isSocial(name)?' · '+(count?.included??0)+' dòng dùng được trong kho':'';
    if(!c.s.sources.includes(name))return label+' · tắt'+lastGood(row);
    if(name==='manual')return label+' · nhập tay qua /analyze'+usable;
    const before=[label];
    if(name==='rss')before.push('vùng '+(c.s.region??'chưa chọn'),
      c.env.DELIVERY==='mock'?'mô phỏng':c.env.SOURCE_NETWORK==='authorized'?'HTTP thật':'mạng nguồn tắt',
      'giao nhận '+config(c.env).mode);
    if(name==='calendar'&&!c.s.holidays?.length)before.push('chưa thiết lập lịch dịp (holidays)');
    if(diagnostic&&isSocial(name)){
      const audit=inspectSocial(c,name);
      before.push(audit.index?'đủ cấu hình kiểm tay ở /setup social':'chưa đủ cấu hình. '+audit.detail);
    }
    const observed=history(c,row);
    if(observed)before.push(observed);
    else before.push('chưa quét');
    return before.join(' · ')+usable+pendingRSS(row?.remaining);
  });
  if(c.s.sources.includes('mastodon'))lines.push('Mastodon · xem số liệu máy chủ riêng tại /stats mastodon.');
  if(diagnostic){
    const sum=key=>counts.reduce((total,row)=>total+(row[key]??0),0);
    lines.push('Lọc các dòng bằng chứng trước khi gộp và giới hạn kết quả. Trong nhóm '+sum('total')+
      ' → nguồn đã chọn '+sum('selected')+' → vùng RSS '+sum('region_ok')+' → ngày dịp '+sum('date_ok')+
      ' → chế độ dữ liệu '+sum('mode_ok')+' → độ mới '+sum('fresh')+' → từ loại trừ '+sum('included')+'.');
  }
  return lines.join('\n');
}
