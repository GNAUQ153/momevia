import {all,first,stmt} from '../store.mjs';
import {config} from '../config.mjs';
import {fold} from './io.mjs';
import {rssBytes,rssItem} from './rss.mjs';
import {guard} from './social.mjs';

// 2 MB mỗi hàng, trừ 4 KiB cho khóa và phiên bản. Chừa đủ chỗ cho một phản hồi:
// JSON có thể phải thoát ký tự, thêm mốc thu, số liệu và các dấu phân cách.
const maxPayload=2_000_000-4096;
const bytes=s=>new TextEncoder().encode(s).byteLength;
export const modeOf=c=>config(c.env).mode;
const key=c=>[c.g,c.s.region,modeOf(c)];

export function snapshot(c,row){
  const payload=row?.payload??'[]';
  const entries=JSON.parse(payload).map(([title,published,collected,lastSeen,firstMetric,metric,metricAt,update])=>({
    ...rssItem(title,published,metric,c.s.region,modeOf(c)==='mock'),
    collected,lastSeen,firstMetric,metricAt,update
  }));
  return {entries,version:row?.version??null,full:bytes(payload)>maxPayload-4*rssBytes};
}

export async function reload(c){
  return snapshot(c,await first(c.db,'SELECT version,payload FROM rss_buffer WHERE g=? AND region=? AND mode=?',...key(c)));
}

function mergeObservation(item,latest,now){
  if(!latest)return item;
  const first=now<item.collected;
  const newer=latest.metric!=null&&(item.metric==null||now>=(item.metricAt??item.collected));
  return {...item,collected:Math.min(item.collected,now),lastSeen:Math.max(item.lastSeen,now),
    firstMetric:first?latest.metric:item.firstMetric,metric:newer?latest.metric:item.metric,
    unit:newer?latest.unit:item.unit,metricAt:newer?now:item.metricAt};
}

// SQLite mặc định không chuyển hoa/thường đầy đủ cho tiếng Việt.
// Chỉ xét mã cũ thuộc đúng nhóm và chế độ. Không thay trường title lịch sử.
async function matchLegacy(c,items){
  if(!items.length)return;
  const mock=modeOf(c)==='mock',prefix=mock?'mock:':'rss:';
  const keys=[...new Set(items.map(i=>i.legacyRef))];
  const rows=await all(c.db,`SELECT ref,title FROM evidence WHERE g=? AND source='rss'
    AND ref IN (SELECT value FROM json_each(?) UNION ALL SELECT ?||value FROM json_each(?))
    AND (scope LIKE '%MÔ PHỎNG%')=?`,c.g,JSON.stringify(keys),prefix,JSON.stringify(keys),Number(mock));
  const labels=new Map(rows.map(r=>[r.ref.startsWith(prefix)?r.ref.slice(prefix.length):r.ref,r]));
  for(const item of items){
    const row=labels.get(item.legacyRef);
    if(row?.title.normalize('NFC').toLowerCase()===item.title.toLowerCase()){
      item.legacyTitle=row.title;
      item.resolvedRef=row.ref;
    }
  }
}

