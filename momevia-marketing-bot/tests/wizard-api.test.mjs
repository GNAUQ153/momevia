import assert from 'node:assert/strict';
import test from 'node:test';
import {portal} from './gate-fixture.mjs';

async function connected(t){
  const a=portal(t);
  await a.send('/start');
  await a.unlock();
  return a;
}

test('S26–30 · xem trước theo nhóm và phiên, từ chối lô quá lớn và xác nhận sai',async t=>{
  const a=await connected(t);
  const before=()=>a.sql.prepare('SELECT total_changes() n').get().n;
  const start=before();
  const input=await a.prepare('connections',{telegramMode:'authorized'});
  const preview=await a.get('connections','preview',input);
  assert.equal((await a.action('connections','draft',input)).status,400);
  assert.equal((await a.action('connections','apply',input)).status,409);
  const apply={...input,context:preview.context};
  assert.equal((await a.action('connections','apply',{...apply,changes:[{...input.changes[0],value:'preview'}]})).status,409);
  assert.equal((await a.action('connections','preview',{...input,changes:Array(13).fill(input.changes[0])})).status,400);
  assert.equal((await a.action('connections','apply',{...apply,group:'other'})).status,403);
  a.advance(61000);
  await a.unlock('second');
  assert.equal((await a.action('connections','apply',apply,'second')).status,409);
  assert.equal(before(),start);
  assert.equal(a.sent.length,0);
});

test('S31 · mất phản hồi sau COMMIT, đối soát và thử trùng chỉ có một lần ghi',async t=>{
  const a=await connected(t);
  const input=await a.prepare('connections',{telegramMode:'authorized'});
  const preview=await a.get('connections','preview',input);
  const apply={...input,context:preview.context};
  const batch=a.db.batch;
  let commits=0;
  a.db.batch=rows=>{
    const result=batch(rows);
    if(++commits===1)throw Error('ACK');
    return result;
  };
  const saved=await a.get('connections','apply',apply);
  assert.deepEqual(await a.get('connections','result',{operation:apply.operation}),saved);
  assert.deepEqual(await a.get('connections','apply',apply),saved);
  assert.equal(commits,1);
  assert.equal(a.sent.length,0);
  const drafts=await a.prepare('schedule',{quiet:'20:00-06:00'});
  await a.get('schedule','draft',drafts);
  const other={...a.grant,actor:'staff-b',id:'other'};
  a.account.id=other.actor;
  a.grant.id=other.id;
  a.authorize([other]);
  await a.unlock('third');
  const view=await a.get('schedule','read',{},'third');
  assert.ok(view.fields.every(field=>!Object.hasOwn(field,'draft')));
  assert.equal((await a.action('schedule','result',{operation:drafts.operation},'third')).status,409);
});
