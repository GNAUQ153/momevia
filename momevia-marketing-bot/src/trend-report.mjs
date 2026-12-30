import {stmt} from './store.mjs';
import {score} from './content.mjs';
import {rssScope} from './trend-store.mjs';
import {modeOf} from './sources/rss-buffer.mjs';
import {fold} from './sources/io.mjs';

export const hour=3600000;
export const windows={'1h':hour,'24h':24*hour,'7d':168*hour};
export const policy={minimum:4,coverage:0.8,retention:30*24*hour,page:5};
const display=new Intl.NumberFormat('vi-VN',{maximumFractionDigits:1});
export const percent=ratio=>ratio==null?'chưa xác định':display.format(ratio*100)+'%';
export const deltaText=amount=>(amount>0?'+':'')+display.format(amount)+' điểm phần trăm';

// Đếm giao của từng cấp số cộng với [from,to). Không gán mốc cho lúc tắt,
// dừng quét hoặc trước khi có bằng chứng về lịch của phạm vi đang xem.
export function coverage(segments,from,to,valid){
  let expected=0,observed=0,paused=false;
  for(const row of segments){
    const a=Math.max(row.starts,from),b=Math.min(row.ends??to,to);
    if(b<=a)continue;
    if(row.paused_until>a)paused=true;
    if(!row.enabled||row.first_slot==null||row.step<=0)continue;
    const start=Math.max(a,row.paused_until);
    if(start>=b)continue;
    observed+=b-start;
    const before=t=>Math.max(0,Math.ceil((t-row.first_slot)/row.step));
    expected+=before(b)-before(start);
  }
  return {expected,valid,paused,full:observed===to-from,ratio:expected?valid/expected:null};
}

function gaps(p){
  const why=[];
  if(p.paused)why.push('tạm dừng quét');
  if(!p.full)why.push('chưa theo dõi trọn kỳ cùng phạm vi');
  if(!p.expected)why.push('không có mốc dự kiến');
  if(p.valid<policy.minimum)why.push('dưới '+policy.minimum+' mẫu hợp lệ');
  if(p.ratio!=null&&p.ratio<policy.coverage)why.push('độ phủ dưới '+percent(policy.coverage));
  if(p.valid>p.expected)why.push('mốc ngoài lịch');
  return why.join(', ');
}

// Mốc quá hạn khi chuyển vùng vẫn là lần đọc thật, nhưng không thuộc lịch vùng mới.
const scheduled=`EXISTS(SELECT 1 FROM trend_segments p
    WHERE p.g=r.g AND p.source=r.source AND p.scope=r.scope AND p.enabled=1 AND p.step>0
      AND r.slot>=p.starts AND (p.ends IS NULL OR r.slot<p.ends) AND r.slot>=p.paused_until
      AND r.slot>=p.first_slot AND (r.slot-p.first_slot)%p.step=0)`;
// Một hàng cho mỗi chủ đề, kể cả khi một mốc có nhiều ref. Tính trên toàn
// tập mốc hợp lệ trước khi xếp hạng trong JS. Ngày nguồn không thay cho giờ thu.
const aggregate=`WITH available AS MATERIALIZED (
  SELECT r.id,r.collected,r.slot,coalesce(r.slot,r.collected) tick
  FROM trend_runs r WHERE r.g=? AND r.source='rss' AND r.scope=? AND r.state='ok'
    AND r.collected>=? AND r.collected<? AND (? OR r.slot IS NULL OR ${scheduled})
    ORDER BY r.collected DESC,r.id DESC LIMIT ?
), selected AS (
  SELECT * FROM available WHERE CASE
    WHEN ? THEN 1
    WHEN ? OR NOT EXISTS(SELECT 1 FROM available WHERE slot>=? AND slot<?) THEN slot IS NULL AND collected>=?
    ELSE slot>=? AND slot<? END
), samples AS MATERIALIZED (
  SELECT x.id,x.ref,x.title,x.metric,x.published,x.links,e.id evidence_id,e.collected original,
    CASE WHEN e.detached=1 THEN 'd:'||x.ref ELSE 't:'||x.topic END topic,
    r.collected,r.tick,r.id run,r.tick>=? current_period
  FROM selected r JOIN trend_samples x ON x.run_id=r.id
  LEFT JOIN evidence e ON e.g=? AND e.source='rss' AND e.ref=x.ref
), grouped AS (
  SELECT topic,count(DISTINCT run) FILTER(WHERE current_period) hits,
    count(DISTINCT run) FILTER(WHERE NOT current_period) previous,
    min(collected) FILTER(WHERE current_period) first_seen,
    max(collected) FILTER(WHERE current_period) last_seen,
    count(DISTINCT ref) FILTER(WHERE current_period) refs
  FROM samples GROUP BY topic HAVING hits>0
), latest AS (
  SELECT topic,max(s.id) id FROM samples s JOIN grouped g USING(topic)
  WHERE s.current_period AND s.collected=g.last_seen GROUP BY topic
), links AS (
  SELECT topic,count(DISTINCT json_extract(l.value,'$[0]')) urls,
    count(DISTINCT json_extract(l.value,'$[1]')) hosts
  FROM samples s JOIN json_each(s.links) l WHERE s.current_period GROUP BY topic
)
SELECT g.*,x.id,x.title,x.published,x.metric,x.evidence_id,x.original,
  coalesce(l.urls,0) urls,coalesce(l.hosts,0) hosts
FROM grouped g JOIN latest t USING(topic) JOIN samples x ON x.id=t.id
LEFT JOIN links l ON l.topic=g.topic`;

