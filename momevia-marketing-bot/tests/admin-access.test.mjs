import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import test from 'node:test';
import {fixture} from '../scripts/simulation.mjs';
import {marketingAdminPath} from '../src/administration-http.mjs';
import worker from '../src/worker.mjs';

const permission = ['open','status','content','profile'];
const read = (grant, section = 'profile') => ({action:'read', section, group:grant.id});
const groups = {action:'groups'};
const field = data => data.fields.find(row => row.key === 'industry');

function setup(t) {
  const app = fixture();
  t.after(() => app.close());
  const accounts = app.env.TRUSTED_ADMINS.split(',').map((member, i) => ({
    actor:`actor-${i+1}`, session:randomBytes(32).toString('hex'),
    grant:{actor:`actor-${i+1}`, id:`group-${i+1}`, label:`Nhóm thử ${i+1}`,
      chat:String(-10*(i+1)), member, topic:null, permissions:[...permission]}
  }));
  app.env.MARKETING_ADMIN_KEY = randomBytes(32).toString('base64url');
  function grants(rows) { app.env.MARKETING_ADMIN_GRANTS = JSON.stringify(rows); }
  grants(accounts.map(account => account.grant));

  async function request(account, input, {env = app.env, key = env.MARKETING_ADMIN_KEY} = {}) {
    const request = new Request('https://test.example' + marketingAdminPath, {
      method:'POST',
      headers:{'Content-Type':'application/json', Authorization:'Bearer '+key},
      body:JSON.stringify({actor:account.actor, session:account.session, input}),
    });
    const response = await worker.fetch(request, env, {waitUntil:()=>{}});
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return {status:response.status, data:await response.json()};
  }
  async function send(account, command, inGroup = account) {
    const {status, text} = await app.send(command, Number(account.grant.member), Number(inGroup.grant.chat));
    assert.equal(status, 200);
    return text;
  }
  return {app, accounts, grants, request, send};
}

function edit(grant, data, action, value) {
  const {key, rev:base, draftRev} = field(data);
  return {action, section:'profile', group:grant.id, context:data.context, operation:crypto.randomUUID(),
    changes:[{key, value, base, draftRev}]};
}

function assertUnavailable(result) {
  assert.deepEqual(result, {status:403, data:{error:'Unavailable'}});
}

test('two web accounts can edit only their assigned groups before and after choosing the default target', async t => {
  const {app, accounts:[first,second], request, send} = setup(t);
  for (const account of [first,second]) {
    assert.deepEqual(await request(account,groups), {status:200,data:{groups:[]}});
    assertUnavailable(await request(account,read(account.grant)));
    await send(account,'/start');
    const {status,data} = await request(account,groups);
    assert.equal(status,200);
    assert.deepEqual(data.groups,[{id:account.grant.id,label:account.grant.label,permissions:permission}]);
    const before = await request(account,read(account.grant,'overview'));
    assert.equal(before.status,200);
    assert.equal(before.data.linked,false);
  }

  const label = 'Chủ đề nhóm thử thứ nhất';
  const before = await request(first,read(first.grant));
  assert.equal(before.status,200);
  assert.equal(field(before.data).editable,true);
  const draft = await request(first,edit(first.grant,before.data,'draft',label));
  assert.equal(draft.status,200);
  assert.equal(draft.data.items[0].status,'draft');
  const saved = await request(first,read(first.grant));
  assert.equal(field(saved.data).draft,label);
  assert.equal(field(saved.data).value,field(before.data).value);

  assert.match(await send(first,'/settings target here'), /Đã xác nhận/);
  const target = app.sql.prepare('SELECT topic FROM groups WHERE chat=?').get(first.grant.chat);
  assert.equal(target.topic,0);
  const stale = await request(first,edit(first.grant,saved.data,'apply',label));
  assert.equal(stale.status,409);
  const refreshed = await request(first,read(first.grant));
  assert.equal(refreshed.status,200);
  const applied = await request(first,edit(first.grant,refreshed.data,'apply',label));
  assert.equal(applied.status,200);
  assert.equal(applied.data.items[0].status,'applied');
  assert.equal(field((await request(first,read(first.grant))).data).value,label);
  assert.equal((await request(first,read(first.grant,'overview'))).data.linked,true);

  const otherProfile = await request(second,read(second.grant));
  assert.equal(otherProfile.status,200);
  assert.notEqual(field(otherProfile.data).value,label);
  const other = 'Chủ đề nhóm thử thứ hai';
  const otherApplied = await request(second,edit(second.grant,otherProfile.data,'apply',other));
  assert.equal(otherApplied.status,200);
  assert.equal(otherApplied.data.items[0].status,'applied');
  assert.equal(field((await request(second,read(second.grant))).data).value,other);
  assert.equal(field((await request(first,read(first.grant))).data).value,label);
});

