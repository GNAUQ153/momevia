import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  CARD_PLAN_DEFAULTS, cardPlanOrderAmount, cardPlanPricing, cardPlanQuote, cardPlanUsage, saleOffer, validateCardPlanSettings,
} from '../../../web/js/shared/card-plan.js';
import { saleStats } from '../../../src/modules/card-plans/sale-stats.mjs';
import { createCardDesign, studioStickerRef } from '../../../web/js/shared/card-studio/index.js';
import { createDocument } from '../../../web/js/shared/canvas/index.js';
import { JsonDesignRepository } from '../../../src/modules/designs/json.repository.mjs';
import { DesignsService } from '../../../src/modules/designs/designs.service.mjs';
import { CardPlanService, JsonCardPlanStore } from '../../../src/modules/card-plans/index.mjs';
import { createLocalPayOs } from '../../../src/modules/card-plans/local-payos.mjs';
import { confirmRecipient } from '../../../src/modules/gifts/recipients.mjs';

const copy = key => key;
const owner = { sub: '6f2b1d55-4d2a-4c55-9d38-0c5a9e7b3a11', role: 'sender' };
const admin = { sub: '0d6c9a8e-2b0f-4a3b-8f41-1e2f3a4b5c6d', role: 'admin' };
const settings = { ...CARD_PLAN_DEFAULTS, enabled: true };

test('Giá gói: 19.000đ cho 20 người, mỗi 9.000đ thêm 10 người, làm tròn lên theo khối', () => {
  assert.deepEqual(cardPlanQuote(settings, null, 0), { base: true, blocks: 0, amountVnd: 19000, recipients: 20 });
  assert.deepEqual(cardPlanQuote(settings, null, 20), { base: true, blocks: 0, amountVnd: 19000, recipients: 20 });
  assert.deepEqual(cardPlanQuote(settings, null, 21), { base: true, blocks: 1, amountVnd: 28000, recipients: 30 });
  assert.deepEqual(cardPlanQuote(settings, null, 45), { base: true, blocks: 3, amountVnd: 46000, recipients: 50 });
  // Đã có gói 20 lượt, dùng 18: cần thêm 5 thì mua một khối 10 lượt.
  assert.deepEqual(cardPlanQuote(settings, { paid: true, capacity: 20, used: 18 }, 5), { base: false, blocks: 1, amountVnd: 9000, recipients: 10 });
  // Đã đủ lượt vẫn báo giá một khối khi người gửi chủ động mua thêm.
  assert.deepEqual(cardPlanQuote(settings, { paid: true, capacity: 30, used: 0 }, 0), { base: false, blocks: 1, amountVnd: 9000, recipients: 10 });
  assert.throws(() => cardPlanOrderAmount(settings, { base: false, blocks: 0 }));
  assert.throws(() => cardPlanOrderAmount(settings, { base: true, blocks: 101 }));
});

test('Cấu hình gói: chuẩn hóa danh sách khóa, từ chối giá và khóa lạ', () => {
  const value = validateCardPlanSettings({ enabled: true, lockedStickers: ['heart', 'heart', 'bow'], lockedEffects: ['snow'] });
  assert.deepEqual(value.lockedStickers, ['bow', 'heart']);
  assert.equal(value.basePriceVnd, 19000);
  for (const input of [{ basePriceVnd: 500 }, { lockedEffects: ['none'] }, { lockedStickers: ['Bad Id'] }, { extra: 1 }, { enabled: 'yes' }])
    assert.throws(() => validateCardPlanSettings(input), /cardPlan.error.settings/, JSON.stringify(input));
});

function cardDocument(mutate = () => {}) {
  const document = createDocument({ presetId: 'envelope-basic' });
  document.cardStudio = createCardDesign({ mode: 'greeting', copy });
  document.personalization = { version: 1, mode: 'manual' };
  mutate(document);
  return document;
}

test('Nhận diện tính năng khóa: sticker theo mã danh mục, hiệu ứng mở thư, nhạc nền và nhập danh sách', () => {
  const locks = { ...settings, lockedStickers: ['ribbon-heart'], lockedEffects: ['snow'] };
  assert.equal(cardPlanUsage(cardDocument(), locks).needsPlan, false);
  const document = cardDocument(doc => {
    doc.cardStudio.music = { trackId: 'music-happy' };
    doc.cardStudio.openEffect.kind = 'snow';
    doc.cardStudio.envelope.stickers.push({ id: 's1', type: 'sticker', x: 0, y: 0, width: 10, height: 10, rotation: 0,
      props: { sticker: studioStickerRef('ribbon-heart', 3, { width: 64, height: 64, motion: 'none' }) } });
  });
  const usage = cardPlanUsage(document, locks);
  assert.deepEqual([usage.stickers, usage.effects, usage.music, usage.lockedCount], [['ribbon-heart'], ['snow'], true, 3]);
  assert.equal(cardPlanUsage(document, { ...locks, lockMusic: false, lockedEffects: [] }).lockedCount, 1);
  const list = cardDocument(doc => { doc.personalization = { version: 1, mode: 'list', names: [{ row: 2, name: 'An' }, { row: 3, name: 'Bình' }] }; });
  assert.deepEqual([cardPlanUsage(list, settings).needsPlan, cardPlanUsage(list, settings).listCount], [true, 2]);
});