// Luôn lấy lô giữ từ trước theo thứ tự, rồi mới chọn bài chưa thu từ phản hồi mới.
export async function rssBatch(c,items,size,buffer){
  const fresh=new Map(items.map(item=>[item.ref,item]));
  const queued=buffer.entries.map(item=>{
    const merged=mergeObservation(item,fresh.get(item.ref),c.now);
    fresh.delete(item.ref);
    return merged;
  });
  const distinct=queued.slice(0,size),waiting=queued.slice(size);
  const slots=size-distinct.length;
  await matchLegacy(c,distinct.concat(items));
  if(fresh.size<=slots)return {distinct:distinct.concat([...fresh.values()]),waiting};
  const excluded=(c.s.exclude??[]).map(fold).filter(Boolean);
  const since=c.now-(c.s.lookbackHours??72)*3600000;
  const eligible=[],others=[];
  for(const item of fresh.values()){
    const search=fold(item.title);
    const stale=c.s.allowStale===false&&item.published!=null&&item.published<since;
    (stale||excluded.some(x=>search.includes(x))?others:eligible).push(item);
  }
  const feed=eligible.concat(others),mock=modeOf(c)==='mock';
  // Giữ cả mốc đầu/cuối và số thay đổi của những bài chưa tới lượt cập nhật.
  const [selection]=await all(c.db,`WITH ranked AS (
    SELECT f.key pos,e.id,row_number() OVER (ORDER BY e.last_seen,f.key) ordinal,
      (?<e.collected OR ?>e.last_seen OR (json_extract(f.value,'$[1]') IS NOT NULL
        AND (e.metric IS NULL OR ?>=coalesce(e.metric_at,e.last_seen)))) AS changed
    FROM json_each(?) f LEFT JOIN evidence e ON e.g=? AND e.source='rss'
      AND e.ref IN (?||json_extract(f.value,'$[0]'),json_extract(f.value,'$[2]'),?||json_extract(f.value,'$[2]'))
      AND (e.ref=?||json_extract(f.value,'$[0]') OR e.title=json_extract(f.value,'$[3]'))
      AND (e.scope LIKE '%MÔ PHỎNG%')=?
  ) SELECT json_group_array(pos) FILTER (WHERE ordinal<=?) chosen,
      CASE WHEN sum(e.id IS NULL)>? OR max(changed) THEN
        json_group_array(json_array(pos,id IS NOT NULL)) FILTER (WHERE (id IS NULL OR changed) AND ordinal>?)
      ELSE '[]' END deferred
    FROM (SELECT * FROM ranked ORDER BY ordinal) e`,c.now,c.now,c.now,JSON.stringify(feed.map(i=>[i.ref,i.metric,i.legacyRef,i.legacyTitle??i.title])),
    c.g,...Array(3).fill(mock?'mock:':'rss:'),Number(mock),slots,slots,slots);
  for(const pos of JSON.parse(selection.chosen))distinct.push(feed[pos]);
  for(const [pos,update] of JSON.parse(selection.deferred)){
    const item=feed[pos];
    waiting.push({...item,update,collected:c.now,lastSeen:c.now,firstMetric:item.metric,
      metricAt:item.metric==null?null:c.now});
  }
  return {distinct,waiting};
}

// Đổi phiên bản rồi ràng buộc từng thao tác còn lại vào cùng batch, kể cả khi hàng đã rỗng.
export function checkpoint(c,buffer,waiting){
  const payload=JSON.stringify(waiting.map(i=>[i.title,i.published,i.collected,i.lastSeen,
    i.firstMetric,i.metric,i.metricAt,i.update]));
  if(bytes(payload)>maxPayload)throw Error('Lô RSS vượt dung lượng. Giữ lô trước để xử lý tiếp.');
  const version=crypto.randomUUID(),permit=rssGuard(c);
  const operation=stmt(c.db,`INSERT INTO rss_buffer(g,region,mode,version,payload)
    SELECT ?,?,?,?,? WHERE ${permit.sql}
    ON CONFLICT(g,region,mode) DO UPDATE SET version=excluded.version,payload=excluded.payload
      WHERE rss_buffer.version=?`,...key(c),version,payload,...permit.params,buffer.version);
  return {operation,version};
}

export function rssGuard(c){
  if(c.rssPermit)return c.rssPermit;
  if(!c.rssVersion)return guard(c,'rss');
  // Trong batch này chỉ checkpoint có quyền tạo phiên bản mới. Tất cả câu sau cùng theo
  // quyết định đó để một thay đổi thời hạn không thể tách dữ liệu khỏi tiến độ.
  return {sql:'EXISTS(SELECT 1 FROM rss_buffer WHERE g=? AND region=? AND mode=? AND version=?)',
    params:[...key(c),c.rssVersion]};
}
