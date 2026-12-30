import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fixture } from '../scripts/simulation.mjs';
import { pump } from '../src/worker.mjs';
import { getSettings } from '../src/settings.mjs';
import { list, findItem, scan } from '../src/sources/index.mjs';
import { parseRSS } from '../src/sources/rss.mjs';
import { modeOf } from '../src/sources/rss-buffer.mjs';
import { rssScope, trendSchema } from '../src/trend-store.mjs';

const feed=items=>'<rss xmlns:ht="https://trends.google.com/trending/rss"><channel><title>RSS</title>'+
  items.join('')+'</channel></rss>';
const item=(title,details='')=>'<item><title>'+title+'</title>'+details+'</item>';
const news=url=>'<ht:news_item><ht:news_item_url><![CDATA['+url+']]></ht:news_item_url></ht:news_item>';
const traffic=n=>'<ht:approx_traffic>'+n+'</ht:approx_traffic>';
const response=(data,status=200)=>new Response(data,{status,headers:{'content-type':'application/rss+xml'}});
const rows=Array.from({length:25},(_,i)=>item('Lời mời '+i));
const largeFeed=feed([...rows,...rows.slice(-3)]);
const rssOnly={only:'rss'};
const minute=60_000;

async function setup(t){
  const app=fixture();
  t.after(()=>app.close());
  const {sql,db,env}=app;
  await app.send('/start');
  const one=(query,...args)=>sql.prepare(query).get(...args);
  const count=table=>one('SELECT count(*) n FROM '+table).n;
  const {g,user,role}=one('SELECT * FROM members');
  const c={db,env,g,user,role,key:'manual-fixture',now:env.CLOCK(),s:await getSettings(db,g)};
  return {...app,c,one,count};
}

test('28 dòng → 25 mã trước khi đưa 20 mục vào kho. Xả lô trong khi chờ không tạo mẫu',async t=>{
  const {send,env,one,count,sql}=await setup(t);
  delete env.RSS_FIXTURE;
  let requests=0;
  env.SOURCE_FIXTURE=async url=>{
    requests++;
    assert.equal(new URL(url).hostname,'trends.google.com');
    return response(largeFeed);
  };
  assert.match((await send('/setup check rss')).text,/vừa đọc 25 mục/);
  assert.equal(count('evidence'),20);
  assert.equal(one('SELECT count(DISTINCT ref) n FROM trend_samples').n,25);
  assert.equal(one('SELECT json_array_length(payload) n FROM rss_buffer').n,5);
  const {received,pending,slot,state}=one('SELECT * FROM trend_runs');
  assert.deepEqual([received,pending,slot,state],[25,5,null,'ok']);
  sql.prepare("UPDATE sources SET retry=? WHERE source='rss'").run(env.CLOCK()+minute);
  assert.match((await send('/setup check rss')).text,/5 bài từ lô đã giữ/);
  assert.equal(requests,1);
  assert.equal(count('evidence'),25);
  assert.equal(count('trend_runs'),1);
  assert.equal(count('trend_samples'),25);
  assert.equal(one('SELECT json_array_length(payload) n FROM rss_buffer').n,0);
});

test('Mục mới và hàng chờ cùng một batch không làm lẫn mốc thu, kể cả khi RSS trả rỗng',async t=>{
  const {c,env,one,count,setNow}=await setup(t);
  env.RSS_FIXTURE=largeFeed;
  await scan(c,rssOnly);
  setNow(c.now+minute);
  env.RSS_FIXTURE=feed([]);
  await scan({...c,key:'empty',now:env.CLOCK()},rssOnly);
  assert.equal(count('evidence'),25);
  assert.equal(count('trend_samples'),25);
  const {received,collected,state}=one('SELECT * FROM trend_runs WHERE job=?','empty');
  assert.deepEqual([received,collected,state],[0,env.CLOCK(),'ok']);
  assert.equal(one('SELECT max(collected) latest FROM evidence').latest,c.now);
});