function fixture(t, env = { NODE_ENV: 'test', CARD_PLAN_DEMO_PAYMENT: 'true' }, providers, now) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-card-plan-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repository = new JsonDesignRepository(path.join(root, 'canvas.json'));
  const designs = new DesignsService({ repository, publication: repository,
    config: { giftTtlDays: 365, baseUrl: 'http://fixture.test' }, flags: { read: true, edit: true, publish: true },
    mediaRoot: path.join(root, 'assets'), profile: { mode: 'json', supported: true } });
  const plans = new CardPlanService({ store: new JsonCardPlanStore(path.join(root, 'card-plans.json')), env, providers, designs,
    payOsBudget: { run: work => work(), backoff: async () => {} },
    findDesign: async id => repository.read().designs[id] ?? null, ...(now && { now }) });
  designs.cardPlans = plans;
  t.after(() => plans.close());
  return { designs, plans };
}

async function draft(designs, mutate) {
  const { design } = await designs.create(owner, { source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardMode: 'greeting', mutationId: randomUUID() });
  const document = structuredClone(design.document);
  document.bindings.recipientName.value = 'Lan';
  document.bindings.senderName.value = 'Minh';
  document.bindings.message.value = 'Chúc mừng';
  mutate(document);
  await designs.save(owner, design.id, { expectedRevision: design.revision, mutationId: randomUUID(), title: 'Thiệp', document });
  return designs.get(owner, design.id);
}

const publish = (designs, saved) => designs.publish(owner, { designId: saved.id, expectedRevision: saved.revision,
  expectedDocumentHash: saved.documentHash, idempotencyKey: randomUUID(), access: { open: 'link', send: 'link', read: 'sender' } });

test('Thiếu payOS dừng mua mới, vẫn áp quyền gói và cho gửi bằng tính năng miễn phí', async t => {
  const { designs, plans } = fixture(t, { NODE_ENV: 'test' });
  await plans.saveSettings(admin, { settings: { ...settings }, expectedRevision: 0, reason: 'operational_correction' });
  const config = await plans.publicConfig();
  assert.equal(config.active, true);
  assert.equal(config.purchasePaused, true);
  const saved = await draft(designs, doc => { doc.cardStudio.music = { trackId: 'music-happy' }; });
  assert.equal((await plans.planState(owner, saved.id)).quote, null);
  assert.equal((await designs.preflight(owner, saved.id, { expectedRevision: saved.revision })).canPublish, false);
  await assert.rejects(publish(designs, saved), { code: 'PUBLISH_BLOCKED' });
  await assert.rejects(plans.createOrder(owner, saved.id, { blocks: 0, quoteRevision: 1, idempotencyKey: randomUUID() }),
    { status: 503, messageKey: 'cardPlan.error.paymentUnavailable' });
  assert.equal((await plans.store.allOrders()).length, 0);
  const free = await draft(designs, () => {});
  assert.equal((await publish(designs, free)).gift.cardPlan.freeLimit, settings.freeSelfRecipients);
  const status = await plans.adminSettings(admin);
  assert.ok(status.pauseId);
  await assert.rejects(plans.changePurchases(admin, { paused: false, expectedPauseId: status.pauseId }), { status: 503 });
  await assert.rejects(plans.changePurchases(owner, { paused: false, expectedPauseId: status.pauseId }), { status: 403 });
  await plans.saveSettings(admin, { settings: { ...settings, enabled: false }, expectedRevision: 1, reason: 'operational_correction' });
  const { gift } = await publish(designs, saved);
  assert.equal(gift.cardPlan, undefined);
});

test('Gói theo từng thiệp: bảng mua của thiệp khác nhắc gói đã trả mà chưa gửi, ẩn khi thiệp đó đã gửi hoặc bị xoá', async t => {
  const { designs, plans } = fixture(t);
  await plans.saveSettings(admin, { settings, expectedRevision: 0, reason: 'operational_correction' });
  const music = doc => { doc.cardStudio.music = { trackId: 'music-happy' }; };
  const bought = await draft(designs, music);
  const other = await draft(designs, music);
  assert.deepEqual((await plans.planState(owner, other.id)).spare, []);
  await plans.createOrder(owner, bought.id, { quoteRevision: 1, idempotencyKey: randomUUID(), blocks: 0 });
  assert.deepEqual((await plans.planState(owner, other.id)).spare, [{ designId: bought.id, title: 'Thiệp', remaining: 20 }]);
  // Thiệp đã có gói không cần nhắc; tài khoản khác không thấy gói của người này.
  assert.deepEqual((await plans.planState(owner, bought.id)).spare, []);
  assert.deepEqual(await plans.sparePlans({ ...owner, sub: admin.sub }, other.id), []);
  // Thiệp vào thùng rác: không gợi ý mở nữa; khôi phục thì gợi ý lại.
  await designs.repository.archive(owner.sub, bought.id);
  assert.deepEqual((await plans.planState(owner, other.id)).spare, []);
  await designs.repository.restore(owner.sub, bought.id);
  assert.equal((await plans.planState(owner, other.id)).spare.length, 1);
  // Đã gửi thiệp có gói: gói đã được dùng, không nhắc nữa.
  await publish(designs, await designs.get(owner, bought.id));
  assert.deepEqual((await plans.planState(owner, other.id)).spare, []);
});

