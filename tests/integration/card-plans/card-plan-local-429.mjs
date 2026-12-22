// Run against the local app with CARD_PLAN_LOCAL_PAYOS_HTTP_FIXTURE=true.
import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { PayOS } from '@payos/node';
import { loadEnvironment } from '../../../src/shared/runtime/config.mjs';
import { createRepositories } from '../../../src/modules/identity/accounts/repositories.mjs';
import { CredentialsService } from '../../../src/modules/identity/credentials.service.mjs';
import { provisionTestAccount } from '../../../src/modules/identity/accounts/test-account.service.mjs';
import { MySqlClient } from '../../../src/infrastructure/mysql/client.mjs';

loadEnvironment();
const base = 'http://127.0.0.1:4100';
for (const [key, value] of Object.entries({ MYSQL_HOST: '127.0.0.1', MYSQL_DATABASE: 'momevia_dev',
  CARD_PLAN_LOCAL_PAYOS: 'true', CARD_PLAN_LOCAL_PAYOS_HTTP_FIXTURE: 'true', PAYMENT_ENV: 'sandbox',
  PAYMENT_LIVE_ENABLED: 'false', IDENTITY_STORAGE: 'mysql' })) assert.equal(process.env[key], value, key);
const db = new MySqlClient();
const limit = Number(process.env.PAYOS_MERCHANT_REQUESTS_PER_SECOND || 32);
const scope = createHash('sha256').update('local-card-plan-simulator').digest('hex');
const retrySeconds = 12;
const signing = new PayOS({ clientId: 'local-fixture', apiKey: 'local-fixture', checksumKey: 'local-fixture' });
const transfers = new Map(), calls = [], orders = [], accounts = [];
const inFlightCase = process.argv.includes('--in-flight');
let triggerCode, fault, statusReads = 0, pause, admin, activeGets = 0, untilFault = 0;
const mock = createServer((req, res) => handle(req, res).catch(error => {
  console.error('Fixture:', error.message);
  res.writeHead(500).end();
}));
async function handle(req, res) {
  const started = performance.now(), wall = Date.now();
  let input, data, code;
  if (req.method === 'POST' && req.url === '/v2/payment-requests') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    input = JSON.parse(Buffer.concat(chunks));
    code = String(input.orderCode);
    const due = Date.now() + 12000;
    const id = 'local-' + code + '-' + input.amount + '-' + due;
    assert.ok(!transfers.has(code), 'duplicate create');
    transfers.set(code, { id, due, amount: input.amount });
    data = { paymentLinkId: id, checkoutUrl: 'https://pay.payos.vn/web/' + code };
  } else {
    assert.equal(req.method, 'GET');
    activeGets++;
    res.once('finish', () => { activeGets--; });
    code = /^\/v2\/payment-requests\/(\d+)$/.exec(req.url)?.[1];
    const transfer = transfers.get(code);
    assert.ok(transfer, 'unknown order');
    if (!fault && (code === triggerCode || (untilFault > 0 && --untilFault === 0))) {
      fault = { op: 'GET', code, status: 429, started, wall, peersInFlight: activeGets - 1 };
      calls.push(fault);
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(retrySeconds) });
      res.end(JSON.stringify({ code: '429', desc: 'Local test' }));
      return;
    }
    const { id, due, amount } = transfer, paid = Date.now() >= due;
    data = { orderCode: Number(code), id, amount, amountPaid: paid ? amount : 0, status: paid ? 'PAID' : 'PENDING',
      transactions: paid ? [{ amount, reference: 'local-test-' + code }] : [] };
  }
  calls.push({ op: req.method, code, started, wall, status: 200 });
  if (inFlightCase && req.method === 'GET') await delay(100);
  const signature = await signing.crypto.createSignatureFromObj(data, 'local-fixture');
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ code: '00', desc: 'OK', data, signature }));
}

