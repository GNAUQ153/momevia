import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture} from '../scripts/simulation.mjs';
import {receive} from '../src/telegram.mjs';
import {pump} from '../src/worker.mjs';

const groupChat = -10;
const otherChat = -20;
const changeRole = (id, role) => `/settings role ${id} ${role}`;
const groupId = (app, chat) => `${app.env.BOT_ID}:${chat}`;
const role = (app, id, chat = groupChat) => app.sql.prepare('SELECT role FROM members WHERE g=? AND user=?')
  .get(groupId(app, chat), String(id))?.role;
const revoked = (app, id, chat = groupChat) => app.sql.prepare('SELECT 1 FROM operations WHERE g=? AND key=?')
  .get(groupId(app, chat), `role.revoked:${id}`) !== undefined;

async function start(t, {subjectJoins = true} = {}) {
  const app = fixture();
  t.after(() => app.close());
  const [admin, subject] = app.env.TRUSTED_ADMINS.split(',').map(Number);
  assert.equal((await app.send('/start', admin, groupChat)).status, 200);
  assert.equal(role(app, admin), 'admin');
  if (subjectJoins) {
    assert.equal((await app.send('/start', subject, groupChat)).status, 200);
    assert.equal(role(app, subject), 'admin');
  }
  return {app, admin, subject};
}

async function queue(app, id, user, text) {
  const tasks = [];
  const request = new Request('https://test.example' + app.env.BOT_ROUTE, {
    method:'POST',
    headers:{'Content-Type':'application/json','X-Telegram-Bot-Api-Secret-Token':app.env.BOT_SECRET},
    body:JSON.stringify({update_id:id,message:{chat:{id:groupChat,type:'supergroup'},from:{id:user},text}}),
  });
  const response = await receive(request,app.env,{waitUntil:task=>tasks.push(task)},async()=>{});
  await Promise.all(tasks);
  assert.equal(response.status, 200);
  assert.equal(app.sql.prepare('SELECT state FROM updates WHERE id=?').get(id).state, 'pending');
}

test('a revoked trusted admin cannot rejoin the group with /start', async t => {
  const {app, admin, subject} = await start(t);
  const remove = await app.send(changeRole(subject,'remove'), admin, groupChat);
  assert.match(remove.text, /thu hồi quyền/);
  assert.equal(role(app, subject), undefined);
  assert.equal(revoked(app, subject), true);
  const before = app.sql.prepare('SELECT count(*) AS n FROM updates').get().n;
  for (const command of ['/start','/settings']) {
    const reply = await app.send(command, subject, groupChat);
    assert.equal(reply.status, 204);
    assert.deepEqual(reply.messages, []);
  }
  assert.equal(app.sql.prepare('SELECT count(*) AS n FROM updates').get().n, before);
  assert.equal(role(app, subject), undefined);
});

test('dispatch checks revocation even for /start accepted before the removal', async t => {
  const {app, admin, subject} = await start(t);
  // Webhook đã nhận hai cập nhật này nhưng chưa đánh thức worker. ID cao hơn lệnh thu hồi trong fixture.
  const queued = [10_001,10_002];
  await queue(app, queued[0], subject, '/start');
  await queue(app, queued[1], subject, changeRole(admin,'remove'));
  const result = await app.send(changeRole(subject,'remove'), admin, groupChat);
  assert.equal(result.messages.length, 1);
  assert.match(result.text, /thu hồi quyền/);
  for (const id of queued) {
    const {state, payload, reply} = app.sql.prepare('SELECT state,payload,reply FROM updates WHERE id=?').get(id);
    assert.deepEqual([state,payload,reply], ['done',null,null]);
  }
  assert.equal(role(app, subject), undefined);
  assert.equal(role(app, admin), 'admin');
  assert.equal(revoked(app, subject), true);
  assert.equal(revoked(app, admin), false);
});

test('trusted admins downgraded to member or editor retain that role after /start', async t => {
  const {app, admin, subject} = await start(t);
  for (const tier of ['member','editor']) {
    await app.send(changeRole(subject,tier), admin, groupChat);
    const welcome = await app.send('/start', subject, groupChat);
    assert.match(welcome.text, /bàn làm việc nội bộ/);
    assert.equal(role(app, subject), tier);
    assert.equal(revoked(app, subject), false);
    const denied = await app.send(changeRole(admin,'remove'), subject, groupChat);
    assert.match(denied.text, /chưa có quyền/);
    assert.equal(role(app, admin), 'admin');
    assert.equal(revoked(app, admin), false);
  }
});

