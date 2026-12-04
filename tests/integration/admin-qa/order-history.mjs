import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { CheckoutService } from '../../../src/modules/checkout/checkout.service.mjs';
import { MySqlCheckoutRepository } from '../../../src/modules/checkout/mysql.repository.mjs';
import { MySqlClient } from '../../../src/infrastructure/mysql/client.mjs';
import { MySqlPaymentRepository } from '../../../src/modules/payments/mysql.repository.mjs';
import { PaymentService } from '../../../src/modules/payments/payment.service.mjs';

const admin = { sub: randomUUID(), role: 'admin' };
const sender = { sub: randomUUID(), role: 'sender' };
const orderId = randomUUID();
const orderUrl = parameters => new URL('http://qa.example.test/admin/orders?' + new URLSearchParams(parameters));

const fixtures = Array.from({ length: 11 }, (_, index) => ({
  id: index ? randomUUID() : orderId, userId: sender.sub, templateId: 'qa-retired-template', templateTitle: 'QA history',
  status: 'demo_paid', paymentProvider: 'local_demo_only', grossAmount: index ? 5000 : 0,
  createdAt: '2026-12-01T23:59:59.999Z', checkoutUrl: 'https://private.example/secret',
}));
const json = new CheckoutService({ repository: { all: () => fixtures } });
await assert.rejects(json.adminOrderHistory(null, orderUrl({})), { status: 401 });
await assert.rejects(json.adminOrderHistory(sender, orderUrl({})), { status: 403 });
await assert.rejects(json.adminOrderHistory(admin, orderUrl({ from: '2026-02-31' })), { status: 400 });
await assert.rejects(json.adminOrderHistory(admin, orderUrl({ from: '2026-12-02', to: '2026-12-01' })), { status: 400 });
const jsonPage = await json.adminOrderHistory(admin, orderUrl({
  page: 2, userId: sender.sub, provider: 'local_demo_only', from: '2026-12-01', to: '2026-12-01',
}));
assert.equal(jsonPage.pagination.totalPages, 2);
assert.equal(jsonPage.items.length, 1);
assert.equal(jsonPage.summary.grossVnd, 50_000);
assert.equal(jsonPage.summary.active, 11);
assert.equal(jsonPage.storage.entitlementBasis, 'legacy_orders');
const jsonZero = await json.adminOrderHistory(admin, orderUrl({ order: orderId }));
assert.equal(jsonZero.items[0].grossVnd, 0);
assert.equal(jsonZero.summary.orders, 1);
assert(!JSON.stringify(jsonZero).includes('https://private.example'));
assert.equal((await json.adminOrderHistory(admin, orderUrl({ to: '2026-11-30' }))).summary.orders, 0);

const noDatabase = new MySqlClient({ env: { MYSQL_PASSWORD: '' },
  createPool: () => assert.fail('Unconfigured review tried connecting to MySQL') });
const payments = new PaymentService({ repository: new MySqlPaymentRepository(noDatabase) });
try {
  await assert.rejects(payments.pendingReview(sender, 10), { status: 403 });
  await assert.rejects(payments.pendingReview(admin, 10), { status: 503, code: 'PAYMENT_REVIEW_STORAGE_UNCONFIGURED' });
  await assert.rejects(payments.reconciliationHistory(admin, orderId, 10), { status: 503, code: 'PAYMENT_REVIEW_STORAGE_UNCONFIGURED' });
} finally { payments.close(); await noDatabase.close(); }
console.log('PASS JSON order history filters, pagination, totals, permission and unconfigured payment review');

if (process.argv.includes('--mysql')) {
  const { MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE } = process.env;
  assert.equal(MYSQL_HOST, '127.0.0.1');
  assert.match(MYSQL_PORT, /^34[0-9]{3}$/);
  assert.match(MYSQL_DATABASE, /^momevia_admin_ops_qa(?:_[a-z0-9_]+)?$/);
  const client = new MySqlClient();
  try {
    const [[identity]] = await client.execute('SELECT DATABASE() AS db');
    assert.equal(identity.db, MYSQL_DATABASE);
    const templateId = 'qa-order-' + randomUUID(), refundId = randomUUID(), refundedOrder = randomUUID(), intentId = randomUUID();
    const providerCode = '31' + randomBytes(7).toString('hex');
    await client.withTransaction(async tx => {
      await tx.execute(`INSERT INTO users(id,provider,provider_id,name,created_at,legacy_payload)
        VALUES (?,'local-admin',?,'QA Buyer',UTC_TIMESTAMP(3),'{}')`, [sender.sub, sender.sub]);
      await tx.execute(`INSERT INTO templates(id,title,style,theme,status,created_at,payload)
        VALUES (?,'QA template','qa','qa','published',UTC_TIMESTAMP(3),'{}')`, [templateId]);
      for (const [id, status, amount] of [[orderId, 'paid', 10_000], [refundedOrder, 'refunded', 15_000]]) {
        await tx.execute(`INSERT INTO orders(id,user_id,template_id,gross_vnd,platform_fee_vnd,creator_amount_vnd,currency,status,
          payment_provider,is_test,created_at,payload) VALUES (?,?,?,?,0,?,'VND',?,'momo',1,'2026-12-02 23:59:59.999',?)`,
        [id, sender.sub, templateId, amount, amount, status, JSON.stringify({ templateTitle: 'QA historic', private: 'must-not-show' })]);
        await tx.execute(`INSERT INTO template_entitlements(id,user_id,template_id,order_id,revoked_at)
          VALUES (?,?,?,?,?)`, [randomUUID(), sender.sub, templateId, id, status === 'refunded' ? '2026-12-03 00:00:00.000' : null]);
      }
      await tx.execute(`INSERT INTO payment_intents(id,order_id,provider,provider_order_code,amount_vnd,status)
        VALUES (?,?,'momo',?,15000,'pending')`, [intentId, refundedOrder, providerCode]);
      await tx.execute(`INSERT INTO refund_review_requests(id,order_id,requester_id,reason_code,reason_detail,status)
        VALUES (?,?,?,'other','must-not-show','in_review')`, [refundId, refundedOrder, sender.sub]);
    });
    const mysql = new CheckoutService({ repository: new MySqlCheckoutRepository(client) });
    const result = await mysql.adminOrderHistory(admin, orderUrl({ userId: sender.sub, from: '2026-12-02', to: '2026-12-02', provider: 'momo' }));
    assert.deepEqual(result.summary, { currency: 'VND', orders: 2, grossVnd: 25_000, active: 1, inactive: 0, revoked: 1 });
    assert.equal(result.storage.refundReviewConfigured, true);
    const byProvider = await mysql.adminOrderHistory(admin, orderUrl({ order: providerCode }));
    assert.equal(byProvider.items[0].orderId, refundedOrder);
    assert.deepEqual(byProvider.items[0].refund, { id: refundId, status: 'in_review' });
    assert(!JSON.stringify(byProvider).includes(providerCode));
    assert(!JSON.stringify(byProvider).includes('must-not-show'));
    const legacyPayments = new PaymentService({ repository: new MySqlPaymentRepository(client), env: { CHECKOUT_STORAGE: 'json' } });
    try { assert.deepEqual(await legacyPayments.reconciliationHistory(admin, refundedOrder, 10), []); }
    finally { legacyPayments.close(); }
    console.log('PASS real MySQL order, provider code, UTC dates, filtered totals, revoked entitlement, safe refund linkage and legacy payment review');
  } finally { await client.close(); }
}
