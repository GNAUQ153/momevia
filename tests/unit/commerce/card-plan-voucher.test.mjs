import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { CardPlanService, JsonCardPlanStore, MySqlCardPlanStore } from '../../../src/modules/card-plans/index.mjs';
import { saleStats } from '../../../src/modules/card-plans/sale-stats.mjs';
import { normalizeVoucherCode, voucherAmount } from '../../../web/js/shared/card-plan-voucher.js';
import { CARD_PLAN_DEFAULTS } from '../../../web/js/shared/card-plan.js';
import { createCardDesign } from '../../../web/js/shared/card-studio/index.js';

const buyer = () => ({ sub: randomUUID(), role: 'sender' });
const admin = { sub: '0d6c9a8e-2b0f-4a3b-8f41-1e2f3a4b5c6d', role: 'admin' };
const liveEnv = { NODE_ENV: 'production', PAYMENT_ENV: 'production', PAYMENT_ENABLED: 'true', PAYMENT_LIVE_ENABLED: 'true',
  PUBLIC_BASE_URL: 'https://fixture.example', IDENTITY_STORAGE: 'mysql', DESIGNS_STORAGE: 'mysql',
  PAYOS_CLIENT_ID: 'fixture-client', PAYOS_API_KEY: 'fixture-api', PAYOS_CHECKSUM_KEY: 'fixture-checksum' };

