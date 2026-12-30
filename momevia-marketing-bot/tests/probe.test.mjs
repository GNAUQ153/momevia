import test from 'node:test';
import assert from 'node:assert/strict';
import {portal} from './gate-fixture.mjs';

const model='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
async function open(t) {
  const a=portal(t);
  await a.send('/start');
  await a.unlock();
  const read=()=>a.get('connections');
  const field=async key=>(await read()).fields.find(item=>item.key===key);
  return {...a,read,field};
}

test('S33–34 · kiểm cấu hình không tiêu lượt, thử một nguồn đúng vùng, không lặp sau mất ACK',async t=>{
  const a=await open(t);
  const calls=[];
  globalThis.fetch=async url=>{
    calls.push(new URL(url));
    return new Response('<rss><channel><title>Google Trends</title></channel></rss>',{headers:{'Content-Type':'application/rss+xml'}});
  };
  const attempt=async()=>({context:(await a.read()).context,operation:crypto.randomUUID(),key:'rssMode',confirmed:true});
  assert.equal((await a.action('connections','probe',await attempt())).status,403);
  const input=await a.prepare('connections',{rssMode:'read'});
  const p=await a.get('connections','preview',input);
  await a.get('connections','apply',{...input,context:p.context});
  const params=await attempt();
  assert.equal((await a.action('connections','probe',{...params,confirmed:false})).status,400);
  assert.equal((await a.action('connections','probe',{...params,url:'https://other.example'})).status,400);
  assert.equal((await a.action('connections','probe',{...params,key:'mastodonMode'})).status,400);
  assert.equal(calls.length,0);
  const probe=await a.get('connections','probe',params);
  assert.equal(probe.state,'empty');
  assert.equal(probe.count,0);
  assert.deepEqual((await a.get('connections','result',{operation:params.operation})).probe,probe);
  assert.deepEqual(await a.get('connections','probe',params),probe);
  a.env.SOURCE_NETWORK='off';
  assert.equal((await a.action('connections','result',{operation:params.operation})).status,409);
  assert.equal((await a.action('connections','probe',params)).status,409);
  delete a.env.SOURCE_NETWORK;
  a.advance(73*3600000);
  await a.unlock();
  const old=await a.get('connections','result',{operation:params.operation});
  assert.equal(old.probe.state,'stale');
  assert.equal(old.probe.count,null);
  assert.equal(calls.length,1);
  assert.equal(calls[0].hostname,'trends.google.com');
  assert.equal(calls[0].searchParams.get('geo'),'VN');
  for(const name of ['trend_runs','evidence','ideas','ai_usage','schedules','deliveries'])
    assert.equal(a.sql.prepare('SELECT count(*) n FROM '+name).get().n,0);
  const stale=await attempt();
  globalThis.fetch=async()=>{a.authorize([]);return new Response('<rss><channel></channel></rss>')};
  assert.equal((await a.action('connections','probe',stale)).status,403);
  a.authorize();
  assert.equal((await a.action('connections','probe',stale)).status,409);
});

test('S42 · mọi lý do khóa, trần thực sau dự trù và không gọi AI',async t=>{
  const a=await open(t);
  const {env,sql,send}=a;
  let calls=0;
  const defaults={AI:{run(){calls++;throw Error('Không được gọi')}},AI_APPROVED_MODEL:model,
    AI_PRICES_UNTIL:'2030-01-01',AI_ACCOUNT_CALLS:5,AI_ACCOUNT_MICROS:1000000};
  Object.assign(env,defaults);
  const issue=async code=>{
    const field=await a.field('aiMode');
    assert.equal(field.issue,code);
    assert.equal(field.editable,!code);
  };
  await issue('aiFreeOnly');
  const set=async(key,value)=>{await send('/settings set '+key+' '+value);await send('/settings apply')};
  await set('freeOnly','false');
  await issue('aiBudget');
  await set('aiBudgetMicros','100000');
  await issue('aiCalls');
  await set('aiCalls','1');
  await issue(undefined);
  const mixed=await a.prepare('connections',{aiMode:'workers',sources:['manual']});
  assert.equal((await a.action('connections','preview',mixed)).status,409);
  for(const [key,value,code] of [
    ['AI',undefined,'aiBinding'],['AI_APPROVED_MODEL',undefined,'aiModel'],
    ['AI_PRICES_UNTIL','2020-01-01','aiPrice'],['AI_RSS_ACCESS','off','aiRSS'],
    ['AI_ACCESS','off','aiLocked'],['AI_ACCOUNT_CALLS',0,'aiAccount'],['AI_ACCOUNT_MICROS',1,'aiAccount']
  ]){
    env[key]=value;
    await issue(code);
    env[key]=defaults[key];
  }
  await set('aiBudgetMicros','1');
  await issue('aiBudget');
  await set('aiBudgetMicros','100000');
  sql.prepare(`INSERT INTO ai_usage(g,provider,action,model,period,created,cache_key,reserve,amount,state,expires)
    VALUES(?, 'workers','fake',?,'2026-12',?,'cached',999999,999999,'held',?)`)
    .run(env.BOT_ID+':-20',model,env.CLOCK(),env.CLOCK()+60000);
  await issue('aiAccount');
  assert.equal(sql.prepare('SELECT count(*) n FROM ai_usage').get().n,1);
  assert.equal(calls,0);
  assert.equal(a.sent.length,0);
});
