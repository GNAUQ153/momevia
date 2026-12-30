import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import {fixture} from '../scripts/simulation.mjs';
import worker,{diagnose,pump} from '../src/worker.mjs';
import {marketingAdminPath} from '../src/admin-grants.mjs';
import {groupEnvironment} from '../src/group-connections.mjs';
import {getSettings} from '../src/settings.mjs';
import {aiCapability} from '../src/ai.mjs';
import {config} from '../src/config.mjs';

const random=()=>randomBytes(32).toString('base64url');
const fields=page=>Object.fromEntries(page.fields.map(f=>[f.key,f]));
async function start(t){
  const a=fixture(),{send,sql,env}=a;
  const restore=globalThis.fetch;
  t.after(()=>{globalThis.fetch=restore;a.close()});
  assert.equal(sql.prepare('PRAGMA database_list').get().file,'');
  for(const chat of [-10,-20])await send('/start',1,chat);
  const g=env.BOT_ID+':-10',other=env.BOT_ID+':-20';
  const grant={actor:'admin-a',member:'1',id:'team',label:'Đội thử',topic:null,chat:'-10',
    permissions:['open','status','content','sources','schedule','ai']};
  const session=randomBytes(32).toString('hex');
  const rss=env.RSS_FIXTURE;
  delete env.DELIVERY;
  delete env.RSS_FIXTURE;
  env.MARKETING_ADMIN_KEY=random();
  env.BOT_TOKEN=env.BOT_ID+':'+random();
  env.CONFIRMED_BOT=env.BOT_ID;
  env.CONFIRMED_CHATS='-10,-20';
  const profile={account:randomUUID(),token:random(),queries:['thiệp'],daily:8,
    scopes:['threads_basic','threads_keyword_search'],purpose:'manage_business_presence'};
  const social=()=>{env.BOT_SOCIAL=JSON.stringify({[g]:{threads:profile},[other]:{threads:profile}})};
  social();
  const grants=()=>{env.MARKETING_ADMIN_GRANTS=JSON.stringify([grant])};
  grants();
  const calls=[];
  globalThis.fetch=async(href,init)=>{
    const host=new URL(href).hostname;
    calls.push(host);
    if(host==='api.telegram.org'){
      assert.equal(JSON.parse(init.body).chat_id,'-10');
      return Response.json({ok:true,result:{message_id:21}});
    }
    if(host==='trends.google.com')return new Response(rss,{headers:{'Content-Type':'application/rss+xml'}});
    if(host==='graph.threads.net')return Response.json({data:[]});
    throw Error('Đích không có trong fixture.');
  };
  async function request(action,body={},section='connections',binding=session,environment=env){
    const input={action,group:grant.id,section,...body};
    const res=await worker.fetch(new Request('https://worker.example'+marketingAdminPath,{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.MARKETING_ADMIN_KEY},
      body:JSON.stringify({actor:grant.actor,session:binding,input})}),environment,{waitUntil:()=>{}});
    const text=await res.text();
    for(const secret of [env.MARKETING_ADMIN_KEY,env.BOT_SECRET,env.BOT_TOKEN,profile.account,profile.token])
      assert.ok(!text.includes(secret));
    return {status:res.status,...JSON.parse(text)};
  }
  const read=()=>request('read');
  async function changes(values){
    const page=await read(),list=fields(page);
    return {operation:randomUUID(),context:page.context,changes:Object.entries(values).map(([key,value])=>
      ({key,value,base:list[key]?.rev??0,draftRev:0}))};
  }
  async function confirm(values){
    const input=await changes(values);
    const preview=await request('preview',input);
    assert.equal(preview.status,200,JSON.stringify(values));
    assert.notEqual(input.context,preview.context);
    return {...input,context:preview.context,operation:randomUUID()};
  }
  async function apply(values){
    const input=await confirm(values);
    const res=await request('apply',input);
    assert.equal(res.status,200,JSON.stringify(values));
    return res;
  }
  const latest=()=>sql.prepare("SELECT count(*) n FROM settings_versions WHERE field='connectionModes'").get().n;
  return {...a,g,other,profile,social,grant,grants,calls,request,read,changes,confirm,apply,latest};
}

