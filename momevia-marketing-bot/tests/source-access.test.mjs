import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from '../scripts/simulation.mjs';
import {socialDefaults} from '../src/sources/providers.mjs';
import {inspectSocial,socialResult} from '../src/sources/social.mjs';
import {socialOptions} from '../src/source-access.mjs';
import {bindingKey,groupEnvironment} from '../src/group-connections.mjs';
import {groupAccess} from '../src/connection-guard.mjs';
import {getSettings} from '../src/settings.mjs';
import {sources} from '../src/administration-sources.mjs';
import {runAdministration} from '../src/administration.mjs';
import {pump} from '../src/worker.mjs';

const all=['off','manual','auto','stats'];
const permission={approved:true,read:true,storage:true,free:true,telegram:true,auto:true,aggregate:true};
const common=account=>({account,token:crypto.randomUUID(),daily:20});
function profiles(g){
  const defaults=socialDefaults();
  defaults.facebook.graphVersion=defaults.instagram.graphVersion='v22.0';
  return {defaults,[g]:{
    threads:{...common('th'),queries:['họp lớp']},
    instagram:{...common('101'),queries:['thiep']},
    facebook:{pages:[common('201'),common('202')]},
    youtube:{...common('yt'),queries:['họp lớp']},
    tiktok:{...common('301'),regions:['VN']},
    mastodon:{server:'https://social.example',daily:24,ttlMinutes:60}
  }};
}
const option=(env,g,key)=>socialOptions(env,g).find(item=>item.key===key);
async function record(env,g,levels,rev=1){
  const values={};
  for(const [key,level] of Object.entries(levels)){
    const identity=option(env,g,key).binding;
    values[key]={level,binding:await bindingKey(g,key,identity)};
  }
  return {rev,value:JSON.stringify(values)};
}

async function setup(t,names=['threads'],queries=true){
  const app=fixture();
  t.after(()=>app.close());
  const {env,db,sql,send,setNow}=app;
  await send('/start');
  const one=(query,...args)=>sql.prepare(query).get(...args);
  const {g,user,role}=one('SELECT * FROM members');
  env.SOCIAL_FIXTURES=profiles(g);
  const provider=env.SOCIAL_FIXTURES[g];
  const calls=[],fake={};
  env.SOURCE_FIXTURE=async href=>{
    const url=new URL(href);
    calls.push(url);
    if(fake.request)return fake.request(url);
    if(url.hostname==='social.example')return Response.json([]);
    if(url.pathname.endsWith('/discovery/trending_list/'))return Response.json({code:0,data:{list:[]}});
    if(url.pathname.endsWith('/youtube/v3/search'))return Response.json({items:[]});
    if(url.pathname==='/keyword_search')return Response.json({data:[
      {id:'1',text:'Thông tin mẫu',permalink:'https://www.threads.com/p/test'}]});
    return Response.json({data:[]});
  };
  await send('/settings set sources '+names.join(','));
  if(queries){
    await send('/settings set keywords họp lớp');
    await send('/settings set hashtags thiep');
  }
  await send('/settings apply');
  await send('/calendar scan on');
  const access=async levels=>{
    const rev=one("SELECT coalesce(max(rev),0)+1 n FROM settings_versions WHERE g=? AND field='connectionModes'",g).n;
    const row=await record(env,g,levels,rev);
    sql.prepare('INSERT INTO settings_versions VALUES(?,?,?,?,?,?,?)')
      .run(g,'connectionModes',rev,row.value,user,env.CLOCK(),'connection-'+rev);
  };
  const context=async()=>({db,g,user,role,topic:0,s:await getSettings(db,g),now:env.CLOCK(),
    env:await groupEnvironment(env,g)});
  const tick=async()=>{
    setNow(one('SELECT next_scan FROM schedules WHERE g=?',g).next_scan);
    await pump(env,true);
  };
  return {...app,g,provider,calls,fake,one,tick,access,context};
}

