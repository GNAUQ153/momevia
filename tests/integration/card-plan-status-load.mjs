// Run with card-plan-commit-recovery.ps1 -StatusLoad against a new empty loopback database.
// Five two-minute cohorts keep the status API busy while preserving a distinct expected ledger per order.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { PayOS } from '@payos/node';
import mysql from 'mysql2/promise';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';
import { CardPlanService, MySqlCardPlanStore, registerCardPlanRoutes } from '../../src/modules/card-plans/index.mjs';
import { PaymentService } from '../../src/modules/payments/payment.service.mjs';
import { createPayOsProvider, parsePayOsInquiry } from '../../src/modules/payments/providers.mjs';
import { Router, localizedError } from '../../src/shared/http.mjs';
import { signSession, sessionToken, verifySession } from '../../src/shared/security.mjs';
import { CARD_PLAN_DEFAULTS } from '../../web/js/shared/card-plan.js';

const quotaProbe = process.argv[2] === 'quota';
const SENDERS = 128, COHORTS = quotaProbe ? 1 : 5, WAVES = 40, INTERVAL = 3000;
const admin = { sub: randomUUID(), role: 'admin' };
let simulateQuota = quotaProbe, quotaErrors = 0;
const rateLimitedAdapter = createPayOsProvider({ PAYOS_CLIENT_ID: 'qa-client', PAYOS_API_KEY: 'qa-api-key', PAYOS_CHECKSUM_KEY: 'qa-checksum' }, {
  fetch: async () => {
    quotaErrors++;
    return new Response(JSON.stringify({ code: '429', desc: 'QA rate limit' }),
      { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '11' } });
  },
});
const database = process.env.CARD_PLAN_QA_DATABASE, port = Number(process.env.CARD_PLAN_QA_PORT);
assert.match(database ?? '', /^momevia_cardplan_qa_[0-9a-f]{32}$/);
assert.ok(port > 1024 && port !== 3306 && port <= 65535);
const options = { host: '127.0.0.1', port, database, user: process.env.CARD_PLAN_QA_USER, password: process.env.CARD_PLAN_QA_PASSWORD };
const env = { NODE_ENV: 'production', PAYMENT_ENABLED: 'true', PAYMENT_ENV: 'production', PAYMENT_LIVE_ENABLED: 'true',
  PAYOS_CLIENT_ID: 'qa-client', PAYOS_API_KEY: 'qa-api-key', PAYOS_CHECKSUM_KEY: 'qa-checksum',
  PUBLIC_BASE_URL: 'https://fixture.invalid', CHECKOUT_STORAGE: 'mysql', IDENTITY_STORAGE: 'mysql', CATALOG_STORAGE: 'mysql' };
const sdk = new PayOS({ clientId: env.PAYOS_CLIENT_ID, apiKey: env.PAYOS_API_KEY, checksumKey: env.PAYOS_CHECKSUM_KEY });
const observer = await mysql.createConnection({ ...options, multipleStatements: true });
const sessionSecret = randomUUID(), orders = [], byCode = new Map(), apps = [], callbackTasks = [];
const durations = [], calls = [], errors = new Map(), byOutcome = new Map(), overlaps = new Set();
const now = () => performance.now();
let creates = 0, requests = 0, success = 0, inFlight = 0, peakReaders = 0, activeQueries = 0, peakQueries = 0;
let minProviderGapMs = Infinity, duplicateCallbacks = 0, maxWaveLag = 0, waveOverruns = 0;
function failure(area, error) {
  const key = area + ': ' + (error.code || error.message);
  errors.set(key, (errors.get(key) || 0) + 1);
}
function callbacks(line) {
  if (line.sent) return;
  line.sent = true;
  callbackTasks.push(Promise.all(apps.map(async app => {
    const receipt = await app.payments.webhook('payos', line.body);
    assert.ok(receipt.settled && receipt.orderId === line.id);
    if (receipt.replay) duplicateCallbacks++;
  })).catch(error => failure('webhook', error)));
}
const payos = {
  async create({ code }) {
    creates++;
    return { checkoutUrl: 'https://pay.payos.vn/web/' + code, providerPaymentId: 'link-' + code };
  },
  async queryStatus({ code, amount, providerPaymentId, reviewUncertain }) {
    const line = byCode.get(code);
    assert.ok(line && amount === line.amount && providerPaymentId === 'link-' + code);
    if (line.querying) overlaps.add(code);
    line.querying = true;
    const called = now();
    if (line.lastQuery) minProviderGapMs = Math.min(minProviderGapMs, called - line.lastQuery);
    line.lastQuery = called;
    calls.push(called);
    line.queryCount++;
    peakQueries = Math.max(peakQueries, ++activeQueries);
    try {
      if (simulateQuota) return await rateLimitedAdapter.queryStatus({ code, amount, providerPaymentId, reviewUncertain });
      await delay(55 + (line.index % 5) * 35);
      const paid = now() >= line.due && line.kind !== 'webhook';
      if (paid && line.kind === 'race') callbacks(line);
      return parsePayOsInquiry({ orderCode: Number(code), id: providerPaymentId, amount, status: paid ? 'PAID' : 'PENDING',
        amountPaid: paid ? amount : 0, transactions: paid ? [{ amount, reference: line.reference }] : [] },
      { code, amount, providerPaymentId, reviewUncertain });
    } finally { line.querying = false; activeQueries--; }
  },
};