test('NFC, dấu, ngày thiếu, ngưỡng và news_item đơn/mảng, không lưu URL hoặc bí mật',async t=>{
  const {env,c,sql,one}=await setup(t);
  const bad=['https://auth.example/x?api_key=hidden','https://auth.example/x?%74oken=hidden',
    'https://user:password@auth.example/x','https://auth.example/x#access_token=hidden',
    'https://auth.example/x?X-Amz-Signature=hidden','http://auth.example/x','https://localhost/a',
    'https://127.0.0.1/a','https://bad.example/%zz','not a URL'];
  env.RSS_FIXTURE=feed([
    item('MỜI HỌP LỚP'.normalize('NFD'),news('https://News.example/a?utm_source=one')),
    item('Mời họp lớp',traffic('1K+')+news('https://news.example/a?utm_medium=two')+
      news('https://news.example/b')+news('https://other.example/a')+bad.map(news).join('')),
    item('Moi hop lop',traffic('200+')+'<pubDate>?</pubDate>'),
    item('Thiệp lớp',traffic('sai')+'<pubDate>Sat, 26 Dec 2026 06:00:00 +0700</pubDate>')
  ]);
  await scan(c,rssOnly);
  const samples=sql.prepare('SELECT * FROM trend_samples ORDER BY id').all();
  assert.deepEqual(samples.map(x=>x.topic),['mời họp lớp','moi hop lop','thiệp lớp']);
  assert.deepEqual(samples.map(x=>x.metric),['1K+','200+',null]);
  assert.deepEqual(samples.map(x=>x.published),[null,null,Date.parse('2026-12-25T23:00:00Z')]);
  const links=JSON.parse(samples[0].links);
  assert.deepEqual(links.map(([,host])=>host),['news.example','news.example','other.example']);
  assert.equal(new Set(links.map(([id])=>id)).size,3);
  for(const [hash] of links)assert.match(hash,/^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(samples),/utm_|hidden|https:|auth\.example/);
  assert.equal(one('SELECT count(*) n FROM trend_samples x JOIN evidence e ON x.ref=e.ref').n,3);
});

test('Hai worker cùng công việc và chạy lại sau mất xác nhận không nhân số liệu hoặc cập nhật kho lần hai',async t=>{
  const {c,env,count,one}=await setup(t);
  let requests=0;
  delete env.RSS_FIXTURE;
  env.SOURCE_FIXTURE=async()=>{requests++;return response(largeFeed)};
  await Promise.all([scan(c,rssOnly),scan({...c},rssOnly)]);
  const before=requests;
  assert.match(await scan(c,rssOnly),/Đã ghi nhận lượt này/);
  assert.equal(requests,before);
  assert.equal(count('trend_runs'),1);
  assert.equal(count('trend_samples'),25);
  assert.equal(count('evidence'),20);
  assert.equal(one('SELECT json_array_length(payload) n FROM rss_buffer').n,5);
});

test('Tranh phiên bản rss_buffer, lỗi giữa giao dịch và mất ACK DB đều có thể phục hồi',async t=>{
  const {env,c,db,sql,count}=await setup(t);
  let requests=0,batches=0;
  delete env.RSS_FIXTURE;
  env.SOURCE_FIXTURE=async()=>{requests++;return response(largeFeed)};
  sql.exec("CREATE TRIGGER reject_sample BEFORE INSERT ON trend_samples BEGIN SELECT RAISE(ABORT,'test-only'); END");
  await assert.rejects(scan(c,rssOnly),/test-only/);
  for(const table of ['trend_runs','trend_samples','rss_buffer','evidence','sources'])assert.equal(count(table),0);
  sql.exec('DROP TRIGGER reject_sample');
  const race={...db,batch(statements){
    if(++batches===1){
      sql.prepare('INSERT INTO rss_buffer(g,region,mode,version,payload) VALUES(?,?,?,?,?)')
        .run(c.g,c.s.region,'mock','other','[]');
      return db.batch(statements);
    }
    db.batch(statements);
    throw Error('ACK DB');
  }};
  await assert.rejects(scan({...c,db:race},rssOnly),/ACK DB/);
  assert.equal(batches,2);
  assert.equal(requests,2);
  await scan(c,rssOnly);
  assert.equal(requests,2);
  assert.equal(count('trend_runs'),1);
  assert.equal(count('trend_samples'),25);
  assert.equal(count('evidence'),20);
});

for(const [name,makeResult,expected] of [
  ['401',()=>response('',401),'waiting'],['403',()=>response('',403),'waiting'],
  ['429',()=>response('',429),'quota'],['503',()=>response('',503),'busy'],
  ['XML hỏng',()=>response('<rss>'),'error'],
  ['sai kiểu',()=>Response.json({}),'error'],
  ['quá dung lượng',()=>response('a'.repeat(256*1024+1)),'error'],
  ['timeout',(t,{signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    t.mock.timers.tick(5000);
  }),'error']
])test('RSS '+name+' ghi trạng thái riêng, không thay số mục thiếu bằng 0',async t=>{
  const {c,env,one,count}=await setup(t);
  if(name==='timeout')t.mock.timers.enable({apis:['setTimeout']});
  delete env.RSS_FIXTURE;
  env.SOURCE_FIXTURE=(_,options)=>makeResult(t,options);
  await scan(c,rssOnly);
  const {received,state}=one('SELECT * FROM trend_runs');
  assert.deepEqual([received,state],[null,expected]);
  assert.equal(count('trend_samples'),0);
  assert.equal(count('evidence'),0);
  if(name==='429'){
    await scan({...c,key:'other'},rssOnly);
    assert.equal(count('trend_runs'),1);
  }
});