test('Các lựa chọn chỉ chứa thông số hợp lệ, không kế thừa token, quyền, tài khoản hay hạn mức',async t=>{
  const {env,g,provider}=await setup(t);
  const choices=socialOptions(env,g);
  assert.equal(choices.length,7);
  for(const o of choices){
    assert.equal(o.value,'off');
    assert.deepEqual(o.options,o.key==='mastodonMode'?['off','stats']:all);
    assert.equal(o.reason,undefined);
  }
  assert.equal(choices.some(o=>o.binding.includes(provider.threads.token)),false);
  const blank=()=>option(env,g,'threadsMode');
  env.SOCIAL_FIXTURES.defaults.threads={...env.SOCIAL_FIXTURES.defaults.threads,
    ...permission,account:'hidden',token:crypto.randomUUID(),daily:99};
  assert.equal(blank().value,'off');
  for(const key of ['token','account','queries','daily']){
    const value=provider.threads[key];
    delete provider.threads[key];
    assert.equal(blank().reason,'missing',key);
    provider.threads[key]=value;
  }
  provider.threads.purpose='';
  provider.instagram.scopes=[];
  provider.facebook.pages[1].useDefaults=false;
  provider.tiktok.regions=[];
  provider.youtube.queries=[];
  provider.mastodon.server='https://127.0.0.1';
  assert.deepEqual(socialOptions(env,g).filter(o=>o.reason!=='missing').map(o=>o.key),['facebookMode1']);
  assert.ok(socialOptions(env,g+'0').every(o=>o.reason==='missing'));
  const mock={...env,BOT_SOCIAL:JSON.stringify(profiles(g))};
  delete mock.SOCIAL_FIXTURES;
  assert.ok(socialOptions(mock,g).every(o=>o.reason==='missing'));
});

test('Cờ cũ là trần quyền, kể cả YouTube, Mastodon và từng Page. Không tin biến môi trường tự đặt',async t=>{
  const {env,g,provider,access,context}=await setup(t);
  env.CONNECTION_MODES={threadsMode:'stats'};
  assert.equal(option(env,g,'threadsMode').value,'off');
  Object.assign(provider.threads,permission,{useDefaults:true,auto:false});
  Object.assign(provider.facebook.pages[0],permission,{useDefaults:true,aggregate:false});
  Object.assign(provider.facebook.pages[1],permission,{useDefaults:true,telegram:false});
  Object.assign(provider.youtube,permission,{archiveGrant:true,derivedMetrics:false});
  Object.assign(provider.mastodon,permission,{read:false});
  for(const [key,max] of Object.entries({threadsMode:'manual',facebookMode1:'auto',
    facebookMode2:'off',youtubeMode:'auto',mastodonMode:'off'})){
    const o=option(env,g,key);
    assert.equal(o.value,max);
    assert.equal(o.options.at(-1),max);
    assert.equal(o.reason,'locked');
  }
  await access({threadsMode:'stats',youtubeMode:'stats',facebookMode2:'manual'});
  const c=await context();
  assert.equal(inspectSocial(c,'threads').available,0);
  assert.equal(inspectSocial(c,'youtube').available,0);
  assert.equal(inspectSocial(c,'facebook').available,1);
  provider.youtube.derivedMetrics=true;
  assert.equal(option(env,g,'youtubeMode').value,'stats');
  provider.youtube.archiveGrant=false;
  assert.equal(option(env,g,'youtubeMode').value,'off');
});