test('thiếu cờ triển khai giữ preview, nguồn và AI tắt dù có sẵn khóa, xác nhận đúng nhóm và đúng thao tác',async t=>{
  const a=await start(t);
  const page=fields(await a.read());
  assert.equal(page.telegramMode.value,'preview');
  for(const field of ['threadsMode','rssMode','aiMode'])assert.equal(page[field].value,'off');
  await a.send('/setup check rss');
  await a.send('/status');
  assert.deepEqual(a.calls,[]);
  const direct=await a.changes({telegramMode:'authorized'});
  assert.equal((await a.request('apply',direct)).status,409);
  const input=await a.confirm({telegramMode:'authorized',rssMode:'read'});
  assert.equal((await a.request('apply',input,'connections',randomBytes(32).toString('hex'))).status,409);
  const modified=structuredClone(input);
  modified.changes.pop();
  assert.equal((await a.request('apply',modified)).status,409);
  assert.equal(a.latest(),0);
  const applied=await a.request('apply',input);
  assert.equal(applied.status,200);
  assert.deepEqual(await a.request('apply',input),applied);
  assert.deepEqual(await a.request('result',{operation:input.operation}),applied);
  assert.equal(a.latest(),1);
  assert.equal(config(await groupEnvironment(a.env,a.other)).mode,'preview');
  assert.deepEqual(a.calls,[]);
  await a.send('/setup check rss',1,-20);
  assert.deepEqual(a.calls,[]);
  await a.send('/setup check rss');
  assert.deepEqual(a.calls,['trends.google.com','api.telegram.org']);
  assert.equal(a.sql.prepare('SELECT mode FROM trend_runs').get().mode,'authorized');
  assert.match((await diagnose(a.env,{chat:'-10'})).delivery,/authorized/);
  await a.apply({telegramMode:'preview',rssMode:'off'});
  await a.send('/setup check rss');
  assert.equal(a.calls.length,2);
  assert.equal(config(await groupEnvironment(a.env,a.g)).mode,'preview');
  assert.equal(a.sql.prepare('SELECT count(*) n FROM schedules').get().n,0);
});

test('hồ sơ nguồn gọn chỉ hoạt động đúng nhóm, đúng tài khoản, tách khỏi RSS, không gửi khóa ra giao diện',async t=>{
  const a=await start(t);
  await a.apply({sources:['rss','threads'],threadsMode:'manual'});
  assert.equal(fields(await a.read()).threadsMode.value,'manual');
  assert.equal(fields(await a.read()).rssMode.value,'off');
  await a.send('/setup check rss');
  await a.send('/trend threads');
  assert.deepEqual(a.calls,['graph.threads.net']);
  a.profile.account=randomUUID();
  a.social();
  assert.equal(fields(await a.read()).threadsMode.value,'off');
  a.setNow(a.env.CLOCK()+5000);
  await a.send('/trend threads');
  assert.equal(a.calls.length,1);
  assert.equal(a.sql.prepare('SELECT count(*) n FROM social_stats').get().n,0);
  const stored=JSON.stringify(a.sql.prepare("SELECT value FROM settings_versions WHERE field='connectionModes'").all());
  assert.ok(!stored.includes(a.profile.token));
});

test('cấu hình cũ giới hạn quyền, cờ tắt chặn cả UI và tác vụ chờ',async t=>{
  const a=await start(t);
  await a.apply({telegramMode:'authorized',rssMode:'read',threadsMode:'stats'});
  Object.assign(a.env,{DELIVERY:'preview',SOURCE_NETWORK:'off',AI_ACCESS:'off',AI_RSS_ACCESS:'off'});
  const page=fields(await a.read());
  for(const key of ['telegramMode','rssMode','aiMode','threadsMode'])assert.equal(page[key].editable,false);
  assert.equal((await a.request('preview',await a.changes({threadsMode:'stats'}))).status,403);
  await a.send('/setup check rss');
  await a.send('/help');
  assert.deepEqual(a.calls,[]);
  delete a.env.DELIVERY;
  a.env.CONFIRMED_CHATS='-20';
  assert.equal(config(await groupEnvironment(a.env,a.g)).mode,'preview');
  assert.equal(fields(await a.read()).telegramMode.editable,false);
});

test('quyền theo từng mục, không chấp nhận khóa lạ, không thể áp dụng sau hạ quyền hoặc đổi đích',async t=>{
  const a=await start(t);
  a.grant.permissions=['open','status','content','sources'];
  a.grants();
  const view=fields(await a.read());
  assert.ok(view.rssMode);
  assert.equal(view.telegramMode,undefined);
  assert.equal(view.aiMode,undefined);
  assert.equal((await a.request('preview',await a.changes({telegramMode:'authorized'}))).status,403);
  assert.equal((await a.request('preview',await a.changes({BOT_TOKEN:'secret'}))).status,400);
  assert.equal((await a.request('preview',await a.changes({sources:['rss','rss']}))).status,400);
  assert.equal((await a.request('draft',await a.changes({rssMode:'read'}))).status,400);
  const input=await a.confirm({rssMode:'read'});
  a.sql.prepare('UPDATE groups SET target_version=target_version+1 WHERE g=?').run(a.g);
  assert.equal((await a.request('apply',input)).status,409);
  const next=await a.confirm({rssMode:'read'});
  a.sql.prepare("UPDATE members SET role='member' WHERE g=?").run(a.g);
  assert.equal((await a.request('apply',next)).status,403);
  assert.equal(a.latest(),0);
});

