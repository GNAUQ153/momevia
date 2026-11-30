import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';
import { CatalogService } from '../../src/modules/catalog/catalog.service.mjs';
import { MySqlTemplatesRepository } from '../../src/modules/catalog/mysql.repositories.mjs';
import { templates } from '../../src/modules/catalog/seed.mjs';
import { MySqlCheckoutRepository } from '../../src/modules/checkout/mysql.repository.mjs';
import { MySqlDesignsRepository } from '../../src/modules/designs/mysql.repository.mjs';
import { MySqlPublicationUnitOfWork } from '../../src/modules/designs/mysql-publication.mjs';
import { DesignsService } from '../../src/modules/designs/designs.service.mjs';
import { MySqlGiftsRepository } from '../../src/modules/gifts/mysql.repositories.mjs';
import { updateRsvp } from '../../src/modules/gifts/rsvp.mjs';
import { PaymentService } from '../../src/modules/payments/payment.service.mjs';
import { MySqlPaymentRepository } from '../../src/modules/payments/mysql.repository.mjs';
import { createMomoProvider } from '../../src/modules/payments/providers.mjs';
import { RefundSettlementQa } from '../../src/modules/payments/refund-settlement-qa.mjs';
import { editInvitation } from '../../web/js/shared/canvas/invitation.js';

const database = process.env.CANVAS_QA_MYSQL_DATABASE;
const port = Number(process.env.CANVAS_QA_MYSQL_PORT);
assert.equal(process.env.CANVAS_QA_MYSQL_ISOLATED, 'true');
assert.match(database || '', /^momevia_canvas_qa_[a-z0-9_]+$/);
assert.ok(port >= 1024 && port <= 65535 && Number.isSafeInteger(port));
assert.ok(process.env.CANVAS_QA_MYSQL_PASSWORD, 'Explicit isolated database credential required');
const options = { host: '127.0.0.1', port, user: process.env.CANVAS_QA_MYSQL_USER || 'root',
  password: process.env.CANVAS_QA_MYSQL_PASSWORD, charset: 'utf8mb4', timezone: 'Z', dateStrings: true };
const env = { MYSQL_HOST: options.host, MYSQL_DATABASE: database, MYSQL_PASSWORD: options.password,
  MYSQL_PORT: String(port), MYSQL_USER: options.user };
const qa = { NODE_ENV: 'test', PAYMENT_ENV: 'sandbox', CANVAS_QA_MYSQL_ISOLATED: 'true', REFUND_SETTLEMENT_QA_ENABLED: 'true',
  CHECKOUT_STORAGE: 'mysql', IDENTITY_STORAGE: 'mysql', CATALOG_STORAGE: 'mysql' };
const admin = await mysql.createConnection({ ...options, multipleStatements: true });
const previousDirectory = process.cwd();
const media = await fs.mkdtemp(path.join(os.tmpdir(), 'momevia-commerce-'));
process.chdir(media); // The application config loader may look for .env in cwd.
const buyer = { sub: randomUUID(), role: 'sender', name: 'QA' }, creator = randomUUID(), operator = randomUUID();
const other = { sub: randomUUID(), role: 'sender', name: 'QA' };
const greeting = 'midnight-bloom', invitation = 'loi-moi-ben-hien', historic = 'qa-legacy';
const config = { quotaEnabled: true, scopedCheckout: true };
const db = new MySqlClient({ env });
const listings = new MySqlTemplatesRepository(db);
const catalog = new CatalogService(listings);
const rights = new MySqlCheckoutRepository(db, config);
const store = new MySqlGiftsRepository(db, config);
const transactions = new MySqlPaymentRepository(db, config);
const payment = new PaymentService({ repository: transactions, env: qa, providers: {} });
const refunds = new RefundSettlementQa(db, qa);
const designs = new DesignsService({ repository: new MySqlDesignsRepository(db),
  publication: new MySqlPublicationUnitOfWork(db, config), checkout: rights, catalog: { getTemplate: id => catalog.publicOne(id) },
  config: { giftTtlDays: 30 }, flags: { edit: true, publish: true },
  profile: { supported: true, mode: 'mysql', checkoutMode: 'mysql' }, mediaRoot: media });
const now = new Date().toISOString();
const clientError = error => error.status >= 400 && error.status < 500;

