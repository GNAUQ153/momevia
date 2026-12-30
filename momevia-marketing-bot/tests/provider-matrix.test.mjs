import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture,requireIsolation} from '../scripts/simulation.mjs';
import {socialDefaults} from '../src/sources/providers.mjs';
import {effective} from '../src/team.mjs';
import {getSettings} from '../src/settings.mjs';
import {groupEnvironment,bindingKey} from '../src/group-connections.mjs';
import {socialOptions} from '../src/source-access.mjs';
import {sources} from '../src/administration-sources.mjs';
import {runAdministration} from '../src/administration.mjs';
import {scan} from '../src/sources/index.mjs';
import {socialResult,socialStats} from '../src/sources/social.mjs';
import {mastodonReport} from '../src/sources/mastodon.mjs';

const names=['threads','instagram','facebook','tiktok','youtube','mastodon'];
const hour=3600000;
const keyword='họp lớp',hashtag='họplop'.normalize('NFC');
const mode=name=>name+'Mode'+(name==='facebook'?'1':'');
const route={
  threads:'graph.threads.net/keyword_search',
  instagram:'graph.facebook.com/v22.0/ig_hashtag_search',
  media:'graph.facebook.com/v22.0/75/recent_media',
  facebook:'graph.facebook.com/v22.0/503/feed',
  tiktok:'business-api.tiktok.com/open_api/v1.3/discovery/trending_list/',
  youtube:'www.googleapis.com/youtube/v3/search',
  mastodon:'social.example/api/v1/trends/tags',
  rss:'trends.google.com/trending/rss',
};
function grant(name){
  const common={approved:true,read:true,free:true,telegram:true,storage:true,auto:true,aggregate:true,
    daily:20,ttlMinutes:30};
  if(name==='mastodon')return {...common,server:'https://social.example'};
  return {...common,...socialDefaults()[name],account:String(501+names.indexOf(name)),
    token:crypto.randomUUID(),graphVersion:'v22.0',regions:['VN'],queries:[name==='instagram'?hashtag:keyword],
    archiveGrant:true,derivedMetrics:true};
}

function payload(name,empty,now){
  const items=row=>empty?[]:[row];
  const text='Nội dung mẫu';
  if(name==='mastodon')return items({name:'thiep',history:[
    {day:Math.floor(now/86400000)*86400,uses:7,accounts:2}
  ]});
  if(name==='tiktok')return {code:0,data:{list:items({hashtag_id:'77',hashtag_name:'thiep'})}};
  if(name==='youtube')return {items:items({id:{videoId:'12345678901'},snippet:{title:text}})};
  if(name==='facebook')return {data:items({id:'42',from:{id:'503'},message:text,
    permalink_url:'https://www.facebook.com/p/42'})};
  if(name==='instagram')return {data:items({id:'75'})};
  const host=name==='threads'?'threads':'instagram';
  return {data:items({id:'42',[name==='threads'?'text':'caption']:text,
    permalink:'https://www.'+host+'.com/p/42'})};
}