export async function readReport(c,period,end=c.now,manual=false){
  const {db,g,s}=c,scope=rssScope(c),latest=period==='now',width=windows[period]??0;
  const cutoff=c.now-policy.retention,from=latest?cutoff:end-width,start=latest?cutoff:from-width;
  const inputs=[g,scope,start,end];
  // Chốt cả mẫu số lẫn tử số trong một snapshot D1, kể cả khi cron ghi đồng thời.
  const [runs,segments,buffer,result]=await db.batch([
    stmt(db,`SELECT id,collected,slot,state,received,${scheduled} planned FROM trend_runs r
      WHERE g=? AND source='rss' AND scope=? AND collected>=? AND collected<?
      ORDER BY collected DESC,id DESC`,...inputs),
    stmt(db,`SELECT starts,ends,first_slot,step,paused_until,enabled FROM trend_segments
      WHERE g=? AND source='rss' AND scope=? AND (ends IS NULL OR ends>?) AND starts<?`,...inputs),
    stmt(db,`SELECT json_array_length(payload) pending FROM rss_buffer WHERE g=? AND region=? AND mode=?`,g,s.region,modeOf(c)),
    stmt(db,aggregate,...inputs,Number(latest),latest?1:-1,Number(latest),Number(manual),from,end,from,start,end,from,g)
  ]);
  const good=runs.results.filter(r=>r.state==='ok');
  const count=(a,b)=>good.filter(r=>r.planned&&r.slot>=a&&r.slot<b).length;
  const current=coverage(segments.results,from,end,count(from,end));
  const previous=coverage(segments.results,start,from,count(start,from));
  const hand=good.filter(r=>r.slot==null&&r.collected>=from).length;
  const view=latest?'now':manual||(!current.valid&&hand)?'hand':'auto';
  const reasons=[gaps(current),gaps(previous)];
  const compare=view==='auto'&&!reasons.some(Boolean);
  const denominator=view==='auto'?current.valid:0;
  const last=good[0],attempt=runs.results[0];
  const exclude=s.exclude.map(fold).filter(Boolean);
  const topics=[];
  for(const row of result.results){
    if(exclude.some(x=>fold(row.title).includes(x)))continue;
    const freshUntil=(row.published??row.original??row.first_seen)+s.lookbackHours*hour+1;
    const stale=c.now>=freshUntil;
    if(stale&&!s.allowStale)continue;
    const fit=score({...row,kind:'search',source:'rss',collected:row.original??row.first_seen},s,end);
    const presence=denominator?row.hits/denominator:null;
    topics.push({...row,fit,presence,stale,freshUntil,
      delta:compare?Math.round(10000*(presence-row.previous/previous.valid))/100:null,
      isNew:compare&&row.previous===0});
  }
  return {view,topics,end,from,period,current,previous,hand,compare,reasons,attempt,last,
    unplanned:good.filter(r=>r.slot!=null&&!r.planned&&r.collected>=from).length,
    pending:buffer.results[0]?.pending??0,until:((latest?last:runs.results.at(-1))?.collected??end)+policy.retention,
    errors:runs.results.filter(r=>r.state!=='ok'&&(r.slot??r.collected)>=from)};
}

export function rank(report,order){
  const entries=order==='new'&&report.compare?report.topics.filter(t=>t.isNew):[...report.topics];
  return entries.sort((a,b)=>{
    if(order==='new')return b.first_seen-a.first_seen||b.id-a.id;
    const fit=order==='fit'?(b.fit.value??-1)-(a.fit.value??-1):0;
    return fit||b.hits-a.hits||b.last_seen-a.last_seen||b.id-a.id;
  });
}
