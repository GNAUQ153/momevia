import test from 'node:test';
import assert from 'node:assert/strict';
import { CheckoutService } from '../../src/modules/checkout/checkout.service.mjs';
import { demoPurchaseAllowed } from '../../src/modules/checkout/demo-policy.mjs';
import { HttpError } from '../../src/shared/http.mjs';

const buyer = { sub: 'buyer' };
const demo = { demoEnabled: true, demoTemplateCheckout: true };
const env = { NODE_ENV: 'test', PAYMENT_ENABLED: 'false', PAYMENT_LIVE_ENABLED: 'false' };
const catalog = { async getTemplate(id) {
  if (!['free', 'premium', 'invalid'].includes(id)) throw new HttpError(404, 'Không tìm thấy mẫu.');
  return { id, price: id === 'free' ? 0 : id === 'invalid' ? -1 : 59000, title: 'Mẫu QA' };
} };
function fixture(config = demo, override = env) {
  const orders = [];
  const repository = { all: () => orders, insert(order) { orders.push(order); return order; } };
  return { orders, service: new CheckoutService({ repository, config, catalog, env: override }) };
}

test('Demo checkout yêu cầu cả hai cờ và không hoạt động trong production hoặc khi bật thanh toán', () => {
  assert.equal(demoPurchaseAllowed(demo, env), true);
  for (const config of [{}, { demoEnabled: true }, { demoTemplateCheckout: true }, { demoEnabled: true, demoTemplateCheckout: 'true' }])
    assert.equal(demoPurchaseAllowed(config, env), false);
  for (const flags of [{ NODE_ENV: 'production' }, { PAYMENT_ENABLED: 'true' }, { PAYMENT_LIVE_ENABLED: 'true' }])
    assert.equal(demoPurchaseAllowed(demo, { ...env, ...flags }), false);
});

test('Gọi thẳng API/service mua thử khi tắt quyền không tạo đơn hoặc cấp quyền', async () => {
  for (const [config, flags] of [[{ demoEnabled: true }, env], [demo, { ...env, NODE_ENV: 'production' }], [demo, { ...env, PAYMENT_ENABLED: 'true' }]]) {
    const { service, orders } = fixture(config, flags);
    await assert.rejects(service.purchase(buyer, 'premium'), { status: 503 });
    assert.equal(orders.length, 0);
    assert.equal(await service.hasLicense(buyer.sub, 'premium'), false);
  }
});

test('Mẫu miễn phí không cần đọc quyền hoặc tạo đơn hàng', async () => {
  const service = new CheckoutService({ repository: { hasLicense() { throw Error('Không cần đọc quyền'); } }, config: {}, catalog, env });
  assert.deepEqual(await service.accessFor(buyer, 'free'), { templateId: 'free', free: true, licensed: true });
  await assert.rejects(service.accessFor(buyer, 'invalid'), { status: 503 });
  await assert.rejects(service.accessFor(buyer, 'hidden'), { status: 404 });
});

test('MySQL dùng quyền repository, không suy quyền từ đơn đã thanh toán', async () => {
  const calls = [];
  const service = new CheckoutService({ repository: { async hasLicense(...args) { calls.push(args); return false; }, allForUser() { throw Error('Không được đọc đơn'); } }, config: {}, catalog, env });
  assert.deepEqual(await service.accessFor(buyer, 'premium'), { templateId: 'premium', free: false, licensed: false });
  assert.deepEqual(calls, [['buyer', 'premium']]);
  service.repository.hasLicense = async () => { throw new Error('DB unavailable'); };
  await assert.rejects(service.accessFor(buyer, 'premium'), /DB unavailable/);
});

test('JSON chỉ xác nhận quyền mẫu của đúng chủ đơn và không tạo trùng đơn demo', async () => {
  const { service, orders } = fixture();
  orders.push({ userId: buyer.sub, templateId: 'premium', status: 'pending_payment' });
  assert.equal((await service.accessFor(buyer, 'premium')).licensed, false);
  const first = await service.purchase(buyer, 'premium');
  assert.equal((await service.purchase(buyer, 'premium')).id, first.id);
  assert.equal(orders.length, 2);
  assert.equal((await service.accessFor(buyer, 'premium')).licensed, true);
  assert.equal((await service.accessFor({ sub: 'other' }, 'premium')).licensed, false);
});

