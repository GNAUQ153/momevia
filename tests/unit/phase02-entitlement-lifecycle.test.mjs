import test from 'node:test';
import assert from 'node:assert/strict';
import { CheckoutService } from '../../src/modules/checkout/checkout.service.mjs';
import { MySqlCheckoutRepository } from '../../src/modules/checkout/mysql.repository.mjs';
import { activeEntitlementSql, entitlementSourceSql, entitlementStateSql, summarizeEntitlements } from '../../src/modules/checkout/entitlement-policy.mjs';

const catalog = { async getTemplate(id) { return { id, price: id === 'free' ? 0 : 59000 }; } };
const buyer = { sub: 'buyer', role: 'sender' };
const demoOrder = { userId: buyer.sub, templateId: 'premium', status: 'demo_paid', paymentProvider: 'local_demo_only', privatePayload: 'secret' };
const fixture = () => new CheckoutService({ config: {}, catalog, repository: { all: () => [
  demoOrder,
  { ...demoOrder, status: 'paid', paymentProvider: 'momo', isTest: false },
  { ...demoOrder, status: 'pending_payment' },
  { ...demoOrder, userId: 'other' },
] } });

test('Summary tách nguồn và trạng thái, cộng nhóm trùng nhưng không chấp nhận dữ liệu lỗi', () => {
  const summary = summarizeEntitlements([
    { source: 'live', state: 'active', total: '2' },
    { source: 'live', state: 'active', total: 1 },
    { source: 'sandbox', state: 'revoked', total: 4 },
    { source: 'unknown', state: 'inactive', total: 1 },
  ], 'entitlements');
  assert.deepEqual(summary.totals, { active: 3, revoked: 4, inactive: 1 });
  assert.equal(summary.sources.demo.active, 0);
  for (const row of [{ source: '__proto__', state: 'active', total: 1 }, { source: 'live', state: 'bad', total: 1 },
    { source: 'live', state: 'active', total: -1 }, { source: 'live', state: 'active', total: 1.2 }])
    assert.throws(() => summarizeEntitlements([row], 'entitlements'));
});

test('MySQL chỉ dùng cột chuẩn, đếm theo nhóm, giữ điều kiện quyền và không lấy payload', async () => {
  const calls = [];
  const repo = new MySqlCheckoutRepository({ async execute(sql, params) {
    calls.push([sql, params]);
    return [[{ source: 'sandbox', state: 'revoked', total: 2 }]];
  } });
  await repo.entitlementGroups('buyer', 'premium');
  await repo.entitlementGroups();
  await assert.rejects(repo.entitlementGroups('buyer'), /Incomplete/);
  await repo.hasLicense('buyer', 'premium');
  assert.deepEqual(calls.map(([, params]) => params), [['buyer', 'premium'], [], ['buyer', 'premium']]);
  assert(calls[0][0].includes(entitlementSourceSql));
  assert(calls[0][0].includes(entitlementStateSql));
  assert(calls[2][0].includes(activeEntitlementSql));
  assert.match(calls[0][0], /WHERE e\.user_id=\? AND e\.template_id=\?/);
  assert.match(calls[1][0], /GROUP BY source, state/);
  assert.doesNotMatch(calls[0][0], /payload|SELECT \*/i);
});

test('JSON chỉ xác nhận demo rõ nguồn; paid cũ chưa chứng minh live, quyền cũ không đổi', async () => {
  const service = fixture();
  const result = await service.entitlementDetails(buyer, 'premium');
  assert.equal(result.basis, 'legacy_orders');
  assert.equal(result.sources.demo.active, 1);
  assert.equal(result.sources.unknown.active, 1);
  assert.equal(result.sources.unknown.inactive, 1);
  assert.equal(result.sources.live.active, 0);
  assert.equal(result.licensed, await service.hasLicense(buyer.sub, 'premium'));
  assert.equal((await service.entitlementDetails({ sub: 'other' }, 'premium')).totals.active, 1);
  assert.equal((await service.entitlementDetails(buyer, 'free')).licensed, true);
  await assert.rejects(service.entitlementSummary('buyer'), /Incomplete/);
  await assert.rejects(service.adminEntitlementSummary(buyer), { status: 403 });
  assert.equal((await service.adminEntitlementSummary({ role: 'admin' })).totals.active, 3);
});

test('Quyền MySQL: đơn đã thu hồi hoặc không hợp lệ không được tính active; không suy quyền từ đơn hàng', async () => {
  const calls = [];
  const service = new CheckoutService({ catalog, repository: {
    all() { throw Error('Must not read orders'); },
    async entitlementGroups(...args) {
      calls.push(args);
      return [{ source: 'live', state: 'revoked', total: 1 }, { source: 'sandbox', state: 'inactive', total: 1 }];
    },
  } });
  const result = await service.entitlementDetails(buyer, 'premium');
  assert.equal(result.licensed, false);
  assert.equal(result.basis, 'entitlements');
  assert.deepEqual(result.totals, { active: 0, revoked: 1, inactive: 1 });
  assert.deepEqual(calls, [['buyer', 'premium']]);
});