test('Nhạc nền bị khóa: chặn khi gửi, mua gói mô phỏng rồi gửi được và gắn gói vào thiệp', async t => {
  const { designs, plans } = fixture(t);
  await plans.saveSettings(admin, { settings, expectedRevision: 0, reason: 'operational_correction' });
  await assert.rejects(plans.saveSettings(admin, { settings, expectedRevision: 0, reason: 'operational_correction' }), error => error.status === 409);
  await assert.rejects(plans.saveSettings(owner, { settings, expectedRevision: 1, reason: 'operational_correction' }), error => error.status === 403);
  const saved = await draft(designs, doc => { doc.cardStudio.music = { trackId: 'music-happy' }; });
  const preflight = await designs.preflight(owner, saved.id, { expectedRevision: saved.revision });
  assert.equal(preflight.canPublish, false);
  assert.equal(preflight.blockers.at(-1).code, 'CARD_PLAN_REQUIRED');
  assert.deepEqual(preflight.blockers.at(-1).quote, { base: true, blocks: 0, amountVnd: 19000, recipients: 20 });
  await assert.rejects(publish(designs, saved), error => error.code === 'PUBLISH_BLOCKED' && error.details[0].code === 'CARD_PLAN_REQUIRED');

  const key = randomUUID();
  const order = await plans.createOrder(owner, saved.id, { quoteRevision: 1, idempotencyKey: key, blocks: 0 });
  assert.deepEqual([order.status, order.amountVnd, order.recipients, order.testPayment], ['paid', 19000, 20, true]);
  assert.equal((await plans.createOrder(owner, saved.id, { quoteRevision: 1, idempotencyKey: key, blocks: 0 })).id, order.id);
  await assert.rejects(plans.createOrder(owner, saved.id, { quoteRevision: 1, idempotencyKey: key, blocks: 2 }), error => error.status === 409);
  await assert.rejects(plans.createOrder({ ...owner, sub: admin.sub }, saved.id, { quoteRevision: 1, idempotencyKey: randomUUID(), blocks: 0 }));

  const state = await plans.planState(owner, saved.id);
  assert.deepEqual(state.plan, { paid: true, capacity: 20, used: 0, remaining: 20 });
  assert.equal(state.quote.base, false);
  const { gift } = await publish(designs, saved);
  assert.deepEqual(gift.cardPlan, { designId: saved.id, freeLimit: 5 });
});

test('Báo giá và preflight khi danh sách vượt số khối hoặc tổng sức chứa của một thiệp', async t => {
  const { designs, plans } = fixture(t);
  const singleSeats = { ...settings, addonRecipients: 1 };
  await plans.saveSettings(admin, { settings: singleSeats, expectedRevision: 0, reason: 'operational_correction' });
  const saved = await draft(designs, doc => {
    doc.personalization = { version: 1, mode: 'list', names: Array.from({ length: 121 }, (_, i) => ({ row: i + 2, name: 'Khách ' + (i + 1) })) };
  });
  assert.equal(cardPlanQuote(singleSeats, null, 120).blocks, 100);
  assert.equal((await plans.planState(owner, saved.id)).quote, null);
  const preflight = await designs.preflight(owner, saved.id, { expectedRevision: saved.revision });
  assert.equal(preflight.canPublish, false);
  assert.equal(preflight.blockers.at(-1).code, 'CARD_PLAN_RECIPIENTS');
  assert.equal(preflight.blockers.at(-1).quote, null);
  await assert.rejects(publish(designs, saved), { code: 'PUBLISH_BLOCKED' });
  assert.equal((await plans.store.allOrders()).length, 0);
  assert.equal(cardPlanQuote(settings, { paid: true, capacity: 990, used: 990 }, 10).recipients, 10);
  assert.equal(cardPlanQuote(settings, { paid: true, capacity: 995, used: 995 }, 1), null);
});

test('Nhập danh sách: cần gói, giữ đúng số lượt khi gửi và từ chối khi vượt sức chứa', async t => {
  const { designs, plans } = fixture(t);
  await plans.saveSettings(admin, { settings, expectedRevision: 0, reason: 'operational_correction' });
  const names = count => Array.from({ length: count }, (_, index) => ({ row: index + 2, name: 'Khách ' + (index + 1) }));
  const saved = await draft(designs, doc => { doc.personalization = { version: 1, mode: 'list', names: names(25) }; });
  const blocked = await designs.preflight(owner, saved.id, { expectedRevision: saved.revision });
  assert.equal(blocked.blockers.at(-1).code, 'CARD_PLAN_RECIPIENTS');
  assert.deepEqual(blocked.blockers.at(-1).quote, { base: true, blocks: 1, amountVnd: 28000, recipients: 30 });
  await plans.createOrder(owner, saved.id, { quoteRevision: 1, idempotencyKey: randomUUID(), blocks: 1 });
  const { gift } = await publish(designs, saved);
  assert.equal(gift.recipients.length, 25);
  assert.deepEqual((await plans.planState(owner, saved.id)).plan, { paid: true, capacity: 30, used: 25, remaining: 5 });
  // Gửi lại cùng danh sách 25 người thì chỉ còn 5 lượt: bị chặn, không trừ thêm lượt.
  await assert.rejects(publish(designs, saved), error => error.code === 'PUBLISH_BLOCKED');
  assert.equal((await plans.planState(owner, saved.id)).plan.used, 25);
});