function newClient() {
  return new MySqlClient({ env: { MYSQL_HOST: options.host, MYSQL_PORT: port, MYSQL_DATABASE: database,
    MYSQL_USER: options.user, MYSQL_PASSWORD: options.password, MYSQL_CONNECTION_LIMIT: 5 } });
}

async function setup() {
  assert.equal((await observer.query('SHOW TABLES'))[0].length, 0);
  const id = 'CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY';
  await observer.query(`CREATE TABLE users(id ${id}); CREATE TABLE designs(id ${id});
    CREATE TABLE schema_migrations(version VARCHAR(100) PRIMARY KEY); CREATE TABLE gift_moderation_events(ticket_id CHAR(36))`);
  for (const version of ['031_card_plans', '033_card_plan_requests', '034_card_plan_operations', '036_card_plan_purchase_pause', '037_payos_merchant_budget', '038_card_plan_unpaid_closure']) {
    await observer.query(await readFile(new URL('../../database/migrations/' + version + '.sql', import.meta.url), 'utf8'));
  }
  const designs = new Map();
  for (let i = 0; i < 2; i++) {
    const db = newClient();
    const service = new CardPlanService({ store: new MySqlCardPlanStore(db), env, providers: { payos },
      designs: { get: async (user, id) => {
        assert.equal(designs.get(id), user.sub);
        return { id, document: { cardStudio: {} } };
      } } });
    const payments = new PaymentService({ env, repository: {} });
    payments.cardPlans = service;
    const router = new Router();
    registerCardPlanRoutes(router, { service, resolveUser(req) {
      const user = verifySession(sessionToken(req), sessionSecret);
      if (!user) throw localizedError(401, 'errors.unauthorized');
      return user;
    } });
    const server = router.listen(0);
    await once(server, 'listening');
    apps.push({ service, db, payments, server, url: 'http://127.0.0.1:' + server.address().port });
  }
  await observer.execute('INSERT INTO users VALUES (?)', [admin.sub]);
  await apps[0].service.saveSettings(admin, { settings: { ...CARD_PLAN_DEFAULTS, enabled: true }, expectedRevision: 0, reason: 'operational_correction' });
  const kinds = ['pending', 'inquiry', 'webhook', 'race'];
  for (let index = 0; index < SENDERS; index++) {
    const owner = { sub: randomUUID(), role: 'sender' };
    const token = signSession({ id: owner.sub, role: owner.role }, sessionSecret);
    await observer.execute('INSERT INTO users VALUES (?)', [owner.sub]);
    for (let cohort = 0; cohort < COHORTS; cohort++) {
      const designId = randomUUID(), blocks = (Math.floor(index / 4) + cohort) % 3;
      designs.set(designId, owner.sub);
      await observer.execute('INSERT INTO designs VALUES (?)', [designId]);
      const result = await apps[index % 2].service.createOrder(owner, designId,
        { idempotencyKey: randomUUID(), blocks, expectedCapacity: 0, quoteRevision: 1 });
      const line = { id: result.id, code: result.code, owner: owner.sub, token, designId, cohort, index,
        amount: 19000 + blocks * 9000, seats: 20 + blocks * 10, kind: kinds[(index + cohort) % 4],
        reference: randomUUID(), due: Infinity, queryCount: 0 };
      assert.equal(result.amountVnd, line.amount);
      const data = { code: '00', desc: 'OK', orderCode: Number(line.code), amount: line.amount, currency: 'VND',
        reference: line.reference, paymentLinkId: 'link-' + line.code, description: 'QA', accountNumber: '000',
        transactionDateTime: '2026-12-06 10:00:00' };
      line.body = { success: true, code: '00', data, signature: await sdk.crypto.createSignatureFromObj(data, env.PAYOS_CHECKSUM_KEY) };
      byCode.set(line.code, line);
      orders.push(line);
    }
  }
}

