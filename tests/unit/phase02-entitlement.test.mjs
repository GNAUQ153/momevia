import test from 'node:test';
import assert from 'node:assert/strict';
import { CheckoutService } from '../../src/modules/checkout/checkout.service.mjs';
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

test('JSON chỉ xác nhận quyền mẫu của đúng chủ đơn đã thanh toán', async () => {
  const { service, orders } = fixture();
  orders.push({ userId: buyer.sub, templateId: 'premium', status: 'pending_payment' });
  assert.equal((await service.accessFor(buyer, 'premium')).licensed, false);
  orders.push({ userId: buyer.sub, templateId: 'premium', status: 'demo_paid', paymentProvider: 'local_demo_only' });
  assert.equal((await service.accessFor(buyer, 'premium')).licensed, true);
  assert.equal((await service.accessFor({ sub: 'other' }, 'premium')).licensed, false);
});

