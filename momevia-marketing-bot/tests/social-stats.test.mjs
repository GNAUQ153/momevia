import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from '../scripts/simulation.mjs';
import {pump} from '../src/worker.mjs';
import {socialDefaults} from '../src/sources/providers.mjs';
import {automaticPageTTL} from '../src/sources/social.mjs';

const providers=['threads','instagram','facebook','tiktok','youtube'];
const keyword='thiệp mời',tag='thiepmoi',other='họp lớp',raw='TIÊU ĐỀ GỐC';
const names={
  '/keyword_search':'threads','/v22.0/ig_hashtag_search':'instagram','/v22.0/75/recent_media':'instagram',
  '/v22.0/503/feed':'facebook','/open_api/v1.3/discovery/trending_list/':'tiktok','/youtube/v3/search':'youtube',
};
const hosts={threads:'graph.threads.net',instagram:'graph.facebook.com',facebook:'graph.facebook.com',
  tiktok:'business-api.tiktok.com',youtube:'www.googleapis.com'};

function mockData(name,count){
  const items=Array.from({length:count},(_,i)=>i+1);
  if(name==='threads'||name==='instagram')return {data:items.map(i=>({
    id:String(i),[name==='threads'?'text':'caption']:raw+i,
    permalink:'https://www.'+name+'.com/p/'+i,
  }))};
  if(name==='facebook')return {data:[
    {id:'wrong',from:{id:'504'},message:'Page khác',permalink_url:'https://www.facebook.com/p/wrong'},
    ...items.map(i=>({id:String(i),from:{id:'503'},message:raw+i,permalink_url:'https://www.facebook.com/p/'+i})),
  ]};
  if(name==='tiktok')return {code:0,data:{list:items.map(i=>({hashtag_id:String(i),hashtag_name:raw+i}))}};
  return {items:items.map(i=>({id:{videoId:String(i).padStart(11,'0')},snippet:{title:raw+i}}))};
}

async function group(app,names,chat=-10,{keywords=true}={}){
  const send=text=>app.send(text,1,chat);
  await send('/start');
  const g=app.sql.prepare('SELECT g FROM groups WHERE chat=?').get(String(chat)).g;
  const grants={};
  app.env.SOCIAL_FIXTURES[g]=grants;
  for(const name of names){
    const grant={...socialDefaults()[name],account:String(501+providers.indexOf(name)),token:crypto.randomUUID(),
      approved:true,read:true,free:true,storage:true,telegram:true,auto:true,aggregate:true,daily:20,
      queries:name==='instagram'?[tag]:[keyword,other],graphVersion:'v22.0',regions:['VN'],
      archiveGrant:true,derivedMetrics:true};
    grants[name]=name==='facebook'?{pages:[grant]}:grant;
  }
  const grant=name=>name==='facebook'?grants[name].pages[0]:grants[name];
  await send('/settings set sources '+names.join(','));
  if(keywords)await send('/settings set keywords '+keyword);
  await send('/settings set hashtags '+tag);
  await send('/settings apply');
  await send('/calendar scan on');
  const schedule=()=>app.sql.prepare('SELECT * FROM schedules WHERE g=?').get(g);
  assert.equal(schedule().scan,1);
  assert.equal(schedule().active,0);
  return {g,grant,schedule};
}

