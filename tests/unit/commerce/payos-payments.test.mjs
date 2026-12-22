// payOS cho Gói thiệp: cấu hình, bằng chứng thanh toán, giới hạn merchant và webhook đã ký.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { PayOsBudget, payOsRetryDelay } from '../../../src/modules/payments/payos-budget.mjs';
import { createPayOsProvider, parsePayOsInquiry, parsePayOsWebhook } from '../../../src/modules/payments/providers.mjs';
import { paymentReference, providerInteger } from '../../../src/modules/payments/settlement-evidence.mjs';
import { hasPayOsCredentials, payOsCheckoutEnabled, payOsPaymentScope } from '../../../src/modules/payments/payment-scope.mjs';
import { PAYOS_WEBHOOK_PATH, PayOsWebhook, createPayOsWebhookApp } from '../../../src/modules/payments/payos-webhook.mjs';

const keys = { PAYOS_CLIENT_ID: 'qa-client', PAYOS_API_KEY: 'qa-api-key', PAYOS_CHECKSUM_KEY: 'qa-checksum' };
const live = { PAYMENT_ENABLED: 'true', PAYMENT_ENV: 'production', PAYMENT_LIVE_ENABLED: 'true',
  IDENTITY_STORAGE: 'mysql', DESIGNS_STORAGE: 'mysql', NODE_ENV: 'production', ...keys };

// ---- Cấu hình ---------------------------------------------------------------

test('Thanh toán payOS chỉ mở khi bật đủ cờ live, đủ khóa và kho MySQL; NODE_ENV không tự mở', () => {
  assert.equal(payOsCheckoutEnabled(live), true);
  for (const change of [{ PAYMENT_ENABLED: 'false' }, { PAYMENT_ENV: 'sandbox' }, { PAYMENT_LIVE_ENABLED: 'false' },
    { IDENTITY_STORAGE: 'json' }, { DESIGNS_STORAGE: 'json' }, { PAYOS_CHECKSUM_KEY: '' }, { PAYOS_API_KEY: '   short ' }])
    assert.equal(payOsCheckoutEnabled({ ...live, ...change }), false, JSON.stringify(change));
  assert.equal(payOsCheckoutEnabled({ ...live, PAYMENT_ENV: 'development', NODE_ENV: 'development' }), false);
  assert.equal(hasPayOsCredentials(keys), true);
  assert.equal(hasPayOsCredentials({ ...keys, PAYOS_CLIENT_ID: undefined }), false);
});

test('Phạm vi giao dịch do máy chủ quyết định: chỉ production là tiền thật, còn lại không hợp lệ', () => {
  assert.equal(payOsPaymentScope({ PAYMENT_ENV: 'production' }), false);
  for (const env of [{}, { PAYMENT_ENV: 'sandbox' }, { PAYMENT_ENV: 'Production' }]) assert.equal(payOsPaymentScope(env), null);
});

// ---- Bằng chứng thanh toán -----------------------------------------------------

const params = { code: '123', amount: 25000, providerPaymentId: 'link-1' };
const webhookData = { orderCode: 123, amount: 25000, paymentLinkId: 'link-1', reference: 'bank-1', currency: 'VND', code: '00' };
const envelope = { success: true, code: '00' };
const inquiry = { orderCode: 123, id: 'link-1', amount: 25000, amountPaid: 25000, status: 'PAID', transactions: [{ amount: 25000, reference: 'bank-1' }] };

test('payOS inquiry và webhook dùng cùng mã giao dịch, tách ID link', () => {
  const { state, ...result } = parsePayOsInquiry(inquiry, params);
  assert.equal(state, 'paid');
  assert.deepEqual({ ...result, success: true }, parsePayOsWebhook(webhookData, envelope));
});

test('payOS thiếu bằng chứng giao dịch hoặc chuyển nhiều lần phải rà soát', () => {
  for (const transactions of [undefined, [], [{ amount: 25000, reference: '' }], [{ amount: 25000, reference: ' bank ' }],
    [{ amount: 10000, reference: 'a' }, { amount: 15000, reference: 'b' }], [{ amount: 26000, reference: 'a' }]]) {
    assert.deepEqual(parsePayOsInquiry({ ...inquiry, transactions }, params), { state: 'terminal_review' });
  }
  for (const status of ['EXPIRED', 'CANCELLED'])
    assert.deepEqual(parsePayOsInquiry({ ...inquiry, status }, params), { state: 'terminal_review' });
});