test('Người nhận tự điền tên: miễn phí 5 lượt, có gói thì giữ lượt của gói và trả lại khi gửi lại cùng mã', async t => {
  const { designs, plans } = fixture(t);
  await plans.saveSettings(admin, { settings, expectedRevision: 0, reason: 'operational_correction' });
  const saved = await draft(designs, doc => { doc.personalization = { version: 1, mode: 'self' }; });
  const { gift } = await publish(designs, saved);
  const token = () => randomUUID().replaceAll('-', '').padEnd(43, 'x').slice(0, 43);
  for (let index = 0; index < 5; index++) {
    const seat = await plans.seatFor(gift, 'unused');
    confirmRecipient(gift, { token: token(), name: 'Người ' + index }, seat.limit);
  }
  const free = await plans.seatFor(gift, token());
  assert.throws(() => confirmRecipient(gift, { token: token(), name: 'Người 6' }, free.limit), error => error.messageKey === 'recipient.error.planFull');

  await plans.createOrder(owner, saved.id, { quoteRevision: 1, idempotencyKey: randomUUID(), blocks: 0 });
  const seat = await plans.seatFor(gift, token());
  assert.equal(seat.limit, 1000);
  assert.equal((await plans.planState(owner, saved.id)).plan.used, 1);
  await seat.release();
  assert.equal((await plans.planState(owner, saved.id)).plan.used, 0);
  assert.equal(await plans.seatFor(gift, gift.recipients[0].token), null);
});

test('payOS: tạo link, chỉ webhook khớp số tiền mới mở gói, gửi lại webhook không cộng lượt hai lần', async t => {
  const env = { NODE_ENV: 'production', PAYMENT_ENABLED: 'true', IDENTITY_STORAGE: 'mysql', DESIGNS_STORAGE: 'mysql',
    PAYMENT_ENV: 'production', PAYMENT_LIVE_ENABLED: 'true', PAYOS_CLIENT_ID: 'client-id', PAYOS_API_KEY: 'api-key-1', PAYOS_CHECKSUM_KEY: 'checksum-1',
    PUBLIC_BASE_URL: 'https://momevia.example' };
  const created = [];
  const providers = { payos: {
    async create(input) { created.push(input); return { checkoutUrl: 'https://pay.payos.vn/web/' + input.code, providerPaymentId: 'link-' + input.code }; },
    async queryStatus() { return { state: 'pending' }; },
  } };
  const { designs, plans } = fixture(t, env, providers);
  assert.equal(plans.paymentMethod(), 'payos');
  await plans.saveSettings(admin, { settings, expectedRevision: 0, reason: 'operational_correction' });
  const saved = await draft(designs, doc => { doc.cardStudio.music = { trackId: 'music-happy' }; });
  const order = await plans.createOrder(owner, saved.id, { quoteRevision: 1, idempotencyKey: randomUUID(), blocks: 0 });
  assert.equal(order.status, 'pending');
  assert.equal(order.checkoutUrl, 'https://pay.payos.vn/web/' + order.code);
  assert.equal(created[0].returnUrl, `https://momevia.example/studio/card-plan/${order.id}`);
  assert.equal(created[0].amount, 19000);
  // Bấm thanh toán lần nữa trong 15 phút dùng lại link cũ.
  assert.equal((await plans.createOrder(owner, saved.id, { quoteRevision: 1, idempotencyKey: randomUUID(), blocks: 0 })).id, order.id);
  await plans.saveSettings(admin, { settings: { ...settings, enabled: false }, expectedRevision: 1, reason: 'operational_correction' });
  const offlineSale = await plans.orderStatus(owner, order.id);
  assert.equal(offlineSale.order.status, 'pending');
  assert.equal(offlineSale.order.checkoutUrl, null);
  assert.equal(created.length, 1);

  const event = { provider: 'payos', code: order.code, amount: 19000, currency: 'VND', reference: 'FT123456', providerPaymentId: 'link-' + order.code, success: true };
  await assert.rejects(plans.settleWebhook({ ...event, amount: 1000 }), error => error.status === 400);
  assert.equal(await plans.settleWebhook({ ...event, code: '123' }), null);
  assert.deepEqual(await plans.settleWebhook(event), { settled: true, replay: false, orderId: order.id });
  assert.deepEqual(await plans.settleWebhook(event), { settled: true, replay: true, orderId: order.id });
  await assert.rejects(plans.settleWebhook({ ...event, reference: 'FT999' }), error => error.status === 409);
  assert.deepEqual((await plans.planState(owner, saved.id)).plan, { paid: true, capacity: 20, used: 0, remaining: 20 });
  assert.equal((await plans.orderStatus(owner, order.id)).order.status, 'paid');

  const page = await plans.adminOrders(admin, new URLSearchParams('status=paid&page=99'));
  assert.equal(page.pagination.page, 1);
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].idempotencyKey, undefined);
  const report = await plans.adminOrders(admin, new URLSearchParams('status=paid&export=csv'));
  assert.equal(report.count, 1);
  assert.ok(report.csv.includes(order.code));
  assert.ok(!report.csv.includes(order.checkoutUrl));
  const grant = await plans.grant(admin, { idempotencyKey: randomUUID(), designId: saved.id, recipients: 10, reason: 'requested_by_user' });
  assert.equal(grant.plan.capacity, 30);
});