function simulation(t,{probeOnly=false}={}){
  const app=fixture();
  const {db,env,sql}=app;
  requireIsolation(sql);
  assert.equal(env.DELIVERY,'mock');
  assert.equal(env.BOT_SOCIAL,undefined);
  const one=(query,...args)=>sql.prepare(query).get(...args);
  const calls=[],invalid=[];
  const adapter={};
  env.SOCIAL_FIXTURES={};
  delete env.RSS_FIXTURE;
  env.SOURCE_FIXTURE=async(href,init)=>{
    const url=new URL(href);
    const id=url.host+url.pathname===route.rss+'/'?'rss':
      Object.keys(route).find(key=>route[key]===url.host+url.pathname);
    if(!id||url.protocol!=='https:'||init.redirect!=='manual'||!init.signal||
      url.searchParams.has('key')||url.searchParams.has('access_token'))invalid.push('HTTP');
    calls.push({id,query:url.searchParams.get('q'),region:url.searchParams.get('geo')??
      url.searchParams.get('country_code')??url.searchParams.get('regionCode')});
    if(adapter[id])return adapter[id](init);
    return Response.json(payload(id,false,env.CLOCK()));
  };
  t.after(()=>{
    try{
      assert.deepEqual(invalid,[]);
      assert.deepEqual(env.MAILBOX,[]);
      assert.equal(one('SELECT count(*) n FROM ai_usage').n,0);
      assert.equal(one('SELECT count(*) n FROM deliveries').n,0);
      if(probeOnly)for(const table of ['trend_runs','trend_samples','social_stats','social_pages','mastodon_scans','evidence'])
        assert.equal(one('SELECT count(*) n FROM '+table).n,0,table);
      assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
    }finally{app.close()}
  });
  // Dữ liệu thẳng vào SQLite RAM để mỗi tổ hợp kiểm được một lịch và sổ lượt riêng.
  function group(selected,chat=-10,queries=true){
    const g=env.BOT_ID+':'+chat,user='1';
    const profile={};
    env.SOCIAL_FIXTURES[g]=profile;
    for(const name of names)profile[name]=name==='facebook'?{pages:[grant(name)]}:grant(name);
    const access=name=>name==='facebook'?profile.facebook.pages[0]:profile[name];
    const save=(key,value)=>{
      const rev=one('SELECT coalesce(max(rev),0)+1 n FROM settings_versions WHERE g=? AND field=?',g,key).n;
      sql.prepare('INSERT INTO settings_versions VALUES(?,?,?,?,?,?,?)')
        .run(g,key,rev,JSON.stringify(value),user,env.CLOCK(),crypto.randomUUID());
    };
    sql.prepare('INSERT INTO groups(g,bot,chat,connected_at) VALUES(?,?,?,?)')
      .run(g,env.BOT_ID,String(chat),env.CLOCK());
    sql.prepare("INSERT INTO members VALUES(?,?,'admin')").run(g,user);
    save('sources',selected);
    if(queries){save('keywords',[keyword]);save('hashtags',[hashtag])}
    sql.prepare(`INSERT INTO schedules(g,bot,owner,rev,target,spec,timezone,scan_minutes,policy,active,scan,
      paused_until,stop_scan,changed,action) VALUES(?,?,?,1,0,'{}','Asia/Ho_Chi_Minh',60,'review',0,1,0,0,?,?)`)
      .run(g,env.BOT_ID,user,env.CLOCK(),crypto.randomUUID());
    const context=async()=>{
      const c={g,db,user,role:'admin',topic:0,now:env.CLOCK(),env:await groupEnvironment(env,g),
        s:await getSettings(db,g)};
      c.s=await effective(c);
      return c;
    };
    const tick=async()=>{
      const c=await context();
      c.key='scan-'+c.now;
      c.scheduleClaim=crypto.randomUUID();
      sql.prepare('UPDATE schedules SET claim=?,lease=?,next_scan=? WHERE g=?')
        .run(c.scheduleClaim,c.now+120000,c.now,g);
      await scan(c);
    };
    return {g,access,profile,context,tick,save};
  }
  return {...app,one,adapter,calls,group};
}

function web(t,selected=names){
  const app=simulation(t,{probeOnly:true});
  const {group,env}=app;
  const profile=group(selected);
  const session=crypto.randomUUID();
  const principal={g:profile.g,topic:null,member:'1',revision:0,session,actor:'fixture',bot:env.BOT_ID,
    permissions:['open','status','content','sources']};
  const request=input=>runAdministration({env,session,authorize:async()=>principal,
    input:{section:'connections',group:'fixture',...input}});
  const read=()=>request({action:'read'});
  const prepare=async name=>{
    const {context}=await read();
    return {action:'probe',key:mode(name),confirmed:true,operation:crypto.randomUUID(),context};
  };
  return {...app,...profile,principal,request,read,prepare};
}

