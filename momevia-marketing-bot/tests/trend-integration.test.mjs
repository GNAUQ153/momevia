import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {fixture} from '../scripts/simulation.mjs';
import worker,{pump} from '../src/worker.mjs';
import {marketingAdminPath} from '../src/administration-http.mjs';
import {diagnose} from '../src/diagnostics.mjs';
import {socialTemplate} from '../scripts/connections.mjs';
import {defaults} from '../src/settings.mjs';

async function setup(t){
  const a=fixture();
  t.after(()=>a.close());
  await a.send('/start');
  const g=a.env.BOT_ID+':-10';
  const press=(result,pattern,topic=0)=>a.send(callback(result,pattern),1,-10,true,topic);
  return {...a,g,press};
}
function callback(result,pattern){
  const button=result.messages.flatMap(m=>m.reply_markup?.inline_keyboard.flat()??[]).find(b=>pattern.test(b.text));
  assert.ok(button,result.text);
  assert.ok(Buffer.byteLength(button.callback_data)<=64);
  return button.callback_data;
}

test('nguồn cũ của /today · mở, tìm, soạn thêm và chuyển chế độ đều kiểm quyền RSS',async t=>{
  const {send,sql,env,press}=await setup(t);
  await send('/setup check rss');
  const today=await send('/today');
  const first=await press(today,/Mở và sửa/);
  const more=callback(first,/Tạo thêm kênh/);
  const row=sql.prepare('SELECT id FROM ideas ORDER BY rowid LIMIT 1').get();
  const title=JSON.parse(sql.prepare('SELECT body FROM revisions WHERE id=?').get(row.id).body).subject;
  assert.ok((await send(more,1,-10,true)).text.includes(title));
  await send('/settings sources manual');
  await send('/settings apply');
  const refs=['/ideas open '+row.id+' 1','/ideas find '+title,'/ideas','/ideas copy '+row.id+' 1',more];
  for(const cmd of refs)assert.ok(!JSON.stringify(await send(cmd,1,-10,cmd===more)).includes(title));
  await send('/settings sources rss');
  await send('/settings apply');
  env.DELIVERY='preview';
  env.SOURCE_NETWORK='authorized';
  for(const cmd of refs)await send(cmd,1,-10,cmd===more);
  const previews=sql.prepare("SELECT body FROM previews WHERE key LIKE 'u%'").all();
  assert.equal(previews.length,refs.length);
  assert.ok(!JSON.stringify(previews).includes(title));
});

test('phiếu soạn theo đúng chủ đề, mẫu ngoài 20 vẫn có căn cứ và không ghi lại kho',async t=>{
  const {send,sql,env,press}=await setup(t);
  env.RSS_FIXTURE='<rss><channel>'+Array.from({length:25},(_,i)=>'<item><title>Thiệp '+(i+1)+'</title></item>').join('')+'</channel></rss>';
  const topic=73;
  await send('/setup check rss',1,-10,false,topic);
  const report=await send('/stats now',1,-10,false,topic);
  assert.equal(report.messages[0].message_thread_id,topic);
  assert.match(report.text,/25 mã nguồn/);
  const pick=await press(report,/Soạn nội dung 1$/,topic);
  const button=callback(pick,/bài ảnh/);
  assert.match((await send(button,1,-10,true,topic+1)).text,/người khác/);
  const selected=await send(button,1,-10,true,topic);
  const review=await press(selected,/Xem lại/,topic);
  const saved=await press(review,/Tạo 1/,topic);
  const open=await press(saved,/Mở Instagram/,topic);
  assert.match((await press(open,/Xem nguồn/,topic)).text,/mẫu đã chọn/);
  assert.equal(sql.prepare('SELECT count(*) n FROM evidence').get().n,20);
  assert.equal(sql.prepare('SELECT count(*) n FROM trend_runs').get().n,1);
  assert.equal(sql.prepare('SELECT count(*) n FROM ideas').get().n,1);
  assert.ok(JSON.parse(sql.prepare('SELECT body FROM revisions').get().body).assessment.sample);
  assert.doesNotMatch((await press(saved,/Mở Instagram/,topic+1)).text,/Thiệp 25/);
});

