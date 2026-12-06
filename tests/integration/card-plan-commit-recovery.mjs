// Each phase runs in a fresh Node process against the disposable server started by the PS1 runner.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { PayOS } from '@payos/node';
import mysql from 'mysql2/promise';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';
import { CardPlanService, MySqlCardPlanStore } from '../../src/modules/card-plans/index.mjs';
import { PaymentService } from '../../src/modules/payments/payment.service.mjs';
import { parsePayOsInquiry } from '../../src/modules/payments/providers.mjs';
import { CARD_PLAN_DEFAULTS } from '../../web/js/shared/card-plan.js';

const [phase, file] = process.argv.slice(2);
assert.ok(['prepare', 'link-gap', 'before', 'after', 'recover'].includes(phase) && file);
const database = process.env.CARD_PLAN_QA_DATABASE, port = Number(process.env.CARD_PLAN_QA_PORT);
assert.match(database ?? '', /^momevia_cardplan_qa_[0-9a-f]{32}$/);
assert.ok(port > 1024 && port < 65536 && port !== 3306);
const options = { database, port, host: '127.0.0.1', user: process.env.CARD_PLAN_QA_USER,
  password: process.env.CARD_PLAN_QA_PASSWORD, dateStrings: true, timezone: 'Z' };
const dbEnv = { MYSQL_DATABASE: database, MYSQL_PORT: port, MYSQL_USER: options.user,
  MYSQL_PASSWORD: options.password, MYSQL_HOST: options.host };
const env = { PAYMENT_ENABLED: 'true', PAYMENT_ENV: 'production', PAYMENT_LIVE_ENABLED: 'true', NODE_ENV: 'production',
  PUBLIC_BASE_URL: 'https://fixture.invalid', PAYOS_CLIENT_ID: 'qa-client', PAYOS_API_KEY: 'qa-api-key',
  PAYOS_CHECKSUM_KEY: 'qa-checksum', CHECKOUT_STORAGE: 'mysql', IDENTITY_STORAGE: 'mysql', CATALOG_STORAGE: 'mysql' };
const mysqlObserver = await mysql.createConnection({ ...options, multipleStatements: true });
const client = new MySqlClient({ env: dbEnv, createPool: ['before', 'after'].includes(phase) ? faultPool : undefined });
const secondClient = new MySqlClient({ env: dbEnv });
const watchdog = setTimeout(() => { console.error('QA phase timed out:', phase); process.exit(2); }, 90000);
watchdog.unref();

function newOrder(blocks, amount, seats) {
  return { designId: randomUUID(), input: { idempotencyKey: randomUUID(), expectedCapacity: 0, quoteRevision: 1, blocks },
    amount, seats, reference: randomUUID(), link: randomUUID() };
}
const fixture = phase === 'prepare' ? { database, owner: { sub: randomUUID(), role: 'sender' },
  admin: { sub: randomUUID(), role: 'admin' }, orders: { before: newOrder(0, 19000, 20),
    after: newOrder(2, 37000, 40), gap: newOrder(1, 28000, 30) } } : JSON.parse(await readFile(file, 'utf8'));
