import assert from 'node:assert/strict';
import test from 'node:test';
import {portal} from './gate-fixture.mjs';
import {marketingApi} from '../../src/shared/access/private-document.mjs';

for(const kind of ['unverified','testAccount','outsider','no-grant','no-mail','offline']){
  test('S20–21 · từ chối kín '+kind,async t=>{
    const a=portal(t,{mailer:kind!=='no-mail',connected:kind!=='offline'});
    await a.send('/start');
    if(kind==='unverified')a.account.emailVerifiedAt=null;
    if(kind==='testAccount')a.account.testAccount=true;
    if(kind==='outsider')a.account.role='sender';
    if(kind==='no-grant')a.authorize([]);
    const {data}=await a.status();
    assert.equal(data.enabled,false);
    assert.equal(data.ownAccount,['unverified','testAccount','outsider'].includes(kind)?undefined:a.account.id);
    assert.equal((await a.page()).status,404);
    assert.equal((await a.request(null,marketingApi+'/app.js')).status,404);
    assert.ok([403,404].includes((await a.request({action:'groups'})).status));
    assert.ok([403,404,503].includes((await a.request({action:'request-code'})).status));
    assert.equal(a.code(),undefined);
  });
}
test('S22 · OTP hết hạn, sai năm lần, gửi lại, sai phiên và dùng lại',async t=>{
  const a=portal(t);
  await a.send('/start');
  const issue=async()=>{assert.equal((await a.request({action:'request-code'})).status,200);return a.code()};
  const verify=async(code,session)=> (await a.request({action:'verify-code',code},undefined,session)).status;
  const old=await issue();
  assert.equal((await a.request({action:'request-code'})).status,429);
  a.advance(120000);
  assert.equal(await verify(old),422);
  const current=await issue();
  for(let i=0;i<5;i++)assert.equal(await verify('bad'),422);
  assert.equal(await verify(current),422);
  a.advance(60000);
  const previous=await issue();
  a.advance(60000);
  const latest=await issue();
  if(previous!==latest)assert.equal(await verify(previous),422);
  assert.equal(await verify(latest,'other'),422);
  assert.equal(await verify(latest),200);
  assert.equal(await verify(latest),422);
  assert.equal((await a.request({action:'groups'},undefined,'other')).status,403);
  a.advance(900000);
  assert.equal((await a.request({action:'groups'})).status,403);
});
test('S21–22 · thu hồi trước khi xác minh và sau khi mở cổng',async t=>{
  const a=portal(t);
  await a.send('/start');
  await a.request({action:'request-code'});
  a.authorize([]);
  assert.equal((await a.request({action:'verify-code',code:a.code()})).status,403);
  a.authorize();
  assert.equal((await a.request({action:'verify-code',code:a.code()})).status,422);
  a.advance(60000);
  await a.unlock();
  a.authorize([]);
  assert.equal((await a.request(null,marketingApi+'/app.js')).status,404);
  assert.equal((await a.action('overview','read')).status,403);
});
test('S25 · tin mock và tin chưa đủ phần không được báo ACK Telegram',async t=>{
  const a=portal(t);
  a.env.DELIVERY='mock';
  await a.send('/start');
  delete a.env.DELIVERY;
  await a.unlock();
  assert.equal((await a.get('overview')).telegram.receive,'none');
  await a.allow();
  await a.send('/help');
  assert.equal((await a.get('overview')).telegram.delivery,'sent');
  a.sql.exec("UPDATE deliveries SET total=2 WHERE mode='authorized'");
  assert.equal((await a.get('overview')).telegram.delivery,undefined);
});
for(const topic of [null,0,7]){
  test('S16 S23–25 · kho trắng tới OTP và lệnh mới, chủ đề '+topic,async t=>{
    const a=portal(t,{topic});
    assert.equal((await a.page()).status,404);
    const send=text=>a.send(text,1,-10,false,topic??0);
    await send('/start');
    if(topic)assert.equal((await a.status()).data.enabled,false);
    if(topic!==null)await send('/settings target here');
    assert.equal((await a.status()).data.enabled,true);
    await a.unlock();
    const summary=await a.get('overview');
    assert.equal(summary.telegram.receive,'previewed');
    for(const extra of [['content'],['schedule']]){
      a.authorize([{...a.grant,permissions:['open','status',...extra]}]);
      assert.equal((await a.action('connections','read')).status,403);
    }
    a.authorize();
    const input=await a.prepare('connections',{telegramMode:'authorized'});
    const preview=await a.get('connections','preview',input);
    assert.equal((await a.action('connections','apply',input)).status,409);
    const apply={...input,context:preview.context};
    const prepare=a.db.prepare;
    let revoke=true;
    a.db.prepare=query=>{
      if(revoke&&query.includes('INSERT INTO operations')){
        revoke=false;
        a.authorize([]);
      }
      return prepare(query);
    };
    assert.equal((await a.action('connections','apply',apply)).status,403);
    assert.equal(a.sql.prepare('SELECT count(*) n FROM settings_versions').get().n,0);
    a.authorize();
    await a.allow();
    assert.equal(a.sent.length,0);
    await send('/help');
    assert.equal(a.sent.length,1);
    assert.equal(a.sent[0].chat_id,'-10');
    assert.equal(a.sent[0].message_thread_id??0,topic??0);
    for(const table of ['schedules','social_calls','trend_runs','ai_usage'])assert.equal(a.sql.prepare('SELECT count(*) n FROM '+table).get().n,0);
  });
}