test('Gói thiệp giữ các trường hợp trả thiếu, trả dư và trạng thái lạ ở hàng rà soát', () => {
  const strict = { ...params, reviewUncertain: true };
  for (const [status, amountPaid] of [['PAID', 26000], ['PENDING', 10000], ['UNKNOWN', 0]]) {
    assert.equal(parsePayOsInquiry({ ...inquiry, status, amountPaid }, strict).state, 'terminal_review');
  }
  const pending = { ...inquiry, status: 'PENDING', amountPaid: 0 };
  assert.equal(parsePayOsInquiry(pending, strict).state, 'terminal_review');
  assert.equal(parsePayOsInquiry({ ...pending, transactions: [] }, strict).state, 'pending');
});

test('payOS không coi trả thiếu/đã hủy là đã trả và không nhận sai ID link', () => {
  const expected = { code: '1001234567', amount: 25000, providerPaymentId: 'link-123' };
  const base = { id: 'link-123', orderCode: 1001234567, amount: 25000, amountPaid: 25000, status: 'PAID', transactions: [{ amount: 25000, reference: 'bank-ref' }] };
  assert.deepEqual(parsePayOsInquiry(base, expected), {
    state: 'paid', provider: 'payos', code: expected.code, amount: 25000, currency: 'VND', reference: 'bank-ref', providerPaymentId: 'link-123',
  });
  assert.deepEqual(parsePayOsInquiry({ ...base, status: 'CANCELLED' }, expected), { state: 'terminal_review' });
  assert.deepEqual(parsePayOsInquiry({ ...base, status: 'PENDING', amountPaid: 5000 }, expected), { state: 'pending' });
  for (const mutation of [{ amountPaid: 1000 }, { amount: 24000 }, { orderCode: 999 }, { id: 'wrong' }])
    assert.throws(() => parsePayOsInquiry({ ...base, ...mutation }, expected), { status: 502 });
});

test('Chỉ link đã đóng, khớp mã, chưa trả đồng nào và không có giao dịch mới được giải phóng lượt mua', () => {
  const expected = { code: '1001', amount: 19000, providerPaymentId: 'link-a', reviewUncertain: true };
  const pending = { id: 'link-a', orderCode: 1001, amount: 19000, status: 'PENDING', amountPaid: 0 };
  for (const transactions of [undefined, null, [{ amount: 3000, reference: 'bank-qa' }]])
    assert.equal(parsePayOsInquiry({ ...pending, transactions }, expected).state, 'terminal_review');
  assert.equal(parsePayOsInquiry({ ...pending, transactions: [] }, expected).state, 'pending');
  const closed = { ...pending, amountPaid: '0', transactions: [], status: 'EXPIRED' };
  for (const status of ['EXPIRED', 'CANCELLED']) assert.equal(parsePayOsInquiry({ ...closed, status }, expected).state, 'closed_unpaid');
  for (const change of [{ amountPaid: 1000 }, { amountPaid: null }, { transactions: undefined }, { transactions: [{ amount: 1 }] }])
    assert.equal(parsePayOsInquiry({ ...closed, ...change }, expected).state, 'terminal_review');
  assert.throws(() => parsePayOsInquiry({ ...closed, id: 'link-b' }, expected), { status: 502 });
  assert.equal(parsePayOsInquiry(closed, { ...expected, reviewUncertain: false }).state, 'terminal_review');
});

test('Webhook thành công không dùng ID link thay mã giao dịch và không mặc định tiền tệ', () => {
  for (const change of [{ reference: undefined }, { paymentLinkId: '' }, { currency: undefined }, { currency: 'USD' }, { amount: true }])
    assert.throws(() => parsePayOsWebhook({ ...webhookData, ...change }, envelope), { status: 400 });
  assert.equal(parsePayOsWebhook({ ...webhookData, code: '01' }, envelope).success, false);
});