assert.equal(fixture.database, database);
const orders = Object.values(fixture.orders);
const save = () => writeFile(file, JSON.stringify(fixture), { mode: 0o600 });
let issuing, pendingInquiry = false, inquiries = 0, creates = 0, faultReached = false;
const provider = {
  async create({ code, amount }) {
    assert.ok(issuing, 'unexpected extra payment request');
    assert.equal(issuing.amount, amount);
    const row = await service.store.orderByCode(code);
    assert.equal(row.designId, issuing.designId);
    creates++;
    Object.assign(issuing, { code, id: row.id });
    await save(); // Independent fixture ledger survives the worker and database restart.
    if (phase === 'link-gap') process.exit(75); // Provider accepted; checkout URL has not returned to the service.
    return { providerPaymentId: issuing.link, checkoutUrl: 'https://pay.payos.vn/web/' + code };
  },
  async queryStatus({ code, amount, providerPaymentId, reviewUncertain }) {
    const line = orders.find(order => order.code === code);
    assert.ok(line);
    inquiries++;
    return parsePayOsInquiry({ orderCode: Number(line.code), id: line.link, amount: line.amount,
      status: pendingInquiry ? 'PENDING' : 'PAID', amountPaid: pendingInquiry ? 0 : line.amount,
      transactions: pendingInquiry ? [] : [{ amount: line.amount, reference: line.reference }] },
    { code, amount, providerPaymentId, reviewUncertain });
  },
};
function plans(db) {
  return new CardPlanService({ env, store: new MySqlCardPlanStore(db), providers: { payos: provider },
    designs: { get: async (_user, id) => ({ id, document: { cardStudio: {} } }) } });
}
const service = plans(client), peer = plans(secondClient);
const payments = new PaymentService({ env, repository: {} });
payments.cardPlans = service;
const sdk = new PayOS({ clientId: env.PAYOS_CLIENT_ID, apiKey: env.PAYOS_API_KEY, checksumKey: env.PAYOS_CHECKSUM_KEY });
async function signed(line) {
  const data = { code: '00', desc: 'OK', orderCode: Number(line.code), amount: line.amount, currency: 'VND',
    reference: line.reference, paymentLinkId: line.link, description: 'QA', accountNumber: '000',
    transactionDateTime: '2026-12-06 10:00:00' };
  return { success: true, code: '00', data, signature: await sdk.crypto.createSignatureFromObj(data, env.PAYOS_CHECKSUM_KEY) };
}
async function snapshot(connection, line) {
  const [rows] = await connection.execute(`SELECT o.id,CAST(o.code AS CHAR) AS code,o.amount_vnd AS amount,
    o.recipients_added AS seats,o.status,o.provider_reference AS ref,o.paid_at AS paidAt,
    p.recipient_capacity AS capacity,p.recipients_used AS used,p.paid_vnd AS paid
    FROM card_plan_orders o JOIN card_plans p ON p.id=o.plan_id WHERE o.design_id=?`, [line.designId]);
  assert.equal(rows.length, 1, 'exactly one order per purchase');
  return rows[0];
}
function verify(row, line, paid) {
  assert.deepEqual([row.id, row.code, row.amount, row.seats, row.status, row.ref, Number(row.paid), row.capacity, row.used],
    [line.id, line.code, line.amount, line.seats, paid ? 'paid' : 'pending', paid ? line.reference : null,
      paid ? line.amount : 0, paid ? line.seats : 0, 0]);
  assert.equal(Boolean(row.paidAt), paid);
}

// Only the checkout worker's settlement connection is affected. The observer stays on a separate TCP connection.
function faultPool(config) {
  const pool = mysql.createPool(config);
  const checkout = pool.getConnection.bind(pool);
  pool.getConnection = async () => {
    const connection = await checkout();
    const commit = connection.commit.bind(connection);
    connection.commit = async () => {
      assert.equal(faultReached, false);
      const line = fixture.orders[phase];
      verify(await snapshot(connection, line), line, true); // Both application writes ran in the open transaction.
      verify(await snapshot(mysqlObserver, line), line, false);
      const socket = connection.connection.stream;
      if (phase === 'before') socket.cork(); // Keep the COMMIT bytes in the worker.
      else socket.pause(); // Let MySQL commit, withhold its reply from mysql2.
      let acknowledged = false;
      const reply = commit().then(() => { acknowledged = true; });
      try {
        if (phase === 'after') {
          const deadline = Date.now() + 5000;
          let row = await snapshot(mysqlObserver, line);
          while (row.status !== 'paid' && Date.now() < deadline) {
            await delay(5);
            row = await snapshot(mysqlObserver, line);
          }
          verify(row, line, true);
          line.originalPaidAt = row.paidAt;
          await save();
        }
        assert.equal(acknowledged, false);
        faultReached = true;
      } finally { socket.resetAndDestroy(); }
      return reply;
    };
    return connection;
  };
  return pool;
}