test('phiên bản và giao dịch · tranh ghi, hạ quyền trước batch, lỗi ghi audit, bảo toàn trạng thái',async t=>{
  const a=await start(t);
  const input=await a.confirm({rssMode:'read',sources:['rss']});
  await a.apply({trendSummary:'weekly'});
  assert.equal((await a.request('apply',input)).status,409);
  const next=await a.confirm({rssMode:'read',sources:['rss']});
  const env={...a.env,BOT_DB:{...a.db,batch:rows=>{
    a.sql.prepare("UPDATE members SET role='member' WHERE g=?").run(a.g);
    return a.db.batch(rows);
  }}};
  assert.equal((await a.request('apply',next,'connections',undefined,env)).status,409);
  a.sql.prepare("UPDATE members SET role='admin' WHERE g=?").run(a.g);
  a.sql.exec("CREATE TRIGGER fail_fixture BEFORE INSERT ON audit BEGIN SELECT raise(ABORT,'fixture'); END;");
  assert.equal((await a.request('apply',next)).status,503);
  assert.equal(a.latest(),0);
  assert.equal(a.sql.prepare("SELECT count(*) n FROM settings_versions WHERE field='sources'").get().n,0);
});

test('không tự nâng AI khi bật nguồn, quyền AI chỉ nhận model đã duyệt và trần sẵn có',async t=>{
  const a=await start(t);
  const model='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  Object.assign(a.env,{AI_APPROVED_MODEL:model,AI_PRICES_UNTIL:'2030-12-31',AI_ACCOUNT_CALLS:2,
    AI_ACCOUNT_MICROS:2000000,AI:{run(){throw Error('Không gọi AI khi thiết lập')}}});
  assert.equal(fields(await a.read()).aiMode.editable,false);
  await a.apply({rssMode:'read'});
  assert.notEqual((await groupEnvironment(a.env,a.g)).AI_ACCESS,'authorized');
  for(const cmd of ['/settings set aiCalls 1','/settings set aiBudgetMicros 1000000','/settings set freeOnly false',
    '/settings apply'])await a.send(cmd);
  await a.apply({aiMode:'workers'});
  const s=await getSettings(a.db,a.g);
  assert.equal(s.aiModel,model);
  assert.equal(s.aiBudgetMicros,1000000);
  assert.equal(s.aiCalls,1);
  assert.match(aiCapability(await groupEnvironment(a.env,a.g),s,a.env.CLOCK()),/^Workers AI/);
  a.env.AI_RSS_ACCESS='off';
  assert.doesNotMatch(aiCapability(await groupEnvironment(a.env,a.g),s,a.env.CLOCK()),/^Workers AI/);
  assert.deepEqual(a.calls,[]);
  assert.equal(a.sql.prepare('SELECT count(*) n FROM ai_usage').get().n,0);
});

for(const mode of ['mock','preview'])test('đổi quyền ngay sau cache không làm mất phản hồi '+mode,async t=>{
  const a=await start(t);
  a.env.DELIVERY=mode;
  a.sql.exec(`CREATE TRIGGER change_after_reply AFTER UPDATE OF reply ON updates WHEN new.reply IS NOT NULL
    BEGIN INSERT INTO settings_versions(g,field,rev,value,user,at,action)
    VALUES(new.g,'connectionModes',1,'{}','fixture',new.created,'during'); END;`);
  await a.send('/help');
  const get=()=>a.sql.prepare("SELECT * FROM updates ORDER BY id DESC LIMIT 1").get();
  const before=get();
  assert.equal(before.state,'pending');
  assert.ok(before.reply&&before.payload);
  const table=mode==='preview'?'previews':'deliveries';
  const key=mode==='preview'?'key':'period';
  const count=()=>a.sql.prepare('SELECT count(*) n FROM '+table+' WHERE g=? AND '+key+'=?').get(a.g,'u'+before.id).n;
  assert.equal(count(),0);
  a.setNow(before.due+1);
  await pump(a.env);
  assert.equal(count(),1);
  assert.equal(get().state,'done');
  assert.deepEqual(a.calls,[]);
});

test('nhật ký và đối soát chỉ trả từng mục khi còn đủ mọi quyền của lần lưu',async t=>{
  const a=await start(t);
  const input=await a.confirm({telegramMode:'authorized',rssMode:'read'});
  await a.request('apply',input);
  const audit=async()=> (await a.request('read',{},'audit')).events[0];
  assert.deepEqual((await audit()).items.map(item=>item.key),['telegramMode','rssMode']);
  a.grant.permissions=['open','status','content','sources'];
  a.grants();
  assert.equal((await audit()).items,undefined);
  assert.equal((await a.request('result',{operation:input.operation})).status,403);
});

test('đổi quyền nguồn giữa HTTP và ghi chặn lô cũ kể cả sau retry',async t=>{
  const a=await start(t);
  await a.apply({rssMode:'read'});
  let requests=0;
  globalThis.fetch=async()=>{
    requests++;
    await a.apply({rssMode:'off'});
    return new Response(a.env.RSS_FIXTURE??'<rss><channel><title>RSS</title><item><title>Thiệp</title></item></channel></rss>',
      {headers:{'Content-Type':'application/rss+xml'}});
  };
  await a.send('/setup check rss');
  a.setNow(a.env.CLOCK()+60000);
  await pump(a.env);
  assert.equal(requests,1);
  assert.equal(a.sql.prepare('SELECT count(*) n FROM trend_runs').get().n,0);
  assert.equal(a.sql.prepare('SELECT count(*) n FROM evidence').get().n,0);
});