test('Liên kết quyền tách nhóm, chế độ, Page, thông số ứng dụng và máy chủ nhưng không chứa token',async t=>{
  const {env,g,provider,access,context}=await setup(t,['facebook','threads']);
  const identity=key=>option(env,g,key).binding;
  const threads=identity('threadsMode'),page=identity('facebookMode2'),mastodon=identity('mastodonMode');
  provider.threads.token=crypto.randomUUID();
  assert.equal(identity('threadsMode'),threads);
  const preview={DELIVERY:'preview',BOT_SOCIAL:JSON.stringify(env.SOCIAL_FIXTURES)};
  assert.notEqual(option(preview,g,'threadsMode').binding,threads);
  assert.deepEqual(option(preview,g,'threadsMode').options,all);
  assert.equal(option(preview,g,'threadsMode').value,'off');
  await access({threadsMode:'manual',facebookMode2:'manual',mastodonMode:'stats'});
  const c=await context();
  assert.equal(inspectSocial(c,'facebook').index,2);
  assert.ok(!inspectSocial({...c,g:g+'0'},'facebook').available);
  provider.facebook.pages.reverse();
  assert.notEqual(identity('facebookMode2'),page);
  assert.equal(inspectSocial(c,'facebook').available,0);
  assert.equal(inspectSocial(await context(),'facebook').available,0);
  env.SOCIAL_FIXTURES.defaults.facebook.graphVersion='v23.0';
  provider.facebook.pages.reverse();
  assert.notEqual(identity('facebookMode2'),page);
  provider.mastodon.server='https://other.example';
  assert.notEqual(identity('mastodonMode'),mastodon);
  provider.threads.queries=['khác'];
  assert.notEqual(identity('threadsMode'),threads);
  assert.equal(inspectSocial(await context(),'threads').available,0);
});

test('Cấp quyền mạng riêng một Page không mở Page khác, RSS hay nguồn khác',async t=>{
  const {env,g,provider,context}=await setup(t,['facebook','threads']);
  Object.assign(provider.facebook.pages[0],permission,{useDefaults:true});
  Object.assign(provider.threads,permission,{useDefaults:true});
  const raw={DELIVERY:'preview',BOT_SOCIAL:JSON.stringify(env.SOCIAL_FIXTURES)};
  const row=await record(raw,g,{facebookMode2:'manual'});
  const c={...await context(),env:await groupEnvironment(raw,g,row)};
  assert.equal(c.env.SOURCE_NETWORK,undefined);
  assert.equal(inspectSocial(c,'facebook').index,2);
  assert.equal(inspectSocial(c,'facebook').available,1);
  assert.ok(!inspectSocial(c,'threads').available);
  provider.facebook.pages.push({...permission,...common('203'),useDefaults:true});
  raw.BOT_SOCIAL=JSON.stringify(env.SOCIAL_FIXTURES);
  assert.equal(inspectSocial(c,'facebook').available,1);
  raw.SOURCE_NETWORK='off';
  assert.ok(!inspectSocial(c,'facebook').available);
  const rss=await groupEnvironment({...raw,SOURCE_NETWORK:undefined},g,
    {rev:1,value:JSON.stringify({rssMode:{level:'read',binding:await bindingKey(g,'rssMode',['https://trends.google.com/trending/rss'])}})});
  assert.equal(rss.SOURCE_NETWORK,'authorized');
  assert.ok(!inspectSocial({...c,env:rss},'threads').available);
});

