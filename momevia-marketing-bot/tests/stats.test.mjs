import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/simulation.mjs';
import {defaults,getSettings} from '../src/settings.mjs';
import {rssScope} from '../src/trend-store.mjs';
import {coverage,hour,readReport} from '../src/trend-report.mjs';
import {pump} from '../src/worker.mjs';
import {enqueue,drain,exposedParts} from '../src/outbox.mjs';
import {rssGuardFor} from '../src/trend-guard.mjs';
import {appendTrendSummary} from '../src/stats.mjs';
import {profileFields} from '../src/settings-fields.mjs';

const count=(a,table)=>a.sql.prepare('SELECT count(*) n FROM '+table).get().n;
const buttons=r=>r.messages.flatMap(m=>m.reply_markup?.inline_keyboard?.flat()??[]);
const find=(r,re)=>{
  const b=buttons(r).find(x=>re.test(x.text));
  assert.ok(b,r.text+' · '+re);
  assert.ok(Buffer.byteLength(b.callback_data)<=64);
  return b.callback_data;
};
async function start(t){
  const a=fixture();
  t.after(()=>a.close());
  await a.send('/start');
  const c={db:a.db,env:a.env,g:a.env.BOT_ID+':-10',topic:0,role:'admin',user:'1',s:defaults,now:a.env.CLOCK()};
  a.press=(r,re,uid=1)=>a.send(find(r,re),uid,-10,true);
  return Object.assign(a,{c});
}

function seed(a,minutes,expected,valid,hits,offset=0){
  const {sql,c}=a,scope=rssScope(c),step=minutes*60000;
  const end=c.now-offset*step*expected,from=end-step*expected;
  sql.prepare("INSERT INTO trend_segments(g,source,scope,starts,ends,first_slot,step) VALUES(?,'rss',?,?,?,?,?)")
    .run(c.g,scope,from,end,from,step);
  const run=sql.prepare(`INSERT INTO trend_runs(g,source,scope,region,mode,job,slot,collected,state,received)
    VALUES(?,'rss',?,'VN','mock',?,?,?,?,?)`);
  const sample=sql.prepare('INSERT INTO trend_samples(run_id,ref,topic,title,metric) VALUES(?,?,?,?,?)');
  for(let i=0;i<expected;i++){
    const at=from+i*step,ok=i<valid,hit=i<hits;
    const {lastInsertRowid:id}=run.run(c.g,scope,'scan-'+at,at,at,ok?'ok':'error',ok?Number(hit)*2:null);
    if(hit)for(const ref of ['a','b'])sample.run(id,ref,'thiệp họp lớp','Thiệp họp lớp',i%2?'200+':'1K+');
  }
}

test('3/4 trong 6 mốc · cùng chủ đề có hai mã, tách quét tay, không suy diễn tăng trưởng',async t=>{
  const a=await start(t);
  seed(a,10,6,4,3);
  a.setNow(a.c.now-1);
  await a.send('/setup check rss');
  a.setNow(a.c.now);
  const msg=await a.send('/stats 1h');
  assert.match(msg.text,/4\/6 mốc hợp lệ · độ phủ 66,7% · 1 lượt tay/);
  assert.match(msg.text,/hiện diện 75%/);
  assert.doesNotMatch(msg.text,/điểm phần trăm|mới so với kỳ trước/);
  assert.match((await a.press(msg,/Xem quét tay/)).text,/Thiệp mời tất niên/);
  const detail=await a.press(msg,/Căn cứ/);
  assert.match(detail.text,/2 mã nguồn/);
  assert.match(detail.text,/1K\+/);
  assert.match(detail.text,/thiếu ngày nguồn/);
});

test('hai kỳ 90/96 · 54 và 36 mốc tăng 20 điểm phần trăm, chốt nửa mở, lặp không thêm dữ liệu',async t=>{
  const a=await start(t);
  seed(a,15,96,90,36,1);
  seed(a,15,96,90,54);
  await a.send('/setup check rss');
  const n=count(a,'trend_runs');
  const before=await a.send('/stats');
  assert.match(before.text,/90\/96 mốc hợp lệ · độ phủ 93,8% · 0 lượt tay/);
  assert.match(before.text,/hiện diện 60%.*\+20 điểm phần trăm/);
  assert.doesNotMatch(before.text,/mới so với/);
  assert.equal((await a.send('/stats 24h')).text,before.text);
  assert.equal(count(a,'trend_runs'),n);
  assert.equal(count(a,'ideas'),0);
  assert.equal(count(a,'ai_usage'),0);
  assert.equal(count(a,'social_calls'),0);
  const r=await readReport(a.c,'24h');
  assert.equal(r.topics[0].previous,36);
  assert.equal(r.topics[0].hits,54);
  assert.match((await a.press(before,/^Mới$/)).text,/Không có chủ đề mới/);
});