async function api(path, { cookie, body, expected } = {}) {
  const response = await fetch(base + '/api' + path, { redirect: 'error', signal: AbortSignal.timeout(16000),
    method: body === undefined ? 'GET' : 'POST', headers: { origin: base, 'content-type': 'application/json', ...(cookie && { cookie }) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json();
  assert.ok(expected ? response.status === expected : response.ok, path + ' HTTP ' + response.status + ' ' + (data.messageKey || ''));
  return { data, cookie: response.headers.getSetCookie().map(c => c.split(';')[0]).join('; ') };
}
async function login(email, password, role) {
  const result = await api('/auth/login', { body: { email, password } });
  assert.equal(result.data.user.role, role);
  return { cookie: result.cookie, userId: result.data.user.id };
}
const adminPath = '/designs/admin/card-plan/';
const statusPath = '/designs/card-plan/orders/';
const publicState = async () => (await api('/designs/card-plan/config')).data;
async function prepare(account, blocks) {
  const { cookie } = account;
  const { data: { design } } = await api('/designs/designs', { cookie, body: { source: { kind: 'blank' }, editor: 'card',
    cardMode: 'greeting', presetId: 'envelope-basic', mutationId: randomUUID() } });
  const path = '/designs/designs/' + design.id + '/card-plan';
  const { data: quote } = await api(path, { cookie });
  assert.ok(quote.simulated && quote.active && !quote.purchasePaused && !quote.plan.capacity);
  return { ...account, designId: design.id, path, body: { blocks, expectedCapacity: 0, quoteRevision: quote.revision, idempotencyKey: randomUUID() },
    capacity: quote.settings.baseRecipients + blocks * quote.settings.addonRecipients,
    amount: quote.settings.basePriceVnd + blocks * quote.settings.addonPriceVnd };
}
async function buy(line) {
  const { data: { order } } = await api(line.path + '/orders', { cookie: line.cookie, body: line.body, expected: 201 });
  Object.assign(line, { code: order.code, id: order.id });
  assert.equal(order.testPayment, true);
  assert.equal(order.status, 'pending');
  assert.equal(order.amountVnd, line.amount);
  assert.equal(transfers.get(line.code)?.amount, line.amount);
}
async function read(line) {
  const { data } = await api(statusPath + line.id, { cookie: line.cookie, expected: 200 });
  statusReads++;
  assert.equal(data.order.code, line.code);
  assert.equal(data.order.designId, line.designId);
  assert.equal(data.order.amountVnd, line.amount);
  assert.ok(['paid','pending'].includes(data.order.status));
  assert.equal(data.plan.capacity, data.order.status === 'paid' ? line.capacity : 0);
  return data.order.status;
}
async function ledger(expectedStatus) {
  const byDesign = new Map(orders.map(line => [line.designId, line]));
  const keys = orders.map(() => '?').join(',');
  const [rows] = await db.execute(`SELECT o.id,o.code,o.owner_id,o.design_id,o.status,o.amount_vnd,o.paid_at,o.provider_reference,
    o.is_test,p.paid_vnd,p.recipient_capacity,p.recipients_used FROM card_plan_orders o JOIN card_plans p ON o.plan_id=p.id
    WHERE o.design_id IN (${keys}) ORDER BY o.id`, [...byDesign.keys()]);
  assert.equal(rows.length, orders.length);
  assert.equal(new Set(rows.map(r => r.design_id)).size, orders.length);
  for (const row of rows) {
    const line = byDesign.get(row.design_id), paid = expectedStatus === 'paid';
    assert.equal(row.id, line.id);
    assert.equal(String(row.code), line.code);
    assert.equal(row.owner_id, line.userId);
    assert.equal(row.is_test, 1);
    assert.equal(row.status, expectedStatus);
    assert.equal(row.amount_vnd, line.amount);
    assert.equal(row.paid_vnd, paid ? line.amount : 0);
    assert.equal(row.recipient_capacity, paid ? line.capacity : 0);
    assert.equal(row.recipients_used, 0);
    assert.equal(row.provider_reference, paid ? 'local-test-' + line.code : null);
    assert.equal(Boolean(row.paid_at), paid);
  }
  return rows;
}
async function resume() {
  await api(adminPath + 'purchases', { cookie: admin.cookie, body: { paused: false, expectedPauseId: pause } });
  pause = null;
  assert.equal((await publicState()).purchasePaused, false);
}

try {
  mock.listen(44191, '127.0.0.1');
  await once(mock, 'listening');
  const config = await publicState();
  assert.ok(config.active && config.simulated && config.payment === 'payos' && !config.purchasePaused);
  admin = await login(process.env.TEST_ACCOUNT_EMAIL, process.env.TEST_ACCOUNT_PASSWORD, 'admin');
  const credentials = new CredentialsService(createRepositories(db).users);
  for (let i = 1; i <= 8; i++) {
    const email = 'qa-card-plan-19-' + i + '@momevia.test';
    const password = createHmac('sha256', process.env.CARD_PLAN_QA_SENDER_PASSWORD).update(email).digest('base64url');
    await provisionTestAccount(credentials, { name: 'Card Plan QA ' + i, email, password, role: 'sender' });
    accounts.push(await login(email, password, 'sender'));
  }
  for (let group = 0; group < 6; group++) {
    orders.push(...await Promise.all(accounts.map((account, i) => prepare(account, (group + i) % 3))));
  }
  await buy(orders[0]);
  await Promise.all(orders.slice(1).map(buy));
  await ledger('pending');
  // Warm the gateway with different owners, then isolate the first upstream rejection
  // so that the following simultaneous wave has no requests already in flight.
  const warm = await Promise.all(orders.slice(0, 16).map(read));
  assert.ok(warm.every(status => status === 'pending'));
  if (inFlightCase) {
    untilFault = 4;
    const burst = await Promise.all(orders.slice(16).map(read));
    assert.ok(burst.every(state => state === 'pending'));
    assert.ok(fault?.peersInFlight > 0);
  } else {
    triggerCode = orders[16].code;
    assert.equal(await read(orders[16]), 'pending');
  }
  assert.ok(fault);
  const trigger = orders.find(line => line.code === fault.code);
  const [[budget]] = await db.execute('SELECT blocked_until_ms FROM payos_merchant_budget WHERE merchant=?', [scope]);
  const until = Number(budget.blocked_until_ms);
  assert.ok(until >= fault.wall + retrySeconds * 1000 - 5);
  const settings = (await api(adminPath + 'settings', { cookie: admin.cookie })).data;
  assert.ok(settings.purchasePaused && settings.pauseId);
  pause = settings.pauseId;
  await api(adminPath + 'purchases', { cookie: admin.cookie, expected: 429, body: { paused: false, expectedPauseId: pause } });
  const beforeBlocked = statusReads;
  const callsBeforeBlocked = calls.length;
  const fresh = { ...trigger.body, idempotencyKey: randomUUID() };
  await api(trigger.path + '/orders', { cookie: trigger.cookie, expected: 503, body: fresh });
  for (const offset of [0, 3000, 6000, 9000]) {
    await delay(Math.max(0, fault.wall + offset - Date.now()));
    const states = await Promise.all(orders.map(read));
    assert.ok(states.every(s => s === 'pending'));
  }
  const blockedReads = statusReads - beforeBlocked;
  assert.equal(calls.length, callsBeforeBlocked);
  await ledger('pending');
  await delay(Math.max(0, until + 20 - Date.now()));
  const waveStart = performance.now();
  const remaining = new Set(orders);
  while (remaining.size && performance.now() - waveStart < 45000) {
    await Promise.all([...remaining].map(async line => { if (await read(line) === 'paid') remaining.delete(line); }));
    if (remaining.size) await delay(1250);
  }
  const recoveryMs = Math.round(performance.now() - waveStart);
  assert.equal(remaining.size, 0);
  const paid = await ledger('paid');
  const countAtPaid = calls.length;
  await Promise.all(orders.flatMap(line => [read(line), read(line)]));
  assert.deepEqual(await ledger('paid'), paid);
  assert.equal(calls.length, countAtPaid);
  await resume();
  const ordered = [...calls].sort((a,b) => a.started - b.started);
  let peak = 0, left = 0;
  for (let right = 0; right < ordered.length; right++) {
    while (ordered[right].started - ordered[left].started >= 1000) left++;
    peak = Math.max(peak, right - left + 1);
  }
  const after = ordered.filter(c => c.started > fault.started);
  const immediatelyAfter429 = after.filter(c => c.wall < until).length;
  const blockStart = until - retrySeconds * 1000;
  const blockedCalls = after.filter(c => c.wall > blockStart && c.wall < until).length;
  const rejected = ordered.filter(c => c.status === 429).length;
  assert.equal(rejected, 1);
  assert.equal(blockedCalls, 0);
  assert.ok(peak <= limit);
  const last = await publicState();
  assert.ok(last.active && last.simulated && !last.purchasePaused);
  console.log(JSON.stringify({ senders: accounts.length, orders: orders.length, statusReads, blockedReads, blockedCalls,
    upstreamCreates: calls.filter(c => c.op === 'POST').length, upstreamGets: calls.filter(c => c.op === 'GET').length,
    rejected, peersInFlight: fault.peersInFlight, immediatelyAfter429,
    nextAfterBackoffMs: Math.round(after.find(c => c.wall >= until).started - fault.started), retrySeconds, peak, limit, recoveryMs,
    replayReads: orders.length * 2, money: paid.reduce((n,r) => n + Number(r.paid_vnd), 0),
    capacity: paid.reduce((n,r) => n + r.recipient_capacity, 0), triggerCode: fault.code, opened: !last.purchasePaused }));
} finally {
  try {
    if (pause) {
      await delay(Math.max(0, fault.wall + (retrySeconds + 1) * 1000 - Date.now()));
      await resume();
    }
  } finally {
    await db.close();
    mock.closeAllConnections();
    mock.close();
  }
}
