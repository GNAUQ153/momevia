import test from 'node:test';
import assert from 'node:assert/strict';
import { PaymentService } from '../../src/modules/payments/payment.service.mjs';
import { createMomoProvider } from '../../src/modules/payments/providers.mjs';
import { registerPaymentRoutes } from '../../src/modules/payments/routes.mjs';
import { Router } from '../../src/shared/http.mjs';
import { createPaymentActions } from '../../web/js/app/payment-actions.js';
import { creditRecipientAllowed } from '../../src/modules/checkout/publication-credit.mjs';
import { createCreatorViews } from '../../web/js/pages/creator.js';
import { paymentReceipt, paymentStatusPanel } from '../../web/js/pages/payment-status.js';
import { refundBuyerPanel } from '../../web/js/pages/refund-review.js';

const env = { PAYMENT_ENABLED: 'true', PAYMENT_ENV: 'sandbox', NODE_ENV: 'test', CHECKOUT_STORAGE: 'mysql',
  IDENTITY_STORAGE: 'mysql', CATALOG_STORAGE: 'mysql', PUBLIC_BASE_URL: 'https://local.example.test',
  MOMO_ACCESS_KEY: 'fixture', MOMO_PARTNER_CODE: 'fixture', MOMO_SECRET_KEY: 'fixture' };

function fixture(t, expectedCalls) {
  const purchase = { id: 'intent', orderId: 'order', code: '12345', status: 'pending', isTest: true, amount: 1000, provider: 'momo' };
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  let calls = 0, linkWrites = 0;
  const repository = {
    createPending: async () => ({ ...purchase }),
    forUser: async () => ({ ...purchase }),
    async setLink(_id, link) {
      if (purchase.status !== 'pending' || purchase.checkoutUrl) return false;
      Object.assign(purchase, link);
      linkWrites++;
      return true;
    },
  };
  const instance = () => {
    const service = new PaymentService({ env, repository, catalog: { getTemplate: async () => ({ price: 1000 }) },
      checkout: { hasLicense: async () => false }, providers: { momo: { async create(request) {
        assert.equal(request.code, purchase.code);
        const responseNumber = ++calls;
        if (calls === expectedCalls) started.resolve();
        await release.promise;
        return { checkoutUrl: `https://provider.example.test/${responseNumber}` };
      } } } });
    t.after(() => service.close());
    return () => service.create({ sub: 'buyer' }, 'premium', 'momo');
  };
  return { purchase, started: started.promise, release: release.resolve, instance, calls: () => calls, writes: () => linkWrites };
}

test('first purchase coalesces concurrent requests in one service and returns the saved link on retry', async t => {
  const f = fixture(t, 1), create = f.instance();
  const results = Promise.all([create(), create()]);
  await f.started;
  f.release();
  const [first, second] = await results;
  assert.equal(first.checkoutUrl, second.checkoutUrl);
  assert.equal((await create()).checkoutUrl, first.checkoutUrl);
  assert.equal(f.calls(), 1);
  assert.equal(f.writes(), 1);
});

test('two services sharing one order return the same persisted link and reuse the same provider request ID', async t => {
  const f = fixture(t, 2);
  const results = Promise.all([f.instance()(), f.instance()()]);
  await f.started;
  f.release();
  const [first, second] = await results;
  assert.equal(first.checkoutUrl, f.purchase.checkoutUrl);
  assert.equal(second.checkoutUrl, f.purchase.checkoutUrl);
  assert.equal(f.writes(), 1);
});

test('a settlement arriving during link creation leaves the order closed and returns no stale link', async t => {
  const f = fixture(t, 1);
  const result = f.instance()();
  await f.started;
  f.purchase.status = 'paid';
  f.release();
  await assert.rejects(result, { status: 409 });
  assert.equal(f.writes(), 0);
});