async function prepareDesign(templateId, number, personalization) {
  const { design } = await designs.create(buyer, { source: { kind: 'template', templateId }, mutationId: randomUUID() });
  const document = structuredClone(design.document);
  for (const binding of Object.values(document.bindings)) binding.value = 'QA ' + number;
  if (personalization) document.personalization = personalization;
  if (templateId === invitation) {
    document.personalization = { version: 1, mode: 'list', names: Array.from({ length: 12 }, (_, n) => ({ row: n + 2, name: 'QA ' + n })) };
    editInvitation(document, 'enabled', true, design.invitationSlotIds);
    editInvitation(document, 'zone', 'UTC');
    editInvitation(document, 'date', new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16));
    editInvitation(document, 'venue', 'QA');
  }
  const saved = await designs.save(buyer, design.id, { expectedRevision: design.revision,
    mutationId: randomUUID(), title: design.title, document });
  return { designId: design.id, expectedRevision: saved.savedRevision,
    expectedDocumentHash: saved.documentHash, idempotencyKey: randomUUID() };
}

function pending(user, templateId, previousOrderId) {
  return transactions.createPending({ userId: user.sub, templateId, amount: 1000, title: 'QA', provider: 'momo', isTest: true, previousOrderId });
}
function event(intent) {
  return { provider: 'momo', code: intent.code, reference: randomUUID(), currency: 'VND', amount: 1000, success: true };
}
async function purchase(templateId, previousOrderId) {
  const [a, b] = await Promise.all([pending(buyer, templateId, previousOrderId), pending(buyer, templateId, previousOrderId)]);
  assert.equal(a.orderId, b.orderId);
  const verified = event(a);
  const attempts = await Promise.all([transactions.settleVerified(verified, true), transactions.settleVerified(verified, true)]);
  assert.equal(attempts.filter(x => x.settled && !x.replay).length, 1);
  assert.equal(attempts.filter(x => x.settled && x.replay).length, 1);
  return { intent: a, verified };
}
async function orderCounts(id) {
  const [[row]] = await db.execute(`SELECT
    (SELECT COUNT(*) FROM payment_receipts WHERE order_id=?) receipts,
    (SELECT COUNT(*) FROM template_entitlements WHERE order_id=?) entitlements,
    (SELECT COUNT(*) FROM payment_transactions WHERE order_id=? AND status='paid') payments,
    (SELECT COUNT(*) FROM payment_transactions WHERE order_id=? AND status='refunded') refunds`, [id, id, id, id]);
  return Object.values(row).map(Number);
}
async function review(orderId) {
  const request = await transactions.refunds.createBuyerRequest({ orderId, requesterId: buyer.sub,
    reasonCode: 'technical_problem', detail: 'Synthetic QA review' });
  for (const [expectedStatus, status] of [['submitted', 'in_review'], ['in_review', 'awaiting_provider']])
    await transactions.refunds.moveAdmin({ requestId: request.id, actorId: operator, expectedStatus, status, note: 'Synthetic QA note' });
  return { requestId: request.id, actorId: operator, simulationId: randomUUID() };
}
async function giftCount(templateId) {
  const [[row]] = await db.execute('SELECT COUNT(*) n FROM gifts WHERE user_id=? AND template_id=?', [buyer.sub, templateId]);
  return Number(row.n);
}