async function start(t,selected=providers,options={}){
  const app=fixture();
  t.after(()=>app.close());
  assert.equal(app.env.DELIVERY,'mock');
  assert.equal(app.env.BOT_SOCIAL,undefined);
  const calls=[],errors=[];
  const responses={count:2};
  app.env.SOCIAL_FIXTURES={};
  app.env.SOURCE_FIXTURE=async(href,init)=>{
    const url=new URL(href),name=names[url.pathname];
    if(!name||url.protocol!=='https:'||url.hostname!==hosts[name]||url.port||init.redirect!=='manual'||
      !init.signal||url.searchParams.has('access_token')||url.searchParams.has('key'))
      errors.push('Sai đích hoặc hợp đồng HTTP '+(name??'không xác định'));
    calls.push({name,path:url.pathname,query:url.searchParams.get('q'),
      region:url.searchParams.get('country_code')??url.searchParams.get('regionCode')});
    if(responses[name])return responses[name](url);
    if(url.pathname.endsWith('ig_hashtag_search'))return Response.json({data:[{id:'75'}]});
    return Response.json(mockData(name,responses.count));
  };
  t.after(()=>assert.deepEqual(errors,[]));
  const profile=await group(app,selected,-10,options);
  const scan=async()=>{
    const scheduled=profile.schedule().next_scan;
    assert.ok(scheduled>0);
    app.setNow(scheduled);
    const messages=app.env.MAILBOX.length;
    await pump(app.env,true);
    assert.equal(app.env.MAILBOX.length,messages,'Chỉ bật quét, không phát tin');
    assert.equal(profile.schedule().issue,null);
  };
  const rows=()=>app.sql.prepare('SELECT * FROM social_stats ORDER BY source').all();
  const source=name=>app.sql.prepare('SELECT * FROM sources WHERE g=? AND source=?').get(profile.g,name);
  return {...app,...profile,calls,responses,scan,rows,source};
}

const sample=/mẫu\s+\d+\s*\/\s*5/iu;
for(const name of providers){
  test(name+' · quét được phép, báo mẫu có cấu trúc, trang rỗng và rút quyền',async t=>{
    const {grant,send,calls,responses,scan,rows,source,sql,env,g}=await start(t,[name]);
    responses.count=8;
    await scan();
    assert.equal(source(name).state,'mock');
    assert.equal(calls.length,name==='instagram'?2:1);
    assert.ok(calls.every(row=>row.name===name));
    if(name==='threads'||name==='youtube')assert.equal(calls[0].query,keyword);
    if(name==='instagram')assert.equal(calls[0].query,tag);
    if(name==='tiktok'||name==='youtube')assert.equal(calls[0].region,'VN');
    const [row]=rows();
    assert.equal(rows().length,1);
    assert.equal(row.g,g);
    assert.equal(row.source,name);
    assert.ok(row.job&&row.scope);
    assert.equal(row.idx,1);
    assert.equal(row.sample_size,5);
    assert.equal(row.checked,env.CLOCK());
    assert.equal(row.expires-row.checked,automaticPageTTL({scanMinutes:60}));
    assert.ok(!JSON.stringify(row).includes(grant(name).token));
    assert.doesNotMatch(JSON.stringify(row),/TIÊU ĐỀ GỐC|https?:|permalink/);
    const saved=await send('/trend '+name+' saved');
    assert.ok(saved.text.includes(raw));
    assert.doesNotMatch(saved.text,/Page khác/);
    // Thay nội dung cache để chứng minh báo cáo chỉ dùng trường có cấu trúc.
    sql.prepare("UPDATE social_pages SET summary='mẫu 99/5 · giả mạo' WHERE g=?").run(g);
    const before=calls.length;
    for(const cmd of ['/stats social','/stats sources']){
      const report=await send(cmd);
      assert.match(report.text,/mẫu\s+5\s*\/\s*5/iu);
      assert.doesNotMatch(report.text,/giả mạo|TIÊU ĐỀ GỐC|https?:|99\/5/);
    }
    assert.equal(calls.length,before);
    assert.deepEqual(rows(),[row]);
    grant(name).aggregate=false;
    assert.doesNotMatch((await send('/stats social')).text,sample);
    grant(name).aggregate=true;
    responses.count=0;
    await scan();
    assert.equal(rows().find(r=>r.checked===env.CLOCK())?.sample_size,0);
    assert.match((await send('/stats social')).text,/mẫu\s+0\s*\/\s*5/iu);
    grant(name).approved=false;
    const attempts=calls.length;
    await scan();
    assert.equal(calls.length,attempts);
    assert.equal(source(name).state,'waiting');
    assert.doesNotMatch((await send('/stats social')).text,sample);
    assert.equal(rows().filter(r=>r.checked===env.CLOCK()).length,0);
  });
}