test('lịch đổi bước, ngừng và rút hạn · không tính đoạn dừng hay tự so sánh kỳ thiếu',()=>{
  const p=coverage([{starts:0,ends:30,enabled:1,step:10,first_slot:0,paused_until:0},
    {starts:30,ends:80,enabled:1,step:15,first_slot:50,paused_until:50},
    {starts:80,ends:null,enabled:1,step:10,first_slot:80,paused_until:0}],0,100,7);
  assert.deepEqual(p,{full:false,paused:true,expected:7,ratio:1,valid:7});
});

test('phân trang sau gộp NFC, giữ dấu và tách thủ công, không gọi thêm RSS hay AI khi đọc',async t=>{
  const a=await start(t);
  const tags=['Mời','Mới','mời'.normalize('NFD'),'MỜI','Học 🎓','Họp lớp','Lễ cưới','Kỷ niệm','Sinh nhật'];
  const xml='<rss><channel>'+tags.map((n,i)=>'<item><title>'+n+'</title><pubDate>'+
    new Date(a.c.now-i*hour).toUTCString()+'</pubDate></item>').join('')+'</channel></rss>';
  delete a.env.RSS_FIXTURE;
  let requests=0;
  a.env.SOURCE_FIXTURE=()=>{requests++;return new Response(xml,{headers:{'Content-Type':'application/rss+xml'}})};
  await a.send('/setup check rss');
  a.setNow(a.c.now+1);
  const r=await a.send('/stats 7d');
  assert.match(r.text,/7 chủ đề/);
  assert.equal(buttons(r).filter(b=>b.text.startsWith('Căn cứ')).length,5);
  const next=await a.press(r,/Xem thêm/);
  assert.match(next.text,/[67]\. Mới/);
  assert.match(next.text,/Mời|MỜI|mời/);
  assert.ok((await a.press(r,/^Phù hợp$/)).text.includes('phù hợp'));
  a.sql.prepare('UPDATE evidence SET detached=1 WHERE title=?').run('Mời');
  assert.match((await a.send('/stats')).text,/8 chủ đề/);
  assert.equal(requests,1);
  assert.equal(count(a,'ideas'),0);
  assert.equal(count(a,'ai_usage'),0);
});

test('Worker · từ căn cứ RSS tới đúng 4 nháp, kiểm quyền nhóm, chat riêng, chế độ mock',async t=>{
  const a=await start(t);
  assert.equal(a.env.BOT_SOCIAL,undefined);
  await a.send('/settings role 3 member');
  await a.send('/settings role 4 editor');
  await a.send('/setup check rss');
  assert.equal((await a.send('/stats',3,3)).text,'');
  assert.equal((await a.send('/stats',5)).text,'');
  assert.match((await a.send('/stats sources',4)).text,/Google Trends/);
  const now=await a.send('/stats now',3);
  const detail=await a.press(now,/Căn cứ .*Thiệp/,3);
  assert.match(detail.text,/1 URL · 1 tên miền/);
  assert.match(detail.text,/200\+/);
  let page=detail;
  for(const re of [/Soạn nội dung/,/Cả 4 kênh/,/Xem lại yêu cầu/])page=await a.press(page,re,3);
  assert.equal(count(a,'ideas'),0);
  for(let i=0;i<2;i++)assert.match((await a.press(page,/Tạo 4 nháp/,3)).text,/4\/4/);
  assert.equal(count(a,'ideas'),4);
  assert.equal(count(a,'revisions'),4);
  assert.equal(count(a,'trend_runs'),1);
  assert.equal(count(a,'ai_usage'),0);
  assert.equal(count(a,'social_calls'),0);
  assert.equal(a.sql.prepare("SELECT count(*) n FROM ideas WHERE owner='3'").get().n,4);
  await a.send('/settings region US');
  await a.send('/settings apply');
  assert.doesNotMatch((await a.press(detail,/Soạn nội dung/,3)).text,/Thiệp mời tất niên/);
  assert.doesNotMatch((await a.send('/stats now')).text,/Thiệp mời tất niên/);
});