async function fixture(t, { env = { NODE_ENV: 'test', CARD_PLAN_DEMO_PAYMENT: 'true' }, payos } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-voucher-'));
  const clock = { now: Date.UTC(2026, 11, 18, 3) };
  const audit = [];
  const plans = new CardPlanService({ store: new JsonCardPlanStore(path.join(root, 'plans.json')), env, providers: payos && { payos },
    payOsBudget: { run: work => work(), backoff: async () => {} }, now: () => clock.now,
    adminAudit: { storage: () => ({ mode: 'json' }), record: async event => audit.push(event) },
    designs: { get: async (_user, id) => ({ id, document: { cardStudio: createCardDesign({ mode: 'greeting', copy: key => key }) } }) } });
  // Bỏ khoảng nghỉ 8 giây giữa hai lần hỏi payOS của cùng đơn.
  plans.reconcileLimiter.consume = () => true;
  t.after(() => {
    plans.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  await plans.saveSettings(admin, { settings: { ...CARD_PLAN_DEFAULTS, enabled: true }, expectedRevision: 0, reason: 'operational_correction' });
  const voucher = (value = {}) => plans.vouchers.change(admin, { action: 'create', reason: 'scheduled',
    voucher: { code: 'TET2027', percent: 50, quantity: 10, withSale: false, startsAt: null, endsAt: null, ...value } });
  const buy = async (user, designId, voucherCode, extra = {}) => plans.createOrder(user, designId,
    { blocks: 0, idempotencyKey: randomUUID(), quoteRevision: (await plans.settingsRecord()).revision, ...(voucherCode && { voucherCode }), ...extra });
  return { plans, clock, audit, voucher, buy };
}

test('Mã giảm giá: chuẩn hoá mã, tính phần giảm và miễn phí phần còn lại dưới 2.000đ', () => {
  assert.equal(normalizeVoucherCode(' tet 2027 '), 'TET2027');
  assert.equal(normalizeVoucherCode('mv-ab12'), 'MV-AB12');
  for (const code of ['abc', 'TẾT2027', '-TET', 'TET-', 'A'.repeat(25), '<b>1234', null, 2027]) assert.equal(normalizeVoucherCode(code), null, String(code));
  assert.deepEqual(voucherAmount(19000, 50), { amountVnd: 9500, discountVnd: 9500 });
  assert.deepEqual(voucherAmount(9999, 33), { amountVnd: 6700, discountVnd: 3299 });
  assert.deepEqual(voucherAmount(19000, 100), { amountVnd: 0, discountVnd: 19000 });
  assert.deepEqual(voucherAmount(19000, 90), { amountVnd: 0, discountVnd: 19000 });
  assert.deepEqual(voucherAmount(20000, 90), { amountVnd: 2000, discountVnd: 18000 });
  for (const percent of [0, 101, 1.5]) assert.throws(() => voucherAmount(19000, percent));
});

test('Admin tạo, sửa, tắt, xoá mã; giá trị sai, mã trùng và bản cũ bị từ chối', async t => {
  const { plans, voucher, audit, buy } = await fixture(t);
  await assert.rejects(plans.vouchers.change(buyer(), { action: 'create', reason: 'scheduled' }), { status: 403 });
  await assert.rejects(plans.vouchers.adminList(buyer()), { status: 403 });
  for (const bad of [{ code: 'a b' }, { percent: 0 }, { percent: 101 }, { quantity: 0 }, { quantity: 1.5 }, { withSale: 1 },
    { endsAt: '2026-12-01T00:00:00Z' }, { startsAt: '2027-01-02T00:00:00Z', endsAt: '2027-01-01T00:00:00Z' }, { startsAt: 'x' }, { extra: 1 }])
    await assert.rejects(voucher(bad), { status: 422 }, JSON.stringify(bad));
  let { vouchers: [item] } = await voucher({ code: 'tet2027' });
  assert.deepEqual([item.code, item.percent, item.quantity, item.status, item.usage.used], ['TET2027', 50, 10, 'active', 0]);
  await assert.rejects(voucher(), { messageKey: 'cardPlan.voucher.error.duplicate' });
  const update = changes => plans.vouchers.change(admin, { action: 'update', id: item.id, expectedRevision: item.revision, reason: 'operational_correction',
    voucher: { quantity: 10, withSale: false, enabled: true, startsAt: null, endsAt: null, ...changes } });
  await assert.rejects(update({ percent: 90 }), { status: 422 });
  await buy(buyer(), randomUUID(), 'TET2027');
  await buy(buyer(), randomUUID(), 'TET2027');
  await assert.rejects(update({ quantity: 1 }), { messageKey: 'cardPlan.voucher.error.quantityUsed', messageParams: { count: 2 } });
  const stale = item;
  [item] = (await update({ quantity: 2, enabled: false })).vouchers;
  assert.deepEqual([item.status, item.usage.paid, item.usage.revenueVnd, item.usage.discountVnd], ['disabled', 2, 19000, 19000]);
  await assert.rejects(plans.vouchers.change(admin, { action: 'update', id: stale.id, expectedRevision: stale.revision, reason: 'other',
    voucher: { quantity: 5, withSale: false, enabled: true, startsAt: null, endsAt: null } }), { messageKey: 'cardPlan.error.stale' });
  await assert.rejects(plans.vouchers.change(admin, { action: 'delete', id: item.id, expectedRevision: item.revision, reason: 'other' }),
    { messageKey: 'cardPlan.voucher.error.hasOrders' });
  const spare = (await voucher({ code: 'SPARE' })).vouchers.find(entry => entry.code === 'SPARE');
  const left = await plans.vouchers.change(admin, { action: 'delete', id: spare.id, expectedRevision: 1, reason: 'other' });
  assert.deepEqual(left.vouchers.map(entry => entry.code), ['TET2027']);
  assert.deepEqual(audit.filter(event => event.action.includes('voucher')).map(event => event.action),
    ['card_plan.voucher_created', 'card_plan.voucher_updated', 'card_plan.voucher_created', 'card_plan.voucher_deleted']);
});

test('Áp mã: giảm đúng phần trăm cả gói và phần mua thêm, đơn ghi mã, mỗi tài khoản một lần, hết lượt thì dừng', async t => {
  const { plans, voucher, buy } = await fixture(t);
  const [first, second, third] = [buyer(), buyer(), buyer()];
  const design = randomUUID();
  // Ô nhập luôn hiện khi đang bán gói, kể cả khi chưa có mã nào; gõ mã bất kỳ thì báo mã không đúng.
  assert.equal((await plans.planState(first, design)).vouchers, true);
  await assert.rejects(plans.previewVoucher(first, design, { code: 'TET2027' }), { messageKey: 'cardPlan.voucher.error.unknown' });
  await voucher({ quantity: 2 });
  assert.deepEqual(await plans.previewVoucher(first, design, { code: 'tet2027' }), { voucher: { code: 'TET2027', percent: 50 } });
  await assert.rejects(plans.previewVoucher({ ...admin }, design, { code: 'TET2027' }), { status: 403 });
  // Số tiền trình duyệt xem phải khớp số máy chủ tính sau khi giảm.
  await assert.rejects(buy(first, design, 'TET2027', { blocks: 1, expectedAmountVnd: 28000 }), { messageKey: 'cardPlan.error.quoteChanged' });
  const key = randomUUID();
  const order = await buy(first, design, 'TET2027', { blocks: 1, expectedAmountVnd: 14000, idempotencyKey: key });
  assert.deepEqual([order.status, order.amountVnd, order.discountVnd, order.voucherCode, order.recipients], ['paid', 14000, 14000, 'TET2027', 30]);
  assert.equal((await buy(first, design, 'TET2027', { blocks: 1, idempotencyKey: key })).id, order.id);
  await assert.rejects(buy(first, design, null, { blocks: 1, idempotencyKey: key }), { messageKey: 'cardPlan.error.orderState' });
  assert.equal((await plans.planFor(design)).paidVnd, 14000);
  for (const attempt of [() => plans.previewVoucher(first, randomUUID(), { code: 'TET2027' }), () => buy(first, randomUUID(), 'TET2027')])
    await assert.rejects(attempt(), { messageKey: 'cardPlan.voucher.error.used' });
  await buy(second, randomUUID(), 'TET2027');
  await assert.rejects(buy(third, randomUUID(), 'TET2027'), { messageKey: 'cardPlan.voucher.error.usedUp' });
  assert.equal((await buy(third, randomUUID())).amountVnd, 19000);
  const found = await plans.adminOrders(admin, new URLSearchParams({ q: 'TET2027' }));
  assert.equal(found.items.length, 2);
  assert.match((await plans.adminOrders(admin, new URLSearchParams({ export: 'csv' }))).csv, /"TET2027","14000"/);
});

test('Hai người mua cùng lúc không dùng chung được lượt cuối', async t => {
  const { voucher, buy } = await fixture(t);
  await voucher({ quantity: 1 });
  const results = await Promise.allSettled([buyer(), buyer(), buyer()].map(user => buy(user, randomUUID(), 'TET2027')));
  assert.deepEqual(results.map(result => result.status).sort(), ['fulfilled', 'rejected', 'rejected']);
});

test('Mã theo thời gian, mã tắt và mã không dùng chung với sale', async t => {
  const { plans, clock, voucher, buy } = await fixture(t);
  const user = buyer();
  const preview = code => plans.previewVoucher(user, randomUUID(), { code });
  await voucher({ startsAt: '2026-12-18T04:00:00Z', endsAt: '2026-12-18T05:00:00Z' });
  await assert.rejects(preview('TET2027'), { messageKey: 'cardPlan.voucher.error.notStarted' });
  clock.now += 3_600_000;
  assert.equal((await preview('TET2027')).voucher.percent, 50);
  clock.now += 3_600_000;
  await assert.rejects(preview('TET2027'), { messageKey: 'cardPlan.voucher.error.ended' });
  await assert.rejects(preview('KHONGCO'), { messageKey: 'cardPlan.voucher.error.unknown' });
  await voucher({ code: 'ALONE' });
  await voucher({ code: 'STACK', withSale: true });
  const now = new Date(clock.now).toISOString();
  await plans.changeSale(admin, { action: 'create', expectedRevision: 1, reason: 'scheduled', sale: { name: 'Sale', basePriceVnd: 9000, addonPriceVnd: 4000,
    startsAt: now, endsAt: new Date(clock.now + 3_600_000).toISOString() } });
  await assert.rejects(preview('ALONE'), { messageKey: 'cardPlan.voucher.error.sale' });
  await assert.rejects(buy(user, randomUUID(), 'ALONE'), { messageKey: 'cardPlan.voucher.error.sale' });
  const design = randomUUID();
  assert.equal((await buy(user, design, 'STACK')).amountVnd, 4500);
  // Tiền đợt sale đã giảm không tính phần giảm thêm của mã.
  const [order] = await plans.store.allOrders();
  const { sales: [sale] } = await plans.settings();
  const stats = saleStats(sale, [{ ...order, isTest: false }], new Date(clock.now + 60_000).toISOString());
  assert.deepEqual([stats.total.revenueVnd, stats.total.discountVnd], [4500, 10000]);
});

test('Thử mã quá 20 lần trong 10 phút bị chặn tạm thời', async t => {
  const { plans, clock } = await fixture(t);
  const user = buyer();
  const guess = () => plans.previewVoucher(user, randomUUID(), { code: 'SAI-MA' });
  for (let i = 0; i < 20; i++) await assert.rejects(guess(), { status: 422 });
  await assert.rejects(guess(), { status: 429 });
  clock.now += 600_001;
  await assert.rejects(guess(), { status: 422 });
});

function gateway() {
  const links = new Map();
  let cancels = 0;
  return { links, get cancels() { return cancels; },
    async create({ code, amount }) {
      links.set(code, { amount, state: 'pending' });
      return { checkoutUrl: 'https://pay.payos.vn/web/' + code, providerPaymentId: 'link-' + code };
    },
    async queryStatus({ code }) { return { state: links.get(code).state }; },
    async cancel({ code }) {
      cancels++;
      links.get(code).state = 'closed_unpaid';
      return { state: 'closed_unpaid' };
    } };
}

test('payOS: link thu đúng số tiền đã giảm, đơn chưa trả giữ lượt và trả lại khi đóng', async t => {
  const payos = gateway();
  const { plans, clock, voucher, buy } = await fixture(t, { env: liveEnv, payos });
  await voucher({ quantity: 1 });
  const [first, second] = [buyer(), buyer()];
  const design = randomUUID();
  const order = await buy(first, design, 'TET2027');
  assert.deepEqual([order.status, payos.links.get(order.code).amount], ['pending', 9500]);
  await assert.rejects(buy(second, randomUUID(), 'TET2027'), { messageKey: 'cardPlan.voucher.error.usedUp' });
  await assert.rejects(buy(first, randomUUID(), 'TET2027'), { messageKey: 'cardPlan.voucher.error.held' });
  // Quay lại từ payOS ở cùng thiệp: mã vẫn áp được và nhận lại đúng đơn cũ.
  assert.equal((await plans.previewVoucher(first, design, { code: 'TET2027' })).voucher.code, 'TET2027');
  assert.equal((await buy(first, design, 'TET2027')).id, order.id);
  clock.now += 11 * 60_000;
  assert.equal((await plans.sweepExpiredOrders()).closed, 1);
  const next = await buy(second, randomUUID(), 'TET2027');
  assert.equal((await plans.settleWebhook({ provider: 'payos', success: true, code: next.code, amount: 9500, currency: 'VND', reference: 'bank-1',
    providerPaymentId: 'link-' + next.code })).settled, true);
  assert.equal((await plans.vouchers.adminList(admin)).vouchers[0].status, 'usedUp');
});

test('payOS: thêm hoặc bỏ mã sau khi đã mở link thì hủy link cũ và tạo đơn theo giá mới', async t => {
  const payos = gateway();
  const { plans, voucher, buy } = await fixture(t, { env: liveEnv, payos });
  await voucher();
  const user = buyer();
  const design = randomUUID();
  const full = await buy(user, design);
  assert.equal(full.amountVnd, 19000);
  const discounted = await buy(user, design, 'TET2027');
  assert.notEqual(discounted.id, full.id);
  assert.deepEqual([discounted.amountVnd, payos.cancels, (await plans.store.order(full.id)).status], [9500, 1, 'closed_unpaid']);
  const again = await buy(user, design);
  assert.deepEqual([again.amountVnd, (await plans.store.order(discounted.id)).status], [19000, 'closed_unpaid']);
  // Khách vừa trả đơn cũ thì không tạo đơn mới.
  payos.links.get(again.code).state = 'paid';
  payos.queryStatus = async ({ code, amount, providerPaymentId }) => ({ state: 'paid', provider: 'payos', code, amount, currency: 'VND', reference: 'bank-2', providerPaymentId });
  await assert.rejects(buy(user, design, 'TET2027'), { messageKey: 'cardPlan.error.stale' });
  assert.equal((await plans.planFor(design)).capacity, 20);
});

test('Mã giảm hết tiền: mở gói ngay, không gọi payOS, vẫn trừ lượt', async t => {
  const payos = { create: async () => assert.fail('không được tạo link payOS') };
  const { plans, voucher, buy } = await fixture(t, { env: liveEnv, payos });
  await voucher({ code: 'FREE100', percent: 100, quantity: 1 });
  const user = buyer();
  const design = randomUUID();
  const key = randomUUID();
  const order = await buy(user, design, 'FREE100', { expectedAmountVnd: 0, idempotencyKey: key });
  assert.deepEqual([order.status, order.provider, order.amountVnd, order.discountVnd], ['paid', 'voucher', 0, 19000]);
  assert.equal((await buy(user, design, 'FREE100', { idempotencyKey: key })).id, order.id);
  const plan = await plans.planFor(design);
  assert.deepEqual([plan.capacity, plan.paidVnd], [20, 0]);
  await assert.rejects(buy(buyer(), randomUUID(), 'FREE100'), { messageKey: 'cardPlan.voucher.error.usedUp' });
  assert.equal((await plans.orderStatus(user, order.id)).canRequestRefund, false);
});

test('MySQL chưa chạy migration 051: không hiện ô nhập, mã bị từ chối và đơn thường không đụng cột mới', async () => {
  const statements = [];
  const execute = async sql => {
    statements.push(sql);
    if (/FROM card_plans WHERE id/.test(sql)) return [[{ id: 'p', recipient_capacity: 0, recipients_used: 0, paid_vnd: 0 }]];
    if (/FROM card_plan_settings/.test(sql)) return [[{ revision: 1, payos_pause_id: null }]];
    return [[]];
  };
  const store = new MySqlCardPlanStore({ execute, withTransaction: work => work({ execute }) });
  assert.equal(await store.vouchers.ready(), false);
  const now = '2026-12-18T03:00:00.000Z';
  await store.insertOrder({ id: 'o', code: '1', planId: 'p', designId: 'd', ownerId: 'u', idempotencyKey: 'k', base: true, blocks: 0, recipients: 20,
    amountVnd: 19000, provider: 'payos', isTest: false, status: 'pending', reference: null, createdAt: now, updatedAt: now, paidAt: null, voucherId: null }, 0, 1);
  assert.equal(statements.some(sql => /voucher|discount/.test(sql.replace(/.*schema_migrations.*/, ''))), false);
});
