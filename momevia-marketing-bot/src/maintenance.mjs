import {stmt,first,once,reply,denied} from './store.mjs';
import {trendSchema} from './trend-store.mjs';
import {mastodonSchema} from './sources/mastodon.mjs';
import {socialStatsSchema} from './sources/social.mjs';

const day=86400000;
// Danh sách cố định. Không chấp nhận tên bảng, thời hạn hay điều kiện SQL từ chat.
const basePolicies=[
  ['previews','bản xem trước','at<?',7,'key,at'],
  ['prompts','lời nhắc hết hạn','expires<?',0,'user,expires,action',true],
  ['social_pages','trang nguồn hết hạn','expires<?',0,'source,scope,checked,expires,start'],
  ['audit','sự kiện đã lọc','at<?',90,'at,event'],
  ['deliveries','nội dung tin đã kết thúc',`updated<? AND state IN ('sent','preview','cancelled') AND body!='{}'
    AND NOT EXISTS(SELECT 1 FROM deliveries p WHERE p.g=deliveries.g AND p.topic=deliveries.topic
      AND p.schedule=deliveries.schedule AND p.kind=deliveries.kind AND p.period=deliveries.period
      AND p.state NOT IN ('sent','preview','cancelled'))`,7,'id,state,updated,message_id']
];

