// Mã giảm giá Gói thiệp trên MySQL 8.4: chạy đủ chuỗi migration vào schema mới, rồi thử tranh lượt cuối,
// trả lượt khi đơn đóng, đơn 0đ và nhật ký quản trị. Chỉ chạy với MySQL QA riêng trên loopback.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { MySqlClient } from '../../../src/infrastructure/mysql/client.mjs';
import { createAdminAudit } from '../../../src/modules/admin-audit/index.mjs';
import { CardPlanService, MySqlCardPlanStore } from '../../../src/modules/card-plans/index.mjs';
import { CARD_PLAN_DEFAULTS } from '../../../web/js/shared/card-plan.js';
import { createCardDesign } from '../../../web/js/shared/card-studio/index.js';

const port = Number(process.env.CANVAS_QA_MYSQL_PORT);
assert.equal(process.env.CANVAS_QA_MYSQL_ISOLATED, 'true', 'Set CANVAS_QA_MYSQL_ISOLATED=true only for an isolated QA server.');
assert(Number.isSafeInteger(port) && port >= 1024 && port <= 65535 && process.env.CANVAS_QA_MYSQL_PASSWORD);
const database = 'momevia_voucher_qa_' + randomBytes(6).toString('hex');
const env = { MYSQL_HOST: '127.0.0.1', MYSQL_PORT: String(port), MYSQL_DATABASE: database,
  MYSQL_USER: process.env.CANVAS_QA_MYSQL_USER || 'root', MYSQL_PASSWORD: process.env.CANVAS_QA_MYSQL_PASSWORD };
const migrate = () => execFileSync(process.execPath, [fileURLToPath(new URL('../../../database/scripts/mysql-migrate.mjs', import.meta.url))],
  { env: { ...process.env, ...env, MYSQL_MIGRATION_USER: '', MYSQL_MIGRATION_PASSWORD: '' }, encoding: 'utf8' });

