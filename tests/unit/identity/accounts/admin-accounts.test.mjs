import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { MySqlClient } from '../../../../src/infrastructure/mysql/client.mjs';
import { createAdminAudit } from '../../../../src/modules/admin-audit/index.mjs';
import { createApp } from '../../../../src/modules/identity/app.mjs';
import { registrationConsent } from '../../../../web/js/shared/registration-consent.js';

const accounts = '/admin/accounts';
const rolePath = id => '/admin/users/' + id + '/role';
const accountAction = (id, action) => accounts + '/' + id + '/' + action;
const defaultReason = 'operational_correction';
const password = 'IsolatedAccountsQA123';
const consent = registrationConsent(true, true);
const runMysql = process.env.TEST_ADMIN_ACCOUNTS_MYSQL === '1';

async function setup(t, mode) {
  const dir = await mkdtemp(join(tmpdir(), 'momevia-admin-accounts-qa-'));
  const envKeys = ['IDENTITY_STORAGE', 'MOMEVIA_DATA_DIR'];
  const restoreEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
  const mysql = mode === 'mysql';
  process.env.IDENTITY_STORAGE = mode;
  process.env.MOMEVIA_DATA_DIR = dir;
  const fixtureIds = [];
  let db, server, app;
  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve));
    await app?.close();
    try {
      if (db) {
        for (const id of fixtureIds) {
          await db.execute('DELETE FROM admin_audit_events WHERE target_type=? AND target_id=?', ['account', id]);
          await db.execute('DELETE FROM identity_role_audit WHERE target_id=?', [id]);
          await db.execute('DELETE FROM users WHERE id=?', [id]);
        }
      }
    } finally {
      await db?.close();
      for (const key of envKeys) {
        if (restoreEnv[key] === undefined) delete process.env[key];
        else process.env[key] = restoreEnv[key];
      }
      await rm(dir, { recursive: true, force: true });
    }
  });
  if (mysql) {
    assert.equal(process.env.MYSQL_HOST, '127.0.0.1', 'Use a local QA instance');
    assert.match(process.env.MYSQL_DATABASE || '', /^momevia_accounts_qa(?:_[a-z0-9]+)?$/);
    assert.ok(Number(process.env.MYSQL_PORT) >= 3307, 'Use the dedicated QA port');
    db = new MySqlClient();
    const [[{ count }]] = await db.execute("SELECT COUNT(*) AS count FROM users WHERE role='admin'");
    assert.equal(Number(count), 0, 'Use a freshly isolated QA schema with no administrative users');
  }
  const tag = randomUUID().slice(0, 8);
  const adminEmail = `admin-${tag}@qa.example.test`;
  const audit = createAdminAudit({ mode, mysqlClient: db, filepath: join(dir, 'audit.json') });
  app = await createApp({
    jwtSecret: 'isolated-accounts-secret-not-a-user-token',
    internalKey: 'isolated-accounts-internal-fixture',
    demoEnabled: false,
    testAccount: { name: 'Primary administrator', email: adminEmail, password, role: 'admin' },
  }, { mysqlClient: db, adminAudit: audit });
  audit.addSource(app.accountAuditEvents);
  const admin = await app.service.users.findByEmail?.(adminEmail) ?? (await app.service.users.all()).find(user => user.email === adminEmail);
  fixtureIds.push(admin.id);
  server = createServer((req, res) => app.router.handle(req, res)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;

  async function request(path, cookie, body) {
    const headers = cookie ? { cookie } : {};
    const options = body === undefined ? { headers } : {
      method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body),
    };
    const response = await fetch(base + path, options);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, body: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
  }

  async function call(path, status, cookie, body) {
    const result = await request(path, cookie, body);
    assert.equal(result.status, status, `${mode} ${path}: ${JSON.stringify(result.body)}`);
    return result;
  }
  async function register(name, localpart) {
    const email = localpart + '-' + tag + '@qa.example.test';
    const result = await call('/register', 201, undefined, { name, email, consent, password, confirmPassword: password });
    fixtureIds.push(result.body.user.id);
    return { ...result.body.user, cookie: result.cookie };
  }
  async function login(email, status = 200) {
    return call('/login', status, undefined, { email, password });
  }
  const adminCookie = (await login(adminEmail)).cookie;
  return { admin, adminCookie, app, audit, call, request, register, login, db };
}