test('lost provider response retains the pending order and the adapter reuses its request ID', async t => {
  const order = { id: 'intent', orderId: 'order', code: '13742', status: 'pending', isTest: true, amount: 1000, provider: 'momo' };
  let outcome = 'timeout', stored = null, writes = 0;
  const requestIds = [];
  const provider = createMomoProvider(env, async (_url, options) => {
    const request = JSON.parse(options.body);
    requestIds.push([request.orderId, request.requestId]);
    if (outcome === 'timeout') throw new DOMException('transport', 'TimeoutError');
    if (outcome === 'invalid') return { ok: true, json: async () => { throw new SyntaxError(); } };
    if (outcome === 'denied') return { ok: true, json: async () => ({ resultCode: 1001 }) };
    return { ok: true, json: async () => ({ resultCode: 0, payUrl: 'https://test-payment.momo.vn/fixture' }) };
  });
  const repo = {
    createPending: async () => ({ ...order, ...stored }),
    forUser: async () => ({ ...order, ...stored }),
    setLink: async (_id, link) => {
      if (outcome === 'before-link-save') throw Error('connection closed before write');
      stored = link;
      writes++;
      if (outcome === 'after-link-save') throw Error('ack unavailable after write');
      return true;
    },
  };
  const service = new PaymentService({ env, repository: repo, catalog: { getTemplate: async () => ({ price: 1000 }) },
    checkout: { hasLicense: async () => false }, providers: { momo: provider } });
  t.after(() => service.close());
  const create = () => service.create({ sub: 'buyer' }, 'premium', 'momo');
  const uncertain = await create();
  assert.equal(uncertain.status, 'pending');
  assert.equal(uncertain.linkState, 'unconfirmed');
  assert.equal(uncertain.orderId, order.orderId);
  assert.equal(uncertain.checkoutUrl, null);
  assert.equal((await service.status({ sub: 'buyer' }, order.orderId)).linkState, 'unconfirmed');
  for (outcome of ['denied', 'invalid']) await assert.rejects(create(), { status: 502 });
  outcome = 'before-link-save';
  assert.equal((await create()).linkState, 'unconfirmed');
  assert.equal(writes, 0);
  outcome = 'after-link-save';
  assert.equal((await create()).checkoutUrl, stored.checkoutUrl);
  assert.equal((await create()).checkoutUrl, stored.checkoutUrl);
  assert.equal(writes, 1);
  assert.equal(requestIds.length, 5);
  assert.ok(requestIds.every(([id, request]) => id === order.code && request === order.code));
  assert.equal(order.status, 'pending');
});

test('a greeting credit is for one fixed recipient, and one event can use a guest list or self naming', () => {
  assert.ok(creditRecipientAllowed('cloud-nine', false, 'manual', 0));
  assert.ok(creditRecipientAllowed('cloud-nine', false, 'list', 1));
  assert.equal(creditRecipientAllowed('cloud-nine', false, 'list', 2), false);
  assert.equal(creditRecipientAllowed('cloud-nine', false, 'self', 0), false);
  for (const mode of ['list', 'self']) {
    assert.ok(creditRecipientAllowed('loi-moi-ben-hien', false, mode, 2));
    assert.ok(creditRecipientAllowed('creator-template', true, mode, 2));
  }
});

test('HTTP and buyer action lead an unconfirmed link to the existing order status', async () => {
  const payment = { orderId: 'order', status: 'pending', checkoutUrl: null, linkState: 'unconfirmed' };
  const router = new Router();
  registerPaymentRoutes(router, { config: {}, resolveUser: () => ({ sub: 'buyer' }), service: { create: async () => payment } });
  const req = { url: '/payments/create', method: 'POST', headers: { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ templateId: 'premium', method: 'momo' })); } };
  let status, body;
  await router.handle(req, { setHeader() {}, writeHead(code) { status = code; }, end(data) { body = JSON.parse(data); } });
  assert.equal(status, 202);
  assert.deepEqual(body.payment, payment);
  let destination;
  const actions = createPaymentActions({ getCanvasCheckout: () => null, getRenderGeneration: () => 3,
    closeModal() {}, navigate(path) { destination = path; }, api: { post: async () => body } });
  const start = actions.find(([names]) => names.includes('start-payment'))[1];
  await start('start-payment', { dataset: { method: 'momo', id: 'premium' }, isConnected: true });
  assert.equal(destination, '/payment-result/order');
  assert.match(paymentStatusPanel(payment), /Liên kết thanh toán chưa được xác nhận/);
});

test('Creator Studio exposes a correction only for the old out-of-range listing', () => {
  const views = createCreatorViews({ state: { user: { role: 'creator' } } });
  const html = views.creatorPage([], [{ id: 'legacy', title: '<old>', price: 500 },
    { id: 'free', title: 'free', price: 0 }, { id: 'valid', title: 'valid', price: 1000 }]);
  assert.match(html, /data-legacy-price="legacy"/);
  assert.doesNotMatch(html, /data-legacy-price="(?:free|valid)"|<old>/);
});

test('payment result retains the original receipt and support record without claiming a provider refund', () => {
  const payment = { status: 'refunded', refundSimulated: true, testPayment: true };
  const status = paymentStatusPanel(payment);
  assert.match(status, /Đã mô phỏng hoàn tiền/);
  assert.doesNotMatch(status, /reconcile-payment|refresh-payment/);
  assert.match(paymentReceipt({ ...payment, receiptNo: 'QA' }), /Biên nhận ghi lại giao dịch ban đầu/);
  const panel = refundBuyerPanel(payment, { status: 'awaiting_provider', reasonCode: 'other' });
  assert.match(panel, /refund\.status\.awaiting_provider/);
  assert.doesNotMatch(panel, /id="refund-request-form"/);
  assert.doesNotMatch(paymentStatusPanel({ status: 'refund_review' }), /Đã mô phỏng hoàn tiền/);
});