test('xem tay, lưu trang và lệnh quét tay không tạo số liệu của lịch',async t=>{
  const {grant,send,rows,scan,calls,setNow,env}=await start(t);
  for(const name of providers){
    const page=await send('/trend '+name);
    assert.ok(page.text.includes(raw),name+' · '+page.text);
  }
  assert.equal(rows().length,0);
  setNow(env.CLOCK()+2000);
  await send('/trends refresh');
  assert.equal(rows().length,0);
  const manualCalls=calls.length;
  for(const name of providers)grant(name).auto=false;
  await scan();
  assert.equal(calls.length,manualCalls);
  assert.equal(rows().length,0);
  for(const name of providers){
    grant(name).auto=true;
    delete grant(name).aggregate;
  }
  await scan();
  assert.equal(rows().length,0);
  assert.doesNotMatch((await send('/stats social')).text,sample);
});

test('sai mục đích, thiếu scope, vùng, quyền Telegram và giới hạn chỉ số YouTube',async t=>{
  const {grant,send,rows,scan,calls}=await start(t);
  grant('threads').purpose='wrong-purpose';
  grant('instagram').scopes=[];
  grant('tiktok').regions=[];
  grant('facebook').telegram=false;
  delete grant('youtube').derivedMetrics;
  await scan();
  assert.ok(calls.every(c=>c.name==='youtube'));
  assert.equal(rows().length,0);
  assert.doesNotMatch((await send('/stats social')).text,sample);
  grant('youtube').derivedMetrics=true;
  grant('youtube').archiveGrant=false;
  await scan();
  assert.equal(rows().length,0);
  grant('youtube').archiveGrant=true;
  await scan();
  assert.deepEqual(rows().map(r=>r.source),['youtube']);
  grant('youtube').derivedMetrics=false;
  assert.doesNotMatch((await send('/stats social')).text,sample);
  assert.match((await send('/trend youtube saved')).text,/TIÊU ĐỀ GỐC/);
  grant('youtube').archiveGrant=false;
  const blocked=await send('/trend youtube saved');
  assert.doesNotMatch(blocked.text,/TIÊU ĐỀ GỐC/);
  assert.match(blocked.text,/archiveGrant|quyền/);
});

test('401, 403, 429, JSON sai và timeout giữ nguyên nguồn khác và không tạo mẫu 0',async t=>{
  const {source,rows,scan,responses}=await start(t);
  responses.threads=()=>Response.json({error:{code:190}},{status:401});
  responses.instagram=()=>Response.json({error:{code:10}},{status:403});
  responses.facebook=()=>new Response(null,{status:429,headers:{'Retry-After':'120'}});
  responses.tiktok=()=>new Response('{"broken"',{headers:{'Content-Type':'application/json'}});
  await scan();
  assert.deepEqual(providers.map(name=>source(name).state),['waiting','waiting','quota','error','mock']);
  assert.deepEqual(rows().map(r=>r.source),['youtube']);
  delete responses.threads;
  responses.youtube=()=>{throw new DOMException('Fixture timeout','AbortError')};
  await scan();
  assert.equal(source('youtube').state,'error');
  assert.equal(source('threads').state,'mock');
  assert.ok(rows().every(row=>row.sample_size===2));
});

test('hạn mức dùng chung tài khoản giữa nhóm và hai lần gọi phụ thuộc Instagram',async t=>{
  const app=await start(t,['threads','instagram']);
  const second=await group(app,['threads'],-11);
  app.grant('threads').daily=1;
  second.grant('threads').daily=1;
  app.grant('instagram').daily=1;
  await app.scan();
  assert.equal(app.calls.filter(c=>c.name==='threads').length,1);
  assert.equal(app.calls.filter(c=>c.name==='instagram').length,1);
  assert.equal(app.source('instagram').state,'quota');
  assert.deepEqual(app.rows().map(r=>r.source),['threads']);
  const chat=app.rows()[0].g===app.g?-11:-10;
  assert.doesNotMatch((await app.send('/stats social',1,chat)).text,sample);
});

