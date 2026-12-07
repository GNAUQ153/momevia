// Use a fresh, empty loopback QA schema. Provider I/O stays inside this process.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PayOS } from '@payos/node';
import { PaymentService } from '../../src/modules/payments/payment.service.mjs';
import mysql from 'mysql2/promise';
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { CardPlanService, MySqlCardPlanStore, createCardPlanAdmin } from '../../src/modules/card-plans/index.mjs';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';
import { createCardDesign } from '../../web/js/shared/card-studio/index.js';
import { CARD_PLAN_DEFAULTS } from '../../web/js/shared/card-plan.js';
import { parsePayOsInquiry } from '../../src/modules/payments/providers.mjs';

const database = process.env.CARD_PLAN_QA_DATABASE, port = Number(process.env.CARD_PLAN_QA_PORT);
assert.match(database ?? '', /^momevia_cardplan_qa_[0-9a-f]+$/);
assert.ok(port > 1024 && port !== 3306 && port < 65536);
const options = { host: '127.0.0.1', port, user: process.env.CARD_PLAN_QA_USER, password: process.env.CARD_PLAN_QA_PASSWORD, database };
const setup = await mysql.createConnection({ ...options, multipleStatements: true });
const clients = [], services = [];
let browser;
try {
  assert.equal((await setup.query('SHOW TABLES'))[0].length, 0);
  const idColumn = 'CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY';
  await setup.query(`CREATE TABLE users(id ${idColumn},name VARCHAR(80),email VARCHAR(100));
    CREATE TABLE designs(id ${idColumn}); CREATE TABLE schema_migrations(version VARCHAR(100) PRIMARY KEY);
    CREATE TABLE gift_moderation_events(ticket_id CHAR(36));`);
  for (const migration of ['031_card_plans', '033_card_plan_requests', '034_card_plan_operations', '035_gift_edit_settings', '036_card_plan_purchase_pause']) {
    await setup.query(await readFile(new URL('../../database/migrations/' + migration + '.sql', import.meta.url), 'utf8'));
  }
  const owner = { sub: randomUUID(), role: 'sender' }, admin = { sub: randomUUID(), role: 'admin' }, designId = randomUUID();
  await setup.execute('INSERT INTO users(id) VALUES (?),(?)', [owner.sub, admin.sub]);
  await setup.execute('INSERT INTO designs(id) VALUES (?)', [designId]);
  const inProvider = Promise.withResolvers(), releaseProvider = Promise.withResolvers();
  let creates = 0, inquiries = 0, inquiryState = 'pending', gatewayRestored = false;
  const payos = {
    async create({ code }) {
      creates++;
      if (gatewayRestored) return { checkoutUrl: 'https://pay.payos.vn/web/' + code, providerPaymentId: 'restored-link' };
      inProvider.resolve();
      await releaseProvider.promise;
      throw new Error('lost response');
    },
    async queryStatus({ code, amount, providerPaymentId, reviewUncertain }) {
      inquiries++;
      if (inquiryState === 'expired') return parsePayOsInquiry({ orderCode: code, id: providerPaymentId, amount, amountPaid: 0,
        transactions: [], status: 'EXPIRED' }, { code, amount, providerPaymentId, reviewUncertain });
      if (inquiryState === 'offline') throw new Error('provider unavailable');
      if (inquiryState === 'pending') return { state: 'pending' };
      if (inquiryState === 'inconsistent') return parsePayOsInquiry({ orderCode: code, id: providerPaymentId, amount, status: 'PENDING',
        amountPaid: 0, transactions: [{ amount: 3000, reference: 'bank-qa' }] }, { code, amount, providerPaymentId, reviewUncertain });
      return parsePayOsInquiry({ orderCode: code, amount, amountPaid: amount, id: gatewayRestored ? 'restored-link' : 'link', status: 'PAID',
        transactions: inquiryState === 'split' ? [{ amount: 1000 }, { amount: amount - 1000 }] : [{ amount, reference: gatewayRestored ? 'bank-restored' : 'bank-1' }] }, { code, amount });
    },
  };
  const env = { NODE_ENV: 'production', PAYMENT_ENV: 'production', PAYMENT_ENABLED: 'true', PAYMENT_LIVE_ENABLED: 'true',
    PUBLIC_BASE_URL: 'https://fixture.invalid', CHECKOUT_STORAGE: 'mysql', IDENTITY_STORAGE: 'mysql', CATALOG_STORAGE: 'mysql',
    PAYOS_CLIENT_ID: 'fixture-client', PAYOS_API_KEY: 'fixture-api', PAYOS_CHECKSUM_KEY: 'fixture-checksum' };
  for (let i = 0; i < 2; i++) {
    const client = new MySqlClient({ env: { MYSQL_DATABASE: database, MYSQL_USER: options.user, MYSQL_PASSWORD: options.password,
      MYSQL_HOST: options.host, MYSQL_PORT: port } });
    clients.push(client);
    services.push(new CardPlanService({ store: new MySqlCardPlanStore(client), env, providers: { payos },
      designs: { get: async (_user, id) => ({ id, document: { cardStudio: createCardDesign({ mode: 'greeting', copy: key => key }) } }) }, findDesign: async () => ({ ownerId: owner.sub }) }));
  }
  const [first, second] = services;
  await first.saveSettings(admin, { settings: { ...CARD_PLAN_DEFAULTS, enabled: true, basePriceVnd: 17000 }, expectedRevision: 0, reason: 'operational_correction' });
  browser = await chromium.launch({ channel: process.env.CARD_PLAN_QA_BROWSER || undefined });
  const context = await browser.newContext({ timezoneId: 'Asia/Ho_Chi_Minh' });
  await context.route('**/*', route => route.fulfill({ contentType: 'text/html', body: '<main></main>' }));
  const bundle = async path => (await build({ entryPoints: [path], bundle: true, format: 'iife', globalName: 'UI', write: false })).outputFiles[0].text;
  const dialog = await bundle('web/js/features/card-plan/plan-dialog.js');
  for (const version of ['037_payos_merchant_budget', '038_card_plan_unpaid_closure']) {
    const state = await first.planState(owner, designId);
    assert.equal(state.purchasePaused, true);
    assert.equal(state.quote, null);
    assert.equal((await first.publicConfig()).payment, null);
    assert.equal((await first.adminSettings(admin)).storage.migrationRequired, version);
    await assert.rejects(first.createOrder(owner, designId, { blocks: 0, idempotencyKey: randomUUID(), quoteRevision: 1 }), { status: 503 });
    assert.equal(creates, 0);
    const paused = await context.newPage();
    await paused.goto(env.PUBLIC_BASE_URL);
    await paused.addScriptTag({ content: dialog });
    await paused.evaluate(({ state, designId }) => { void globalThis.UI.openCardPlanDialog({ designId, request: async () => state }); }, { state, designId });
    await paused.getByRole('heading', { name: 'Tạm dừng mua Gói thiệp' }).waitFor();
    assert.equal(await paused.locator('dialog [type=submit]').count(), 0);
    await paused.close();
    await setup.query(await readFile(new URL('../../database/migrations/' + version + '.sql', import.meta.url), 'utf8'));
  }
  assert.equal((await first.publicConfig()).purchasePaused, false);
  console.log('PASS missing 037 or 038 hides submit and blocks purchase; migrations restore quote');
  const inputs = [], results = [];
  const tabs = [];
  for (const service of services) {
    const page = await context.newPage();
    page.on('pageerror', error => console.error('Checkout UI:', error.message));
    tabs.push(page);
    await page.exposeFunction('checkoutRequest', async (url, body) => {
      if (url.endsWith('/config')) return service.publicConfig();
      if (url.endsWith('/card-plan')) return service.planState(owner, designId);
      let order;
      try { order = await service.createOrder(owner, designId, body); }
      catch (error) { return { messageKey: error.messageKey, status: error.status }; }
      inputs.push(body);
      results.push(order);
      return { order };
    });
    await page.goto(env.PUBLIC_BASE_URL);
    await page.addScriptTag({ content: dialog });
    await page.evaluate(id => { void globalThis.UI.openCardPlanDialog({ designId: id, request: async (url, body) => {
      const response = await globalThis.checkoutRequest(url, body);
      if (response.messageKey) throw Object.assign(new Error(response.messageKey), response);
      return response;
    } }); }, designId);
  }
  for (const tab of tabs) assert.match(await tab.locator('.card-plan-dialog__total-value').innerText(), /17[.,]000/);
  await second.saveSettings(admin, { settings: { ...CARD_PLAN_DEFAULTS, enabled: true }, expectedRevision: 1, reason: 'operational_correction' });
  for (const tab of tabs) {
    await tab.locator('button[type=submit]').click();
    await tab.getByRole('alert').filter({ hasText: /Báo giá đã thay đổi/ }).waitFor();
    assert.match(await tab.locator('.card-plan-dialog__total-value').innerText(), /19[.,]000/);
  }
  assert.equal(creates, 0);
  assert.equal((await setup.query('SELECT COUNT(*) AS n FROM card_plan_orders'))[0][0].n, 0);
  console.log('PASS revised quote requires a second confirmation in both tabs before order creation');
  await tabs[0].locator('button[type=submit]').click();
  await Promise.race([inProvider.promise, new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error('Provider did not receive the checkout')), 10000);
    timer.unref();
  })]);
  await tabs[1].locator('button[type=submit]').click();
  await tabs[1].waitForURL('**/studio/card-plan/*');
  releaseProvider.resolve();
  await tabs[0].waitForURL('**/studio/card-plan/*');
  assert.equal(creates, 1);
  assert.notEqual(inputs[0].idempotencyKey, inputs[1].idempotencyKey);
  assert.equal(tabs[0].url(), tabs[1].url());
  assert.equal(results[0].id, results[1].id);
  const order = results.find(item => item.status === 'review');
  assert.ok(order);
  const otherDesign = randomUUID();
  await setup.execute('INSERT INTO designs(id) VALUES (?)', [otherDesign]);
  const newPurchase = { blocks: 0, expectedCapacity: 0, quoteRevision: 2, idempotencyKey: randomUUID() };
  assert.ok((await second.adminSettings(admin)).pauseId);
  assert.equal((await second.planState(owner, otherDesign)).purchasePaused, true);
  await assert.rejects(second.createOrder(owner, otherDesign, newPurchase), { status: 503 });
  assert.equal((await second.createOrder(owner, designId, inputs[0])).code, order.code);
  assert.equal(creates, 1);
  await assert.rejects(first.grant(admin, { idempotencyKey: randomUUID(), designId, recipients: 990, reason: 'operational_correction' }), { status: 409 });
  await setup.execute("UPDATE card_plan_orders SET status='pending' WHERE id=?", [order.id]);
  inquiryState = 'offline';
  const attempts = await Promise.all(services.map(service => service.orderStatus(owner, order.id)));
  assert.equal(inquiries, 1);
  assert.ok(attempts.some(attempt => attempt.inquiryUnavailable));
  assert.equal((await first.orderStatus(owner, order.id)).inquiryUnavailable, true);
  await assert.rejects(second.adminReconcile(admin, order.id), error => error.status === 429 &&
    error.messageKey === 'cardPlan.error.reviewCooldown' && error.messageParams.seconds > 0 && error.messageParams.seconds <= 8);
  await setup.execute(`UPDATE card_plan_inquiries SET started_at=TIMESTAMPADD(SECOND,-10,started_at),
    finished_at=TIMESTAMPADD(SECOND,-10,finished_at) WHERE order_id=?`, [order.id]);
  inquiryState = 'split';
  assert.equal((await second.adminReconcile(admin, order.id)).order.status, 'review');

  const page = tabs[0];
  await page.addScriptTag({ content: await bundle('web/js/features/card-plan/plan-result.js') });
  await page.exposeFunction('statusRequest', () => first.orderStatus(owner, order.id));
  await page.evaluate(id => globalThis.UI.mountCardPlanResult(globalThis.document.querySelector('main'), { api: { get: globalThis.statusRequest }, orderId: id }).ready, order.id);
  assert.match(await page.locator('h1').innerText(), /đối soát/i);
  assert.equal(await page.locator('a[href*="pay.payos"]').count(), 0);
  inquiryState = 'paid';
  const event = { provider: 'payos', code: order.code, amount: 19000, reference: 'bank-1', providerPaymentId: 'link', currency: 'VND', success: true };
  const storedOrder = await second.store.order(order.id);
  const sdk = new PayOS({ clientId: env.PAYOS_CLIENT_ID, apiKey: env.PAYOS_API_KEY, checksumKey: env.PAYOS_CHECKSUM_KEY });
  const data = { orderCode: Number(order.code), amount: 19000, reference: 'bank-1', paymentLinkId: 'link',
    currency: 'VND', description: 'QA', accountNumber: '000', transactionDateTime: '2026-12-06 10:00:00', code: '00', desc: 'OK' };
  const body = { success: true, code: '00', data, signature: await sdk.crypto.createSignatureFromObj(data, env.PAYOS_CHECKSUM_KEY) };
  const receivers = services.map(cardPlans => {
    const service = new PaymentService({ repository: {}, env });
    service.cardPlans = cardPlans;
    return service;
  });
  let responses;
  try {
    responses = await Promise.all([...receivers.map(receiver => receiver.webhook('payos', body)), second.reconcile(storedOrder)]);
  } finally { receivers.forEach(receiver => receiver.close()); }
  assert.equal(responses[2].status, 'paid');
  assert.equal((await first.planFor(designId)).capacity, 20);
  assert.equal((await first.planFor(designId)).paidVnd, 19000);
  for (const input of inputs) assert.equal((await first.createOrder(owner, designId, input)).id, order.id);
  assert.equal(creates, 1);
  const [[counts]] = await setup.query('SELECT COUNT(*) AS n FROM card_plan_orders');
  assert.equal(counts.n, 1);
  await page.locator('[data-plan-refresh]').click();
  await page.getByRole('heading', { name: 'Đã mở khóa Gói thiệp' }).waitFor();
  console.log('PASS two browser tabs, independent SQL pools, one provider call and one order; late webhook + inquiry credited 20 seats once');

  const recovery = await context.newPage();
  await recovery.goto(env.PUBLIC_BASE_URL);
  await recovery.addScriptTag({ content: await bundle('web/js/features/card-plan/plan-result.js') });
  let network = 'offline', reads = 0;
  const historyQuery = { page: 1, terms: [order.code] };
  assert.deepEqual((await first.ownerHistory(owner, historyQuery)).items.map(item => item.id), [order.id]);
  assert.equal((await second.ownerHistory(admin, historyQuery)).items.length, 0);
  assert.equal((await first.inquiryHistory(admin, order.id)).items.length, 2);
  await assert.rejects(second.inquiryHistory(owner, order.id), { status: 403 });
  const observer = await context.newPage();
  await observer.goto(env.PUBLIC_BASE_URL);
  await observer.addScriptTag({ content: await bundle('web/js/features/studio/studio-views.js') });
  await observer.evaluate(payload => {
    const studio = globalThis.UI.createStudioViews({ state: { user: {} } });
    globalThis.document.querySelector('main').innerHTML = studio.studioPlans(payload);
  }, await first.ownerHistory(owner, historyQuery));
  assert.equal(await observer.locator('a').getAttribute('href'), '/studio/card-plan/' + order.id);
  await observer.addScriptTag({ content: await bundle('web/js/pages/admin-plan-orders.js') });
  // Use an instant that crosses midnight in Vietnam.
  await setup.execute(`UPDATE card_plan_inquiries SET started_at='2026-01-01 18:30:00',finished_at='2026-01-01 18:30:01'
    WHERE order_id=? AND source='buyer' AND outcome='error'`, [order.id]);
  const failedInquiry = (await first.inquiryHistory(admin, order.id)).items.find(item => item.outcome === 'error');
  assert.equal(failedInquiry.started_at, '2026-01-01T18:30:00.000Z');
  assert.equal(failedInquiry.finished_at, '2026-01-01T18:30:01.000Z');
  await observer.exposeFunction('readAdminOrders', url => url.endsWith('/inquiries') ? first.inquiryHistory(admin, order.id)
    : first.adminOrders(admin, new URL(url, env.PUBLIC_BASE_URL).searchParams));
  await observer.evaluate(() => globalThis.UI.mountAdminPlanOrders(globalThis.document.querySelector('main'), {
    api: { get: globalThis.readAdminOrders },
  }).ready);
  await observer.locator('[data-inquiry-history] summary').click();
  await observer.getByText(/Người gửi · Chưa lấy được kết quả/).waitFor();
  assert.match(await observer.locator('[data-inquiry-history] li').filter({ hasText: 'Người gửi' }).innerText(), /01:30/);
  const downloading = observer.waitForEvent('download');
  await observer.locator('[data-orders-export]').click();
  const download = await downloading;
  const csv = await readFile(await download.path(), 'utf8');
  assert.ok(csv.includes('owner_id') && csv.includes(order.code));
  assert.ok(!csv.includes('owner_email') && !csv.includes('checkout_url'));
  await observer.close();
  console.log('PASS sender history, scoped lookup, admin inquiry timeline and CSV columns');
  const statusPayload = await first.orderStatus(owner, order.id);
  await recovery.route('**/api/designs/card-plan/orders/*', route => {
    reads++;
    if (network === 'offline') return route.abort('internetdisconnected');
    if (network === 'stalled') return;
    return route.fulfill({ json: { ...statusPayload, inquiryUnavailable: network === 'unavailable',
      order: { ...statusPayload.order, status: network === 'paid' ? 'paid' : 'pending' } } });
  });
  await recovery.evaluate(id => {
    globalThis.paymentView = globalThis.UI.mountCardPlanResult(globalThis.document.querySelector('main'), {
      orderId: id, api: { get: async (path, options) => (await fetch('/api' + path, options)).json() },
    });
    return globalThis.paymentView.ready;
  }, order.id);
  const index = await readFile(new URL('../../web/index.html', import.meta.url), 'utf8');
  const styles = [...index.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="\/css\/([\w.-]+\.css)(?:\?[^"]*)?"/g)];
  assert.ok(styles.some(([, name]) => name === 'card-plan.css'));
  const css = await Promise.all(styles.map(([, name]) => readFile(new URL('../../web/css/' + name, import.meta.url), 'utf8')));
  await recovery.addStyleTag({ content: css.join('\n') });
  const retry = recovery.locator('[data-plan-refresh]');
  await retry.waitFor();
  assert.match(await recovery.locator('[role=alert]').innerText(), /đừng thanh toán thêm/);
  assert.equal(await recovery.locator('[data-plan-result] strong').innerText(), order.id);
  for (const width of [375, 1280]) {
    await recovery.setViewportSize({ width, height: 800 });
    assert.ok(await recovery.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
    const tree = await recovery.locator('[data-plan-result]').ariaSnapshot();
    assert.match(tree, /heading "Không tải được đơn"/);
    assert.match(tree, /button "Kiểm tra lại"/);
    assert.match(tree, /button "Liên hệ hỗ trợ"/);
    const bounds = await retry.boundingBox();
    assert.ok(bounds && bounds.width > 0 && bounds.x >= 0 && bounds.x + bounds.width <= width);
  }
  await recovery.setViewportSize({ width: 375, height: 800 });
  await recovery.keyboard.press('Tab');
  assert.equal(await retry.evaluate(el => el === el.ownerDocument.activeElement), true);
  await recovery.keyboard.press('Tab');
  assert.equal(await recovery.locator('[data-action=support]').evaluate(el => el === el.ownerDocument.activeElement), true);
  await recovery.keyboard.press('Shift+Tab');
  const initialReads = reads;
  const failedRequest = recovery.waitForEvent('requestfailed', req => req.url().includes('/api/designs/card-plan/orders/'));
  const priorButton = await retry.elementHandle();
  await recovery.keyboard.press('Enter');
  await failedRequest;
  await priorButton.waitForElementState('hidden');
  await priorButton.dispose();
  await retry.waitFor();
  assert.equal(reads, initialReads + 1);
  console.log('PASS offline recovery layout 375/1280, accessible names, keyboard traversal and retry');
  network = 'unavailable';
  await recovery.evaluate(() => globalThis.dispatchEvent(new Event('online')));
  await recovery.waitForFunction(code => globalThis.document.querySelector('[data-plan-result] strong')?.textContent === code, order.code);
  network = 'stalled';
  await retry.click();
  await recovery.waitForTimeout(12500);
  network = 'pending';
  await recovery.clock.install();
  await retry.click();
  await recovery.locator('[aria-busy=true]').waitFor();
  await recovery.clock.setSystemTime(Date.now() + 190000);
  await recovery.clock.runFor(3100);
  await recovery.locator('[aria-busy=false]').waitFor({ timeout: 15000 });
  const before = reads;
  await recovery.clock.runFor(120000);
  assert.equal(reads, before);
  network = 'paid';
  await retry.click();
  await recovery.getByRole('heading', { name: 'Đã mở khóa Gói thiệp' }).waitFor();
  await recovery.close();
  console.log('PASS disconnected fetch, reconnect, provider unavailable, hung fetch, polling deadline and manual recovery on the same order');

  const listDesign = { id: designId, document: { cardStudio: createCardDesign({ mode: 'greeting', copy: key => key }),
    personalization: { mode: 'list', names: [{ name: 'Lan' }, { name: 'Minh' }] } } };
  await assert.rejects(clients[0].withTransaction(async tx => {
    const terms = await first.publishTerms(listDesign, tx);
    assert.equal(terms.release, null);
    throw new Error('publication failed');
  }), /publication failed/);
  assert.equal((await first.planFor(designId)).used, 0);
  const gift = { cardPlan: { designId }, recipientMode: 'self', recipients: [] };
  await assert.rejects(clients[0].withTransaction(async tx => {
    const seat = await first.seatFor(gift, 'fixture', tx);
    assert.equal(seat.release, null);
    throw new Error('gift write failed');
  }), /gift write failed/);
  assert.equal((await first.planFor(designId)).used, 0);
  await first.store.reserve(designId, 6, first.timestamp());
  await first.refundCase(owner, order.id, { reason: 'Review this payment' });
  const decision = { decision: 'refunded', note: 'Verified merchant refund', reference: 'refund-1', amountVnd: 9000, revokeSeats: 10 };
  await assert.rejects(first.refundCase(owner, order.id, decision, true), { status: 403 });
  await assert.rejects(first.refundCase(admin, order.id, { ...decision, revokeSeats: 15 }, true), { status: 409 });
  await Promise.all(services.map(service => service.refundCase(admin, order.id, decision, true)));
  const plan = await first.planFor(designId);
  assert.deepEqual([plan.capacity, plan.used, plan.paidVnd], [10, 6, 19000]);
  assert.equal((await second.settleWebhook(event)).replay, true);
  assert.equal((await first.orderStatus(owner, order.id)).refundCase.refund_vnd, 9000);
  assert.equal((await first.ownerHistory(owner, historyQuery)).items[0].refundVnd, 9000);
  const grant = { idempotencyKey: randomUUID(), designId, recipients: 4, reason: 'operational_correction' };
  const grants = await Promise.all(services.map(service => service.grant(admin, grant)));
  assert.equal(grants[0].order.id, grants[1].order.id);
  assert.equal((await first.planFor(designId)).capacity, 14);
  await assert.rejects(second.grant(admin, { ...grant, recipients: 3 }), { status: 409 });
  console.log('PASS duplicate manual grant and SQL rollback of seat reservation');

  // Historical orders may already exceed the new reservation rule.
  await setup.execute('UPDATE card_plans SET recipient_capacity=995 WHERE id=?', [plan.id]);
  const historicId = randomUUID(), historicCode = '1000000000';
  await setup.execute(`INSERT INTO card_plan_orders(id,code,plan_id,design_id,owner_id,idempotency_key,
    base_included,addon_blocks,recipients_added,amount_vnd,provider,is_test,status,created_at,updated_at)
    VALUES (?,?,?,?,?,?,0,2,20,18000,'payos',0,'cancelled',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
  [historicId, historicCode, plan.id, designId, owner.sub, randomUUID()]);
  const historicEvent = { ...event, code: historicCode, reference: 'historic-payment', amount: 18000 };
  assert.equal((await first.settleWebhook(historicEvent)).settled, false);
  assert.equal((await second.store.order(historicId)).status, 'review');
  assert.equal((await first.planFor(designId)).capacity, 995);
  assert.equal((await first.settleWebhook(historicEvent)).replay, true);
  console.log('PASS partially used seats, manual partial refund, repeated decision and late payment replay');

  const senderPage = await context.newPage();
  await senderPage.goto(env.PUBLIC_BASE_URL);
  await senderPage.addScriptTag({ content: dialog });
  await senderPage.exposeFunction('readOffer', () => second.planState(owner, otherDesign));
  await senderPage.evaluate(id => { void globalThis.UI.openCardPlanDialog({ designId: id, request: globalThis.readOffer }); }, otherDesign);
  await senderPage.getByRole('heading', { name: 'Tạm dừng mua Gói thiệp' }).waitFor();
  assert.equal(await senderPage.locator('dialog [type=submit]').count(), 0);
  assert.equal(await senderPage.locator('dialog a').getAttribute('href'), '/studio');
  await senderPage.close();

  const adminPage = await context.newPage();
  await adminPage.goto(env.PUBLIC_BASE_URL);
  await adminPage.addScriptTag({ content: await bundle('web/js/pages/admin-card-plan.js') });
  await adminPage.exposeFunction('settingsRead', url => url.includes('studio-catalog') ? { stickers: [] } : first.adminSettings(admin));
  await adminPage.exposeFunction('changePurchases', (url, input) => {
    assert.equal(url, '/designs/admin/card-plan/purchases');
    return first.changePurchases(admin, input);
  });
  const mountAdmin = () => adminPage.evaluate(() => {
    globalThis.adminView?.dispose();
    globalThis.adminView = globalThis.UI.mountAdminCardPlan(globalThis.document.querySelector('main'), {
      api: { get: globalThis.settingsRead, post: globalThis.changePurchases },
    });
    return globalThis.adminView.ready;
  });
  const originalKey = env.PAYOS_API_KEY;
  delete env.PAYOS_API_KEY;
  await mountAdmin();
  await adminPage.getByText('Chưa có cổng thanh toán', { exact: true }).waitFor();
  assert.equal(await adminPage.locator('[data-change-purchases]').count(), 0);
  assert.equal((await second.orderStatus(owner, order.id)).order.code, order.code);
  const incident = (await first.adminSettings(admin)).pauseId;
  await assert.rejects(first.changePurchases(admin, { paused: false, expectedPauseId: incident }), { status: 503 });
  env.PAYOS_API_KEY = originalKey;
  assert.equal((await first.planState(owner, otherDesign)).purchasePaused, true);
  await assert.rejects(second.changePurchases(owner, { paused: false, expectedPauseId: incident }), { status: 403 });
  await assert.rejects(second.changePurchases(admin, { paused: false, expectedPauseId: randomUUID() }), { status: 409 });
  await mountAdmin();
  await adminPage.getByText('Đã tạm dừng mua mới', { exact: true }).waitFor();
  gatewayRestored = true;
  await adminPage.locator('[data-change-purchases]').click();
  await adminPage.getByText('Đang thu phí', { exact: true }).waitFor();
  // Close sales after the application reads a valid quote but before the SQL insert.
  const insert = second.store.insertOrder.bind(second.store);
  second.store.insertOrder = async (...args) => {
    await adminPage.locator('[data-change-purchases]').click();
    await adminPage.getByText('Đã tạm dừng mua mới', { exact: true }).waitFor();
    return insert(...args);
  };
  await assert.rejects(second.createOrder(owner, otherDesign, newPurchase), { status: 503 });
  assert.equal((await setup.execute('SELECT COUNT(*) AS n FROM card_plan_orders WHERE design_id=?', [otherDesign]))[0][0].n, 0);
  second.store.insertOrder = insert;
  await adminPage.locator('[data-change-purchases]').click();
  await adminPage.getByText('Đang thu phí', { exact: true }).waitFor();
  const reopened = await second.createOrder(owner, otherDesign, newPurchase);
  assert.equal(reopened.status, 'pending');
  assert.equal(creates, 2);

  // A configuration loss on an otherwise healthy gateway is also durable.
  delete env.PAYOS_API_KEY;
  const outstanding = await second.orderStatus(owner, reopened.id);
  assert.equal(outstanding.order.code, reopened.code);
  assert.equal(outstanding.order.checkoutUrl, null);
  assert.equal(outstanding.inquiryUnavailable, true);
  assert.equal((await first.createOrder(owner, otherDesign, newPurchase)).id, reopened.id);
  const found = await first.adminOrders(admin, new URLSearchParams({ q: reopened.code }));
  assert.deepEqual(found.items.map(item => item.id), [reopened.id]);
  env.PAYOS_API_KEY = originalKey;
  await assert.rejects(first.createOrder(owner, otherDesign, { ...newPurchase, idempotencyKey: randomUUID() }), { status: 503 });
  assert.equal(creates, 2);
  assert.equal((await second.store.order(reopened.id)).status, 'pending');
  assert.equal((await first.store.order(order.id)).code, order.code);
  await setup.execute(`UPDATE card_plan_inquiries SET started_at=TIMESTAMPADD(SECOND,-10,started_at),
    finished_at=TIMESTAMPADD(SECOND,-10,finished_at) WHERE order_id=?`, [reopened.id]);
  const settled = await first.adminReconcile(admin, reopened.id);
  assert.equal(settled.order.code, reopened.code);
  assert.equal(settled.order.status, 'paid');
  await second.adminReconcile(admin, reopened.id);
  assert.equal((await second.planFor(otherDesign)).capacity, 20);
  assert.equal((await second.adminSettings(admin)).purchasePaused, true);
  const pause = await first.adminSettings(admin);
  await first.changePurchases(admin, { paused: false, expectedPauseId: pause.pauseId });
  const nextDesign = randomUUID();
  await setup.execute('INSERT INTO designs(id) VALUES (?)', [nextDesign]);
  const freshInput = () => ({ ...newPurchase, idempotencyKey: randomUUID() });
  const originalInput = freshInput();
  const expired = await first.createOrder(owner, nextDesign, originalInput);
  inquiryState = 'expired';
  const replacement = await second.createOrder(owner, nextDesign, { ...freshInput(), blocks: 1 });
  assert.notEqual(expired.id, replacement.id);
  assert.equal(replacement.amountVnd, 28000);
  assert.equal((await first.createOrder(owner, nextDesign, originalInput)).status, 'closed_unpaid');
  assert.equal((await first.orderStatus(owner, expired.id)).order.checkoutUrl, null);
  const late = { ...event, code: expired.code, reference: 'late-expired', providerPaymentId: 'restored-link' };
  await Promise.all([first.settleWebhook(late), second.settleWebhook(late)]);
  assert.equal((await first.store.order(expired.id)).status, 'review');
  assert.equal((await first.planFor(nextDesign)).capacity, 0);
  await first.settleWebhook({ ...late, code: replacement.code, amount: 28000, reference: 'replacement-paid' });
  assert.equal((await second.planFor(nextDesign)).capacity, 30);
  const reporting = createCardPlanAdmin({ service: first, store: first.store, mysqlClient: clients[0], env: {}, users: { all: async () => [] } });
  const balance = async () => (await reporting.dashboard(admin, new URLSearchParams())).totals.pendingReviewVnd;
  assert.equal(await balance(), 37000); // 18,000 capacity exception and 19,000 late transfer.
  const reviewQueue = () => first.adminOrders(admin, new URLSearchParams({ status: 'review' }));
  const reviewsBefore = (await reporting.dashboard(admin, new URLSearchParams())).totals.reviewOrders;
  assert.ok((await reviewQueue()).items.some(item => item.id === expired.id));
  await second.refundCase(owner, expired.id, { reason: 'Late transfer refund' });
  await first.refundCase(admin, expired.id, { decision: 'refunded', note: 'Verified return', reference: 'returned-late', amountVnd: 19000, revokeSeats: 0 }, true);
  assert.equal(await balance(), 18000);
  const reviewsAfter = (await reporting.dashboard(admin, new URLSearchParams())).totals.reviewOrders;
  assert.equal(reviewsAfter, reviewsBefore - 1);
  const queue = await reviewQueue();
  assert.equal(queue.pagination.total, reviewsAfter);
  assert.ok(queue.items.some(item => item.id === historicId));
  assert.ok(!queue.items.some(item => item.id === expired.id));
  assert.equal((await second.ownerHistory(owner, { page: 1, terms: [expired.code] })).items[0].refundVnd, 19000);
  assert.equal((await first.planFor(nextDesign)).capacity, 30);
  console.log('PASS expired repurchase, original-key replay, duplicate late transfer, held balance and refund history');
  const checkPage = await context.newPage();
  await checkPage.goto(env.PUBLIC_BASE_URL);
  await checkPage.addScriptTag({ content: await bundle('web/js/features/card-plan/plan-result.js') });
  for (const status of [401, 404]) {
    await checkPage.evaluate(async ({ id, status }) => {
      globalThis.currentResult?.dispose();
      globalThis.currentResult = globalThis.UI.mountCardPlanResult(globalThis.document.querySelector('main'), {
        orderId: id, api: { get: async () => { throw Object.assign(new Error(), { status }); } },
        signIn: () => { globalThis.loginRequested = true; }
      });
      await globalThis.currentResult.ready;
    }, { id: expired.id, status });
    assert.equal(await checkPage.locator('[data-plan-refresh]').count(), 0);
    if (status === 401) {
      await checkPage.getByRole('button', { name: 'Đăng nhập' }).click();
      assert.equal(await checkPage.evaluate(() => globalThis.loginRequested), true);
    } else assert.equal(await checkPage.locator('[data-plan-login]').count(), 0);
  }
  await checkPage.addScriptTag({ content: await bundle('web/js/core/auth-return.js') });
  assert.equal(await checkPage.evaluate(id => {
    globalThis.UI.rememberAuthReturn('/studio/card-plan/' + id);
    return globalThis.UI.takeAuthReturn().path;
  }, expired.id), '/studio/card-plan/' + expired.id);
  await checkPage.addScriptTag({ content: await bundle('web/js/features/studio/studio-views.js') });
  for (const [code, label] of [[order.code, /Đã hoàn một phần/], [expired.code, /Đã hoàn toàn bộ/]]) {
    const history = await second.ownerHistory(owner, { page: 1, terms: [code] });
    await checkPage.evaluate(payload => {
      globalThis.document.querySelector('main').innerHTML = globalThis.UI.createStudioViews({ state: { user: {} } }).studioPlans(payload);
    }, history);
    await checkPage.getByText(label).waitFor();
    if (code === expired.code) assert.doesNotMatch(await checkPage.locator('article').innerText(), /Cần xem lại/);
    else assert.match(await checkPage.locator('article').innerText(), /Đã thanh toán|Đã trả/);
  }
  await checkPage.close();
  console.log('PASS Edge access errors, sign-in return, partial and full refund labels');
  await checkAddonReturn(context, bundle, env.PUBLIC_BASE_URL, first, owner, nextDesign, replacement, event);
  await verifyRefundReference(first, owner, admin, replacement, nextDesign);
  const callsBefore = inquiries;
  await first.adminReconcile(admin, expired.id);
  assert.equal(inquiries, callsBefore);
  const fullyReturned = await context.newPage();
  await fullyReturned.goto(env.PUBLIC_BASE_URL + '/admin/plan-orders?q=' + expired.code);
  await fullyReturned.exposeFunction('adminQuery', url => first.adminOrders(admin, new URL(url, env.PUBLIC_BASE_URL).searchParams));
  await fullyReturned.addScriptTag({ content: await bundle('web/js/pages/admin-plan-orders.js') });
  await fullyReturned.evaluate(() => globalThis.UI.mountAdminPlanOrders(globalThis.document.querySelector('main'), { api: { get: globalThis.adminQuery } }).ready);
  assert.equal(await fullyReturned.locator('[data-order]').count(), 1);
  assert.match(await fullyReturned.locator('.admin-status').innerText(), /Đã hoàn toàn bộ/);
  assert.equal(await fullyReturned.locator('[data-reconcile]').count(), 0);
  assert.equal(await fullyReturned.locator('[data-inquiry-history]').count(), 1);
  await fullyReturned.close();
  console.log('PASS fully refunded late transfer keeps history and makes zero new provider inquiries; 18:30 UTC appears as 01:30 in Vietnam');
  await checkLargeOrderExport(context, bundle, env.PUBLIC_BASE_URL, first, setup, owner, admin, plan);
  inquiryState = 'inconsistent';
  await checkStudioOpeningPrice(context, bundle, env.PUBLIC_BASE_URL, first, setup, owner, event);
  await checkRefundDayBoundary(first, clients[0], setup, admin, replacement);
  inquiryState = 'pending';
  await checkFeeSwitchDuringCheckout(context, bundle, env.PUBLIC_BASE_URL, first, second, payos, setup, admin, owner, event);
  await adminPage.close();
  console.log('PASS sender and admin browser views, shared pause, preserved order codes, missing configuration and explicit reopening');
} finally {
  await browser?.close();
  for (const service of services) service.close();
  for (const client of clients) await client.close();
  await setup.end();
}

async function checkStudioOpeningPrice(context, bundle, origin, service, db, owner, event) {
  const designId = randomUUID();
  await db.execute('INSERT INTO designs(id) VALUES (?)', [designId]);
  const offer = await service.planState(owner, designId);
  const script = await bundle('web/js/features/card-plan/plan-dialog.js');
  const page = await context.newPage();
  await page.goto(origin + '/studio');
  await page.addScriptTag({ content: script });
  await page.evaluate(({ offer, designId }) => {
    void globalThis.UI.openCardPlanDialog({ designId, request: async () => ({ ...offer, quote: null }) });
  }, { offer, designId });
  await page.getByRole('heading', { name: 'Số lượt vượt giới hạn mua' }).waitFor();
  assert.equal(await page.locator('dialog [type=submit]').count(), 0);
  await page.getByRole('button', { name: 'Để sau' }).click();
  let order;
  await page.exposeFunction('buy', async (_path, input) => {
    if (!input) return offer;
    order = await service.createOrder(owner, designId, input);
    return { order };
  });
  await page.evaluate(id => { void globalThis.UI.openCardPlanDialog({ designId: id, mode: 'addon', request: globalThis.buy }); }, designId);
  assert.match(await page.locator('.card-plan-dialog__total-value').innerText(), /19[.,]000/);
  await page.locator('.card-plan-dialog__step').last().click();
  assert.match(await page.locator('.card-plan-dialog__total-value').innerText(), /28[.,]000/);
  await page.locator('.card-plan-dialog__step').first().click();
  await page.locator('button[type=submit]').click();
  await page.waitForURL('https://pay.payos.vn/**');
  assert.deepEqual([order.amountVnd, order.blocks, order.recipients], [19000, 0, 20]);
  const review = await service.orderStatus(owner, order.id);
  assert.deepEqual([review.order.status, review.order.checkoutUrl, review.plan.capacity], ['review', null, 0]);
  const retry = await service.createOrder(owner, designId, { blocks: 0, expectedCapacity: 0, quoteRevision: offer.revision, idempotencyKey: randomUUID() });
  assert.deepEqual([retry.id, retry.checkoutUrl], [order.id, null]);
  await page.goto(origin + '/studio/card-plan/' + order.id);
  await page.addScriptTag({ content: await bundle('web/js/features/card-plan/plan-result.js') });
  await page.evaluate(payload => globalThis.UI.mountCardPlanResult(globalThis.document.querySelector('main'), {
    orderId: payload.order.id, api: { get: async () => payload },
  }).ready, review);
  assert.match(await page.locator('h1').innerText(), /đối soát/i);
  assert.equal(await page.locator('a[href*="pay.payos.vn"]').count(), 0);
  await service.settleWebhook({ ...event, code: order.code, providerPaymentId: 'restored-link', reference: 'studio-first-purchase' });
  assert.equal((await service.planFor(designId)).capacity, 20);
  console.log('PASS inconsistent pending inquiry: review, no reusable payment link, 0 seats; later verified payment grants 20');
  await page.close();
  console.log('PASS Studio first purchase 19000/20, optional 28000/30; unquotable publish shows a reason and no submit');
}

async function checkRefundDayBoundary(service, mysqlClient, db, admin, order) {
  await db.execute("UPDATE card_plan_orders SET paid_at='2025-04-03 16:59:59' WHERE id=?", [order.id]);
  await db.execute("UPDATE card_plan_refund_cases SET decided_at='2025-04-03 17:00:00' WHERE order_id=?", [order.id]);
  const reports = createCardPlanAdmin({ service, store: service.store, mysqlClient, env: {}, users: { all: async () => [] },
    now: () => Date.parse('2025-04-10T04:00:00Z') });
  const week = await reports.dashboard(admin, new URLSearchParams('days=7'));
  const month = await reports.dashboard(admin, new URLSearchParams('days=30'));
  assert.deepEqual([week.totals.revenueVnd, week.totals.refundedVnd], [0, 9000]);
  assert.deepEqual([month.totals.revenueVnd, month.totals.refundedVnd], [28000, 9000]);
  assert.equal(month.series.find(row => row.date === '2025-04-03').revenueVnd, 28000);
  assert.equal(week.series.find(row => row.date === '2025-04-04').refundedVnd, 9000);
  console.log('PASS Vietnam period boundary at midnight: 7 days 0/9000 VND, 30 days 28000/9000 VND in revenue/refunds');
}

async function checkFeeSwitchDuringCheckout(context, bundle, origin, buyerService, adminService, provider, db, admin, owner, event) {
  const designId = randomUUID();
  await db.execute('INSERT INTO designs(id) VALUES (?)', [designId]);
  const { settings, revision } = await adminService.adminSettings(admin);
  const purchase = { expectedCapacity: 0, blocks: 0, idempotencyKey: randomUUID(), quoteRevision: revision };
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  const create = provider.create;
  let calls = 0;
  provider.create = async input => {
    calls++;
    entered.resolve();
    await release.promise;
    return create(input);
  };
  const creating = buyerService.createOrder(owner, designId, purchase);
  try {
    await Promise.race([entered.promise, creating.then(() => { throw new Error('Missing provider request'); })]);
    await adminService.saveSettings(admin, { settings: { ...settings, enabled: false }, expectedRevision: revision, reason: 'operational_correction' });
  } finally { release.resolve(); provider.create = create; }
  const order = await creating;
  assert.equal(order.checkoutUrl, null);
  assert.equal((await buyerService.createOrder(owner, designId, purchase)).checkoutUrl, null);
  const pending = await buyerService.orderStatus(owner, order.id);
  assert.equal(pending.order.checkoutUrl, null);
  const page = await context.newPage();
  await page.goto(origin + '/studio/card-plan/' + order.id);
  await page.addScriptTag({ content: await bundle('web/js/features/card-plan/plan-result.js') });
  await page.evaluate(payload => globalThis.UI.mountCardPlanResult(globalThis.document.querySelector('main'), {
    orderId: payload.order.id, api: { get: async () => payload },
  }).ready, pending);
  assert.equal(await page.locator('[data-plan-result] h1').count(), 1);
  assert.equal(await page.locator('a[href*="pay.payos.vn"]').count(), 0);
  await page.close();
  const payment = { ...event, code: order.code, providerPaymentId: 'restored-link', reference: 'before-fees-disabled' };
  assert.equal((await buyerService.settleWebhook(payment)).settled, true);
  assert.equal((await buyerService.settleWebhook(payment)).replay, true);
  assert.equal((await buyerService.planFor(designId)).capacity, 20);
  assert.equal(calls, 1);
  console.log('PASS disabling fees during link creation hides the URL on creation, retry and result; repeated payment notification grants 20 seats once');
}

async function verifyRefundReference(service, owner, admin, order, designId) {
  const decision = { decision: 'refunded', note: 'Verified separate refund', amountVnd: 9000, revokeSeats: 10, reference: 'refund-1' };
  await service.refundCase(owner, order.id, { reason: 'Check duplicate refund reference' });
  await assert.rejects(service.refundCase(admin, order.id, decision, true), { status: 409, messageKey: 'cardPlan.error.refundReferenceUsed' });
  assert.equal((await service.orderStatus(owner, order.id)).refundCase.decision, 'requested');
  assert.equal((await service.planFor(designId)).capacity, 40);
  const corrected = { ...decision, reference: 'refund-corrected' };
  await service.refundCase(admin, order.id, corrected, true);
  await service.refundCase(admin, order.id, corrected, true);
  assert.equal((await service.planFor(designId)).capacity, 30);
  assert.equal((await service.orderStatus(owner, order.id)).refundCase.refund_vnd, 9000);
  console.log('PASS conflicting refund reference returns 409; 40 seats preserved; corrected 9000 VND refund leaves 30 seats once');
}

async function checkAddonReturn(context, bundle, origin, service, owner, designId, baseOrder, event) {
  const page = await context.newPage();
  let addon;
  await page.exposeFunction('purchase', async (_path, body) => {
    if (!body) return service.planState(owner, designId);
    addon = await service.createOrder(owner, designId, body);
    return { order: addon };
  });
  await page.goto(origin + '/studio');
  await page.addScriptTag({ content: await bundle('web/js/features/card-plan/plan-dialog.js') });
  await page.evaluate(designId => {
    void globalThis.UI.openCardPlanDialog({ request: globalThis.purchase, designId, mode: 'addon' });
  }, designId);
  await page.locator('button[type=submit]').click();
  await page.waitForURL('https://pay.payos.vn/**');
  assert.equal(addon.base, false);
  assert.equal(addon.amountVnd, 9000);
  await service.settleWebhook({ ...event, amount: 9000, code: addon.code, providerPaymentId: 'restored-link', reference: 'addon-return' });
  const script = await bundle('web/js/features/card-plan/plan-result.js');
  await page.exposeFunction('readOrder', id => service.orderStatus(owner, id));
  const action = async order => {
    await page.addScriptTag({ content: script });
    await page.evaluate(id => globalThis.UI.mountCardPlanResult(globalThis.document.querySelector('main'), {
      orderId: id, api: { get: () => globalThis.readOrder(id) },
    }).ready, order.id);
    return page.locator('[data-plan-continue]').getAttribute('href');
  };
  await page.goto(origin + '/studio/card-plan/' + addon.id);
  assert.equal(await action(addon), '/studio');
  await page.reload();
  assert.equal(await action(addon), '/studio');
  await page.locator('[data-plan-continue]').click();
  await page.waitForURL(origin + '/studio');
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(origin + '/studio/card-plan/' + addon.id);
  assert.equal(await action(addon), '/studio');
  await page.evaluate(({ designId, orderId }) => {
    sessionStorage.setItem('momevia:card-plan:publish:' + designId, JSON.stringify({ orderId, mode: 'publish' }));
  }, { designId, orderId: addon.id });
  await page.reload();
  assert.equal(await action(addon), '/design/' + designId + '?plan=paid');
  await page.goto(origin + '/studio/card-plan/' + baseOrder.id);
  assert.equal(await action(baseOrder), '/design/' + designId + '?plan=paid');
  assert.equal((await service.planFor(designId)).capacity, 40);
  await page.close();
  console.log('PASS paid addon 9000 VND, 40 seats, Studio on return, reload, click and fresh storage; base purchase continues to designer');
}

async function checkLargeOrderExport(context, bundle, origin, service, setup, owner, admin, plan) {
  const rows = [], expected = new Map();
  for (let index = 0; index < 1010; index++) {
    const code = String(710000000000 + index), status = index < 1007 ? 'paid' : 'cancelled';
    const amount = (1 + index % 5) * 9000;
    rows.push([randomUUID(), code, plan.id, plan.designId, owner.sub, randomUUID(), 0, 1, 10, amount,
      'payos', 1, status, '2026-01-01', '2026-01-01']);
    if (status === 'paid') expected.set(code, amount);
  }
  await setup.query(`INSERT INTO card_plan_orders(id,code,plan_id,design_id,owner_id,idempotency_key,
    base_included,addon_blocks,recipients_added,amount_vnd,provider,is_test,status,created_at,updated_at) VALUES ?`, [rows]);
  const filter = 'status=paid&q=7100000';
  await assert.rejects(service.adminOrders(owner, new URLSearchParams(filter + '&export=csv')), { status: 403 });
  const page = await context.newPage();
  await page.goto(origin + '/admin/plan-orders?' + filter + '&page=99');
  await page.exposeFunction('readOrders', path => service.adminOrders(admin, new URL(path, origin).searchParams));
  await page.addScriptTag({ content: await bundle('web/js/pages/admin-plan-orders.js') });
  await page.evaluate(() => globalThis.UI.mountAdminPlanOrders(globalThis.document.querySelector('main'), { api: { get: globalThis.readOrders } }).ready);
  assert.equal(await page.locator('[data-order]').count(), 7);
  assert.equal(new URL(page.url()).searchParams.get('page'), '51');
  await page.locator('[data-page="50"]').click();
  await page.waitForFunction(() => globalThis.document.querySelectorAll('[data-order]').length === 20);
  assert.equal(new URL(page.url()).searchParams.get('q'), '7100000');
  assert.equal(new URL(page.url()).searchParams.get('status'), 'paid');
  const downloadReady = page.waitForEvent('download');
  await page.locator('[data-orders-export]').click();
  const text = await readFile(await (await downloadReady).path(), 'utf8');
  const [header, ...lines] = text.split('\r\n');
  assert.ok(header.includes('"amount_vnd"') && !header.includes('owner_email') && !header.includes('checkout_url'));
  assert.equal(lines.length, expected.size);
  const exported = new Map(lines.map(line => {
    const columns = line.slice(1, -1).split('","');
    assert.equal(columns[1], 'paid');
    return [columns[0], Number(columns[6])];
  }));
  assert.deepEqual(exported, expected);
  await page.getByText(/Đã xuất 1[., ]?007 đơn/).waitFor();
  const empty = await service.adminOrders(admin, new URLSearchParams('q=no-matching-qa-order&export=csv'));
  assert.equal(empty.count, 0);
  assert.equal(empty.csv, header);
  await page.close();
  console.log('PASS Edge CSV download matched all 1007 distinct order codes and amounts; 3 nonmatching statuses excluded, zero matches header only, sender denied');
}
