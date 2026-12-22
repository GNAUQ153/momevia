import test from 'node:test';
import assert from 'node:assert/strict';
import { JsonLoginLog, MySqlLoginLog, LOGIN_RETENTION_DAYS } from '../../../../src/modules/identity/sessions/login-log.mjs';
import { IdentityService } from '../../../../src/modules/identity/identity.service.mjs';
import { createCardPlanAdmin } from '../../../../src/modules/card-plans/index.mjs';
import { JsonStudioActivity, MySqlStudioActivity, STUDIO_ACTIVITY_RETENTION_DAYS } from '../../../../src/modules/designs/persistence/studio-activity.mjs';

const memory = (rows = []) => ({ all: () => rows, write: next => { rows = next; } });
const users = [{ id: 'u1', role: 'sender' }, { id: 'u2', role: 'sender' }, { id: 'boss', role: 'admin' }];

test('Lượt đăng nhập: ghi mỗi lần cấp phiên, không tính Admin, chỉ giữ 90 ngày', async () => {
  let clock = Date.parse('2026-12-08T03:00:00Z');
  const log = new JsonLoginLog(memory([{ userId: 'u1', at: new Date(clock - (LOGIN_RETENTION_DAYS + 1) * 86400_000).toISOString() }]),
    { all: () => users }, () => clock);
  const service = new IdentityService({ users: {}, sessions: { create: async () => 'token' }, config: {}, logins: log });
  const res = { setHeader() {} };
  for (const id of ['u1', 'u1', 'u2', 'boss']) await service.issueSession(res, { id });
  const rows = await log.since('2026-12-01T00:00:00Z');
  assert.deepEqual(rows.map(row => row.userId), ['u1', 'u1', 'u2']);
  // Bản ghi quá 90 ngày đã được dọn khi ghi lượt mới.
  assert.equal((await log.since('2000-01-01T00:00:00Z')).length, 3);
  clock += (LOGIN_RETENTION_DAYS + 1) * 86400_000;
  await log.prune();
  assert.deepEqual(await log.since('2000-01-01T00:00:00Z'), []);
});

test('Ghi lượt đăng nhập lỗi (chưa chạy migration) không chặn đăng nhập', async () => {
  const errors = [];
  const original = console.error;
  console.error = message => errors.push(message);
  try {
    const log = new MySqlLoginLog({ execute: async () => { throw new Error("Table 'account_logins' doesn't exist"); } });
    const service = new IdentityService({ users: {}, sessions: { create: async () => 'token' }, config: {}, logins: log });
    const cookies = [];
    const res = { setHeader: (name, value) => cookies.push(value) };
    await service.issueSession(res, { id: 'u1' });
    await service.issueSession(res, { id: 'u2' });
    assert.equal(cookies.length, 2);
    assert.equal(errors.length, 1, 'Báo lỗi một lần, không làm đầy nhật ký');
  } finally {
    console.error = original;
  }
});