const closing = [];
const setup = await mysql.createConnection({ host: env.MYSQL_HOST, port, user: env.MYSQL_USER, password: env.MYSQL_PASSWORD, timezone: 'Z' });
try {
  assert.match(migrate(), /Đã áp dụng 051_card_plan_vouchers/);
  assert.match(migrate(), /Schema đã ở phiên bản/);
  await setup.query(`USE ${database}`);
  console.log('PASS migrations 001–051 apply once to an empty MySQL 8.4 schema');

  const links = new Map();
  const payos = {
    async create({ code, amount }) {
      links.set(code, amount);
      return { checkoutUrl: 'https://pay.payos.vn/web/' + code, providerPaymentId: 'link-' + code };
    },
    queryStatus: async () => ({ state: 'pending' }),
    cancel: async () => ({ state: 'closed_unpaid' }),
  };
  const live = { NODE_ENV: 'production', PAYMENT_ENV: 'production', PAYMENT_ENABLED: 'true', PAYMENT_LIVE_ENABLED: 'true',
    PUBLIC_BASE_URL: 'https://fixture.example', IDENTITY_STORAGE: 'mysql', DESIGNS_STORAGE: 'mysql',
    PAYOS_CLIENT_ID: 'fixture-client', PAYOS_API_KEY: 'fixture-api', PAYOS_CHECKSUM_KEY: 'fixture-checksum' };
  let offset = 0;
  // Hai bản chạy riêng dùng chung cơ sở dữ liệu, như khi máy chủ có nhiều tiến trình.
  const services = [0, 1].map(() => {
    const client = new MySqlClient({ env });
    const service = new CardPlanService({ store: new MySqlCardPlanStore(client), env: live, providers: { payos }, now: () => Date.now() + offset,
      payOsBudget: { run: work => work(), backoff: async () => {} }, adminAudit: createAdminAudit({ mode: 'mysql', mysqlClient: client }),
      designs: { get: async (_user, id) => ({ id, document: { cardStudio: createCardDesign({ mode: 'greeting', copy: key => key }) } }) } });
    closing.push(() => service.close(), () => client.close());
    return service;
  });
  const [first, second] = services;
  const admin = { sub: randomUUID(), role: 'admin' };
  const person = async (role = 'sender', sub = randomUUID()) => {
    await setup.execute(`INSERT INTO users(id,provider,provider_id,name,role,created_at,legacy_payload) VALUES (?,'demo',?,'QA',?,UTC_TIMESTAMP(3),'{}')`, [sub, sub, role]);
    return { sub, role };
  };
  await person('admin', admin.sub);
  const card = async user => {
    const id = randomUUID();
    await setup.execute(`INSERT INTO designs(id,owner_id,title,source_kind,provenance,policy,revision,schema_version,document,document_hash,created_at,updated_at)
      VALUES (?,?,'QA','blank','{}','{}',1,1,'{}',?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`, [id, user.sub, 'sha256:' + '0'.repeat(64)]);
    return id;
  };
  const { revision } = await first.saveSettings(admin, { settings: { ...CARD_PLAN_DEFAULTS, enabled: true }, expectedRevision: 0, reason: 'operational_correction' });
  const buy = (service, user, design, voucherCode) => service.createOrder(user, design, { blocks: 0, quoteRevision: revision, idempotencyKey: randomUUID(), ...(voucherCode && { voucherCode }) });
  const create = (code, value) => first.vouchers.change(admin, { action: 'create', reason: 'scheduled',
    voucher: { code, percent: 50, quantity: 3, withSale: false, startsAt: null, endsAt: null, ...value } });
  const usage = async code => (await first.vouchers.adminList(admin)).vouchers.find(item => item.code === code);

  await create('RACE', {});
  const crowd = await Promise.all(Array.from({ length: 12 }, async () => { const user = await person(); return { user, design: await card(user) }; }));
  const race = await Promise.allSettled(crowd.map(({ user, design }, index) => buy(services[index % 2], user, design, 'RACE')));
  const won = race.filter(result => result.status === 'fulfilled').map(result => result.value);
  assert.equal(won.length, 3, race.map(result => result.reason?.message).join('\n'));
  assert(race.every(result => result.status === 'fulfilled' || result.reason.messageKey === 'cardPlan.voucher.error.usedUp'),
    race.map(result => result.reason?.message).join('\n'));
  assert.deepEqual(won.map(order => [order.amountVnd, order.discountVnd, links.get(order.code)]), Array(3).fill([9500, 9500, 9500]));
  assert.deepEqual([(await usage('RACE')).status, (await usage('RACE')).usage.used], ['usedUp', 3]);
  console.log('PASS twelve concurrent buyers on two app instances share exactly three uses');

  // Một người bấm ở hai thiệp cùng lúc: chỉ một đơn giữ được mã.
  await create('ONCE', { quantity: 10 });
  const solo = await person();
  const designs = [await card(solo), await card(solo)];
  const twice = await Promise.allSettled(designs.map((design, index) => buy(services[index], solo, design, 'ONCE')));
  assert.equal(twice.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(twice.find(result => result.status === 'rejected').reason.messageKey, 'cardPlan.voucher.error.held');
  console.log('PASS one account cannot hold the same code on two cards');

  // Đơn quá hạn đóng thì trả lượt; tiền về muộn vẫn ghi vào đơn cũ để xem lại.
  offset = 11 * 60_000;
  assert.equal((await first.sweepExpiredOrders()).closed, 4);
  assert.deepEqual([(await usage('RACE')).status, (await usage('RACE')).usage.used], ['active', 0]);
  const buyer = await person();
  const design = await card(buyer);
  const order = await buy(second, buyer, design, 'RACE');
  const paid = { provider: 'payos', success: true, code: order.code, amount: 9500, currency: 'VND', reference: 'bank-' + order.code, providerPaymentId: 'link-' + order.code };
  assert.equal((await first.settleWebhook(paid)).settled, true);
  assert.equal((await second.planFor(design)).paidVnd, 9500);
  assert.deepEqual((await usage('RACE')).usage, { used: 1, paid: 1, orders: 4, revenueVnd: 9500, discountVnd: 9500 });
  await assert.rejects(first.previewVoucher(buyer, await card(buyer), { code: 'RACE' }), { messageKey: 'cardPlan.voucher.error.used' });
  console.log('PASS closing an unpaid order returns its use and payment settles the discounted amount');

  // Thêm mã sau khi đã mở link: đơn cũ đóng, đơn mới theo giá đã giảm.
  await create('SWAP', { percent: 20 });
  const swapDesign = await card(buyer);
  const full = await buy(first, buyer, swapDesign);
  const cheaper = await buy(second, buyer, swapDesign, 'SWAP');
  assert.deepEqual([full.amountVnd, cheaper.amountVnd, (await first.store.order(full.id)).status], [19000, 15200, 'closed_unpaid']);

  await create('FREE', { percent: 100, quantity: 1 });
  const freeDesign = await card(solo);
  const free = await buy(second, solo, freeDesign, 'FREE');
  assert.deepEqual([free.status, free.provider, free.amountVnd, (await first.planFor(freeDesign)).capacity], ['paid', 'voucher', 0, 20]);
  const listed = await first.adminOrders(admin, new URLSearchParams({ q: 'FREE' }));
  assert.deepEqual(listed.items.map(item => [item.id, item.voucherCode, item.discountVnd]), [[free.id, 'FREE', 19000]]);
  console.log('PASS switching codes replaces the open link; a free order unlocks without payOS and is searchable by code');

  // Đơn ở Không gian của tôi: lọc trạng thái và thứ tự chạy trên MySQL thật; đơn hoàn đủ tiền chỉ thuộc nhóm refunded.
  await setup.execute(`INSERT INTO card_plan_refund_cases(order_id,reason,requested_at,decision,refund_vnd)
    VALUES (?,'qa',UTC_TIMESTAMP(3),'refunded',?)`, [order.id, order.amountVnd]);
  const history = async options => (await first.ownerHistory(buyer, { page: 1, terms: [], ...options })).items.map(entry => entry.id);
  const newest = await history({});
  assert.deepEqual([...newest].sort(), [order.id, full.id, cheaper.id].sort());
  assert.deepEqual(await history({ sort: 'oldest' }), [...newest].reverse());
  assert.deepEqual(await history({ status: 'refunded' }), [order.id]);
  assert.deepEqual(await history({ status: 'paid' }), []);
  assert.deepEqual(await history({ status: 'pending' }), [cheaper.id]);
  assert.deepEqual(await history({ status: 'closed_unpaid' }), [full.id]);
  const [ownerIndex] = await setup.execute(`SELECT column_name AS name FROM information_schema.statistics
    WHERE table_schema=? AND table_name='card_plan_orders' AND index_name='card_plan_orders_owner_created_idx' ORDER BY seq_in_index`, [database]);
  assert.deepEqual(ownerIndex.map(row => row.name ?? row.COLUMN_NAME), ['owner_id', 'created_at', 'id']);
  console.log('PASS owner order history filters by buyer status, sorts both ways and has the owner index');

  const item = await usage('FREE');
  await assert.rejects(first.vouchers.change(admin, { action: 'delete', id: item.id, expectedRevision: item.revision, reason: 'other' }), { messageKey: 'cardPlan.voucher.error.hasOrders' });
  await assert.rejects(create('FREE', {}), { messageKey: 'cardPlan.voucher.error.duplicate' });
  const edited = await first.vouchers.change(admin, { action: 'update', id: item.id, expectedRevision: item.revision, reason: 'operational_correction',
    voucher: { quantity: 2, withSale: true, enabled: false, startsAt: null, endsAt: '2030-01-01T00:00:00.000Z' } });
  assert.deepEqual((({ quantity, withSale, status, endsAt }) => [quantity, withSale, status, endsAt])(edited.vouchers.find(entry => entry.code === 'FREE')),
    [2, true, 'disabled', '2030-01-01T00:00:00.000Z']);
  await create('TRASH', {});
  const trash = await usage('TRASH');
  await first.vouchers.change(admin, { action: 'delete', id: trash.id, expectedRevision: 1, reason: 'other' });
  assert.equal(await usage('TRASH'), undefined);
  const [events] = await setup.execute("SELECT action,COUNT(*) AS n FROM admin_audit_events WHERE action LIKE 'card_plan.voucher%' GROUP BY action ORDER BY action");
  assert.deepEqual(events.map(row => [row.action, Number(row.n)]), [['card_plan.voucher_created', 5], ['card_plan.voucher_deleted', 1], ['card_plan.voucher_updated', 1]]);
  console.log('PASS admin edits are revision-checked and audited in the same transaction');
} finally {
  for (const close of closing) await close();
  await setup.query(`DROP DATABASE IF EXISTS ${database}`);
  await setup.end();
}