test('cache /trend trước nâng cấp thiếu quyền gốc bị chặn cả inbox và /recover',async t=>{
  const {sql,env,g,send}=await setup(t);
  for(const id of [650,651])sql.prepare(`INSERT INTO updates(bot,id,g,user,payload,created,due,state,reply)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(env.BOT_ID,id,g,'1',
    JSON.stringify({text:'/trend threads 1 saved',topic:0,receivedMode:'mock'}),env.CLOCK(),env.CLOCK(),
    id===650?'pending':'failed',JSON.stringify({text:'Nội dung hết hạn',deliveryRole:'admin'}));
  await pump(env);
  for(const id of [650,651])assert.match((await send('/recover '+id)).text,/thời hạn/);
  assert.equal(sql.prepare("SELECT count(*) n FROM updates WHERE state='failed'").get().n,2);
  assert.doesNotMatch(JSON.stringify(env.MAILBOX),/Nội dung hết hạn/);
  sql.prepare(`INSERT INTO sources(g,source,state,checked,success,detail)
    VALUES(?,'threads','active',?,?,?)`).run(g,env.CLOCK(),env.CLOCK(),
    JSON.stringify({attempt:1,mode:'mock',region:'VN',received:5,detail:'Bản lưu cũ'}));
  await send('/settings sources threads');
  await send('/settings apply');
  for(const cmd of ['/setup social','/status'])assert.doesNotMatch((await send(cmd)).text,/nhận 5 mục|Bản lưu cũ/);
});

test('đổi đích giữa khi quét và ghi · từ chối toàn bộ lô RSS',async t=>{
  const {env,sql,send,setNow}=await setup(t);
  await send('/calendar scan on');
  const xml=env.RSS_FIXTURE;
  delete env.RSS_FIXTURE;
  let requests=0;
  env.SOURCE_FIXTURE=()=>{
    requests++;
    sql.prepare('UPDATE groups SET topic=1,target_version=target_version+1').run();
    return new Response(xml,{headers:{'Content-Type':'application/rss+xml'}});
  };
  setNow(sql.prepare('SELECT next_scan FROM schedules').get().next_scan);
  await pump(env,true);
  assert.equal(requests,1);
  for(const table of ['trend_runs','trend_samples','rss_buffer','evidence'])
    assert.equal(sql.prepare('SELECT count(*) n FROM '+table).get().n,0);
});

test('authorized giả lập · chặn đích ngoài danh sách và không gửi metadata nội bộ lên Telegram',async t=>{
  const {env,sql,send}=await setup(t);
  await send('/setup check rss');
  const mock=await send('/stats now');
  assert.match(mock.text,/MÔ PHỎNG/);
  const before=globalThis.fetch,requests=[];
  // Không gọi fetch gốc, Socket.connect vẫn do simulation chặn.
  t.after(()=>{globalThis.fetch=before});
  globalThis.fetch=async(href,options)=>{
    requests.push({host:new URL(href).hostname,body:JSON.parse(options.body)});
    return Response.json({ok:true,result:{message_id:31}});
  };
  Object.assign(env,{DELIVERY:'authorized',SOURCE_NETWORK:'authorized',CONFIRMED_BOT:env.BOT_ID,
    BOT_TOKEN:env.BOT_ID+':'+'x'.repeat(32),CONFIRMED_CHATS:'-10'});
  await send('/stats now');
  assert.equal(requests.length,1);
  assert.equal(requests[0].host,'api.telegram.org');
  assert.equal(requests[0].body.chat_id,'-10');
  assert.doesNotMatch(JSON.stringify(requests),/_trend|MÔ PHỎNG|Thiệp mời tất niên/);
  env.CONFIRMED_CHATS='';
  await send('/stats now');
  assert.equal(requests.length,1);
  assert.equal(sql.prepare('SELECT count(*) n FROM trend_runs').get().n,1);
});

test('cấu hình nguồn mới đều tắt, không tự cấp quyền và chẩn đoán theo từng migration',async t=>{
  const {env,sql,send}=await setup(t);
  const options=socialTemplate()['<bot_id>:<chat_id>'];
  for(const grant of Object.values(options)){
    const profile=grant.pages?.[0]??grant;
    assert.equal(profile.daily,0);
    assert.equal(Object.values(profile).some(x=>typeof x==='boolean'),false);
  }
  assert.ok(!defaults.sources.includes('mastodon'));
  const before=await diagnose(env);
  assert.match(before.trends,/Google Trends/);
  sql.exec(`DROP TRIGGER trend_settings; DROP TRIGGER trend_owner_lost;
    DROP TABLE trend_samples; DROP TABLE trend_runs; DROP TABLE trend_segments;
    DROP TABLE mastodon_days; DROP TABLE mastodon_scans; DROP TABLE social_stats;`);
  const after=await diagnose(env);
  assert.match(after.trends,/0002/);
  assert.match(after.mastodon,/0002/);
  assert.match(after.socialStats,/0002/);
  assert.match((await send('/stats')).text,/0002/);
  await send('/setup check rss');
  assert.match((await send('/browse')).text,/Thiệp mời tất niên/);
  assert.match((await send('/calendar scan on')).text,/Quét nền mỗi/);
  assert.match((await send('/today')).text,/GỢI Ý/);
});

test('nâng cấp 0001 có dữ liệu · bảo toàn nháp, lịch, FTS, lịch sử, quyền, hàng chờ và unknown',async t=>{
  const {sql,env,send,setNow}=await setup(t);
  sql.exec(`DROP TRIGGER trend_settings; DROP TRIGGER trend_owner_lost;
    DROP TABLE trend_samples; DROP TABLE trend_runs; DROP TABLE trend_segments;
    DROP TABLE mastodon_days; DROP TABLE mastodon_scans; DROP TABLE social_stats;`);
  await send('/settings role 3 editor');
  await send('/setup check rss');
  env.RSS_FIXTURE=env.RSS_FIXTURE.replace('200+','1K+');
  await send('/setup check rss');
  await send('/settings target here');
  await send('/calendar on');
  await send('/settings set tone ấm áp',3);
  setNow(env.CLOCK()+3600000);
  await pump(env,true);
  env.TELEGRAM_MOCK=()=>{throw Error('mất ACK')};
  await send('/help');
  delete env.TELEGRAM_MOCK;
  const rows=table=>sql.prepare('SELECT * FROM '+table+' ORDER BY 1,2').all();
  const names=['members','groups','evidence','rss_observations','ideas','revisions','idea_heads','idea_basis',
    'settings_drafts','schedules','updates','deliveries','exposure','exposure_parts'];
  const before=names.map(rows);
  for(const [i,table] of names.entries())assert.ok(before[i].length,table);
  for(const state of ['review','unknown'])assert.ok(rows('deliveries').some(d=>d.state===state));
  const dir=new URL('../migrations/',import.meta.url);
  const files=readdirSync(dir).filter(n=>/^000[1-4]_.*\.sql$/.test(n)).sort();
  assert.deepEqual(files,['0001_initial.sql','0002_trend_statistics.sql']);
  const parts=readFileSync(new URL(files[1],dir),'utf8').split('-- statement-breakpoint');
  assert.equal(parts.length,21);
  for(const part of parts)sql.exec(part);
  assert.deepEqual(names.map(rows),before);
  for(const table of ['trend_runs','trend_samples','trend_segments','mastodon_scans','mastodon_days','social_stats'])
    assert.equal(rows(table).length,0);
  assert.equal(sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
  setNow(env.CLOCK()+600000);
  assert.match((await send('/browse thiệp')).text,/Thiệp mời tất niên/);
  const prior=rows('revisions').find(r=>JSON.parse(r.body).subject==='Thiệp mời tất niên');
  assert.match((await send('/ideas observations '+prior.id+' 1')).text,/200\+/);
  assert.equal(rows('deliveries').filter(r=>r.state==='unknown').length,1);
});

test('cổng Admin giả lập chỉ trả trạng thái, không lộ số mẫu trong bản lưu xã hội đã cũ',async t=>{
  const {env,g,sql}=await setup(t);
  env.MARKETING_ADMIN_KEY=randomBytes(32).toString('base64url');
  const grant={actor:'reviewer',id:'sources-check',label:'Nhóm mô phỏng',chat:g.split(':')[1],member:'1',
    topic:null,permissions:['open','status','sources']};
  env.MARKETING_ADMIN_GRANTS=JSON.stringify([grant]);
  sql.prepare(`INSERT INTO sources(g,source,state,detail,checked,success)
    VALUES(?,'threads','active',?,?,?)`).run(g,JSON.stringify({attempt:1,received:5,
    detail:'tiêu đề riêng',region:'VN',mode:'mock'}),env.CLOCK(),env.CLOCK());
  const request=new Request('https://test.example'+marketingAdminPath,{method:'POST',headers:{
    'Content-Type':'application/json',Authorization:'Bearer '+env.MARKETING_ADMIN_KEY},
    body:JSON.stringify({actor:grant.actor,session:randomBytes(32).toString('hex'),
      input:{action:'read',section:'sources',group:grant.id}})});
  const response=await worker.fetch(request,env,{waitUntil:()=>{}});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.sources.find(x=>x.key==='threads').count,null);
  assert.doesNotMatch(JSON.stringify(data),/tiêu đề riêng|received|trendGuard/);
  assert.deepEqual(data.fields,[]);
});

test('settings · bí danh chỉ mở rộng danh sách kênh, không đổi nguồn hay thêm quyền sửa lịch',async t=>{
  const {send,sql}=await setup(t);
  await send('/settings role 3 editor');
  await send('/settings set channels IG,FB,Reels',3);
  await send('/settings apply channels',3);
  assert.deepEqual(JSON.parse(sql.prepare("SELECT value FROM settings_versions WHERE field='channels'").get().value),
    ['instagram','facebook','reels']);
  await send('/settings set trendSummary both',3);
  await send('/settings apply',3);
  assert.equal(sql.prepare("SELECT count(*) n FROM settings_versions WHERE field IN ('sources','trendSummary')").get().n,0);
});