async function readStatus(line, app, allowUnavailable = false) {
  requests++;
  const start = now();
  peakReaders = Math.max(peakReaders, ++inFlight);
  try {
    const response = await fetch(app.url + '/card-plan/orders/' + line.id,
      { headers: { authorization: 'Bearer ' + line.token }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const { order, plan, inquiryUnavailable } = await response.json();
    if (inquiryUnavailable && !allowUnavailable) throw new Error('inquiry unavailable');
    if (inquiryUnavailable) assert.equal(order.checkoutUrl, null);
    assert.deepEqual([order.id, order.code, order.amountVnd, order.recipients], [line.id, line.code, line.amount, line.seats]);
    assert.ok(['pending', 'paid'].includes(order.status));
    if (order.status === 'paid') {
      assert.ok(now() >= line.due, 'paid before expected');
      assert.equal(plan.capacity, line.seats);
      line.firstPaid ??= now();
    }
    success++;
    return { status: order.status, code: order.code, unavailable: inquiryUnavailable, capacity: plan.capacity };
  } catch (error) { failure('GET', error); }
  finally { durations.push(now() - start); inFlight--; }
}
function percentile(values, fraction) {
  const sorted = values.toSorted((a, b) => a - b);
  return Math.round(sorted[Math.ceil(sorted.length * fraction) - 1]);
}
async function runCohorts() {
  const start = now();
  for (let cohort = 0; cohort < COHORTS; cohort++) {
    const batch = orders.filter(line => line.cohort === cohort), sampleStart = durations.length;
    const cohortStart = start + cohort * WAVES * INTERVAL;
    for (const line of batch) {
      if (line.kind !== 'pending') line.due = cohortStart + (32 + ((line.index * 17 + cohort) % 59)) * 1000;
    }
    for (let wave = 0; wave < WAVES; wave++) {
      const scheduled = cohortStart + wave * INTERVAL;
      await delay(Math.max(0, scheduled - now()));
      maxWaveLag = Math.max(maxWaveLag, now() - scheduled);
      for (const line of batch) if (line.kind === 'webhook' && now() >= line.due + 2500) callbacks(line);
      const reads = batch.map(line => readStatus(line, apps[(line.index + wave) % 2]));
      for (const line of batch.slice(0, 32)) reads.push(readStatus(line, apps[(line.index + wave + 1) % 2]));
      await Promise.all(reads);
      if (now() - scheduled > INTERVAL) waveOverruns++;
      if (wave === 19 || wave === 39) console.log('elapsed_s', Math.round((now() - start) / 1000), 'GET', requests,
        'provider', calls.length, 'errors', errors.size, 'p95_ms', percentile(durations.slice(sampleStart), 0.95));
    }
  }
  await delay(Math.max(0, start + COHORTS * WAVES * INTERVAL - now()));
  await Promise.all(callbackTasks);
  return (now() - start) / 1000;
}

function peakInOneSecond(timestamps) {
  let peak = 0, left = 0;
  for (let right = 0; right < timestamps.length; right++) {
    while (timestamps[right] - timestamps[left] >= 1000) left++;
    peak = Math.max(peak, right - left + 1);
  }
  return peak;
}

async function audit(seconds) {
  const [rows] = await observer.query(`SELECT o.id, CAST(o.code AS CHAR) code, o.design_id, o.owner_id, o.amount_vnd, o.recipients_added,
    o.status, o.provider_reference, o.paid_at, p.paid_vnd, p.recipient_capacity, p.recipients_used FROM card_plan_orders o JOIN card_plans p ON p.id=o.plan_id`);
  const byId = new Map(rows.map(row => [row.id, row]));
  const stuck = [], mismatches = [], duplicateCredits = [], delays = [], references = new Set();
  for (const line of orders) {
    const row = byId.get(line.id), paid = line.kind !== 'pending';
    const expectedVnd = paid ? line.amount : 0, expectedSeats = paid ? line.seats : 0;
    const expected = [line.code, line.designId, line.owner, line.amount, line.seats, paid ? 'paid' : 'pending',
      paid ? line.reference : null, paid, expectedVnd, expectedSeats, 0];
    const actual = row && [row.code, row.design_id, row.owner_id, row.amount_vnd, row.recipients_added, row.status,
      row.provider_reference, Boolean(row.paid_at), Number(row.paid_vnd), row.recipient_capacity, row.recipients_used];
    if (JSON.stringify(actual) !== JSON.stringify(expected)) mismatches.push(line.code);
    if (paid && (!line.firstPaid || row?.status !== 'paid')) stuck.push(line.code);
    if (Number(row?.paid_vnd) > expectedVnd || row?.recipient_capacity > expectedSeats) duplicateCredits.push(line.code);
    if (row?.provider_reference) references.add(row.provider_reference);
    if (line.firstPaid) delays.push(line.firstPaid - line.due);
    byOutcome.set(line.kind, (byOutcome.get(line.kind) || 0) + 1);
  }
  const [attempts] = await observer.query(`SELECT order_id, outcome, finished_at, TIMESTAMPDIFF(MICROSECOND,
    LAG(started_at) OVER (PARTITION BY order_id ORDER BY id),started_at) gap FROM card_plan_inquiries`);
  const records = attempts.filter(row => row.outcome !== 'deferred');
  const gaps = records.filter(row => row.gap !== null).map(row => Number(row.gap) / 1000);
  const counts = new Map();
  for (const row of records) counts.set(row.order_id, (counts.get(row.order_id) || 0) + 1);
  const peakPerSecond = peakInOneSecond(calls);
  const expectedPaid = orders.filter(line => line.kind !== 'pending');
  const report = { seconds: +seconds.toFixed(1), requests, success, errors: Object.fromEntries(errors),
    avgReadsPerSec: +(requests / seconds).toFixed(2), peakReaders, maxWaveLagMs: Math.round(maxWaveLag), waveOverruns,
    p50Ms: percentile(durations, 0.5), p95Ms: percentile(durations, 0.95), p99Ms: percentile(durations, 0.99), maxMs: Math.round(Math.max(...durations)),
    creates, providerCalls: calls.length, providerAvgPerSec: +(calls.length / seconds).toFixed(2), providerPeakPerSecond: peakPerSecond,
    localDeferrals: attempts.length - records.length, minProviderGapMs: Math.floor(minProviderGapMs), providerPeakInFlight: peakQueries, minGapMs: Math.min(...gaps), maxQueriesPerOrder: Math.max(...counts.values()),
    below8s: gaps.filter(ms => ms < 8000).length, overlapOrders: overlaps.size,
    badInquiryRows: records.filter(row => !row.finished_at || !['pending', 'paid'].includes(row.outcome)).length,
    inquiryCountMismatches: orders.filter(line => (counts.get(line.id) || 0) !== line.queryCount).length,
    orders: rows.length, outcomes: Object.fromEntries(byOutcome), callbacks: callbackTasks.length * 2, duplicateCallbacks,
    stuck: stuck.length, mismatches: mismatches.length, duplicateCredits: duplicateCredits.length, references: references.size,
    amount: expectedPaid.reduce((sum, line) => sum + line.amount, 0), seats: expectedPaid.reduce((sum, line) => sum + line.seats, 0),
    confirmationP95Ms: percentile(delays, 0.95), confirmationMaxMs: Math.round(Math.max(...delays)),
    confirmationsOver15s: delays.filter(ms => ms > 15000).length };
  console.log('RESULT', JSON.stringify(report));
  assert.equal(requests, COHORTS * WAVES * (SENDERS + 32));
  assert.ok(minProviderGapMs >= 8000, 'same order reached the provider twice within eight seconds');
  assert.ok(peakPerSecond <= 32, 'combined outgoing inquiries exceeded the merchant ceiling');
  assert.equal(success, requests);
  assert.equal(errors.size, 0);
  assert.equal(creates, orders.length);
  assert.equal(rows.length, orders.length);
  assert.equal(references.size, expectedPaid.length);
  assert.equal(records.length, calls.length);
  assert.equal(callbackTasks.length, 320);
  assert.ok(duplicateCallbacks >= callbackTasks.length);
  for (const key of ['stuck','mismatches','duplicateCredits','badInquiryRows','inquiryCountMismatches','below8s','overlapOrders','confirmationsOver15s'])
    assert.equal(report[key], 0, key);
}
async function probeLegacyCheckout() {
  const db = newClient();
  const legacy = new PaymentService({ env, providers: { payos }, repository: { client: db } });
  try {
    const oldOrder = { orderId: randomUUID(), provider: 'payos', code: '1000000001', amount: 19000 };
    await assert.rejects(legacy.createLink(oldOrder, new URL(env.PUBLIC_BASE_URL), 'payos'), { merchantBlocked: true });
    assert.equal(creates, 0);
  } finally { legacy.close(); await db.close(); }
}

async function mixedTraffic() {
  const linkTimes = [];
  const legacy = new PaymentService({ env, repository: { client: apps[1].db }, providers: { payos: {
    async create() { linkTimes.push(now()); return { checkoutUrl: 'https://fixture.invalid/link' }; },
  } } });
  const before = calls.length;
  try {
    const reads = orders.slice(0, 32).map(line => readStatus(line, apps[0]));
    const creates = Array.from({ length: 32 }, () => legacy.createLink(
      { orderId: randomUUID(), code: '1000000001', amount: 19000 }, new URL(env.PUBLIC_BASE_URL), 'payos'));
    await Promise.all([...reads, ...creates]);
    const outgoing = [...calls.slice(before), ...linkTimes].sort((a, b) => a - b);
    assert.equal(outgoing.length, 64);
    const peak = peakInOneSecond(outgoing);
    assert.ok(peak <= 32);
    return peak;
  } finally { legacy.close(); }
}

async function localSaturation() {
  const low = { ...env, PAYOS_MERCHANT_REQUESTS_PER_SECOND: '1' };
  const service = new CardPlanService({ env: low, store: apps[0].service.store, designs: apps[0].service.designs, providers: { payos } });
  const entered = Promise.withResolvers(), finish = Promise.withResolvers();
  const legacy = new PaymentService({ env: low, repository: { client: apps[1].db }, providers: { payos: {
    async create() { entered.resolve(); await finish.promise; return { checkoutUrl: 'https://fixture.invalid/link' }; },
  } } });
  const issuing = legacy.createLink({ orderId: randomUUID(), code: '1000000002', amount: 19000 }, new URL(env.PUBLIC_BASE_URL), 'payos');
  try {
    await Promise.race([entered.promise, issuing]);
    const line = orders.at(-1), owner = { sub: line.owner, role: 'sender' }, before = calls.length;
    const pending = service.orderStatus(owner, line.id);
    const retryKey = randomUUID();
    const newPurchase = service.createOrder(owner, line.designId, { idempotencyKey: retryKey, blocks: 0, expectedCapacity: 0, quoteRevision: 1 });
    const [reply] = await Promise.all([pending, assert.rejects(newPurchase, { merchantDeferred: true, merchantBlocked: false })]);
    assert.equal(calls.length, before);
    assert.equal(reply.order.status, 'pending');
    assert.equal(reply.inquiryUnavailable, false);
    assert.ok(reply.order.checkoutUrl);
    assert.ok(!(await service.store.findOrderRequest(owner.sub, retryKey)));
    assert.equal((await service.adminSettings(admin)).purchasePaused, false);
    assert.equal((await service.inquiryHistory(admin, line.id)).items[0].outcome, 'deferred');
  } finally { finish.resolve(); await issuing; service.close(); legacy.close(); }
}

async function runQuotaProbe() {
  const readAll = allowUnavailable => Promise.all(orders.map(line => readStatus(line, apps[line.index % 2], allowUnavailable)));
  simulateQuota = false;
  const mixedPeak = await mixedTraffic();
  await localSaturation();
  await delay(8250);
  simulateQuota = true;
  const first = await readStatus(orders[0], apps[0], true);
  assert.equal(first.unavailable, true);
  assert.equal(quotaErrors, 1);
  const start = calls.length;
  const responses = await readAll(true);
  assert.equal(errors.size, 0);
  for (const response of responses) {
    assert.equal(response.status, 'pending');
    assert.equal(response.capacity, 0);
    assert.equal(response.unavailable, true);
  }
  assert.equal(calls.length, start, 'peer must honor Retry-After before dispatch');
  const paused = await apps[1].service.adminSettings(admin);
  assert.equal(paused.purchasePaused, true);
  await assert.rejects(apps[1].service.changePurchases(admin, { paused: false, expectedPauseId: paused.pauseId }), { merchantBlocked: true });
  await promisify(execFile)(process.execPath, [fileURLToPath(import.meta.url), 'quota-peer'], { timeout: 5000, windowsHide: true });
  // Per-order cooldown is eight seconds. Check a different service after it expires,
  // while the upstream's eleven-second Retry-After still applies.
  await delay(8250);
  assert.equal((await readStatus(orders[1], apps[1], true)).unavailable, true);
  assert.equal(calls.length, start);
  const buyer = orders[0];
  await assert.rejects(apps[0].service.createOrder({ sub: buyer.owner, role: 'sender' }, buyer.designId,
    { idempotencyKey: randomUUID(), blocks: 0, expectedCapacity: 0, quoteRevision: 1 }),
  { messageKey: 'cardPlan.error.paymentUnavailable' });
  simulateQuota = false;
  for (const line of orders) {
    line.due = now();
    line.kind = 'inquiry';
  }
  for (const line of orders.slice(0, 16)) callbacks(line);
  await Promise.all(callbackTasks);
  const viaWebhook = await Promise.all(orders.slice(0, 16).map(line => readStatus(line, apps[1], false)));
  assert.ok(viaWebhook.every(response => response.status === 'paid'));
  // Also clear the per-order cooldown of the late reader.
  await delay(8250);
  const recovered = await readAll(false);
  assert.equal(errors.size, 0);
  assert.ok(recovered.every(response => response.status === 'paid'));
  const beforeRepeat = calls.length;
  await readAll(false);
  assert.equal(calls.length, beforeRepeat);
  const [ledger] = await observer.query(`SELECT o.id, CAST(o.code AS CHAR) code, o.provider_reference,
    o.amount_vnd, p.paid_vnd, p.recipient_capacity FROM card_plan_orders o JOIN card_plans p ON p.id=o.plan_id WHERE o.status='paid'`);
  assert.equal(ledger.length, SENDERS);
  for (const row of ledger) {
    const line = byCode.get(row.code);
    assert.deepEqual([row.id, row.provider_reference, row.amount_vnd, Number(row.paid_vnd), row.recipient_capacity],
      [line.id, line.reference, line.amount, line.amount, line.seats]);
  }
  assert.equal(creates, SENDERS);
  assert.equal(errors.size, 0);
  const after = await apps[0].service.adminSettings(admin);
  assert.ok(after.purchasePaused);
  const reopened = await apps[0].service.changePurchases(admin, { paused: false, expectedPauseId: after.pauseId });
  assert.equal(reopened.purchasePaused, false);
  console.log('QUOTA', JSON.stringify({ mixedCalls: 64, mixedPeak, cachedUnderLocalLimit: true, retryAfterSec: 11, sdk429Responses: quotaErrors, additionalCallsDuringBackoff: 0, webhookPaid: viaWebhook.length, requests, success, recovered: ledger.length,
    pausedUntilAdmin: true, adminReopened: true, providerCallsAfterPaid: calls.length - beforeRepeat }));
}

try {
  if (process.argv[2] !== 'quota-peer') await setup();
  if (process.argv[2] === 'quota-peer') {
    await probeLegacyCheckout();
  } else if (quotaProbe) {
    await runQuotaProbe();
  } else {
    console.log('START 128 senders, 160 status reads per wave, two HTTP listeners and two SQL pools, 600s');
    await audit(await runCohorts());
  }
} finally {
  for (const app of apps) {
    app.service.close();
    app.payments.close();
    app.server.closeAllConnections();
    await new Promise(resolve => app.server.close(resolve));
    await app.db.close();
  }
  await observer.end();
}
