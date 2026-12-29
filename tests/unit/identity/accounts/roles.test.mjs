import test from 'node:test';
import assert from 'node:assert/strict';
import { RoleService } from '../../../../src/modules/identity/accounts/roles.service.mjs';

function fixture(now) {
  const users = [{id:'a',role:'admin',name:'Admin'}, {id:'s',role:'sender',name:'Sender'}, {id:'c',role:'sender',name:'Sender 2'}];
  const repository = {get:id=>users.find(user=>user.id===id),all:()=>users,
    update:(id,patch)=>Object.assign(users.find(user=>user.id===id),patch)};
  return {service:new RoleService(repository, now),users};
}

test('Sender không tự đổi role hoặc đổi role người khác', () => {
  const {service,users}=fixture();
  const before=structuredClone(users);
  for(const actor of ['s','c','missing']) {
    for(const target of ['s','c','a']) for(const role of ['sender','admin']) {
      assert.throws(()=>service.change(actor,target,role),{status:403});
    }
    assert.throws(()=>service.list(actor),{status:403});
  }
  assert.deepEqual(users,before);
});

test('Admin đổi một role hợp lệ, không thay thuộc tính tài khoản khác', () => {
  const {service,users}=fixture();
  assert.equal(service.change('a','s','admin').role,'admin');
  assert.equal(users[1].name,'Sender');
  assert.equal(service.change('a','s','sender').role,'sender');
  assert.throws(()=>service.change('a','s','owner'),{status:400});
  // Role Creator đã gỡ.
  assert.throws(()=>service.change('a','c','creator'),{status:400});
  assert.throws(()=>service.change('a',null,'sender'),{status:400});
  assert.throws(()=>service.change('a','missing','sender'),{status:404});
  assert.equal(service.list('a').length,3);
});

test('Admin bị hạ quyền không thể dùng role cũ để đổi quyền tiếp', () => {
  const {service}=fixture();
  service.change('a','s','admin');
  service.change('a','a','sender');
  assert.throws(()=>service.change('a','s','admin'),{status:403});
});

test('Admin cuối được bảo vệ trên cả hai role đích và lịch sử chỉ thêm khi đổi thật', () => {
  let now = Date.UTC(2026, 0, 1);
  const {service}=fixture(() => now);
  assert.throws(()=>service.change('a','a','sender'),{status:409});
  service.change('a','a','admin');
  assert.deepEqual(service.history('a'), []);
  service.change('a','s','admin');
  service.change('a','s','admin');
  service.change('s','a','sender');
  assert.throws(()=>service.history('a'),{status:403});
  assert.throws(()=>service.change('s','s','sender'),{status:409});
  assert.equal(service.history('s').length,2);
  assert.deepEqual(Object.keys(service.history('s')[0]).sort(),['actorId','at','fromRole','toRole','userId']);
  now += 90 * 86400000 - 1;
  assert.equal(service.history('s').length, 2);
  now++;
  assert.deepEqual(service.history('s'),[]);
  now += 86400000;
  assert.deepEqual(service.history('s'),[]);
});

test('Marketing requires a verified Admin, a live group grant and a separate, session-bound code', async () => {
  const { createServer } = await import('node:http');
  const { once } = await import('node:events');
  const { randomBytes } = await import('node:crypto');
  const { createMarketingGate } = await import('../../../../private-console/http.mjs');
  const { privateDocument } = await import('../../../../src/shared/access/private-document.mjs');
  const { isActiveAdmin } = await import('../../../../src/modules/identity/sessions/account-policy.mjs');
  const { parseCookies } = await import('../../../../src/shared/security.mjs');

  const user = { id: 'a', role: 'admin', provider: 'email', email: 'admin@example.test' };
  const identity = {
    sessions: { find: token => token && { sub: user.id, role: user.role, jti: token } },
    service: { users: { get: () => user } },
  };
  let now = 1_000_000;
  let granted = false;
  const sent = [];
  const config = { baseUrl: 'https://site.example.test' };
  const key = randomBytes(32).toString('base64url');
  const url = 'https://bot.example.test/internal/momevia-admin';
  const calls = [];
  const adapter = createMarketingGate({
    url, key, config, now: () => now,
    sendMail: async mail => sent.push(mail),
    request: async (target, init) => {
      calls.push({ target, ...init });
      return Response.json({ groups: granted ? [{ id: 'group', label: 'Team', permissions: ['open', 'status'] }] : [] });
    },
  });
  const server = createServer((req, res) => privateDocument(req, res, config, adapter, identity, isActiveAdmin, parseCookies));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/auth/admin/marketing/';
  const cookie = 'session=first-session';
  const status = async () => (await (await fetch(base + 'status', { headers: { cookie } })).json()).enabled;
  const post = (input, credential = cookie, origin = config.baseUrl) => fetch(base + 'action', {
    method: 'POST', headers: { cookie: credential, origin, 'content-type': 'application/json' }, body: JSON.stringify(input),
  });
  const requestCode = { action: 'request-code' };
  const groups = { action: 'groups' };
  try {
    assert.equal(await status(), false);
    assert.equal((await post(requestCode)).status, 404);
    assert.equal(calls.length, 0);
    user.emailVerifiedAt = new Date(now).toISOString();
    assert.equal(await status(), false);
    granted = true;
    assert.equal(await status(), true);
    assert.equal((await post(requestCode, cookie, 'https://other.example.test')).status, 404);
    assert.equal(sent.length, 0);
    assert.equal((await post(groups)).status, 403);
    assert.equal((await post(requestCode)).status, 200);
    assert.equal((await post(requestCode)).status, 429);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, user.email);
    const code = sent[0].text.match(/\b\d{8}\b/)[0];
    const verify = { action: 'verify-code', code };
    assert.equal((await post(verify, 'session=second-session')).status, 422);
    const response = await post(verify);
    assert.equal(response.status, 200);
    const header = response.headers.get('set-cookie');
    assert.match(header, /^__Host-marketing=.*HttpOnly; SameSite=Strict;.*Secure/);
    const ref = header.split(';')[0];
    const unlocked = cookie + '; ' + ref;
    assert.equal((await post(verify)).status, 422);
    assert.equal((await post(groups, 'session=second-session; ' + ref)).status, 403);
    assert.equal((await post(groups, unlocked)).status, 200);
    for (const call of calls) {
      assert.equal(call.target, url);
      assert.equal(call.redirect, 'error');
      assert.equal(call.headers.authorization, 'Bearer ' + key);
      assert.equal(call.headers.cookie, undefined);
      assert.equal(JSON.parse(call.body).actor, user.id);
      assert.doesNotMatch(call.body, /first-session|second-session|admin@example/);
    }
    user.role = 'sender';
    assert.equal((await post(groups, unlocked)).status, 404);
    user.role = 'admin';
    now += 15 * 60_000;
    assert.equal((await post(groups, unlocked)).status, 403);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