async function exercise(t, mode) {
  const f = await setup(t, mode);
  const { admin, adminCookie, call, request, register, login } = f;
  const sender = await register('Nguyễn Người gửi', 'sender');
  const member = await register('Người gửi thứ hai', 'member');
  const pending = await register('Pending Admin', 'pending');
  const second = await register('Second Admin', 'second');
  // Role Creator đã gỡ: không còn gán được.
  await call(rolePath(member.id), 400, adminCookie, { role: 'creator' });
  await call(accountAction(member.id, 'role'), 400, adminCookie, { role: 'creator', reason: defaultReason });
  await f.app.service.users.update(pending.id, { emailVerificationRequired: true });
  await call(rolePath(pending.id), 200, adminCookie, { role: 'admin' });
  await call(accounts, 401);
  for (const user of [sender, member]) {
    await call(accounts, 403, user.cookie);
    await call(accountAction(admin.id, 'role'), 403, user.cookie, { role: 'sender', reason: defaultReason });
  }
  await call(accountAction(sender.id, 'status'), 422, adminCookie, { locked: true });
  await call(accountAction(sender.id, 'status'), 400, adminCookie, { locked: 'true', reason: defaultReason });
  await call(accounts + '?pageSize=101', 400, adminCookie);
  await call(accounts + '?role=owner', 400, adminCookie);
  const find = (await call(accounts + '?q=nguyen&role=sender&pageSize=1', 200, adminCookie)).body;
  assert.deepEqual(find.accounts.map(row => row.id), [sender.id]);
  assert.equal(find.total, 1);
  const page = (await call(accounts + '?pageSize=2', 200, adminCookie)).body;
  assert.equal(page.accounts.length, 2);
  const next = (await call(accounts + '?page=2&pageSize=2', 200, adminCookie)).body;
  assert.equal(next.total, page.total);
  assert.equal(next.accounts.length, 2);
  assert(!next.accounts.some(row => page.accounts.some(previous => previous.id === row.id)));
  assert.equal((await call(accounts + '?q=Người%25', 200, adminCookie)).body.total, 0);
  const pendingList = (await call(accounts + '?status=pending_verification', 200, adminCookie)).body;
  assert.deepEqual(pendingList.accounts.map(row => row.id), [pending.id]);
  for (const key of ['passwordHash', 'credentialVersion', 'registrationConsent', 'providerId']) assert(!(key in find.accounts[0]));
  if (mode === 'mysql') {
    const older = await f.app.service.users.get('20000000-0000-4000-8000-000000000001');
    if (older) {
      const row = (await call(accounts + '/' + older.id, 200, adminCookie)).body.account;
      assert.equal(row.status, 'active');
      assert.equal(row.role, 'sender');
    }
  }

  // A pending admin cannot replace the only active administrator.
  await call(accountAction(admin.id, 'status'), 409, adminCookie, { locked: true, reason: defaultReason });
  await call(rolePath(admin.id), 409, adminCookie, { role: 'sender' });
  await call(accountAction(second.id, 'role'), 200, adminCookie, { role: 'admin', reason: defaultReason });
  const detail = (await call(accounts + '/' + second.id, 200, adminCookie)).body;
  assert.equal(detail.roleHistory[0].reason, defaultReason);
  const legacyHistory = (await call('/admin/role-history', 200, adminCookie)).body.changes;
  assert(legacyHistory.some(row => row.userId === second.id));
  assert(legacyHistory.every(row => !('reason' in row)));

  const senderOld = await login(sender.email);
  const locked = (await call(accountAction(sender.id, 'status'), 200, adminCookie, { locked: true, reason: 'security_review' })).body;
  assert.equal(locked.account.status, 'locked');
  assert.equal(locked.changed, true);
  assert.equal((await call(accountAction(sender.id, 'status'), 200, adminCookie, { locked: true, reason: 'security_review' })).body.changed, false);
  await login(sender.email, 403);
  assert.equal((await call('/me', 200, senderOld.cookie)).body.user, null);
  assert.equal((await call('/me', 200, sender.cookie)).body.user, null);
  assert.equal((await call('/me', 200, member.cookie)).body.user.role, 'sender');
  await call(accountAction(sender.id, 'status'), 200, adminCookie, { locked: false, reason: defaultReason });
  assert.equal((await call('/me', 200, senderOld.cookie)).body.user, null);
  const senderFresh = await login(sender.email);
  await call(accountAction(sender.id, 'revoke-sessions'), 200, adminCookie, { reason: 'security_review' });
  assert.equal((await call('/me', 200, senderFresh.cookie)).body.user, null);
  await login(sender.email);
  const audit = await f.audit.query({ targetType: 'account', targetId: sender.id });
  assert.deepEqual(audit.items.map(item => item.action).sort(), ['account.locked', 'account.sessions_revoked', 'account.unlocked']);
  assert.equal(audit.items.find(item => item.action === 'account.locked').after.locked, true);
  assert(!JSON.stringify(audit).includes(sender.email));

  // Confirm the same two active Admins cannot remove each other simultaneously.
  const secondSession = await login(second.email);
  const outcomes = await Promise.all([
    request(accountAction(second.id, 'role'), adminCookie, { role: 'sender', reason: defaultReason }),
    request(accountAction(admin.id, 'status'), secondSession.cookie, { locked: true, reason: 'security_review' }),
  ]);
  assert.equal(outcomes.filter(result => result.status === 200).length, 1);
  assert(outcomes.every(result => [200, 401, 403, 409].includes(result.status)));
  const winner = outcomes[0].status === 200 ? adminCookie : secondSession.cookie;
  const loser = outcomes[0].status === 200 ? secondSession.cookie : adminCookie;
  const active = (await call(accounts + '?role=admin&status=active', 200, winner)).body;
  assert.equal(active.total, 1);
  const loserPermission = await request(accounts, loser);
  assert.ok([401, 403].includes(loserPermission.status));
}

test('Admin accounts work over HTTP with isolated JSON storage', async t => exercise(t, 'json'));
test('Admin accounts work over HTTP with real MySQL and a transaction guard', { skip: !runMysql }, async t => exercise(t, 'mysql'));