test('Guard SQL khóa vai trò, vùng và nguồn giữa kiểm tra và batch',async t=>{
  for(const change of ['role','region','sources']){
    const {db,c,sql,count,env}=await setup(t);
    env.RSS_FIXTURE=largeFeed;
    const claim=crypto.randomUUID();
    sql.prepare("INSERT INTO updates(bot,id,g,user,created,due,state,claim) VALUES(?,?,?,?,?,?,'working',?)")
      .run(env.BOT_ID,100,c.g,c.user,c.now,c.now+minute,claim);
    const race={...db,batch(statements){
      if(change==='role')sql.prepare("UPDATE members SET role='member' WHERE g=?").run(c.g);
      else sql.prepare('INSERT INTO settings_versions VALUES(?,?,1,?,?,?,?)')
        .run(c.g,change,JSON.stringify(change==='region'?'US':[]),c.user,c.now,'changed');
      return db.batch(statements);
    }};
    assert.match(await scan({...c,claim,db:race},rssOnly),/quyền/);
    for(const table of ['trend_runs','trend_samples','rss_buffer','evidence','sources'])assert.equal(count(table),0,change);
  }
});

test('Đổi vùng, tắt RSS, đổi chế độ hoặc nhóm không cho mở dữ liệu mô phỏng ngoài phạm vi',async t=>{
  const {c,one,count,env}=await setup(t);
  await scan(c,rssOnly);
  const {id}=one('SELECT id FROM evidence LIMIT 1');
  assert.ok(await findItem(c,id));
  const preview={...c,env:{...env,DELIVERY:'authorized'}};
  const live={...c,env:{...preview.env,CONFIRMED_BOT:env.BOT_ID,BOT_TOKEN:env.BOT_ID+':'+'x'.repeat(32)}};
  assert.equal(modeOf(preview),'preview');
  assert.equal(modeOf(live),'authorized');
  assert.notEqual(rssScope(preview),rssScope(live));
  for(const other of [
    {...c,s:{...c.s,region:'US'}},{...c,s:{...c.s,sources:[]}}, {...c,g:c.g+'0'},
    preview,live
  ]){
    assert.deepEqual(await list(other,{source:'rss'}),[]);
    assert.equal(await findItem(other,id),null);
    if(other.env!==env)assert.match(await scan(other,rssOnly),/quyền/);
  }
  assert.equal(count('trend_runs'),3);
  assert.equal(one('SELECT count(DISTINCT scope) n FROM trend_runs').n,3);
});

test('RSS chỉ theo một chuyển hướng cùng miền, feed và vùng, kiểm quyền lần nữa trước yêu cầu kế',async t=>{
  const {c,env,one,count,sql}=await setup(t);
  const xml=env.RSS_FIXTURE;
  delete env.RSS_FIXTURE;
  const ok='/trending/rss/?geo='+c.s.region;
  function redirect(location){
    return new Response(null,{status:302,headers:{location}});
  }
  for(const location of ['https://other.example'+ok,ok.replace(c.s.region,'US'),ok+'&other=1',ok+'#frag']){
    let calls=0;
    env.SOURCE_FIXTURE=()=>{calls++;return redirect(location)};
    await scan({...c,key:location},rssOnly);
    assert.equal(calls,1);
  }
  const calls=[];
  env.SOURCE_FIXTURE=(url,options)=>{
    assert.equal(options.redirect,'manual');
    calls.push(url);
    return calls.length===1?redirect(ok):response(xml);
  };
  await scan(c,rssOnly);
  assert.equal(calls.length,2);
  assert.equal(calls[1],'https://trends.google.com'+ok);
  assert.equal(one("SELECT count(*) n FROM trend_runs WHERE state='ok'").n,1);
  const before=count('trend_runs');
  for(const change of ['network','permission']){
    const claim=crypto.randomUUID();
    sql.prepare("INSERT INTO updates(bot,id,g,user,created,due,state,claim) VALUES(?,?,?,?,?,?,'working',?)")
      .run(env.BOT_ID,change==='network'?101:102,c.g,c.user,c.now,c.now+minute,claim);
    let n=0;
    env.SOURCE_NETWORK='authorized';
    env.SOURCE_FIXTURE=()=>{
      n++;
      if(change==='network')delete env.SOURCE_NETWORK;
      else sql.prepare("UPDATE members SET role='member' WHERE g=?").run(c.g);
      return redirect(ok);
    };
    await scan({...c,claim,key:change},rssOnly);
    assert.equal(n,1,change);
    assert.equal(count('trend_runs'),before);
  }
});