test('Báo giá cũ, kể cả thay đổi ngay trước khi ghi, phải được xác nhận lại', async t => {
  const { designs, plans } = fixture(t);
  const update = (value, expectedRevision) => plans.saveSettings(admin, { settings: value, expectedRevision, reason: 'operational_correction' });
  await update(settings, 0);
  const design = await draft(designs, () => {});
  const offer = await plans.planState(owner, design.id);
  const input = { idempotencyKey: randomUUID(), expectedCapacity: 0, blocks: 0 };
  await assert.rejects(plans.createOrder(owner, design.id, input), { status: 409, messageKey: 'cardPlan.error.quoteChanged' });
  // Interleave the admin save after service validation and before storage commits.
  const insert = plans.store.insertOrder.bind(plans.store);
  plans.store.insertOrder = async (...args) => {
    await update({ ...settings, baseRecipients: 23 }, offer.revision);
    return insert(...args);
  };
  await assert.rejects(plans.createOrder(owner, design.id, { ...input, quoteRevision: offer.revision }), { status: 409 });
  assert.equal((await plans.store.allOrders()).length, 0);
  plans.store.insertOrder = insert;
  const current = await plans.planState(owner, design.id);
  assert.equal(current.quote.amountVnd, offer.quote.amountVnd);
  const accepted = { ...input, quoteRevision: current.revision };
  const paid = await plans.createOrder(owner, design.id, accepted);
  assert.equal(paid.recipients, 23);
  await update({ ...settings, basePriceVnd: 24000 }, current.revision);
  assert.equal((await plans.createOrder(owner, design.id, accepted)).id, paid.id);
  assert.equal((await plans.planFor(design.id)).capacity, 23);
});

test('Thiếu cấu hình sau khi mua vẫn gửi thiệp bằng lượt đã trả, có kiểm tra sức chứa', async t => {
  const env = { NODE_ENV: 'test', CARD_PLAN_DEMO_PAYMENT: 'true' };
  const { designs, plans } = fixture(t, env);
  await plans.saveSettings(admin, { settings: { ...settings, baseRecipients: 2 }, expectedRevision: 0, reason: 'operational_correction' });
  const saved = await draft(designs, doc => {
    doc.cardStudio.music = { trackId: 'music-happy' };
    doc.personalization = { version: 1, mode: 'list', names: [{ row: 2, name: 'Lan' }, { row: 3, name: 'Minh' }] };
  });
  const intent = { idempotencyKey: randomUUID(), blocks: 0, expectedCapacity: 0, quoteRevision: 1 };
  const original = await plans.createOrder(owner, saved.id, intent);
  delete env.CARD_PLAN_DEMO_PAYMENT;
  assert.equal((await plans.createOrder(owner, saved.id, intent)).code, original.code);
  assert.equal((await designs.preflight(owner, saved.id, { expectedRevision: saved.revision })).canPublish, true);
  assert.equal((await publish(designs, saved)).gift.recipients.length, 2);
  assert.deepEqual((await plans.planState(owner, saved.id)).plan, { paid: true, capacity: 2, remaining: 0, used: 2 });
  await assert.rejects(publish(designs, saved), { code: 'PUBLISH_BLOCKED' });
  await assert.rejects(plans.createOrder(owner, saved.id, { ...intent, idempotencyKey: randomUUID(), expectedCapacity: 2, blocks: 1 }), { status: 503 });
  assert.equal((await plans.store.allOrders()).length, 1);
});

test('Local payOS is opt-in, sandbox-only and reconciles the original simulated transfer after restart', async () => {
  const env = { CARD_PLAN_LOCAL_PAYOS: 'true', NODE_ENV: 'development', HOST: '127.0.0.1',
    MYSQL_HOST: '127.0.0.1', DESIGNS_STORAGE: 'mysql', PUBLIC_BASE_URL: 'http://localhost:4100',
    PAYMENT_ENV: 'sandbox', PAYMENT_ENABLED: 'true', PAYMENT_LIVE_ENABLED: 'false', TEST_ACCOUNT_ENABLED: 'true' };
  assert.equal(createLocalPayOs({}), null);
  for (const override of [{ HOST: '0.0.0.0' }, { MYSQL_HOST: 'remote.invalid' }, { PAYMENT_ENV: 'production' },
    { PUBLIC_BASE_URL: 'https://example.org' }, { PAYMENT_LIVE_ENABLED: 'true' }, { NODE_ENV: 'production' },
    { RAILWAY_ENVIRONMENT: 'staging' }, { TEST_ACCOUNT_ENABLED: 'false' }]) {
    assert.throws(() => createLocalPayOs({ ...env, ...override }));
  }
  const start = 1800000000000;
  const first = createLocalPayOs(env, () => start);
  const order = { code: '12345678901', amount: 19000 };
  Object.assign(order, await first.create(order));
  assert.equal(order.checkoutUrl, null);
  assert.equal((await first.queryStatus(order)).state, 'pending');
  const second = createLocalPayOs(env, () => start + 12000);
  const paid = await second.queryStatus(order);
  assert.equal(paid.state, 'paid');
  assert.equal(paid.amount, order.amount);
  assert.deepEqual(await second.queryStatus(order), paid);
  assert.equal((await second.queryStatus({ ...order, amount: 38000 })).state, 'terminal_review');
  assert.equal((await second.queryStatus({ ...order, code: '99999999999' })).state, 'terminal_review');
  assert.equal((await second.queryStatus({ ...order, providerPaymentId: null })).state, 'terminal_review');
});

