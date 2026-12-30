import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from '../scripts/simulation.mjs';
import {pump} from '../src/worker.mjs';
import {getSettings} from '../src/settings.mjs';
import {mastodonScan,mastodonReport,validMastodon} from '../src/sources/mastodon.mjs';

const server='https://social.example';
const hour=3600000;
const day=Date.parse('2026-12-26T00:00:00Z');
const data=(uses=12)=>[{name:'THIỆP',url:'không-lưu',history:[
  {day:String(day/1000),uses:String(uses),accounts:'4'},
  {day:String(day/1000-86400),uses:'0',accounts:'0'}
]}];

async function setup(t){
  const app=fixture();
  t.after(()=>app.close());
  const {db,env,sql,send,setNow}=app;
  const one=(query,...args)=>sql.prepare(query).get(...args);
  const count=table=>one('SELECT count(*) n FROM '+table).n;
  const grant={server,approved:true,auto:true,read:true,free:true,storage:true,telegram:true,
    aggregate:true,daily:20,ttlMinutes:120};
  const calls=[];
  const fake={reply:()=>Response.json(data())};
  env.SOURCE_FIXTURE=(url,options)=>{calls.push({url,options});return fake.reply(options)};
  env.SOCIAL_FIXTURES={};
  const add=async chat=>{
    const input=text=>send(text,undefined,chat);
    await input('/start');
    const {g,user,role}=one('SELECT * FROM members ORDER BY rowid DESC LIMIT 1');
    env.SOCIAL_FIXTURES[g]={mastodon:grant};
    if(!chat)assert.match((await input('/stats mastodon')).text,/đang tắt/);
    await input('/settings sources mastodon');
    assert.match((await input('/settings apply')).text,/Đã áp dụng/);
    await input('/calendar scan on');
    return {db,env,g,user,role,s:await getSettings(db,g),topic:0,now:env.CLOCK()};
  };
  const c=await add();
  const due=()=>one('SELECT next_scan FROM schedules WHERE g=?',c.g).next_scan;
  const tick=async()=>{setNow(due());await pump(env,true)};
  const claim=()=>{
    const slot=due(),scheduleClaim=crypto.randomUUID();
    setNow(slot);
    sql.prepare('UPDATE schedules SET claim=?,lease=? WHERE g=?').run(scheduleClaim,slot+120000,c.g);
    return {...c,now:slot,scheduleClaim,key:'scan-'+slot};
  };
  return {...app,c,calls,grant,fake,tick,claim,add,one,count};
}