test('an explicit role grant clears revocation and restores only the selected role', async t => {
  const {app, admin, subject} = await start(t);
  await app.send(changeRole(subject,'remove'), admin, groupChat);
  assert.equal(revoked(app, subject), true);
  await app.send(changeRole(subject,'editor'), admin, groupChat);
  assert.equal(revoked(app, subject), false);
  assert.equal((await app.send('/start', subject, groupChat)).status, 200);
  assert.equal(role(app, subject), 'editor');
  assert.match((await app.send(changeRole(admin,'remove'), subject, groupChat)).text, /chưa có quyền/);
  await app.send(changeRole(subject,'admin'), admin, groupChat);
  assert.equal(role(app, subject), 'admin');
  const newcomer = Math.max(admin,subject) + 1;
  await app.send(changeRole(newcomer,'member'), subject, groupChat);
  assert.equal(role(app, newcomer), 'member');
});

test('group revocation does not affect other groups or private access', async t => {
  const {app, admin, subject} = await start(t);
  assert.equal((await app.send('/start', subject, otherChat)).status, 200);
  assert.equal((await app.send('/start', subject, subject)).status, 200);
  await app.send(changeRole(subject,'remove'), admin, groupChat);
  assert.equal((await app.send('/start', subject, groupChat)).status, 204);
  assert.equal((await app.send('/start', subject, otherChat)).status, 200);
  assert.equal(role(app, subject, otherChat), 'admin');
  assert.equal(revoked(app, subject, otherChat), false);
  assert.equal((await app.send('/start', subject, subject)).status, 200);
  assert.equal(role(app, subject, subject), 'admin');
  assert.equal(revoked(app, subject, subject), false);
  const unlisted = Math.max(admin,subject) + 1;
  assert.equal((await app.send('/start', unlisted, unlisted)).status, 204);
  assert.equal(role(app, unlisted, unlisted), undefined);
});

test('an admin cannot revoke their own group membership', async t => {
  const {app, admin} = await start(t);
  const denied = await app.send(changeRole(admin,'remove'), admin, groupChat);
  assert.match(denied.text, /Không tự đổi quyền/);
  assert.equal(role(app, admin), 'admin');
  assert.equal(revoked(app, admin), false);
});

test('removing a trusted ID which has never joined prevents first-time /start', async t => {
  const {app, admin, subject} = await start(t, {subjectJoins:false});
  assert.equal(role(app, subject), undefined);
  assert.equal(revoked(app, subject), false);
  await app.send(changeRole(subject,'remove'), admin, groupChat);
  assert.equal(role(app, subject), undefined);
  assert.equal(revoked(app, subject), true);
  assert.equal((await app.send('/start', subject, groupChat)).status, 204);
  await app.send(changeRole(subject,'member'), admin, groupChat);
  assert.equal(revoked(app, subject), false);
  assert.equal((await app.send('/start', subject, groupChat)).status, 200);
  assert.equal(role(app, subject), 'member');
});

test('a failed revocation rolls back deleting membership and can retry', async t => {
  const {app, admin, subject} = await start(t);
  app.sql.exec(`CREATE TRIGGER fixture_fail_revocation BEFORE INSERT ON operations
    WHEN new.key LIKE 'role.revoked:%' BEGIN SELECT RAISE(ABORT,'fixture failure'); END`);
  const result = await app.send(changeRole(subject,'remove'), admin, groupChat);
  assert.equal(result.status, 200);
  assert.deepEqual(result.messages, []);
  assert.equal(role(app, subject), 'admin');
  assert.equal(revoked(app, subject), false);
  const pending = app.sql.prepare('SELECT state,due FROM updates ORDER BY id DESC LIMIT 1').get();
  assert.equal(pending.state, 'pending');

  app.sql.exec('DROP TRIGGER fixture_fail_revocation');
  app.setNow(pending.due);
  await pump(app.env);
  assert.equal(role(app, subject), undefined);
  assert.equal(revoked(app, subject), true);
  assert.match(app.env.MAILBOX.at(-1).text, /thu hồi quyền/);
});