test('không dùng lại mẫu hết hạn, Page, truy vấn hoặc danh sách rỗng đã thay đổi',async t=>{
  const {rows,grant,send,scan,setNow,calls}=await start(t,['threads','facebook']);
  await scan();
  const expires=rows()[0].expires;
  assert.match((await send('/stats social')).text,sample);
  grant('facebook').account='599';
  await send('/settings set keywords '+other);
  await send('/settings apply');
  assert.doesNotMatch((await send('/stats social')).text,sample);
  grant('facebook').account='503';
  grant('threads').useApprovedQueries=true;
  await send('/settings set keywords []');
  await send('/settings apply');
  const before=calls.length;
  setNow(expires);
  assert.doesNotMatch((await send('/stats social')).text,sample);
  assert.equal(calls.length,before);
  assert.doesNotMatch((await send('/trend threads')).text,/TIÊU ĐỀ GỐC/);
  assert.equal(calls.length,before);
});

test('kế thừa truy vấn chỉ khi xem tay, chiến dịch hiệu lực được dùng lúc quét',async t=>{
  const {grant,send,scan,calls,rows}=await start(t,['threads'],{keywords:false});
  grant('threads').useApprovedQueries=true;
  await scan();
  assert.equal(calls.length,0);
  assert.match((await send('/trend threads')).text,/TIÊU ĐỀ GỐC/);
  assert.equal(rows().length,0);
  assert.match((await send('/campaign save-use HopLop 2027-02-01 0 {"keywords":["họp lớp"]}')).text,/đã lưu và dùng/i);
  await scan();
  assert.equal(calls.at(-1).query,other);
  assert.equal(rows().length,1);
  assert.match((await send('/stats social')).text,sample);
  await send('/campaign save-use HopLop 2027-02-01 1 {"keywords":[]}');
  assert.doesNotMatch((await send('/stats social')).text,sample);
  const before=calls.length;
  await scan();
  assert.equal(calls.length,before);
});

test('cùng mốc cron chỉ lưu một lần, TTL tùy quyền kết thúc đúng hạn và không gia hạn khi xem',async t=>{
  const {scan,send,grant,rows,calls,setNow,sql,env}=await start(t,['threads']);
  grant('threads').ttlMinutes=2;
  await scan();
  const [row]=rows();
  assert.equal(row.expires-row.checked,120000);
  // Mô phỏng ghi xong mẫu nhưng mất phản hồi trước khi chốt mốc lịch.
  sql.prepare('UPDATE schedules SET next_scan=?,due=?').run(row.checked,row.checked);
  setNow(row.checked+2000);
  await pump(env,true);
  assert.equal(calls.length,1);
  assert.deepEqual(rows(),[row]);
  setNow(row.expires-1);
  assert.match((await send('/stats social')).text,sample);
  setNow(row.expires);
  assert.doesNotMatch((await send('/stats social')).text,sample);
  assert.doesNotMatch((await send('/trend threads saved')).text,/TIÊU ĐỀ GỐC/);
  assert.equal(calls.length,1);
  assert.deepEqual(rows(),[row]);
  grant('threads').auto=false;
  await scan();
  assert.equal(rows().length,0);
});

test('thiếu migration xã hội vẫn dùng trang xem tay, báo rõ phần cần nâng cấp',async t=>{
  const {sql,send,calls,scan}=await start(t,['facebook']);
  sql.exec('DROP TABLE social_stats');
  await scan();
  assert.match((await send('/stats social')).text,/0002_trend_statistics/);
  assert.match((await send('/trend facebook saved')).text,/TIÊU ĐỀ GỐC/);
  assert.equal(calls.length,1);
});

test('thu hồi quyền trong phản hồi nguồn chặn lưu trang lẫn mẫu',async t=>{
  const {responses,grant,rows,scan,sql,calls}=await start(t,['instagram']);
  responses.instagram=()=>{
    grant('instagram').storage=false;
    return Response.json({data:[{id:'75'}]});
  };
  await scan();
  assert.equal(calls.length,1,'Không gọi bước recent_media sau khi mất quyền');
  assert.equal(rows().length,0);
  assert.equal(sql.prepare('SELECT count(*) n FROM social_pages').get().n,0);
});