const saleRecord = (overrides = {}) => ({ id: '0b6f3b6e-1c2d-4e5f-8a9b-0c1d2e3f4a5b', name: 'Sale Noel', basePriceVnd: 9000, addonPriceVnd: 5000,
  listBasePriceVnd: 19000, listAddonPriceVnd: 9000, startsAt: '2026-12-10T00:00:00.000Z', endsAt: '2026-12-20T00:00:00.000Z',
  createdAt: '2026-12-09T00:00:00.000Z', ...overrides });

test('Flash Sale chỉ giảm phí thêm không quảng cáo giảm giá gói và thẻ đã mua chỉ hiện ưu đãi mua thêm', () => {
  const sale = cardPlanPricing({ ...settings, sales: [saleRecord({ basePriceVnd: 19000, addonPriceVnd: 4000 })] },
    Date.parse('2026-12-15T00:00:00Z')).sale;
  assert.equal(sale.percent, 56);
  assert.deepEqual(saleOffer(sale), { addon: true, price: 4000, list: 9000, percent: 56 });
  assert.equal(saleOffer(saleRecord(), true).percent, 44);
  assert.equal(saleOffer(saleRecord({ addonPriceVnd: 9000 }), true), null);
  assert.equal(saleOffer(saleRecord()).percent, 53);
  assert.equal(saleOffer(saleRecord({ basePriceVnd: 999000, listBasePriceVnd: 1000000 })).percent, 0);
});

test('Hiệu ứng nền trùng tên với hiệu ứng mở không thuộc phạm vi khóa', () => {
  const { cardStudio } = cardDocument();
  cardStudio.openEffect.kind = 'none';
  cardStudio.backgroundEffect = { kinds: ['fireflies'] };
  const limits = { ...settings, lockedEffects: ['fireflies'] };
  assert.equal(cardPlanUsage({ cardStudio }, limits).needsPlan, false);
  cardStudio.openEffect.kind = 'fireflies';
  assert.equal(cardPlanUsage({ cardStudio }, limits).needsPlan, true);
});

test('Đợt sale: giá sale chỉ áp dụng trong khung giờ, không cao hơn giá thường và không chồng giờ', () => {
  const value = validateCardPlanSettings({ ...settings, sales: [saleRecord()] });
  const during = cardPlanPricing(value, Date.parse('2026-12-15T00:00:00Z'));
  assert.equal(during.settings.basePriceVnd, 9000);
  assert.equal(during.settings.addonPriceVnd, 5000);
  assert.equal(during.sale.percent, 53);
  assert.equal(during.sale.listBasePriceVnd, 19000);
  assert.deepEqual(cardPlanQuote(during.settings, null, 21), { base: true, blocks: 1, amountVnd: 14000, recipients: 30 });
  // Ngoài khung giờ (kể cả đúng lúc kết thúc) dùng giá thường.
  for (const at of ['2026-12-09T23:59:59Z', '2026-12-20T00:00:00Z']) {
    const outside = cardPlanPricing(value, Date.parse(at));
    assert.equal(outside.sale, null);
    assert.equal(outside.settings.basePriceVnd, 19000);
  }
  // Giá thường hạ thấp hơn giá sale: người mua trả mức thấp hơn.
  assert.equal(cardPlanPricing({ ...value, basePriceVnd: 8000 }, Date.parse('2026-12-15T00:00:00Z')).settings.basePriceVnd, 8000);
  const second = saleRecord({ id: '1b6f3b6e-1c2d-4e5f-8a9b-0c1d2e3f4a5b', startsAt: '2026-12-19T00:00:00.000Z', endsAt: '2026-12-25T00:00:00.000Z' });
  assert.throws(() => validateCardPlanSettings({ ...settings, sales: [saleRecord(), second] }), /saleOverlap/);
  for (const bad of [{ endsAt: '2026-12-09T00:00:00.000Z' }, { endsAt: '2027-04-01T00:00:00.000Z' }, { name: '<b>' }, { name: '' },
    { basePriceVnd: 500 }, { startsAt: 'ngày mai' }, { extra: 1 }]) {
    assert.throws(() => validateCardPlanSettings({ ...settings, sales: [saleRecord(bad)] }), /cardPlan\.error/, JSON.stringify(bad));
  }
});