test('Xác nhận sáu nguồn qua luồng xem trước và áp dụng của quản trị, mỗi Page giữ quyền riêng',async t=>{
  const {tick,calls,context,one,send,env,g}=await setup(t,['threads','instagram','facebook','tiktok','youtube','mastodon']);
  const {topic,target_version:revision}=one('SELECT * FROM groups WHERE g=?',g);
  const {user:member}=one('SELECT * FROM members WHERE g=?',g);
  const session=crypto.randomUUID();
  const authorize=async()=>({g,topic,revision,member,session,actor:'fixture',bot:env.BOT_ID,
    permissions:['open','status','content','sources']});
  const admin=input=>runAdministration({env,session,authorize,input:{group:'fixture',section:'connections',...input}});
  const access=async levels=>{
    const read=await admin({action:'read'});
    assert.doesNotMatch(JSON.stringify(read),/binding|token|social\.example|họp lớp/);
    const changes=Object.entries(levels).map(([key,value])=>{
      const {rev:base,draftRev}=read.fields.find(f=>f.key===key);
      return {key,value,base,draftRev};
    });
    const operation=crypto.randomUUID();
    const preview=await admin({action:'preview',context:read.context,changes,operation});
    const done=await admin({action:'apply',context:preview.context,changes,operation});
    assert.ok(done.items.some(item=>item.status==='applied'));
  };
  await tick();
  assert.equal(calls.length,0);
  const levels=Object.fromEntries(socialOptions(env,g).map(o=>[o.key,'stats']));
  await access(levels);
  await tick();
  assert.equal(calls.length,6);
  assert.equal(one('SELECT count(*) n FROM social_stats').n,5);
  assert.equal(one('SELECT count(*) n FROM mastodon_scans').n,1);
  assert.equal(one('SELECT active FROM schedules').active,0);
  const status=await sources(await context());
  assert.ok(status.find(o=>o.key==='instagram').useDefaults);
  assert.equal(status.find(o=>o.key==='mastodon').state,'empty');
  assert.doesNotMatch(JSON.stringify(status),/token|binding|social\.example|họp lớp/);
  assert.match((await send('/stats social')).text,/YouTube · truy vấn 1 · mẫu 0\/5/);
  assert.match((await send('/stats mastodon')).text,/0 hashtag/);
  assert.equal(calls.length,6);
  await access({...levels,youtubeMode:'auto',facebookMode1:'off',facebookMode2:'manual'});
  const report=await send('/stats social');
  assert.doesNotMatch(report.text,/YouTube · truy vấn|Facebook Page · Page/);
  assert.equal(inspectSocial(await context(),'facebook').available,1);
  assert.equal(inspectSocial(await context(),'facebook').index,2);
});

test('Chỉ mượn queries khi xem tay. Không bỏ qua danh sách rỗng, chiến dịch hoặc useApprovedQueries=false',async t=>{
  const {provider,calls,tick,send,access,context}=await setup(t,['threads'],false);
  await access({threadsMode:'stats'});
  await tick();
  assert.equal(calls.length,0);
  assert.match((await send('/trend threads')).text,/Thông tin mẫu/);
  assert.equal(calls[0].searchParams.get('q'),'họp lớp');
  await send('/campaign save-use Test 2027-02-01 0 {"keywords":[]}');
  assert.equal(inspectSocial(await context(),'threads').available,0);
  await send('/settings set campaign ""');
  await send('/settings set keywords []');
  await send('/settings apply');
  await tick();
  assert.equal(calls.length,1);
  provider.threads.useApprovedQueries=false;
  await access({threadsMode:'stats'});
  const c=await context();
  assert.equal(c.env[groupAccess].levels.threadsMode,'stats');
  assert.equal(inspectSocial({...c,s:{...c.s,campaign:'',versions:{}}},'threads').available,0);
});

test('Thay quyền trong khi đang đọc chặn bước hai của Instagram và ngăn lưu trong cùng giao dịch',async t=>{
  for(const action of ['token','scope','level','sql']){
    const {calls,provider,env,access,context,one,fake,sql}=await setup(t,['instagram']);
    await access({instagramMode:'stats'});
    const c=await context();
    const slot=one('SELECT next_scan FROM schedules').next_scan;
    env.CLOCK=()=>slot;
    Object.assign(c,{now:slot,key:'scan-'+slot,scheduleClaim:crypto.randomUUID()});
    sql.prepare('UPDATE schedules SET claim=?,lease=?').run(c.scheduleClaim,slot+120000);
    fake.request=async()=>{
      if(action==='token')provider.instagram.token=crypto.randomUUID();
      if(action==='scope')provider.instagram.scopes=[];
      if(action==='level')await access({instagramMode:'off'});
      return Response.json({data:[{id:'101'}]});
    };
    if(action==='sql'){
      const db=c.db;
      let turn=0;
      c.db={...db,async batch(statements){
        if(++turn===3)await access({instagramMode:'off'});
        return db.batch(statements);
      }};
    }
    assert.equal(c.env[groupAccess].rev,1);
    const result=await socialResult(c,'instagram');
    assert.equal(result.state,'waiting',action);
    assert.equal(calls.length,action==='sql'?2:1,action);
    assert.equal(one('SELECT count(*) n FROM social_pages').n,0,action);
    assert.equal(one('SELECT count(*) n FROM social_stats').n,0,action);
  }
});
