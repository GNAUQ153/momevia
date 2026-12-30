import {json,stmt} from './store.mjs';
import {reference} from './sources/io.mjs';
import {rssItem} from './sources/rss.mjs';

// Chỉ nguồn hợp lệ của kho. Không lưu kết quả mạng xã hội chỉ được phép xem,
// thông tin kết nối, hồ sơ, quyền, XML thô hay toàn bộ tập ghi chú.
const fields=['id','source','kind','scope','title','region','language','published','collected',
  'lastSeen','metric','unit','metricAt','firstMetric','firstUnit','eventDate','daysUntil',
  'stale','future','simulated','total','independentCount','countsComplete','linkCount','noteCount','providerCount'];
export function capture(item){
  // Mẫu RSS có thể chưa thuộc lô 20 mục của kho. Không cấp mã giả hay
  // ghi evidence chỉ vì người dùng chọn soạn từ thống kê.
  const standalone=item?.source==='rss'&&item.id===null;
  if(!item||(!standalone&&!Number.isSafeInteger(item.id))||!['rss','manual','calendar'].includes(item.source))return {};
  const snapshot={};
  for(const name of fields){
    const value=item[name];
    if(value===null||['string','boolean'].includes(typeof value)||Number.isFinite(value))snapshot[name]=value;
  }
  if(item.url){
    const generated=item.source==='rss'&&item.kind==='search'&&typeof item.title==='string'&&
      item.title.length<=512&&/^[A-Z]{2}$/.test(item.region)&&
      item.url===rssItem(item.title,item.published,item.metric,item.region,item.simulated).url;
    snapshot.url=generated?item.url:reference(item.url);
  }
  return standalone?{sample:snapshot}:{basis:crypto.randomUUID(),snapshot};
}

// Khóa lưu trữ không cấp quyền và không xuất hiện trong nút Telegram.
export function storedBody(d){
  if(!d.assessment?.snapshot)return json(d);
  const {snapshot,...assessment}=d.assessment;
  return json({...d,assessment});
}
export function storeBasis(c,drafts){
  const rows=drafts.flatMap(d=>{
    const fit=d.assessment;
    return fit?.snapshot?[[fit.basis,fit.source,fit.at,fit.snapshot]]:[];
  });
  if(!rows.length)return [];
  return [stmt(c.db,`INSERT INTO idea_basis(g,token,source_id,assessed,snapshot)
    SELECT ?,json_extract(value,'$[0]'),json_extract(value,'$[1]'),
      json_extract(value,'$[2]'),json_extract(value,'$[3]') FROM json_each(?)`,c.g,json(rows))];
}

export const basisJoin=`LEFT JOIN idea_basis b ON b.g=r.g
  AND b.token=json_extract(r.body,'$.assessment.basis')
  AND b.source_id=json_extract(r.body,'$.source')`;
export function unpack(row){
  if(!row)return null;
  const d=JSON.parse(row.body);
  return {...row,d,basis:row.snapshot?JSON.parse(row.snapshot):d.assessment?.sample??null};
}
export function captured(row){
  return row.d.assessment?.snapshot??row.d.assessment?.sample??row.basis??null;
}