test('Thống kê đợt sale: doanh thu thực, tiền đã giảm, tỉ lệ thanh toán và so sánh trước đợt', () => {
  const order = (createdAt, status, base, blocks, amountVnd, ownerId, extra = {}) => ({ createdAt, status, base, blocks, amountVnd, ownerId,
    recipients: (base ? 20 : 0) + blocks * 10, provider: 'payos', isTest: false, refundVnd: 0, ...extra });
  const stats = saleStats(saleRecord(), [
    order('2026-12-09T12:00:00.000Z', 'paid', true, 0, 19000, 'a'),
    order('2026-12-10T01:00:00.000Z', 'paid', true, 0, 9000, 'b'),
    order('2026-12-10T18:00:00.000Z', 'paid', true, 1, 14000, 'c', { refundVnd: 14000 }),
    order('2026-12-11T02:00:00.000Z', 'pending', true, 0, 9000, 'd'),
    order('2026-12-11T03:00:00.000Z', 'paid', true, 0, 9000, 'e', { isTest: true }),
  ], '2026-12-12T00:00:00.000Z');
  assert.equal(stats.status, 'active');
  assert.deepEqual([stats.total.orders, stats.total.paid, stats.total.buyers], [3, 2, 2]);
  assert.deepEqual([stats.total.grossVnd, stats.total.refundedVnd, stats.total.revenueVnd, stats.total.discountVnd], [23000, 14000, 9000, 24000]);
  assert.equal(stats.total.conversion, 66.7);
  assert.deepEqual([stats.previous.paid, stats.previous.revenueVnd], [1, 19000]);
  // 18:00 UTC ngày 10 là ngày 11 theo giờ Việt Nam.
  assert.deepEqual(stats.daily.map(day => [day.day, day.orders]), [['2026-12-10', 1], ['2026-12-11', 2]]);
});

test('Admin lên lịch, kết thúc sale; đơn tính theo giá lúc tạo và báo đổi giá khi sale vừa bắt đầu', async t => {
  let clock = Date.parse('2026-12-10T03:00:00Z');
  const { designs, plans } = fixture(t, undefined, undefined, () => clock);
  await plans.saveSettings(admin, { settings: { ...settings }, expectedRevision: 0, reason: 'operational_correction' });
  const saved = await draft(designs, doc => { doc.cardStudio.music = { trackId: 'music-happy' }; });
  const before = await plans.planState(owner, saved.id);
  assert.equal(before.sale, null);
  assert.equal(before.quote.amountVnd, 19000);
  let view = await plans.changeSale(admin, { action: 'create', reason: 'scheduled', expectedRevision: 1,
    sale: { name: 'Sale Noel', basePriceVnd: 9000, addonPriceVnd: 5000, startsAt: '2026-12-10T04:00:00Z', endsAt: '2026-12-20T00:00:00Z' } });
  assert.equal(view.sales[0].status, 'scheduled');
  const upcoming = await plans.publicConfig();
  assert.equal(upcoming.serverNow, new Date(clock).toISOString());
  assert.equal(upcoming.nextChangeAt, view.sales[0].startsAt);
  assert.equal(upcoming.sale, null);
  assert.equal(upcoming.settings.sales, undefined);
  await assert.rejects(plans.changeSale(admin, { action: 'create', reason: 'scheduled', expectedRevision: view.revision,
    sale: { name: 'Trùng', basePriceVnd: 9000, addonPriceVnd: 5000, startsAt: '2026-12-15T00:00:00Z', endsAt: '2026-12-25T00:00:00Z' } }),
  { status: 422, messageKey: 'cardPlan.error.saleOverlap' });
  await assert.rejects(plans.changeSale(admin, { action: 'create', reason: 'scheduled', expectedRevision: view.revision,
    sale: { name: 'Cao hơn', basePriceVnd: 20000, addonPriceVnd: 5000, startsAt: '2026-12-21T00:00:00Z', endsAt: '2026-12-25T00:00:00Z' } }),
  { status: 422, messageKey: 'cardPlan.error.salePrice' });
  // Lưu giá/khóa không làm mất đợt sale.
  await plans.saveSettings(admin, { settings: { ...settings, sales: [] }, expectedRevision: view.revision, reason: 'operational_correction' });
  assert.equal((await plans.adminSales(admin)).sales.length, 1);
  // Người mua mở báo giá trước giờ sale, sale bắt đầu rồi mới bấm thanh toán: phải xem lại giá.
  const offer = await plans.planState(owner, saved.id);
  clock = Date.parse('2026-12-10T05:00:00Z');
  await assert.rejects(plans.createOrder(owner, saved.id, { idempotencyKey: randomUUID(), blocks: 0, quoteRevision: offer.revision,
    expectedAmountVnd: offer.quote.amountVnd }), { status: 409, messageKey: 'cardPlan.error.quoteChanged' });
  const during = await plans.planState(owner, saved.id);
  assert.equal(during.sale.percent, 53);
  assert.equal(during.quote.amountVnd, 9000);
  assert.equal(during.nextChangeAt, during.sale.endsAt);
  assert.equal((await plans.publicConfig()).nextChangeAt, during.sale.endsAt);
  assert.equal(during.settings.sales, undefined);
  assert.equal((await plans.publicConfig()).sale.basePriceVnd, 9000);
  const order = await plans.createOrder(owner, saved.id, { idempotencyKey: randomUUID(), blocks: 0, quoteRevision: during.revision,
    expectedAmountVnd: 9000 });
  assert.deepEqual([order.status, order.amountVnd], ['paid', 9000]);
  view = await plans.adminSales(admin);
  assert.equal(view.sales[0].status, 'active');
  assert.equal(view.sales[0].stats.total.discountVnd, 0, 'Đơn thử (demo) không tính vào thống kê tiền thật');
  await assert.rejects(plans.changeSale(admin, { action: 'update', id: view.sales[0].id, reason: 'scheduled', expectedRevision: view.revision,
    sale: { basePriceVnd: 5000, endsAt: '2026-12-21T00:00:00Z' } }), { status: 409, messageKey: 'cardPlan.error.saleLocked' });
  await assert.rejects(plans.changeSale(admin, { action: 'delete', id: view.sales[0].id, reason: 'scheduled', expectedRevision: view.revision }),
    { status: 409, messageKey: 'cardPlan.error.saleLocked' });
  view = await plans.changeSale(admin, { action: 'end', id: view.sales[0].id, reason: 'scheduled', expectedRevision: view.revision });
  assert.equal(view.sales[0].status, 'ended');
  assert.equal((await plans.publicConfig()).sale, null);
  assert.equal((await plans.publicConfig()).settings.basePriceVnd, 19000);
  await assert.rejects(plans.changeSale({ ...owner }, { action: 'end', id: view.sales[0].id, reason: 'scheduled', expectedRevision: view.revision }),
    error => error.status === 403);
});