async function prepare() {
  assert.equal((await mysqlObserver.query('SHOW TABLES'))[0].length, 0);
  const [[instance]] = await mysqlObserver.query('SELECT @@server_uuid AS uuid');
  fixture.serverUuid = instance.uuid;
  const id = 'CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY';
  await mysqlObserver.query(`CREATE TABLE users(id ${id}); CREATE TABLE designs(id ${id});
    CREATE TABLE schema_migrations(version VARCHAR(100) PRIMARY KEY); CREATE TABLE gift_moderation_events(ticket_id CHAR(36))`);
  for (const version of ['031_card_plans', '033_card_plan_requests', '034_card_plan_operations', '036_card_plan_purchase_pause', '037_payos_merchant_budget', '038_card_plan_unpaid_closure']) {
    await mysqlObserver.query(await readFile(new URL('../../database/migrations/' + version + '.sql', import.meta.url), 'utf8'));
  }
  await mysqlObserver.execute('INSERT INTO users VALUES (?),(?)', [fixture.owner.sub, fixture.admin.sub]);
  await service.saveSettings(fixture.admin, { settings: { ...CARD_PLAN_DEFAULTS, enabled: true }, expectedRevision: 0, reason: 'operational_correction' });
  for (const line of orders) await mysqlObserver.execute('INSERT INTO designs VALUES (?)', [line.designId]);
  for (issuing of [fixture.orders.before, fixture.orders.after]) {
    const order = await service.createOrder(fixture.owner, issuing.designId, issuing.input);
    assert.equal(order.code, issuing.code);
    verify(await snapshot(mysqlObserver, issuing), issuing, false);
  }
  assert.equal(creates, 2);
}
async function disconnectAtCommit() {
  const line = fixture.orders[phase], body = await signed(line);
  await assert.rejects(payments.webhook('payos', body), error =>
    faultReached && ['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'EPIPE', 'ERR_STREAM_DESTROYED'].includes(error.code));
  verify(await snapshot(mysqlObserver, line), line, phase === 'after');
  const boundary = phase === 'before' ? 'COMMIT never sent' : 'COMMIT durable, reply never received';
  console.log('PASS socket reset:', boundary, '|', line.code, '| visible VND/seats:',
    phase === 'after' ? [line.amount, line.seats] : [0, 0]);
}

async function checkInquiryWindow(line) {
  pendingInquiry = true;
  const start = Date.now();
  for (let wave = 0; wave < 48; wave++) {
    const views = await Promise.all([service, peer, service, peer].map(app => app.orderStatus(fixture.owner, line.id)));
    for (const view of views) assert.ok(view.order.code === line.code && view.order.status === 'pending' && !view.inquiryUnavailable);
    await delay(500);
  }
  const [records] = await mysqlObserver.execute(`SELECT outcome, TIMESTAMPDIFF(MICROSECOND,
    LAG(started_at) OVER (ORDER BY id), started_at) AS gapUs FROM card_plan_inquiries WHERE order_id=? ORDER BY id`, [line.id]);
  assert.equal(records.length, inquiries);
  assert.ok(inquiries >= 3 && inquiries <= 1 + Math.floor((Date.now() - start) / 8000));
  assert.ok(records.every((row, i) => row.outcome === 'pending' && (i === 0 || Number(row.gapUs) >= 8000000)));
  console.log('PASS 192 owner status reads across two pools in', ((Date.now() - start) / 1000).toFixed(1), 's;', inquiries, 'provider inquiries');
  pendingInquiry = false;
  await delay(8100); // Use the ordinary operator cooldown, including the last successful poll.
}
async function recover() {
  const [[durability]] = await mysqlObserver.query('SELECT @@innodb_flush_log_at_trx_commit AS flushMode, @@server_uuid AS uuid, VERSION() AS version');
  assert.equal(Number(durability.flushMode), 1);
  assert.equal(durability.uuid, fixture.serverUuid);
  for (const line of orders) {
    verify(await snapshot(mysqlObserver, line), line, line === fixture.orders.after);
  }
  assert.equal((await service.store.order(fixture.orders.gap.id)).checkoutUrl, null);
  await checkInquiryWindow(fixture.orders.gap);
  for (const line of orders) {
    const replay = await service.createOrder(fixture.owner, line.designId, line.input);
    assert.equal(replay.id, line.id);
    assert.equal(replay.code, line.code);
    const reconciled = await service.adminReconcile(fixture.admin, line.id);
    assert.deepEqual([reconciled.order.id, reconciled.order.code, reconciled.order.status], [line.id, line.code, 'paid']);
    const initial = await snapshot(mysqlObserver, line);
    verify(initial, line, true);
    if (line.originalPaidAt) assert.equal(initial.paidAt, line.originalPaidAt);
    const body = await signed(line);
    const [a, b] = await Promise.all([payments.webhook('payos', body), payments.webhook('payos', body), peer.adminReconcile(fixture.admin, line.id)]);
    assert.ok(a.replay && b.replay);
    assert.deepEqual(await snapshot(mysqlObserver, line), initial);
    assert.equal((await peer.orderStatus(fixture.owner, line.id)).order.code, line.code);
    console.log('PASS recovered', line.code, '|', line.amount, 'VND |', line.seats, 'seats | reference and paid_at stable');
  }
  assert.equal(creates, 0);
  const [[totals]] = await mysqlObserver.query(`SELECT COUNT(*) AS orders, COUNT(DISTINCT provider_reference) AS refs,
    SUM(amount_vnd) AS amount, SUM(recipients_added) AS seats FROM card_plan_orders WHERE status='paid'`);
  assert.deepEqual([totals.orders, totals.refs, Number(totals.amount), Number(totals.seats)], [3, 3, 84000, 90]);
  console.log('PASS MySQL', durability.version, '| 3 original orders | 84000 VND | 90 seats | zero new checkout links after restart');
}

try {
  if (phase === 'prepare') await prepare();
  else if (phase === 'link-gap') {
    issuing = fixture.orders.gap;
    await service.createOrder(fixture.owner, issuing.designId, issuing.input);
    assert.fail('expected a worker exit after provider acceptance');
  } else if (phase === 'recover') await recover();
  else await disconnectAtCommit();
} finally {
  service.close();
  peer.close();
  payments.close();
  await Promise.all([client.close(), secondClient.close(), mysqlObserver.end()]);
  clearTimeout(watchdog);
}