let phase = 'database setup';
try {
  const [[version]] = await admin.query('SELECT VERSION() AS version');
  assert.match(version.version, /^8\.4\./);
  const [[schema]] = await admin.execute('SELECT COUNT(*) n FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME=?', [database]);
  if (!Number(schema.n)) await admin.query('CREATE DATABASE ' + mysql.escapeId(database) + ' CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci');
  await admin.changeUser({ database });
  const [tables] = await admin.query('SHOW TABLES');
  assert.equal(tables.length, 0, 'Fixture requires an empty isolated schema');
  const migrations = new URL('../../database/migrations/', import.meta.url);
  for (const filename of (await fs.readdir(migrations)).filter(name => /^\d+.*\.sql$/.test(name)).sort())
    await admin.query(await fs.readFile(new URL(filename, migrations), 'utf8'));
  for (const [id, role] of [[buyer.sub, 'sender'], [other.sub, 'sender'], [creator, 'creator'], [operator, 'admin']])
    await db.execute("INSERT INTO users(id,provider,provider_id,name,role,created_at,legacy_payload) VALUES (?,'demo',?,'QA',?,UTC_TIMESTAMP(3),'{}')", [id, id, role]);
  for (const id of [greeting, invitation, historic]) {
    const template = templates.find(t => t.id === (id === historic ? greeting : id));
    assert.ok(template);
    await listings.insert({ ...template, id, creatorId: creator, price: id === historic ? 500 : 1000, createdAt: now, status: 'published' });
  }

  phase = 'settlement consistency';
  const corrupt = await pending(other, greeting);
  const notification = event(corrupt);
  await assert.rejects(transactions.settleVerified({ ...notification, amount: 999 }, true), clientError);
  await assert.rejects(transactions.settleVerified({ ...notification, currency: 'USD' }, true), clientError);
  await db.execute('UPDATE orders SET gross_vnd=1100,platform_fee_vnd=300 WHERE id=?', [corrupt.orderId]);
  await assert.rejects(transactions.settleVerified(notification, true), clientError);
  await db.execute("UPDATE orders SET gross_vnd=1000,platform_fee_vnd=200,payment_provider='payos' WHERE id=?", [corrupt.orderId]);
  await assert.rejects(transactions.settleVerified(notification, true), clientError);
  assert.deepEqual(await orderCounts(corrupt.orderId), [0, 0, 0, 0]);
  assert.equal((await payment.status(other, corrupt.orderId)).status, 'pending');
  console.log('PASS settlement rejects mismatched amount, currency and order provider before minting rights');

  phase = 'link acknowledgement';
  const pendingIntent = await pending(other, invitation);
  const fixtureEnv = { ...qa, PUBLIC_BASE_URL: 'https://fixture.invalid', PAYMENT_ENABLED: 'true',
    MOMO_PARTNER_CODE: 'fixture', MOMO_ACCESS_KEY: 'fixture', MOMO_SECRET_KEY: 'fixture' };
  let attempts = 0;
  const adapter = createMomoProvider(fixtureEnv, async (_url, options) => {
    const request = JSON.parse(options.body);
    assert.equal(request.orderId, pendingIntent.code);
    assert.equal(request.requestId, pendingIntent.code);
    assert.equal(request.amount, 1000);
    attempts++;
    if (attempts === 1) throw new TypeError('synthetic lost provider response');
    if (attempts === 2) return { ok: true, json: async () => ({ resultCode: 110, message: 'synthetic denial' }) };
    return { ok: true, json: async () => ({ resultCode: 0, payUrl: 'https://test-payment.momo.vn/fixture', requestId: request.requestId }) };
  });
  const sandbox = new PaymentService({ repository: transactions, checkout: rights, catalog: { getTemplate: id => catalog.publicOne(id) },
    env: fixtureEnv, providers: { momo: adapter } });
  try {
    const resume = () => sandbox.create(other, invitation, 'momo');
    const unknown = await resume();
    assert.equal(unknown.status, 'pending');
    assert.equal(unknown.linkState, 'unconfirmed');
    assert.equal(unknown.checkoutUrl, null);
    assert.equal(unknown.orderId, pendingIntent.orderId);
    await assert.rejects(resume, { status: 502 });
    const [recovered, duplicate] = await Promise.all([resume(), resume()]);
    for (const result of [recovered, duplicate, await resume()]) {
      assert.equal(result.orderId, pendingIntent.orderId);
      assert.equal(result.code, pendingIntent.code);
      assert.ok(result.checkoutUrl === 'https://test-payment.momo.vn/fixture');
      assert.equal(result.linkState, undefined);
    }
    assert.equal(attempts, 3);
    const [[records]] = await db.execute('SELECT COUNT(*) n FROM orders WHERE user_id=? AND template_id=?', [other.sub, invitation]);
    assert.equal(Number(records.n), 1);
    assert.deepEqual(await orderCounts(pendingIntent.orderId), [0, 0, 0, 0]);
    assert.equal(await rights.hasLicense(other.sub, invitation), false);
    console.log('PASS uncertain provider response, definite refusal and successful retry preserve the same pending order with zero rights or receipts');
  } finally { sandbox.close(); }

  phase = 'historic access';
  const oldOrder = randomUUID();
  await db.execute(`INSERT INTO orders(id,user_id,template_id,gross_vnd,platform_fee_vnd,creator_amount_vnd,currency,status,payment_provider,is_test,created_at,payload)
    VALUES (?,?,?,500,100,400,'VND','paid','momo',1,UTC_TIMESTAMP(3),'{}')`, [oldOrder, buyer.sub, historic]);
  await db.execute('INSERT INTO template_entitlements(id,user_id,template_id,order_id,granted_at) VALUES (?,?,?,?,UTC_TIMESTAMP(3))',
    [randomUUID(), buyer.sub, historic, oldOrder]);
  await designs.publish(buyer, await prepareDesign(historic, 1));
  await designs.publish(buyer, await prepareDesign(historic, 2, { version: 1, mode: 'self' }));
  assert.deepEqual(await rights.publicationQuota(buyer.sub, historic), { remaining: 0, consumed: 0, legacyUnlimited: true });
  assert.equal(await rights.hasLicense(other.sub, historic), false);
  assert.equal(await giftCount(historic), 2);
  console.log('PASS old paid right at historical price permits two separate cards and stays with its owner');

  phase = 'personalized greeting';
  const { intent: first } = await purchase(greeting);
  const roster = { version: 1, mode: 'list', names: [{ row: 2, name: 'QA 1' }, { row: 3, name: 'QA 2' }] };
  for (const settings of [{ version: 1, mode: 'self' }, roster]) {
    const attempt = await prepareDesign(greeting, 1, settings);
    const preflight = await designs.preflight(buyer, attempt.designId, { expectedRevision: attempt.expectedRevision });
    assert.equal(preflight.canPublish, false);
    assert.ok(preflight.blockers.some(b => b.code === 'CREDIT_PRIMARY_RECIPIENT'));
    await assert.rejects(designs.publish(buyer, attempt), { status: 422 });
  }
  assert.deepEqual(await rights.publicationQuota(buyer.sub, greeting), { remaining: 1, consumed: 0, legacyUnlimited: false });
  const firstDesign = await prepareDesign(greeting, 1), secondDesign = await prepareDesign(greeting, 2, { ...roster, names: roster.names.slice(0, 1) });
  const ack = await Promise.all([designs.publish(buyer, firstDesign), designs.publish(buyer, firstDesign)]);
  assert.ok(ack[0].gift.id === ack[1].gift.id);
  assert.equal(ack.filter(r => r.replayed).length, 1);
  await assert.rejects(designs.publish(buyer, secondDesign), { status: 402 });
  assert.equal(await giftCount(greeting), 1);
  const { intent: second } = await purchase(greeting, first.orderId);
  assert.notEqual(second.orderId, first.orderId);
  const secondCard = await designs.publish(buyer, secondDesign);
  assert.ok(secondCard.gift.id !== ack[0].gift.id);
  assert.equal(await giftCount(greeting), 2);
  assert.deepEqual(await rights.publicationQuota(buyer.sub, greeting), { remaining: 0, consumed: 2, legacyUnlimited: false });
  assert.deepEqual(await orderCounts(first.orderId), [1, 1, 1, 0]);
  assert.deepEqual(await orderCounts(second.orderId), [1, 1, 1, 0]);
  console.log('PASS two concurrent retries produce one gift and a different personalization requires a second purchase');

  phase = 'event attendance';
  const { intent: eventOrder } = await purchase(invitation);
  const eventRequest = await prepareDesign(invitation, 3);
  const { gift } = await designs.publish(buyer, eventRequest);
  assert.equal(gift.recipients.length, 12);
  await Promise.all(gift.recipients.map(guest => store.mutateGift(gift.id,
    current => updateRsvp(current, null, guest.token, { status: 'attending' }, () => {}))));
  const later = await store.get(gift.id);
  assert.equal(later.recipients.filter(r => r.rsvp?.status === 'attending').length, 12);
  assert.equal(await giftCount(invitation), 1);
  assert.deepEqual(await rights.publicationQuota(buyer.sub, invitation), { remaining: 0, consumed: 1, legacyUnlimited: false });
  assert.deepEqual(await orderCounts(eventOrder.orderId), [1, 1, 1, 0]);
  assert.ok((await designs.publish(buyer, eventRequest)).replayed);
  console.log('PASS twelve independent guests complete one paid event with one consumed right');

  phase = 'refund and receipt';
  const { intent: third, verified } = await purchase(greeting, second.orderId);
  const original = await payment.receipt(buyer, third.orderId);
  const args = await review(third.orderId);
  assert.equal((await payment.status(buyer, third.orderId)).status, 'paid');
  assert.equal(await rights.hasLicense(buyer.sub, greeting), true);
  assert.deepEqual(await orderCounts(third.orderId), [1, 1, 1, 0]);
  const replays = await Promise.all([refunds.simulate(args), refunds.simulate(args)]);
  assert.equal(replays.filter(r => r.replayed).length, 1);
  await assert.rejects(transactions.settleVerified(verified, true), { status: 409 });
  await assert.rejects(payment.receipt(other, third.orderId), { status: 404 });
  const status = await payment.status(buyer, third.orderId), receipt = await payment.receipt(buyer, third.orderId);
  for (const result of [status, receipt]) {
    assert.equal(result.status, 'refunded');
    assert.equal(result.refundSimulated, true);
    assert.equal(result.testPayment, true);
  }
  for (const key of ['orderId', 'receiptNo', 'amountVnd', 'transactionReference', 'paidAt']) assert.ok(receipt[key] === original[key], key);
  assert.deepEqual(await orderCounts(third.orderId), [1, 1, 1, 1]);
  assert.equal(await rights.hasLicense(buyer.sub, greeting), false);
  assert.equal(await giftCount(greeting), 2);
  await assert.rejects(designs.publish(buyer, await prepareDesign(greeting, 4)), { status: 402 });
  console.log('PASS review preserves rights, QA refund revokes once and both buyer status and original receipt reflect the refund');

  if (process.env.COMMERCE_BROWSER_QA === 'true') {
    phase = 'commerce browser';
    const { runCommerceBrowser } = await import('../browser/mvp-commerce.mjs');
    await runCommerceBrowser({ catalog, payment, creator: { sub: creator, role: 'creator', name: 'QA' }, buyer, other,
      oldTemplateId: historic, validTemplateId: greeting, orderId: third.orderId });
    assert.equal(await rights.hasLicense(buyer.sub, historic), true);
    const [[old]] = await db.execute('SELECT gross_vnd FROM orders WHERE id=?', [oldOrder]);
    assert.equal(Number(old.gross_vnd), 500);
  }

  phase = 'refund and publish race';
  const { intent: raceOrder } = await purchase(invitation, eventOrder.orderId);
  const raceReview = await review(raceOrder.orderId);
  const raceDesign = await prepareDesign(invitation, 5);
  const [publication, refund] = await Promise.allSettled([designs.publish(buyer, raceDesign), refunds.simulate(raceReview)]);
  assert.equal([publication, refund].filter(result => result.status === 'fulfilled').length, 1);
  const published = publication.status === 'fulfilled';
  assert.equal(published ? refund.reason.status : publication.reason.status, published ? 409 : 402);
  assert.equal((await payment.status(buyer, raceOrder.orderId)).status, published ? 'paid' : 'refunded');
  assert.equal(await giftCount(invitation), published ? 2 : 1);
  assert.deepEqual(await orderCounts(raceOrder.orderId), [1, 1, 1, published ? 0 : 1]);
  assert.equal(await rights.hasLicense(buyer.sub, invitation), false);
  console.log('PASS concurrent refund and publication commit exactly one outcome for a paid right');
} catch (error) {
  // SQL driver errors can contain full row values. Only emit the check name and source position.
  const frame = String(error.stack).split('\n').find(line => /mvp-commerce(?:-mysql)?\.mjs:\d+/.test(line)) || '';
  console.error('FAIL ' + phase + ' [' + (error.code || error.status || error.name) + '] ' + (frame.match(/mvp-commerce(?:-mysql)?\.mjs:\d+:\d+/)?.[0] || ''));
  process.exitCode = 1;
} finally {
  payment.close();
  await db.close();
  await admin.end();
  process.chdir(previousDirectory);
  await fs.rm(media, { recursive: true, force: true });
}