test('Tổng quan: người gửi và người đăng nhập theo ngày giờ Việt Nam, tổng cả khoảng không trùng người', async () => {
  const now = Date.parse('2026-12-08T05:00:00Z');
  const gift = (userId, createdAt) => ({ result: { gift: { userId, createdAt } } });
  const designsRepository = { read: () => ({ publications: {
    a: gift('u1', '2026-12-07T02:00:00Z'), b: gift('u1', '2026-12-07T09:00:00Z'), c: gift('u2', '2026-12-07T16:59:00Z'),
    // 17:00 UTC là 00:00 ngày hôm sau theo giờ Việt Nam.
    d: gift('u1', '2026-12-07T17:00:00Z'),
  } }) };
  const studioDays = { since: async () => [
    { userId: 'u1', day: '2026-12-07' }, { userId: 'u3', day: '2026-12-07' }, { userId: 'u1', day: '2026-12-08' },
  ] };
  const logins = { since: async () => [
    { userId: 'u1', at: '2026-12-07T01:00:00Z' }, { userId: 'u1', at: '2026-12-07T08:00:00Z' }, { userId: 'u2', at: '2026-12-08T01:00:00Z' },
  ] };
  const store = { available: async () => false, mode: 'json' };
  const service = { state: async () => ({ payment: {}, active: false, purchasePaused: false, settings: { enabled: false } }) };
  const admin = { sub: 'boss', role: 'admin' };
  const report = env => createCardPlanAdmin({ service, store, env, designsRepository, users: { all: async () => [] }, logins: env.logins,
    studioDays: env.studioDays, now: () => now })
    .dashboard(admin, new URLSearchParams('days=7'));
  const data = await report({ logins, studioDays });
  const day = date => data.series.find(row => row.date === date);
  assert.deepEqual([day('2026-12-07').gifts, day('2026-12-07').senders], [3, 2]);
  assert.deepEqual([day('2026-12-08').gifts, day('2026-12-08').senders], [1, 1]);
  assert.deepEqual([day('2026-12-07').logins, day('2026-12-07').loginUsers], [2, 1]);
  assert.deepEqual([day('2026-12-08').logins, day('2026-12-08').loginUsers], [1, 1]);
  assert.deepEqual([data.totals.gifts, data.totals.senders, data.totals.logins, data.totals.loginUsers], [4, 2, 3, 2]);
  assert.deepEqual([day('2026-12-07').creators, day('2026-12-08').creators, data.totals.creators], [2, 1, 2]);
  // Chưa có bảng lượt đăng nhập: trả null để trang Tổng quan hiện "–", không hiện 0.
  const missing = await report({ logins: { since: async () => { throw new Error('missing table'); } } });
  assert.deepEqual([missing.totals.logins, missing.totals.loginUsers, missing.totals.senders, missing.totals.creators], [null, null, 2, null]);
});

test('Người làm thiệp: mỗi tài khoản một dòng mỗi ngày giờ Việt Nam, không tính Admin, chỉ giữ 90 ngày', async () => {
  let clock = Date.parse('2026-12-07T16:30:00Z');
  const writes = [];
  const repository = memory();
  const store = { all: () => repository.all(), write: rows => { writes.push(rows.length); repository.write(rows); } };
  const activity = new JsonStudioActivity(store, () => clock);
  for (const actor of [{ sub: 'u1' }, { sub: 'u1' }, { sub: 'u2' }, { sub: 'boss', role: 'admin' }, null]) await activity.record(actor);
  // 17:00 UTC là 00:00 ngày hôm sau theo giờ Việt Nam: cùng người nhưng ngày mới thì ghi thêm một dòng.
  clock = Date.parse('2026-12-07T17:00:00Z');
  await activity.record({ sub: 'u1' });
  assert.deepEqual(await activity.since('2026-12-01'), [
    { userId: 'u1', day: '2026-12-07' }, { userId: 'u2', day: '2026-12-07' }, { userId: 'u1', day: '2026-12-08' }]);
  assert.equal(writes.length, 3, 'Lưu thiệp liên tục trong ngày chỉ ghi một lần mỗi người');
  clock += (STUDIO_ACTIVITY_RETENTION_DAYS + 1) * 86400_000;
  await activity.prune();
  assert.deepEqual(await activity.since('2000-01-01'), []);
});

test('Ghi người làm thiệp lỗi (chưa chạy migration) không chặn lưu thiệp', async () => {
  const errors = [];
  const original = console.error;
  console.error = message => errors.push(message);
  try {
    let calls = 0;
    const activity = new MySqlStudioActivity({ execute: async () => { calls++; throw new Error("Table 'account_studio_days' doesn't exist"); } });
    await activity.record({ sub: 'u1' });
    await activity.record({ sub: 'u1' });
    assert.equal(calls, 2, 'Ghi lỗi thì lần lưu sau thử lại');
    assert.equal(errors.length, 1);
  } finally {
    console.error = original;
  }
});