test('Mastodon chỉ quét theo lịch, Worker và nút chỉ đọc. Cùng ngày cập nhật, không dồn số hoặc tăng hạn lưu',async t=>{
  const {c,calls,fake,one,count,send,tick,setNow,env}=await setup(t);
  await send('/trends refresh');
  await send('/stats mastodon');
  assert.equal(calls.length,0);
  await tick();
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,server+'/api/v1/trends/tags');
  assert.equal(calls[0].options.method,'GET');
  assert.equal(calls[0].options.redirect,'manual');
  assert.deepEqual(calls[0].options.headers,{});
  assert.equal(count('mastodon_days'),2);
  assert.equal(count('evidence'),0);
  const first=await mastodonReport(c);
  assert.equal(await validMastodon(c,first.guard),true);
  assert.equal(await validMastodon({...c,s:{...c.s,timezone:'UTC'}},first.guard),false);
  assert.equal(await validMastodon({...c,topic:c.topic+1},first.guard),false);
  const page=await send('/stats mastodon',undefined,undefined,true);
  assert.match(page.text,/MÔ PHỎNG · Mastodon · social\.example/);
  assert.match(page.text,/2026-12-26 · #thiệp · lượt dùng 12 · tài khoản trong ngày 4/);
  assert.match(page.text,/2026-12-25 · #thiệp · lượt dùng 0 · tài khoản trong ngày 0/);
  assert.doesNotMatch(page.text,/không-lưu|Việt Nam|token/);
  assert.equal(calls.length,1);
  fake.reply=()=>Response.json(data(17));
  await tick();
  const second=await mastodonReport(c);
  assert.match(second.text,/lượt dùng 17/);
  assert.equal(second.guard.until,first.guard.until);
  assert.equal(await validMastodon(c,first.guard),false);
  assert.equal(await validMastodon(c,second.guard),true);
  assert.equal(one('SELECT uses FROM mastodon_days WHERE day=?',day).uses,17);
  assert.equal(count('mastodon_days'),2);
  assert.equal(count('mastodon_scans'),2);
  assert.equal(calls.length,2);
  setNow(second.guard.until);
  assert.equal(await validMastodon(c,second.guard),false);
  assert.doesNotMatch((await send('/stats mastodon')).text,/#thiệp/);
  assert.equal(calls.length,2);
  assert.equal(env.CLOCK(),day+3*hour);
});

test('Cấu hình tắt, thiếu quyền, host không công khai hoặc có đường dẫn, thiếu migration đều bỏ qua trước HTTP',async t=>{
  const {claim,calls,grant,count,sql,c}=await setup(t);
  const job=claim();
  for(const key of ['approved','read','auto','telegram','aggregate','storage','free']){
    grant[key]=false;
    assert.match(await mastodonScan(job),/quyền/);
    grant[key]=true;
  }
  for(const value of ['https://127.0.0.1','https://localhost','https://a.local','http://social.example',
    server+'/wrong',server+'?token=fixture','https://name:secret@social.example',server+':8000']){
    grant.server=value;
    assert.match(await mastodonScan(job),/HTTPS/);
  }
  grant.server=server;
  for(const minutes of [0,-1,3.5,1441]){
    grant.ttlMinutes=minutes;
    assert.match(await mastodonScan(job),/hạn lưu/);
  }
  grant.ttlMinutes=120;
  grant.daily=0;
  assert.match(await mastodonScan(job),/hạn mức/);
  grant.daily=1;
  const networkOff={...job,env:{...job.env,DELIVERY:'preview',BOT_SOCIAL:JSON.stringify(job.env.SOCIAL_FIXTURES)}};
  assert.match(await mastodonScan(networkOff),/quyền đọc mạng/);
  sql.exec('DROP TABLE mastodon_days');
  assert.match(await mastodonScan(job),/0002_trend_statistics/);
  assert.match((await mastodonReport(c)).text,/0002_trend_statistics/);
  assert.equal(calls.length,0);
  assert.equal(count('social_calls'),0);
});

test('Dữ liệu thiếu giữ riêng số 0. Tên Unicode trùng và ngày trùng chỉ được lưu một hàng',async t=>{
  const {tick,fake,one,count,c}=await setup(t);
  fake.reply=()=>Response.json([
    {name:'Thiệp',history:[{day:day/1000,uses:'1',accounts:'7'}]},
    {name:'THIỆP'.normalize('NFD'),history:[{day:day/1000,uses:0}]},
    {name:'thiếu',history:[{day:day/1000,accounts:12}]},
    {name:'bad',history:[{day:'invalid',accounts:0},{day:day/1000+86400,uses:20}]},
    {name:'bad\ntext',history:[{day:day/1000,uses:1}]}]);
  await tick();
  assert.equal(count('mastodon_days'),2);
  assert.equal(one("SELECT accounts FROM mastodon_days WHERE tag='thiệp'").accounts,null);
  const page=await mastodonReport(c);
  assert.match(page.text,/#thiệp · lượt dùng 0 · tài khoản trong ngày thiếu/);
  assert.match(page.text,/#thiếu · lượt dùng thiếu · tài khoản trong ngày 12/);
});

for(const [testName,reply,state] of [
  ['trả rỗng',()=>Response.json([]),'empty'],
  ['thiếu ngày',()=>Response.json([{name:'test',history:[{uses:'1',accounts:'1'}]}]),'missing'],
  ['401',()=>Response.json({},{status:401}),'waiting'],
  ['403',()=>new Response(null,{status:403}),'waiting'],
  ['sai cấu trúc',()=>Response.json({tags:[]}),'error'],
  ['sai JSON',()=>new Response('[broken]',{headers:{'content-type':'application/json'}}),'error'],
  ['sai kiểu',()=>new Response('[]'),'error'],
  ['vượt 256 KiB',()=>Response.json(['a'.repeat(256*1024)]),'error'],
  ['chuyển hướng',()=>new Response(null,{status:302,headers:{Location:'https://other.example'}}),'error'],
  ['timeout',({signal},t)=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    t.mock.timers.tick(5000);
  }),'error']
])test('Mastodon '+testName+' không suy ra số liệu',async t=>{
  const {tick,fake,calls,one,count}=await setup(t);
  if(testName==='timeout')t.mock.timers.enable({apis:['setTimeout']});
  fake.reply=options=>reply(options,t);
  await tick();
  assert.equal(calls.length,1);
  assert.equal(one('SELECT state FROM mastodon_scans').state,state);
  assert.equal(count('mastodon_days'),0);
});

for(const mode of ['daily','429'])test('Hai nhóm chia sẻ '+mode+' theo máy chủ',async t=>{
  const {tick,fake,calls,one,add,grant,count}=await setup(t);
  const other=await add(-21);
  if(mode==='daily')grant.daily=1;
  else fake.reply=()=>new Response(null,{status:429,headers:{'retry-after':'7200'}});
  await tick();
  await tick();
  assert.equal(calls.length,1);
  assert.equal(count('social_calls'),1);
  assert.equal(one('SELECT state FROM mastodon_scans').state,mode==='daily'?'ok':'quota');
  assert.doesNotMatch((await mastodonReport(other)).text,/#thiệp/);
});

test('Hai lượt xử lý cùng mốc không gọi lại máy chủ. Hạ vai trò, đổi đích hoặc rút quyền lúc đang đọc chặn ghi',async t=>{
  const {claim,calls,count}=await setup(t);
  const job=claim();
  await Promise.all([mastodonScan(job),mastodonScan({...job})]);
  await mastodonScan(job);
  assert.equal(calls.length,1);
  assert.equal(count('mastodon_scans'),1);
  for(const action of ['role','target','server','grant','lease']){
    const app=await setup(t);
    app.fake.reply=()=>{
      if(action==='role')app.sql.exec("UPDATE members SET role='member'");
      if(action==='target')app.sql.exec('UPDATE groups SET target_version=target_version+1');
      if(action==='server')app.grant.server='https://other.example';
      if(action==='grant')app.grant.aggregate=false;
      if(action==='lease')app.setNow(app.env.CLOCK()+120000);
      return Response.json(data());
    };
    await mastodonScan(app.claim());
    assert.equal(app.count('mastodon_scans'),0,action);
    assert.equal(app.count('mastodon_days'),0,action);
  }
});

test('Bản chờ retry và phản hồi đã cache đều bị chặn khi thu hồi quyền chuyển tới Telegram',async t=>{
  const {tick,c,grant,calls,env,sql,setNow,one,send}=await setup(t);
  await tick();
  const saved=await mastodonReport(c);
  assert.ok(saved.guard);
  let attempts=0;
  env.TELEGRAM_MOCK=()=>{
    attempts++;
    return {ok:false,beforeSend:true};
  };
  await send('/stats mastodon');
  const retry=one("SELECT * FROM deliveries WHERE state='retry'");
  assert.ok(retry);
  assert.equal(attempts,1);
  grant.telegram=false;
  setNow(retry.due+1);
  await pump(env);
  assert.equal(one('SELECT state FROM deliveries WHERE id=?',retry.id).state,'cancelled');
  assert.equal(attempts,1);
  const id=one('SELECT max(id)+1 n FROM updates').n;
  sql.prepare(`INSERT INTO updates(bot,id,g,user,payload,created,due,reply)
    VALUES(?,?,?,?,?,?,?,?)`).run(env.BOT_ID,id,c.g,c.user,
    JSON.stringify({topic:0,receivedMode:'mock',text:'/stats mastodon'}),env.CLOCK(),env.CLOCK(),
    JSON.stringify({text:saved.text,trendGuard:saved.guard,deliveryRole:c.role}));
  await pump(env);
  assert.equal(one('SELECT state FROM updates WHERE id=?',id).state,'failed');
  assert.equal(attempts,1);
  assert.equal(calls.length,1);
});