test('trendSummary chỉ admin, giữ 16 trường, không tự bật lịch, không đổi offset và không gửi lại unknown',async t=>{
  const a=await start(t);
  assert.equal(profileFields.length,16);
  assert.equal(defaults.trendSummary,'off');
  await a.send('/settings role 3 member');
  assert.match((await a.send('/settings trendSummary daily',3)).text,/chưa có quyền/i);
  await a.send('/settings trendSummary daily');
  assert.match((await a.send('/settings diff')).text,/trendSummary/);
  await a.send('/settings apply');
  assert.equal(count(a,'schedules'),0);
  await a.send('/setup check rss');
  const c={...a.c,s:await getSettings(a.db,a.c.g),now:a.c.now+50};
  const normal={text:'Phần mở\nThiệp',exposed:['1'],offsets:[8]};
  const withStats=await appendTrendSummary(c,'daily',normal);
  assert.ok(withStats.text.startsWith(normal.text));
  assert.match(withStats.text,/Google Trends/);
  assert.deepEqual(exposedParts(withStats),exposedParts(normal));
  assert.deepEqual(await appendTrendSummary(c,'weekly',normal),normal);
  await a.send('/settings target here');
  await a.send('/calendar send on');
  a.setNow(a.c.now+hour);
  await pump(a.env,true);
  const calendar=()=>a.sql.prepare("SELECT * FROM deliveries WHERE schedule='calendar' ORDER BY part").all();
  assert.ok(calendar().length);
  assert.ok(calendar().every(r=>r.state==='review'));
  assert.match(calendar().at(-1).body,/Google Trends RSS/);
  const id=calendar()[0].id;
  const view=await a.send('/delivery show '+id);
  await a.press(view,/Duyệt kỳ/);
  assert.ok(calendar().every(r=>r.state==='sent'));
  let invoked=0;
  a.env.TELEGRAM_MOCK=()=>{invoked++;throw Error('mất ACK')};
  await a.send('/stats');
  a.setNow(a.env.CLOCK()+600000);
  await pump(a.env);
  assert.equal(invoked,1);
  assert.equal(a.sql.prepare("SELECT count(*) n FROM deliveries WHERE state='unknown'").get().n,1);
});

test('thu hồi giữa hai phần và trước /delivery show, retry, recover kể cả cache',async t=>{
  const a=await start(t),{c}=a;
  const guard=rssGuardFor(c,c.now+hour);
  const result={text:'nhạy cảm '.repeat(700),trendGuard:guard};
  await enqueue({...c,key:'test-multi'},result);
  await drain(a.env,1);
  assert.ok(!('_trend' in a.env.MAILBOX.at(-1)));
  const original=a.sql.prepare("SELECT * FROM deliveries WHERE period='test-multi' ORDER BY part").all();
  assert.deepEqual(original.map(d=>d.state),['sent','pending']);
  a.sql.prepare("INSERT INTO settings_versions VALUES(?, 'region',1,?, ?,?,?)").run(c.g,'"US"',c.user,c.now,'region');
  await drain(a.env);
  const part=original[1].id;
  assert.equal(a.sql.prepare('SELECT state FROM deliveries WHERE id=?').get(part).state,'cancelled');
  assert.doesNotMatch((await a.send('/delivery show '+part)).text,/nhạy cảm/);
  a.sql.prepare("UPDATE deliveries SET state='blocked' WHERE id=?").run(part);
  assert.match((await a.send('/delivery retry '+part+' yes 0')).text,/phạm vi/);
  a.sql.prepare(`INSERT INTO updates(bot,id,g,user,payload,created,due,state,reply)
    VALUES(?,800,?,?,?,?,?,'failed',?)`).run(a.env.BOT_ID,c.g,c.user,JSON.stringify({topic:0,receivedMode:'mock',text:'/stats'}),
    c.now,c.now,JSON.stringify({...result,deliveryRole:'admin'}));
  assert.match((await a.send('/recover 800')).text,/phạm vi/);
  assert.equal(a.sql.prepare('SELECT state FROM updates WHERE id=800').get().state,'failed');
});

test('ngày nguồn thiếu giữ tuổi thu đầu ở mọi kỳ, số mẫu và chủ đề nằm trong cùng batch',async t=>{
  const a=await start(t);
  for(const cmd of ['/settings lookbackHours 1','/settings allowStale false','/settings apply','/setup check rss'])await a.send(cmd);
  a.setNow(a.c.now+3*hour);
  await a.send('/setup check rss');
  a.setNow(a.env.CLOCK()+1);
  for(const view of ['1h','24h','now'])assert.doesNotMatch((await a.send('/stats '+view)).text,/Hẹn nhóm bạn/);
  let batches=0;
  const db={...a.db,batch:list=>{batches++;assert.equal(list.length,4);return a.db.batch(list)}};
  const r=await readReport({...a.c,db,now:a.env.CLOCK()},'24h');
  assert.equal(batches,1);
  assert.equal(r.hand,2);
});