test('S33 · Chẩn đoán riêng từng trường và nhãn Page, chỉ đọc, không cần cấp thêm quyền',async t=>{
  const {read,profile,access,one,calls,save}=web(t);
  const changes=one('SELECT total_changes() n').n;
  const field=async name=>(await read()).fields.find(f=>f.key===mode(name));
  for(const [name,key,value,issue] of [
    ['threads','account','','account'],['threads','token','','tokenMissing'],['threads','token','x y','tokenFormat'],
    ['threads','daily',0,'daily'],['threads','queries',[],'queries'],['threads','purpose','','purpose'],
    ['threads','storage',false,'storage'],['threads','free',false,'free'],['threads','read',false,'access'],
    ['threads','auto',false,'auto'],['threads','aggregate',false,'aggregate'],
    ['instagram','scopes',[],'scopes'],['instagram','graphVersion','','version'],
    ['facebook','telegram',false,'forwarding'],['facebook','account','abc','account'],
    ['youtube','archiveGrant',false,'archive'],['youtube','derivedMetrics',false,'derived'],
    ['tiktok','regions',['SG'],'region'],['mastodon','ttlMinutes',1441,'ttl'],
    ['mastodon','server','http://social.example','server'],['youtube','queries',['khác'],'queryMismatch']
  ]){
    const p=access(name),prev=p[key];
    p[key]=value;
    const f=await field(name);
    assert.equal(f.issue,issue,name+' '+key);
    if(!['auto','aggregate','derived'].includes(issue))assert.equal(f.testCalls,0,name+' '+key);
    p[key]=prev;
  }
  const page=access('facebook');
  page.label='Thiệp mời';
  assert.equal((await field('facebook')).pageLabel,page.label);
  for(const label of [page.token,'Page '+page.account,'Page 12345','Bearer test','https://social.example']){
    page.label=label;
    assert.equal((await field('facebook')).pageLabel,undefined);
  }
  delete profile.threads;
  assert.equal((await field('threads')).issue,'profile');
  assert.equal((await field('mastodon')).testCalls,0);
  assert.equal(one('SELECT total_changes() n').n,changes);
  save('hashtags',[]);
  assert.equal((await field('instagram')).issue,'savedEmpty');
  assert.equal(calls.length,0);
});

test('S34 · Thử RSS, chuyển hướng cùng vùng, dữ liệu cũ và thời hạn chờ dùng chung',async t=>{
  const {read,calls,request,prepare,adapter,save,env,one}=web(t,['rss']);
  save('region','SG');
  const option=(await read()).fields.find(r=>r.key==='rssMode');
  assert.equal(option.testCalls,2);
  assert.equal(calls.length,0);
  const xml=body=>new Response('<rss><channel><title>RSS</title>'+body+'</channel></rss>',
    {headers:{'content-type':'application/rss+xml'}});
  adapter.rss=()=>calls.length===1?new Response(null,{status:302,
    headers:{location:'https://trends.google.com/trending/rss/?geo=SG'}}):xml('<item><title>Thiệp</title></item>');
  const input=await prepare('rss');
  const result=await request(input);
  assert.equal(result.state,'ready');
  assert.equal(result.count,1);
  assert.deepEqual(await request(input),result);
  assert.equal(calls.length,2);
  assert.ok(calls.every(r=>r.region==='SG'));
  adapter.rss=()=>xml('<item><title>Cũ</title><pubDate>2021-01-01</pubDate></item>');
  assert.equal((await request(await prepare('rss'))).state,'stale');
  adapter.rss=()=>xml('');
  assert.equal((await request(await prepare('rss'))).state,'empty');
  adapter.rss=()=>new Response(null,{status:429,headers:{'retry-after':'120'}});
  for(let i=0;i<2;i++)assert.equal((await request(await prepare('rss'))).state,'quota');
  assert.equal(calls.length,5);
  assert.equal(one("SELECT retry FROM sources WHERE source='rss'").retry,env.CLOCK()+120000);
});

for(const name of names.slice(0,-1)){
  test('S35 · Web chỉ thử '+name+' sau xác nhận, không lưu nội dung, đối soát không gọi lại',async t=>{
    const {prepare,request,calls,one,access}=web(t);
    const input=await prepare(name);
    await assert.rejects(request({...input,confirmed:false}),{status:400});
    assert.equal(calls.length,0);
    const result=await request(input);
    assert.equal(result.state,'ready');
    assert.equal(result.count,1);
    assert.deepEqual((await request({action:'result',operation:input.operation})).probe,result);
    assert.deepEqual(await request(input),result);
    assert.deepEqual(calls.map(r=>r.id),name==='instagram'?[name,'media']:[name]);
    assert.equal(one('SELECT count(*) n FROM social_calls').n,calls.length);
    const audit=one('SELECT event FROM audit').event;
    assert.equal(audit.includes(access(name).token),false);
    assert.doesNotMatch(audit,/Nội dung mẫu|họp lớp|https?:/);
    assert.equal(one('SELECT count(*) n FROM sources').n,0);
  });
}