test('payOS: link hết hạn sau 10 phút, máy chủ hủy link còn mở và đóng đơn chưa thanh toán, đơn đã trả vẫn mở gói', async t => {
  const env = { NODE_ENV: 'production', PAYMENT_ENABLED: 'true', IDENTITY_STORAGE: 'mysql', DESIGNS_STORAGE: 'mysql',
    PAYMENT_ENV: 'production', PAYMENT_LIVE_ENABLED: 'true', PAYOS_CLIENT_ID: 'client-id', PAYOS_API_KEY: 'api-key-1', PAYOS_CHECKSUM_KEY: 'checksum-1',
    PUBLIC_BASE_URL: 'https://momevia.example' };
  let clock = Date.parse('2026-12-15T08:00:00.000Z');
  const created = [];
  const cancelled = [];
  let status = () => ({ state: 'pending' });
  const providers = { payos: {
    async create(input) { created.push(input); return { checkoutUrl: 'https://pay.payos.vn/web/' + input.code, providerPaymentId: 'link-' + input.code }; },
    async queryStatus(request) { return status(request); },
    async cancel(request) { cancelled.push(request.code); return { state: 'closed_unpaid' }; },
  } };
  const { designs, plans } = fixture(t, env, providers, () => clock);
  // Mỗi lượt kiểm tra trong bài chạy ngay, không chờ khoảng nghỉ 8 giây giữa hai lần hỏi payOS.
  plans.reconcileLimiter.consume = () => true;
  await plans.saveSettings(admin, { settings, expectedRevision: 0, reason: 'operational_correction' });
  const saved = await draft(designs, doc => { doc.cardStudio.music = { trackId: 'music-happy' }; });
  const buy = () => plans.createOrder(owner, saved.id, { quoteRevision: 1, idempotencyKey: randomUUID(), blocks: 0 });
  const order = await buy();
  // Link payOS hết hạn đúng 10 phút sau khi tạo đơn; trang đơn hiện giờ hết hạn.
  assert.equal(created[0].expiredAt, Math.floor(clock / 1000) + 600);
  assert.equal(order.expiresAt, '2026-12-15T08:10:00.000Z');
  clock += 9 * 60_000;
  assert.deepEqual(await plans.sweepExpiredOrders(), { checked: 0, closed: 0 });
  assert.ok((await plans.orderStatus(owner, order.id)).order.checkoutUrl);

  // Quá 10 phút: không đưa link cũ nữa, payOS vẫn để link mở thì máy chủ hủy link rồi đóng đơn.
  clock += 61_000;
  assert.deepEqual(await plans.sweepExpiredOrders(), { checked: 1, closed: 1 });
  assert.deepEqual(cancelled, [order.code]);
  const closed = await plans.orderStatus(owner, order.id);
  assert.equal(closed.order.status, 'closed_unpaid');
  assert.equal(closed.order.checkoutUrl, null);
  assert.equal(closed.order.expiresAt, undefined);

  // Mua lại tạo đơn mới với link mới.
  const next = await buy();
  assert.notEqual(next.id, order.id);
  assert.equal(created.length, 2);

  // payOS chậm khi dọn đơn: không tạm dừng bán gói, đơn giữ nguyên để lượt sau hỏi lại.
  clock += 11 * 60_000;
  status = () => { throw Object.assign(new Error('payOS timeout'), { providerUnavailable: true }); };
  assert.deepEqual(await plans.sweepExpiredOrders(), { checked: 1, closed: 0 });
  assert.equal((await plans.state()).purchasePaused, false);
  assert.equal((await plans.store.order(next.id)).status, 'pending');

  // Tiền về ngay trước hạn nhưng lỡ webhook: lượt dọn đơn mở gói thay vì đóng đơn.
  status = request => ({ state: 'paid', provider: 'payos', code: request.code, amount: request.amount, currency: 'VND',
    reference: 'FT20261215', providerPaymentId: 'link-' + request.code });
  assert.deepEqual(await plans.sweepExpiredOrders(), { checked: 1, closed: 0 });
  assert.equal((await plans.store.order(next.id)).status, 'paid');
  assert.deepEqual(cancelled, [order.code]);
  assert.deepEqual((await plans.planState(owner, saved.id)).plan, { paid: true, capacity: 20, used: 0, remaining: 20 });
});