test('missing delivery mode does not prevent the authorized profile flow', async t => {
  const {app, accounts:[account], request, send} = setup(t);
  await send(account,'/start');
  const env = {...app.env};
  delete env.DELIVERY;
  const options = {env};
  const overview = await request(account,read(account.grant,'overview'),options);
  assert.equal(overview.status,200);
  assert.equal(overview.data.mode,'preview');
  const current = await request(account,read(account.grant),options);
  assert.equal(current.status,200);
  const draft = await request(account,edit(account.grant,current.data,'draft','Bản nháp thử'),options);
  assert.equal(draft.status,200);
  assert.equal(draft.data.items[0].status,'draft');
});

test('the Worker rejects an incorrect service key, unknown account, or group outside the grant', async t => {
  const {accounts:[first,second], request, send} = setup(t);
  await send(first,'/start');
  await send(second,'/start');
  const wrongKey = randomBytes(32).toString('base64url');
  assertUnavailable(await request(first,groups,{key:wrongKey}));
  assertUnavailable(await request(first,read(first.grant),{key:wrongKey}));
  const unknown = {...first, actor:'no-grant'};
  assert.deepEqual(await request(unknown,groups),{status:200,data:{groups:[]}});
  assertUnavailable(await request(unknown,read(first.grant)));
  assertUnavailable(await request(first,read(second.grant)));
  assertUnavailable(await request(second,read(first.grant)));
  assertUnavailable(await request(first,{...read(first.grant),group:second.grant.chat}));
  const other = await request(second,read(second.grant));
  assert.equal(other.status,200);
  assertUnavailable(await request(first,edit(second.grant,other.data,'apply','Thay đổi ngoài phạm vi')));
});

test('the configured topic must match, with NULL and 0 both representing the default conversation', async t => {
  const {app, accounts:[first,second], grants, request, send} = setup(t);
  await send(first,'/start');
  await send(first,'/settings target here');
  await send(second,'/start');
  const forumTopic = 17;
  app.sql.prepare('UPDATE groups SET topic=?, target_version=target_version+1 WHERE chat=?').run(forumTopic,second.grant.chat);
  const wrongTopic = {...first.grant,topic:forumTopic};
  const correctTopic = {...second.grant,topic:forumTopic};
  grants([wrongTopic,correctTopic]);
  assert.deepEqual(await request(first,groups),{status:200,data:{groups:[]}});
  assertUnavailable(await request(first,read(first.grant)));
  assert.equal((await request(second,read(second.grant))).status,200);

  grants([first.grant,second.grant]);
  assert.equal((await request(first,read(first.grant))).status,200);
  grants([{...first.grant,topic:0},{...second.grant,topic:0}]);
  assert.equal((await request(first,read(first.grant))).status,200);
  assert.deepEqual(await request(second,groups),{status:200,data:{groups:[]}});
  assertUnavailable(await request(second,read(second.grant)));
});

test('both group listing and prepared profile writes are blocked immediately after a downgrade or removal', async t => {
  const {app, accounts:[first,second], request, send} = setup(t);
  await send(first,'/start');
  await send(second,'/start');
  await send(second,'/start',first);
  const original = await request(first,read(first.grant));
  assert.equal(original.status,200);
  const pending = edit(first.grant,original.data,'apply','Giá trị không được ghi');
  for (const role of ['editor','remove']) {
    const text = await send(second,`/settings role ${first.grant.member} ${role}`,first);
    assert.match(text, role === 'remove' ? /thu hồi/ : /cập nhật quyền/);
    assert.deepEqual(await request(first,groups),{status:200,data:{groups:[]}});
    assertUnavailable(await request(first,read(first.grant)));
    assertUnavailable(await request(first,pending));
    assert.equal((await request(second,read(second.grant))).status,200);
  }
  const id = app.env.BOT_ID + ':' + first.grant.chat;
  assert.equal(app.sql.prepare('SELECT COUNT(*) AS n FROM settings_versions WHERE g=?').get(id).n,0);
});