for(const [variant,state,issue] of [
  ['empty','empty',undefined],['malformed','error','malformed'],['401','restricted','unauthorized'],
  ['403','restricted','forbidden'],['timeout','error','timeout'],['429','quota','quota']
])test('S35 · Instagram, bước hai trả '+variant,async t=>{
  const {prepare,request,adapter,calls,one}=web(t);
  adapter.media=()=>{
    if(variant==='timeout')throw new DOMException('fixture','AbortError');
    if(variant==='empty')return Response.json({data:[]});
    if(variant==='malformed')return Response.json({invalid:true});
    return Response.json({error:{}},{status:Number(variant)});
  };
  const result=await request(await prepare('instagram'));
  assert.equal(result.state,state);
  assert.equal(result.issue,issue);
  assert.equal(result.count,variant==='empty'?0:null);
  assert.equal(calls.length,2);
  assert.equal(one('SELECT count(*) n FROM social_calls').n,2);
});

test('S35 · Dữ liệu sai hoặc quá hạn không được tính là phản hồi rỗng',async t=>{
  const {adapter,request,prepare,env,setNow}=web(t);
  adapter.threads=()=>Response.json({data:[{id:42}]});
  assert.equal((await request(await prepare('threads'))).issue,'malformed');
  setNow(env.CLOCK()+2000);
  adapter.threads=()=>Response.json({data:[{id:'42',text:'Bài cũ',timestamp:'2020-01-01',
    permalink:'https://www.threads.com/p/42'}]});
  const result=await request(await prepare('threads'));
  assert.equal(result.state,'stale');
  assert.equal(result.count,null);
});

test('S36 · Hết thời hạn sau khi tra hashtag không gọi bước hai hoặc lưu kết quả',async t=>{
  const {adapter,request,prepare,env,setNow,access,calls}=web(t);
  access('instagram').ttlMinutes=1;
  adapter.instagram=()=>{
    setNow(env.CLOCK()+60000);
    return Response.json({data:[{id:'75'}]});
  };
  assert.equal((await request(await prepare('instagram'))).state,'stale');
  assert.deepEqual(calls.map(r=>r.id),['instagram']);
});

for(const action of ['version','role','session','grant','campaign','target']){
  test('S36 · Instagram web, ngừng giữa hai bước khi đổi '+action,async t=>{
    const {prepare,request,adapter,calls,one,sql,save,principal,access,env,g}=web(t);
    adapter.instagram=()=>{
      if(action==='role')sql.exec("UPDATE members SET role='member'");
      if(action==='target')sql.exec('UPDATE groups SET target_version=target_version+1');
      if(action==='session')principal.session=crypto.randomUUID();
      if(action==='grant')access('instagram').storage=false;
      if(action==='version')save('hashtags',[]);
      if(action==='campaign'){
        sql.prepare('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)')
          .run(g,'Test',1,'2027-01-01',JSON.stringify({hashtags:[]}),env.CLOCK(),'1');
        save('campaign','Test');
      }
      return Response.json({data:[{id:'75'}]});
    };
    const input=await prepare('instagram');
    await assert.rejects(request(input),error=>[403,409].includes(error.status));
    assert.equal(calls.length,1);
    assert.equal(one('SELECT count(*) n FROM social_calls').n,1);
    assert.equal(one('SELECT count(*) n FROM audit').n,0);
  });
}

test('S33 · Hồ sơ thiếu và trần quyền cũ chặn từng nguồn trước HTTP',async t=>{
  const {group,env,calls,one}=simulation(t);
  const {g,access,profile,context}=group(names);
  for(const name of names){
    const entry=profile[name];
    const option=()=>socialOptions(env,g).find(o=>o.key===mode(name));
    delete profile[name];
    assert.equal(option().reason,'missing',name);
    profile[name]=entry;
    access(name).telegram=false;
    assert.equal(option().reason,'locked',name);
    assert.deepEqual(option().options,['off'],name);
    const row=(await sources(await context())).find(o=>o.key===name);
    assert.equal(row.selected,true);
    assert.equal(row.allowed,false);
    assert.equal(row.state,'restricted');
  }
  assert.deepEqual(calls,[]);
  assert.equal(one('SELECT count(*) n FROM social_calls').n,0);
});