// Chỉ lưu dấu đối chiếu các hàng có văn bản riêng. Khi xác nhận, đọc lại
// đúng lô cũ rồi so cả giá trị hiện tại trong chính câu xóa của giao dịch.
async function fingerprint(nonce,table,row){
  const bytes=new TextEncoder().encode(JSON.stringify([nonce,table,row]));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return [row[0],Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')];
}
async function checkedRows(db,g,nonce,policies,ids){
  const lookups=[],indices=[];
  for(const [i,[table,,,,identity,privateText]] of policies.entries()){
    if(!privateText||!ids[i].length)continue;
    indices.push(i);
    lookups.push(stmt(db,'SELECT json_array(rowid,'+identity+') AS rid FROM '+table+
      ' WHERE g=? AND rowid IN (SELECT value FROM json_each(?))',
      g,JSON.stringify(ids[i].map(([id])=>id))));
  }
  if(!lookups.length)return;
  const batches=await db.batch(lookups);
  for(const [pos,i] of indices.entries()){
    const expected=new Map(ids[i]);
    const verified=await Promise.all(batches[pos].results.map(async record=>{
      const row=JSON.parse(record.rid);
      const [id,hash]=await fingerprint(nonce,policies[i][0],row);
      return expected.get(id)===hash?row:null;
    }));
    ids[i]=verified.filter(Boolean);
  }
}
export async function maintenance(c,arg){
  if(c.role!=='admin')return denied();
  const {db,g,now}=c;
  // Các phiếu dọn trước khi nâng cấp dùng đúng số tập cũ. Kiểm schema
  // trước khi lập và xác nhận, từ chối một phiếu nếu danh sách đã đổi.
  const tables=await first(db,`SELECT
    EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='topic_prompts') AS prompts,
    EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='idea_filters') AS terms`);
  const policies=[...basePolicies];
  if(tables?.prompts)policies.push(['topic_prompts','lời nhắc chủ đề hết hạn','expires<?',0,'user,topic,expires,action',true]);
  if(tables?.terms)policies.push(['idea_filters','bộ lọc tìm hết hạn','expires<?',0,'user,token,expires,term',true]);
  if(await trendSchema(db))policies.push(
    ['trend_runs','lượt RSS và mẫu đi kèm trên 30 ngày','collected<?',30,'id,job,collected,scope'],
    ['trend_segments','đoạn lịch RSS đã kết thúc trên 30 ngày','ends<?',30,'id,starts,ends,scope']);
  if(await mastodonSchema(db))policies.push(
    ['mastodon_scans','lượt Mastodon hết hạn','expires<=?',0,'scope,job,slot,checked,expires'],
    ['mastodon_days','ngày hashtag hết hạn','expires<=?',0,'scope,tag,day,slot,checked,expires',true]);
  if(await socialStatsSchema(db))policies.push(
    ['social_stats','mẫu xã hội hết hạn','expires<=?',0,'source,scope,job,checked,expires']);
  const match=arg.match(/^confirm ([0-9a-f]{32})$/);
  if(!match){
    const nonce=crypto.randomUUID().replaceAll('-','');
    const summary=await db.batch(policies.map(([table,,where,days,identity])=>
      stmt(db,'SELECT json_array(rowid,'+identity+') AS rid FROM '+table+' WHERE g=? AND '+where+' ORDER BY rowid LIMIT 100',g,now-days*day)));
    const rows=await Promise.all(summary.map((r,i)=>Promise.all(r.results.map(record=>{
      const row=JSON.parse(record.rid);
      return policies[i][5]?fingerprint(nonce,policies[i][0],row):row;
    }))));
    const counts=rows.map((r,i)=>policies[i][1]+' · '+r.length);
    await once(c,[stmt(db,'INSERT OR REPLACE INTO retention_checks VALUES(?,?,?,?,?)',
      g,c.user,nonce,now,JSON.stringify(rows))],'retention.preview');
    return reply(['Dọn tệp tạm của nhóm · tối đa 100 dòng mỗi loại.',...counts,
      'Giữ mã gửi và trạng thái, nháp, lịch sử, tin đang chờ hoặc chưa rõ. Xác nhận sẽ xóa vĩnh viễn dữ liệu tạm đã liệt kê.'].join('\n'),
      [[{text:'Xác nhận dọn lô này',callback_data:'/retention confirm '+nonce}]]);
  }
  const nonce=match[1];
  const request=await first(db,'SELECT * FROM retention_checks WHERE g=? AND user=? AND nonce=?',g,c.user,nonce);
  if(!c.callback||!request||request.at>now||now-request.at>300000)
    return reply('Hãy mở lại /retention để xem trước và xác nhận trong năm phút bằng chính tài khoản đã yêu cầu.');
  let ids;
  try{ids=JSON.parse(request.rows_json)}catch{ids=null}
  if(!Array.isArray(ids)||ids.length!==policies.length||ids.some(set=>!Array.isArray(set)||set.length>100||
    set.some(item=>!Array.isArray(item)||!Number.isSafeInteger(item[0]))))
    return reply('Phiếu cũ hoặc danh sách dọn đã thay đổi. Giữ nguyên dữ liệu. Xem lại bằng /retention.');
  await checkedRows(db,g,nonce,policies,ids);
  const commands=policies.map(([table,,where,days,identity],i)=>{
    const prefix=table==='deliveries'?"UPDATE deliveries SET body='{}'":'DELETE FROM '+table;
    return stmt(db,prefix+' WHERE g=? AND '+where+' AND rowid IN (SELECT json_extract(value,\'$[0]\') FROM json_each(?))'+
      ' AND json_array(rowid,'+identity+') IN (SELECT value FROM json_each(?))'+
      ' AND EXISTS (SELECT 1 FROM retention_checks WHERE g=? AND user=? AND nonce=? AND at>=?)',
      g,request.at-days*day,JSON.stringify(ids[i]),JSON.stringify(ids[i]),g,c.user,nonce,(c.env.CLOCK?.()??Date.now())-300000);
  });
  const done=await once({...c,key:'clean-'+nonce},commands,'retention');
  return reply(done?'Đã dọn một lô. Mở lại /retention để xem số còn lại.':'Lô này đã xử lý.');
}
export async function counters(c){
  const {db,g,now}=c;
  const a=await first(db,`SELECT
    (SELECT count(*) FROM deliveries WHERE g=? AND state='sent' AND updated>=?) sent,
    (SELECT count(*) FROM social_calls WHERE g=? AND at>=?) calls,
    sum(state='failed') failed,sum(state='pending') pending,
    min(CASE WHEN state='pending' THEN created END) oldest
    FROM updates WHERE g=? AND state IN ('failed','pending')`,g,now-day,g,now-day,g);
  return ['Lệnh chờ '+(a.pending??0)+' · lâu nhất '+(a.oldest?Math.floor((now-a.oldest)/1000):0)+' giây · lỗi '+(a.failed??0)+' · /recover',
    '24 giờ · '+a.sent+' phần tin đã xác nhận · '+a.calls+' lượt API xã hội. /retention để xem dữ liệu tạm.'].join('\n');
}