test('giới hạn Telegram 429 rồi rút quyền tổng hợp, hàng chờ không phát và không mở lại',async t=>{
  const {grant,scan,env,send,setNow,sql}=await start(t,['tiktok']);
  await scan();
  let attempts=0;
  env.TELEGRAM_MOCK=()=>{attempts++;return {ok:false,error_code:429,parameters:{retry_after:5}}};
  await send('/stats social');
  const row=sql.prepare("SELECT * FROM deliveries WHERE state='retry'").get();
  assert.match(JSON.parse(row.body).text,sample);
  grant('tiktok').aggregate=false;
  setNow(row.due+1);
  await pump(env);
  assert.equal(attempts,1);
  assert.equal(sql.prepare('SELECT state FROM deliveries WHERE id=?').get(row.id).state,'cancelled');
  delete env.TELEGRAM_MOCK;
  assert.doesNotMatch((await send('/delivery show '+row.id)).text,sample);
  assert.doesNotMatch((await send('/delivery retry '+row.id+' yes 1')).text,sample);
});

test('mất quyền Telegram sau khi cache phản hồi xem tay chặn hàng đợi và /recover',async t=>{
  const {grant,scan,env,send,sql,setNow,calls}=await start(t,['threads']);
  await scan();
  sql.exec(`CREATE TRIGGER reject_before_queue BEFORE INSERT ON deliveries
    WHEN json_extract(NEW.body,'$._trend.kind')='social'
    BEGIN SELECT raise(ABORT,'queue fixture'); END;`);
  await send('/trend threads saved');
  const cached=sql.prepare("SELECT * FROM updates WHERE state='pending'").get();
  assert.match(JSON.parse(cached.reply).text,/TIÊU ĐỀ GỐC/);
  sql.exec('DROP TRIGGER reject_before_queue');
  grant('threads').telegram=false;
  setNow(cached.due+1);
  await pump(env);
  const status=()=>sql.prepare('SELECT state FROM updates WHERE id=?').get(cached.id).state;
  assert.equal(status(),'failed');
  assert.match((await send('/recover '+cached.id)).text,/phạm vi|quyền|thời hạn/);
  assert.equal(status(),'failed');
  assert.doesNotMatch(JSON.stringify(env.MAILBOX),/TIÊU ĐỀ GỐC/);
  assert.equal(calls.length,1);
});

for(const action of ['/trend threads','/trend threads saved']){
  test(action+' · rút quyền ngay sau phần đầu, hủy phần sau kể cả nội dung cache',async t=>{
    const {grant,responses,env,send,scan,sql,calls}=await start(t,['threads']);
    responses.threads=()=>{
      const page=mockData('threads',5);
      for(const item of page.data)item.permalink+='/'+('a'.repeat(1100));
      return Response.json(page);
    };
    if(action.endsWith(' saved'))await scan();
    const sent=[];
    env.TELEGRAM_MOCK=data=>{
      sent.push(data);
      grant('threads').telegram=false;
      return {ok:true,result:{message_id:sent.length}};
    };
    await send(action);
    await pump(env);
    assert.equal(calls.length,1);
    assert.equal(sent.length,1);
    assert.match(sent[0].text,/^\[1\/\d+\][\s\S]*TIÊU ĐỀ GỐC/);
    assert.equal(Object.hasOwn(sent[0],'_trend'),false);
    const rows=sql.prepare(`SELECT state,reason,total FROM deliveries
      WHERE json_extract(body,'$._trend.kind')='social' ORDER BY part`).all();
    assert.ok(rows.length>1);
    assert.equal(rows.length,rows[0].total);
    assert.equal(rows[0].state,'sent');
    assert.ok(rows.slice(1).every(row=>row.state==='cancelled'&&row.reason==='source'));
  });
}