test('S34 · Xem RSS không gọi nguồn, đọc chủ động đúng vùng, tách chưa có, rỗng, lỗi, có mẫu và cũ',async t=>{
  const {group,adapter,calls,env,setNow,one}=simulation(t);
  env.SOURCE_NETWORK='authorized';
  const {save,context}=group(['rss']);
  save('region','SG');
  const status=async()=> (await sources(await context())).find(r=>r.key==='rss');
  assert.equal((await status()).state,'never');
  assert.equal(calls.length,0);
  for(const [xml,state] of [
    ['<rss><channel><title>RSS</title></channel></rss>','empty'],
    ['<not-rss/>','error'],
    ['<rss><channel><item><title>Thiệp mời</title></item></channel></rss>','ready']
  ]){
    setNow(env.CLOCK()+hour);
    adapter.rss=()=>new Response(xml,{headers:{'content-type':'application/rss+xml'}});
    const before=calls.length;
    await scan(await context(),{only:'rss'});
    assert.equal((await status()).state,state);
    assert.equal(calls.length,before+1);
    assert.equal(calls.at(-1).region,'SG');
  }
  assert.equal(one("SELECT region FROM evidence WHERE source='rss'").region,'SG');
  setNow(env.CLOCK()+73*hour);
  assert.equal((await status()).state,'stale');
  assert.equal(calls.length,3);
});

const cases=['ok','denied','empty','malformed','401','403','429','timeout','revoked','expired'];
for(const name of names)for(const variant of cases){
  test('S35 · '+name+' · '+variant,async t=>{
    const {group,adapter,calls,one,env,setNow}=simulation(t);
    const companion=name==='threads'?'youtube':'threads';
    const {access,tick,context}=group([name,companion]);
    const mastodon=name==='mastodon';
    if(variant==='denied')access(name).read=false;
    if(variant==='timeout')t.mock.timers.enable({apis:['setTimeout']});
    adapter[name]=({signal})=>{
      if(variant==='revoked')access(name).storage=false;
      if(variant==='malformed')return Response.json({unexpected:true});
      if(variant==='401'||variant==='403')return Response.json({error:{}},{status:Number(variant)});
      if(variant==='429')return new Response(null,{status:429,headers:{'Retry-After':'120'}});
      if(variant==='timeout')return new Promise((resolve,reject)=>{
        signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
        t.mock.timers.tick(5000);
      });
      return Response.json(payload(name,variant==='empty',env.CLOCK()));
    };
    await tick();
    const ok=['ok','expired','empty'].includes(variant);
    const expected=variant==='denied'?0:name==='instagram'&&ok&&variant!=='empty'?2:1;
    const own=calls.filter(call=>call.id!==companion);
    assert.equal(own.length,expected);
    assert.equal(one('SELECT count(*) n FROM social_calls WHERE source=?',name).n,expected);
    assert.equal(one('SELECT sample_size FROM social_stats WHERE source=?',companion).sample_size,1);
    assert.equal(calls.filter(c=>c.id===companion).length,1);
    if(expected){
      assert.equal(own[0].id,name);
      if(name==='instagram')assert.equal(own[0].query,hashtag);
      if(['threads','youtube'].includes(name))assert.equal(own[0].query,keyword);
      if(['tiktok','youtube'].includes(name))assert.equal(own[0].region,'VN');
      if(expected===2)assert.equal(own[1].id,'media');
    }
    const row=mastodon?one('SELECT state FROM mastodon_scans'):one('SELECT state FROM sources WHERE source=?',name);
    const expectedState=ok?(mastodon?(variant==='empty'?'empty':'ok'):'mock'):
      variant==='429'?'quota':['timeout','malformed'].includes(variant)?'error':
      mastodon&&['denied','revoked'].includes(variant)?undefined:'waiting';
    assert.equal(row?.state,expectedState);
    if(mastodon)assert.equal(one('SELECT count(*) n FROM mastodon_days').n,ok&&variant!=='empty'?1:0);
    else{
      assert.equal(one('SELECT sample_size FROM social_stats WHERE source=?',name)?.sample_size,
        ok?Number(variant!=='empty'):undefined);
      assert.equal(one('SELECT count(*) n FROM social_pages WHERE source=?',name).n,Number(ok));
    }
    if(variant==='429')assert.equal(one('SELECT retry FROM social_cooldowns').retry,env.CLOCK()+120000);
    if(variant==='expired'){
      setNow(env.CLOCK()+30*60000);
      const c=await context();
      if(mastodon)assert.equal((await mastodonReport(c)).guard,undefined);
      else assert.equal((await socialResult(c,name,1,'saved')).state,'expired');
      assert.equal((await socialStats(c)).guard,undefined);
      assert.equal(calls.length,expected+1);
    }
  });
}