test('Nâng cấp từ kho có dữ liệu, giữ mã cũ, FTS, trigger và không dựng lịch sử giả',async t=>{
  const {sql,db,c,env,one,count}=await setup(t);
  sql.exec(`DROP TRIGGER trend_settings; DROP TRIGGER trend_owner_lost;
    DROP TABLE trend_samples; DROP TABLE trend_runs; DROP TABLE trend_segments;
    DROP TABLE mastodon_days; DROP TABLE mastodon_scans; DROP TABLE social_stats;`);
  assert.equal(await trendSchema(db),false);
  env.RSS_FIXTURE=feed([item('Mời họp lớp',traffic('200+'))]);
  assert.match(await scan(c,rssOnly),/migration 0002/);
  const {legacyRef}=parseRSS(env.RSS_FIXTURE,c.s.region,true)[0];
  sql.prepare('UPDATE evidence SET ref=?,detached=1').run(legacyRef);
  const original=one('SELECT * FROM evidence');
  const migration=readFileSync(new URL('../migrations/0002_trend_statistics.sql',import.meta.url),'utf8');
  for(const statement of migration.split('-- statement-breakpoint'))sql.exec(statement);
  assert.ok(await trendSchema(db));
  assert.equal(count('trend_runs'),0);
  assert.equal(count('trend_segments'),0);
  assert.deepEqual(one('SELECT * FROM evidence'),original);
  env.RSS_FIXTURE=feed([item('MỜI HỌP LỚP',traffic('1K+'))]);
  await scan({...c,key:'after-upgrade'},rssOnly);
  const saved=one('SELECT * FROM evidence');
  assert.deepEqual([saved.id,saved.ref,saved.detached,saved.metric],[original.id,legacyRef,1,'1K+']);
  assert.equal(one('SELECT ref FROM trend_samples').ref,legacyRef);
  assert.equal(one('SELECT metric FROM rss_observations').metric,'200+');
  assert.equal((await list(c,{query:'họp lớp'}))[0].id,original.id);
  sql.exec('PRAGMA foreign_keys=OFF; DELETE FROM trend_runs');
  assert.equal(count('trend_samples'),0);
  assert.equal(count('rss_observations'),1);
  assert.equal(count('evidence'),1);
});

test('Lịch theo đoạn, rút ngắn tạm dừng, đổi vùng, nguồn, chu kỳ và thu hồi quyền',async t=>{
  const {c,send,env,setNow,one,sql}=await setup(t);
  const current=()=>one('SELECT * FROM trend_segments WHERE ends IS NULL');
  await send('/calendar scan on');
  assert.deepEqual([current().starts,current().scope,current().first_slot],
    [c.now,rssScope(c),c.now+60*minute]);
  setNow(c.now+60*minute);
  await pump(env,true);
  const {slot,job}=one('SELECT * FROM trend_runs');
  assert.deepEqual([slot,job],[env.CLOCK(),'scan-'+env.CLOCK()]);
  setNow(c.now+61*minute);
  await send('/pause all 2027-01-10');
  const long=current().paused_until;
  setNow(c.now+62*minute);
  await send('/pause all 2027-01-01');
  assert.ok(current().paused_until<long);
  assert.equal(current().paused_until,current().first_slot);
  setNow(c.now+63*minute);
  await send('/resume');
  assert.equal(current().first_slot,env.CLOCK()+60*minute);
  assert.equal(current().paused_until,0);
  for(const change of ['region US','sources []','sources rss','scanMinutes 15']){
    setNow(env.CLOCK()+minute);
    await send('/settings '+change);
    await send('/settings apply');
    assert.equal(current().starts,env.CLOCK(),change);
    assert.equal(JSON.parse(current().scope)[1],'US');
    assert.equal(current().first_slot===null,change==='sources []');
  }
  assert.equal(current().step,15*minute);
  assert.equal(one('SELECT active FROM schedules').active,0);
  setNow(current().first_slot);
  sql.prepare("UPDATE members SET role='member' WHERE g=?").run(c.g);
  await pump(env,true);
  assert.equal(current(),undefined);
  assert.equal(one('SELECT max(ends) t FROM trend_segments').t,env.CLOCK());
  const segments=sql.prepare('SELECT starts,ends FROM trend_segments ORDER BY id').all();
  for(let i=1;i<segments.length;i++)assert.equal(segments[i-1].ends,segments[i].starts);
});