test('cron trễ sau khi đổi vùng không tạo tỷ lệ 1/0 trong phạm vi mới',async t=>{
  const a=await start(t);
  await a.send('/calendar scan on');
  a.setNow(a.c.now+hour+60000);
  await a.send('/settings region US');
  await a.send('/settings apply');
  await pump(a.env,true);
  a.setNow(a.env.CLOCK()+1);
  const out=await a.send('/stats 1h');
  assert.doesNotMatch(out.text,/1\/0|hiện diện 100/);
  assert.match(out.text,/ngoài đoạn lịch/);
  assert.match((await a.send('/stats now')).text,/Hẹn nhóm bạn/);
});

test('hết hạn độ mới chặn xem và duyệt bản tin cũ, không thay nội dung đang chờ',async t=>{
  const a=await start(t);
  for(const cmd of ['/settings lookbackHours 1','/settings allowStale false','/settings trendSummary daily',
    '/settings apply','/setup check rss','/settings target here','/calendar send on'])await a.send(cmd);
  a.setNow(a.c.now+hour);
  await pump(a.env,true);
  const d=a.sql.prepare("SELECT * FROM deliveries WHERE schedule='calendar'").get();
  assert.match(d.body,/Google Trends RSS/);
  a.setNow(a.c.now+3*hour);
  for(const op of ['show','approve'])assert.match((await a.send('/delivery '+op+' '+d.id)).text,/thời hạn/);
  assert.deepEqual(a.sql.prepare('SELECT * FROM deliveries WHERE id=?').get(d.id),d);
});

test('bộ lọc mới chặn cả tin thống kê đang retry',async t=>{
  const a=await start(t);
  await a.send('/setup check rss');
  a.env.TELEGRAM_MOCK=()=>({ok:false,beforeSend:true});
  await a.send('/stats now');
  delete a.env.TELEGRAM_MOCK;
  const d=a.sql.prepare("SELECT id FROM deliveries WHERE state='retry'").get();
  await a.send('/settings set exclude thiệp');
  await a.send('/settings apply');
  a.setNow(a.c.now+20000);
  await pump(a.env);
  assert.equal(a.sql.prepare('SELECT state FROM deliveries WHERE id=?').get(d.id).state,'cancelled');
});

test('đổi đích chặn phát lại phản hồi /delivery show của lịch đã cũ',async t=>{
  const a=await start(t);
  for(const cmd of ['/settings trendSummary daily','/settings apply','/setup check rss',
    '/settings target here','/calendar send on'])await a.send(cmd);
  a.setNow(a.c.now+hour);
  await pump(a.env,true);
  const d=a.sql.prepare("SELECT * FROM deliveries WHERE schedule='calendar'").get();
  a.env.TELEGRAM_MOCK=()=>({ok:false,beforeSend:true});
  await a.send('/delivery show '+d.id);
  delete a.env.TELEGRAM_MOCK;
  const retry=a.sql.prepare("SELECT id,body FROM deliveries WHERE state='retry'").get();
  assert.match(retry.body,/Google Trends RSS/);
  a.sql.prepare("UPDATE groups SET topic=topic+1,target_version=target_version+1").run();
  a.setNow(a.c.now+hour+20000);
  await pump(a.env);
  assert.equal(a.sql.prepare('SELECT state FROM deliveries WHERE id=?').get(retry.id).state,'cancelled');
});

test('dọn mẫu RSS trên 30 ngày qua phiếu có xác nhận, không xóa kho và lịch sử cũ',async t=>{
  const a=await start(t);
  await a.send('/setup check rss');
  const before=count(a,'evidence');
  a.setNow(a.c.now+31*24*hour);
  const ticket=await a.send('/retention');
  assert.match(ticket.text,/lượt RSS.* · 1/);
  assert.equal(count(a,'trend_runs'),1);
  await a.press(ticket,/Xác nhận/);
  assert.equal(count(a,'trend_runs'),0);
  assert.equal(count(a,'trend_samples'),0);
  assert.equal(count(a,'evidence'),before);
});
