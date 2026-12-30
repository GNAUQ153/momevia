import { first, stmt } from './store.mjs';
import { modeOf } from './sources/rss-buffer.mjs';
import { defaults } from './settings.mjs';

// Định dạng được dùng cả trong trigger trend_settings (vùng ở vị trí 1).
export const rssScope=c=>JSON.stringify([modeOf(c),c.s.region,'rss-v1']);
export async function trendSchema(db){
  const row=await first(db,`SELECT count(*) n FROM sqlite_schema WHERE type='table'
    AND name IN ('trend_runs','trend_samples','trend_segments')`);
  return row?.n===3;
}

// Khóa công việc đi theo update hoặc mốc lịch, giữ nguyên khi đổi lượt nhận việc.
export async function trendJob(c){
  if(!await trendSchema(c.db))return null;
  const key=c.key??crypto.randomUUID();
  const scheduled=c.scheduleClaim&&/^scan-(\d+)$/.exec(key);
  const slot=scheduled?Number(scheduled[1]):null;
  const job={key,slot,scope:rssScope(c),mode:modeOf(c)};
  return {...job,existing:await previousRun(c,job)};
}

export function previousRun(c,job){
  return first(c.db,`SELECT state,received FROM trend_runs WHERE g=? AND source='rss' AND scope=? AND job=?`,
    c.g,job.scope,job.key);
}

export function pendingJob(c,job,permit){
  if(!job)return permit;
  return {
    sql:permit.sql+` AND NOT EXISTS(SELECT 1 FROM trend_runs WHERE g=? AND source='rss' AND scope=? AND job=?)`,
    params:[...permit.params,c.g,job.scope,job.key]
  };
}

export async function newsKeys(links){
  const keys=new Map();
  for(const urls of links.values())for(const url of urls)if(!keys.has(url)){
    const hash=crypto.subtle.digest('SHA-256',new TextEncoder().encode(url)).then(bytes=>[
      Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join(''),new URL(url).hostname
    ]);
    keys.set(url,hash);
  }
  const out=new Map();
  for(const [ref,urls] of links)out.set(ref,await Promise.all([...urls].map(url=>keys.get(url))));
  return out;
}

// Mỗi lần thử CAS dùng một mã mới để các câu ghi sau chỉ thấy chính lượt vừa tạo.
// Khi chạy lại, một công việc đã chốt không thể ghi thêm vào mẫu cũ.
export function trendBatch(c,job,permit,{collected,state,items,links,pending}){
  const {db,g}=c;
  const ticket=crypto.randomUUID();
  const run=stmt(db,`INSERT INTO trend_runs(g,source,scope,region,mode,job,slot,collected,state,received,pending,ticket)
    SELECT ?,'rss',?,?,?,?,?,?,?,?,?,? WHERE ${permit.sql}
    ON CONFLICT(g,source,scope,job) DO NOTHING`,
    g,job.scope,c.s.region,job.mode,job.key,job.slot,collected,state,state==='ok'?items.size:null,pending,ticket,...permit.params);
  const inserted={
    sql:`EXISTS(SELECT 1 FROM trend_runs WHERE g=? AND source='rss' AND scope=? AND job=? AND ticket=?)`,
    params:[g,job.scope,job.key,ticket]
  };
  // XML giới hạn 256 KiB. Chia cả phần JSON mở rộng theo lô trong cùng giao dịch.
  const samples=[];
  let batch=[],size=0;
  function flush(){
    samples.push(stmt(db,`INSERT INTO trend_samples(run_id,ref,topic,title,published,metric,links)
      SELECT r.id,json_extract(j.value,'$[0]'),json_extract(j.value,'$[1]'),json_extract(j.value,'$[2]'),
        json_extract(j.value,'$[3]'),json_extract(j.value,'$[4]'),json_extract(j.value,'$[5]')
      FROM trend_runs r CROSS JOIN json_each(?) j
      WHERE r.g=? AND r.source='rss' AND r.scope=? AND r.job=? AND r.ticket=?`,
      '['+batch.join(',')+']',...inserted.params));
    batch=[];size=0;
  }
  const prefix=job.mode==='mock'?'mock:':'rss:';
  for(const item of items.values()){
    const row=JSON.stringify([item.resolvedRef??prefix+item.ref,item.title.toLowerCase().normalize('NFC'),
      item.title,item.published,item.metric,links.get(item.ref)??[]]);
    if(batch.length&&size+row.length>128*1024)flush();
    batch.push(row);
    size+=row.length+1;
  }
  if(batch.length)flush();
  return {run,inserted,samples};
}

// Chỉ nối đoạn sau câu ghi lịch đã thắng CAS, trong cùng batch. Không đổi mốc
// chỉ vì cron tiến tới lượt mới hoặc quản trị sửa lịch phát độc lập.
export async function trendSchedule(c,s){
  if(!await trendSchema(c.db))return [];
  return [stmt(c.db,`WITH current AS (
    SELECT s.g,s.changed,s.next_scan,s.scan_minutes*60000 step,
      CASE WHEN s.stop_scan=1 THEN s.paused_until ELSE 0 END pause,
      json_array(?,coalesce((SELECT json_extract(value,'$') FROM settings_versions
        WHERE g=s.g AND field='region' ORDER BY rev DESC LIMIT 1),?),'rss-v1') scope,
      EXISTS(SELECT 1 FROM json_each(coalesce((SELECT value FROM settings_versions
        WHERE g=s.g AND field='sources' ORDER BY rev DESC LIMIT 1),?)) WHERE value='rss') enabled
    FROM schedules s WHERE s.g=? AND s.action=?
  )
  INSERT INTO trend_segments(g,source,scope,starts,first_slot,step,paused_until,enabled)
  SELECT a.g,'rss',a.scope,max(a.changed,coalesce(p.starts,a.changed)),
    CASE WHEN a.enabled THEN a.next_scan END,a.step,a.pause,a.enabled
  FROM current a LEFT JOIN trend_segments p ON p.g=a.g AND p.source='rss' AND p.ends IS NULL
  WHERE p.id IS NULL OR p.scope<>a.scope OR p.step<>a.step OR p.paused_until<>a.pause
    OR p.enabled<>a.enabled OR (a.enabled AND (p.first_slot IS NULL)<>(a.next_scan IS NULL))`,
    modeOf(c),defaults.region,JSON.stringify(defaults.sources),c.g,c.key)];
}