test('Bằng chứng không ép kiểu null, boolean, chuỗi rỗng hoặc số không an toàn', () => {
  for (const invalid of [null, undefined, false, true, '', ' ', [], {}, -1, '1e2', 1.5, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(providerInteger(invalid), null);
  assert.equal(providerInteger('0'), 0);
  assert.equal(providerInteger(25000), 25000);
  for (const invalid of ['', ' ', 'abc\n', '\x00abc', null, {}, 1, 'x'.repeat(192)]) assert.equal(paymentReference(invalid), false);
});

// ---- Giới hạn merchant ------------------------------------------------------------

test('Thiếu kho dùng chung hoặc trần merchant sai thì không gọi payOS', async () => {
  let dispatched = false;
  const send = () => { dispatched = true; };
  await assert.rejects(new PayOsBudget(null, {}).run(send), { messageKey: 'errors.payment.storage' });
  await assert.rejects(new PayOsBudget({}, { PAYOS_MERCHANT_REQUESTS_PER_SECOND: '0' }).run(send), { messageKey: 'errors.payment.payOsConfig' });
  assert.equal(dispatched, false);
});

test('payOS 429 tôn trọng Retry-After (giây và ngày giờ), có mặc định và không tự thử lại trong một lượt', async t => {
  const headers = new Headers({ 'retry-after': '7' });
  assert.equal(payOsRetryDelay({ status: 429, headers }), 7000);
  assert.equal(payOsRetryDelay({ status: 503, headers }), 0);
  assert.equal(payOsRetryDelay({ status: 429 }), 10000);
  headers.set('retry-after', 'invalid');
  assert.equal(payOsRetryDelay({ status: 429, headers }), 10000);
  let now = Date.UTC(2026, 0, 1);
  const clock = t.mock.method(Date, 'now', () => now);
  const deadline = new Date(now + 25000).toUTCString();
  headers.set('retry-after', deadline);
  assert.equal(payOsRetryDelay({ status: 429, headers }), 25000);
  now += 24999;
  assert.equal(payOsRetryDelay({ status: 429, headers }), 1);
  now++;
  assert.equal(payOsRetryDelay({ status: 429, headers }), 10000);
  now++;
  assert.equal(payOsRetryDelay({ status: 429, headers }), 10000);
  clock.mock.restore();
  let calls = 0;
  const provider = createPayOsProvider(keys, {
    fetch: async () => { calls++; return new Response('{}', { status: 429, headers: { 'retry-after': '7' } }); },
  });
  await assert.rejects(provider.queryStatus({ code: '12345' }), { providerUnavailable: true, payOsRetryMs: 7000 });
  await assert.rejects(provider.create({ code: '12345', amount: 19000, description: 'QA',
    returnUrl: 'https://fixture.invalid/return', cancelUrl: 'https://fixture.invalid/cancel' }), { status: 429 });
  assert.equal(calls, 2);
});

// ---- Webhook ---------------------------------------------------------------------

async function signedWebhook(change = {}) {
  const data = { orderCode: 1001234567, amount: 19000, description: 'MOMEVIA 1001234567', accountNumber: '12345678',
    reference: 'FT2612070001', transactionDateTime: '2026-12-07 15:30:00', currency: 'VND', paymentLinkId: 'link-qa-1',
    code: '00', desc: 'success', counterAccountBankId: '', counterAccountBankName: '', counterAccountName: '',
    counterAccountNumber: '', virtualAccountName: '', virtualAccountNumber: '', ...change };
  const { PayOS } = await import('@payos/node');
  const sdk = new PayOS({ clientId: keys.PAYOS_CLIENT_ID, apiKey: keys.PAYOS_API_KEY, checksumKey: keys.PAYOS_CHECKSUM_KEY });
  const signature = await sdk.crypto.createSignatureFromObj(data, keys.PAYOS_CHECKSUM_KEY);
  return { code: '00', desc: 'success', success: true, data, signature };
}
const offline = () => createPayOsProvider(keys, { fetch: async () => { throw new Error('Không được gọi mạng'); } });

test('Webhook sai chữ ký hoặc thiếu dữ liệu trả 400; webhook ký đúng vẫn được xác minh', async () => {
  const provider = offline();
  const body = await signedWebhook();
  const invalid = { status: 400, messageKey: 'errors.payment.payOsWebhookSignature' };
  await assert.rejects(provider.verifyWebhook({ ...body, signature: 'invalid' }), invalid);
  await assert.rejects(provider.verifyWebhook({ ...body, data: { ...body.data, amount: 1 } }), invalid);
  await assert.rejects(provider.verifyWebhook({ ...body, signature: '' }), invalid);
  await assert.rejects(provider.verifyWebhook({ code: '00', success: true, signature: body.signature }), invalid);
  const event = await provider.verifyWebhook(body);
  assert.deepEqual([event.code, event.amount, event.success, event.reference], ['1001234567', 19000, true, 'FT2612070001']);
});

test('Webhook chặn cấu hình không phải production trước khi xác minh hoặc ghi nhận', async () => {
  for (const env of [{}, { PAYMENT_ENV: 'sandbox', NODE_ENV: 'development' }, { PAYMENT_ENV: 'sandbox', NODE_ENV: 'production' }]) {
    const calls = [];
    const webhook = new PayOsWebhook({ env, settle: async () => calls.push('settle'),
      provider: { async verifyWebhook() { calls.push('verify'); } } });
    await assert.rejects(webhook.handle({}), { status: 503, messageKey: 'errors.payment.reviewEnvironment' });
    assert.deepEqual(calls, []);
  }
});

test('Webhook ký đúng được giao cho Gói thiệp kể cả khi đã tắt tạo đơn mới; mã lạ vẫn được xác nhận đã nhận', async () => {
  const settled = [];
  const env = { ...live, PAYMENT_ENABLED: 'false', PAYMENT_LIVE_ENABLED: 'false' };
  const webhook = new PayOsWebhook({ env, provider: offline(),
    settle: async event => { settled.push(event); return event.code === '1001234567' ? { settled: true, orderId: 'order-1' } : null; } });
  assert.deepEqual(await webhook.handle(await signedWebhook()), { settled: true, orderId: 'order-1' });
  assert.equal(settled[0].reference, 'FT2612070001');
  // payOS gửi webhook thử khi lưu URL: mã không thuộc hệ thống vẫn trả về để payOS chấp nhận URL.
  assert.deepEqual(await webhook.handle(await signedWebhook({ orderCode: 123 })), { settled: false, reason: 'unknown-order' });
  await assert.rejects(webhook.handle({ ...(await signedWebhook()), signature: 'forged' }), { status: 400 });
  assert.equal(settled.length, 2);
});

test('Webhook từ chối sự kiện không phải payOS và yêu cầu hàm ghi nhận', async () => {
  const webhook = new PayOsWebhook({ env: live, settle: async () => ({ settled: true }),
    provider: { async verifyWebhook() { return { provider: 'momo', code: '1' }; } } });
  await assert.rejects(webhook.handle({}), { status: 400, messageKey: 'errors.payment.providerMismatch' });
  assert.throws(() => new PayOsWebhook({ env: live }), TypeError);
});

function request(method, body, headers = { 'content-type': 'application/json' }) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method, url: '/', headers });
  return req;
}
function response() {
  const res = { headers: {}, setHeader(name, value) { this.headers[name] = value; },
    writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); }, end(body) { this.body = body; } };
  return res;
}

test('Route webhook giữ nguyên URL đã đăng ký với payOS và chỉ nhận POST JSON', async () => {
  assert.equal(PAYOS_WEBHOOK_PATH, '/api/checkout/payments/webhooks/payos');
  const { router } = createPayOsWebhookApp({ env: live, provider: offline(), settle: async () => ({ settled: true }) });
  const ok = response();
  await router.handle(request('POST', await signedWebhook()), ok, { pathname: '/payments/webhooks/payos' });
  assert.equal(ok.status, 200);
  assert.deepEqual(JSON.parse(ok.body), { received: true, processed: true });
  for (const [method, pathname] of [['GET', '/payments/webhooks/payos'], ['POST', '/payments/webhooks/momo'],
    ['GET', '/payments/orders/x/receipt'], ['GET', '/payments/admin/finance']]) {
    const res = response();
    await router.handle(request(method, method === 'POST' ? {} : undefined), res, { pathname });
    assert.equal(res.status, 404, `${method} ${pathname}`);
  }
  const wrongType = response();
  await router.handle(request('POST', {}, { 'content-type': 'text/plain' }), wrongType, { pathname: '/payments/webhooks/payos' });
  assert.equal(wrongType.status, 415);
});