test('S36 · Instagram dùng chung hạn mức theo tài khoản, chỉ gọi bước hai khi còn lượt',async t=>{
  const {group,calls,env,setNow,one}=simulation(t);
  for(const [chat,account] of [[-11,'502'],[-12,'502'],[-13,'507']]){
    const {tick,access}=group(['instagram'],chat);
    Object.assign(access('instagram'),{daily:3,account});
    await tick();
    setNow(env.CLOCK()+2000);
  }
  assert.deepEqual(calls.map(r=>r.id),['instagram','media','instagram','instagram','media']);
  assert.equal(one('SELECT count(*) n FROM social_calls').n,5);
  assert.equal(one('SELECT count(DISTINCT account) n FROM social_calls').n,2);
  assert.equal(one("SELECT count(*) n FROM sources WHERE state='quota'").n,1);
  assert.equal(one('SELECT count(*) n FROM social_stats').n,2);
});

test('S37 · Ràng buộc Page, tài khoản, máy chủ, vùng, phạm vi và phiên bản ngăn tái dùng dữ liệu',async t=>{
  const {group,env,calls}=simulation(t);
  const {profile,g,context,tick,save}=group(names);
  const pages=profile.facebook.pages;
  pages.push({...grant('facebook'),account:'599'});
  const levels={};
  for(const {key,binding} of socialOptions(env,g))
    levels[key]={level:key==='facebookMode2'?'off':'stats',binding:await bindingKey(g,key,binding)};
  save('connectionModes',levels);
  await tick();
  const before=calls.length;
  assert.equal((await socialStats(await context())).guard.entries.length,5);
  assert.ok((await mastodonReport(await context())).guard);
  pages.reverse();
  profile.instagram.graphVersion='v23.0';
  profile.threads.scopes.push('other');
  profile.youtube.account='different';
  profile.tiktok.regions=['SG'];
  profile.mastodon.server='https://other.example';
  const c=await context();
  assert.ok(socialOptions(c.env,g).every(o=>o.value==='off'));
  assert.equal((await socialStats(c)).guard,undefined);
  assert.equal((await mastodonReport(c)).guard,undefined);
  for(const name of names.slice(0,-1))assert.equal((await socialResult(c,name,1,'saved')).text,undefined,name);
  assert.equal(calls.length,before);
});

test('S38 · Danh sách kế thừa chỉ xem tay, chiến dịch hiệu lực, hết hạn và danh sách rỗng đã lưu',async t=>{
  const {group,env,setNow,calls,sql}=simulation(t);
  const {access,context,tick,save,g}=group(['threads'],-10,false);
  const other='thiệp mời';
  Object.assign(access('threads'),{useApprovedQueries:true,queries:[keyword,other]});
  await tick();
  assert.equal(calls.length,0);
  assert.equal((await socialResult(await context(),'threads',1,'first')).count,1);
  save('campaign','HọpLớp');
  sql.prepare('INSERT INTO campaigns VALUES(?,?,?,?,?,?,?)')
    .run(g,'HọpLớp',1,'2026-12-26',JSON.stringify({keywords:[other]}),env.CLOCK(),'1');
  setNow(env.CLOCK()+hour);
  await tick();
  assert.deepEqual(calls.map(r=>r.query),[keyword,other]);
  assert.ok((await socialStats(await context())).guard);
  setNow(env.CLOCK()+24*hour);
  await tick();
  assert.equal(calls.length,2);
  assert.equal((await socialResult(await context(),'threads',1,'first')).count,1);
  assert.equal(calls.at(-1).query,keyword);
  save('keywords',[]);
  setNow(env.CLOCK()+hour);
  await tick();
  assert.equal((await socialResult(await context(),'threads',1,'first')).state,'waiting');
  assert.equal(calls.length,3);
});

test('S39 · Không suy số liệu khi chỉ xem tay hoặc thiếu quyền dẫn xuất, Mastodon không cộng trùng ngày',async t=>{
  const {group,env,setNow,one,calls}=simulation(t);
  const {context,access,tick}=group(['threads','youtube','mastodon']);
  access('threads').auto=false;
  access('youtube').derivedMetrics=false;
  await tick();
  setNow(env.CLOCK()+2*60000);
  await tick();
  assert.equal(one('SELECT count(*) n FROM social_stats').n,0);
  assert.equal(one('SELECT count(*) n FROM mastodon_days').n,1);
  assert.equal(one('SELECT uses FROM mastodon_days').uses,7);
  assert.equal(calls.filter(r=>r.id==='threads').length,0);
  assert.equal(calls.length,4);
  const c=await context();
  assert.equal((await socialStats(c)).guard,undefined);
  assert.match((await mastodonReport(c)).text,/lượt dùng 7/);
  assert.equal(calls.length,4);
});
