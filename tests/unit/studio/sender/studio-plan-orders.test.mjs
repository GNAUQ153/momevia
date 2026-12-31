import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { STUDIO_ORDER_STATUSES, buyerOrderStatus, studioOrderQuery } from '../../../../src/shared/studio-page.mjs';
import { JsonCardPlanStore, MySqlCardPlanStore, ownerOrderFilter } from '../../../../src/modules/card-plans/store.mjs';
import { CardPlanService } from '../../../../src/modules/card-plans/service.mjs';
import { JsonDesignRepository } from '../../../../src/modules/designs/json.repository.mjs';
import { STUDIO_PLAN_FILTERS, createStudioViews } from '../../../../web/js/features/studio/studio-views.js';
import { translateUi, vi } from '../../../../web/js/shared/locale.js';
import en from '../../../../web/assets/locales/en.json' with { type: 'json' };

const query = search => studioOrderQuery(new URL('http://local/studio/card-plan-orders?' + search));

function tempDir(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-plan-orders-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('Tham số đơn ở Studio: mặc định mới nhất, chỉ nhận trạng thái và thứ tự đã biết', () => {
  assert.deepEqual(query(''), { page: 1, terms: [], status: '', sort: 'newest' });
  assert.deepEqual(query('status=refunded&sort=oldest&page=2&q=12'), { page: 2, terms: ['12'], status: 'refunded', sort: 'oldest' });
  for (const bad of ['status=cancelled', 'status=PAID', 'sort=price', 'sort=']) {
    assert.throws(() => query(bad), error => error.status === 400 && error.messageKey === 'errors.validation', bad);
  }
  // Giao diện và máy chủ dùng cùng danh sách trạng thái lọc.
  assert.deepEqual([...STUDIO_PLAN_FILTERS], [...STUDIO_ORDER_STATUSES]);
});

test('Trạng thái người mua thấy: hoàn đủ tiền là refunded, cancelled hiện như review', () => {
  assert.equal(buyerOrderStatus({ status: 'paid', amountVnd: 19000, refundVnd: 19000 }), 'refunded');
  assert.equal(buyerOrderStatus({ status: 'paid', amountVnd: 19000, refundVnd: 9000 }), 'paid');
  assert.equal(buyerOrderStatus({ status: 'cancelled', amountVnd: 19000 }), 'review');
  assert.equal(buyerOrderStatus({ status: 'paid', amountVnd: 0, refundVnd: 0 }), 'paid');
});

test('MySQL: lọc trạng thái loại đơn hoàn đủ tiền, review gồm cancelled, sắp xếp hai chiều', async () => {
  assert.deepEqual(ownerOrderFilter(''), { clause: '', values: [] });
  assert.match(ownerOrderFilter('refunded').clause, /^ AND EXISTS \(SELECT 1 FROM card_plan_refund_cases f[\s\S]+f\.refund_vnd=card_plan_orders\.amount_vnd/);
  const review = ownerOrderFilter('review');
  assert.match(review.clause, /^ AND status IN \(\?,\?\) AND NOT EXISTS/);
  assert.deepEqual(review.values, ['review', 'cancelled']);
  assert.deepEqual(ownerOrderFilter('paid').values, ['paid']);

  const calls = [];
  const client = {
    withTransaction: work => work({
      async execute(sql, values) {
        calls.push({ sql, values });
        return sql.includes('COUNT(*)') ? [[{ total: 1 }]] : [[{ id: 'o1' }]];
      },
    }),
  };
  const store = new MySqlCardPlanStore(client);
  await store.ownerHistory('owner-1', { page: 1, terms: ['12'], status: 'review', sort: 'oldest' });
  const [count, page] = calls;
  assert.match(count.sql, /WHERE owner_id=\? AND status IN \(\?,\?\) AND NOT EXISTS[\s\S]+LIKE \? ESCAPE/);
  assert.deepEqual(count.values, ['owner-1', 'review', 'cancelled', '%12%']);
  assert.match(page.sql, /design_id AS designId,[\s\S]+recipients_added AS recipients,provider/);
  assert.match(page.sql, /ORDER BY created_at ASC,id ASC LIMIT/);
  calls.length = 0;
  await store.ownerHistory('owner-1', { page: 1, terms: [] });
  assert.match(calls[1].sql, /ORDER BY created_at DESC,id DESC LIMIT/);
  assert.deepEqual(calls[0].values, ['owner-1']);
});

test('JSON: đơn của chủ thiệp lọc theo trạng thái và đảo thứ tự khi chọn cũ nhất', async t => {
  const file = path.join(tempDir(t), 'card-plans.json');
  const order = (id, status, createdAt, ownerId = 'owner-1') => ({ id, code: id.slice(-3), status, createdAt, ownerId, designId: randomUUID(), amountVnd: 19000 });
  const orders = [order('o-001', 'paid', '2026-12-01T00:00:00.000Z'), order('o-002', 'cancelled', '2026-12-02T00:00:00.000Z'),
    order('o-003', 'review', '2026-12-03T00:00:00.000Z'), order('o-004', 'paid', '2026-12-04T00:00:00.000Z', 'owner-2')];
  fs.writeFileSync(file, JSON.stringify({ settings: null, plans: {}, orders: Object.fromEntries(orders.map(item => [item.id, item])) }));
  const store = new JsonCardPlanStore(file);
  const ids = async options => (await store.ownerHistory('owner-1', { page: 1, terms: [], ...options })).items.map(item => item.id);
  assert.deepEqual(await ids({}), ['o-003', 'o-002', 'o-001']);
  assert.deepEqual(await ids({ sort: 'oldest' }), ['o-001', 'o-002', 'o-003']);
  assert.deepEqual(await ids({ status: 'review' }), ['o-003', 'o-002']);
  assert.deepEqual(await ids({ status: 'paid' }), ['o-001']);
  assert.deepEqual(await ids({ status: 'refunded' }), []);
});

test('Đơn ở Studio kèm tên gói và tên thiệp; thiệp đã xóa hẳn hoặc của người khác không lộ tên', async t => {
  const repository = new JsonDesignRepository(path.join(tempDir(t), 'designs.json'));
  const [mine, trashed, purged, other] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await repository.change(state => {
    state.designs[mine] = { id: mine, ownerId: 'owner-1', title: 'Thiệp Tết' };
    state.designs[trashed] = { id: trashed, ownerId: 'owner-1', title: 'Thiệp cũ', archivedAt: '2026-12-01T00:00:00.000Z' };
    state.designs[purged] = { id: purged, ownerId: 'owner-1', purged: true };
    state.designs[other] = { id: other, ownerId: 'owner-2', title: 'Thiệp người khác' };
  });
  const titles = await repository.titles('owner-1', [mine, trashed, purged, other]);
  assert.deepEqual(titles, [{ id: mine, title: 'Thiệp Tết' }, { id: trashed, title: 'Thiệp cũ' }]);

  const rows = [
    { id: 'a', code: 101, status: 'paid', amountVnd: 19000, createdAt: 't', designId: mine, base: 1, recipients: 20, provider: 'payos' },
    { id: 'b', code: 102, status: 'cancelled', amountVnd: 9000, createdAt: 't', designId: other, base: 0, recipients: 10, provider: 'payos' },
    { id: 'c', code: 103, status: 'paid', amountVnd: 0, createdAt: 't', designId: mine, base: true, recipients: 5, provider: 'grant' },
  ];
  let received;
  const service = new CardPlanService({
    store: { available: async () => true, ownerHistory: async (owner, options) => { received = options; return { items: rows, pagination: {} }; } },
    designs: { titles: async (user, ids) => repository.titles(user.sub, ids) },
  });
  const { items } = await service.ownerHistory({ sub: 'owner-1' }, { page: 1, terms: [], status: 'paid', sort: 'oldest' });
  assert.deepEqual(received, { page: 1, terms: [], status: 'paid', sort: 'oldest' });
  assert.deepEqual(items.map(({ code, status, product, designTitle }) => ({ code, status, product, designTitle })), [
    { code: '101', status: 'paid', product: { kind: 'base', recipients: 20 }, designTitle: 'Thiệp Tết' },
    { code: '102', status: 'review', product: { kind: 'addon', recipients: 10 }, designTitle: null },
    { code: '103', status: 'paid', product: { kind: 'grant', recipients: 5 }, designTitle: 'Thiệp Tết' },
  ]);
  assert.equal(items.some(item => 'designId' in item || 'provider' in item), false);
});

test('Danh sách đơn: tên gói làm tiêu đề, có mã đơn, tên thiệp và khung trống riêng khi đang lọc', () => {
  const views = createStudioViews({ state: { user: { name: 'Tester' } } });
  const html = views.studioPlans({ items: [
    { id: 'a', code: '101', status: 'paid', amountVnd: 19000, refundVnd: 0, createdAt: '2026-12-29T09:15:00.000Z', product: { kind: 'base', recipients: 20 }, designTitle: '<b>Tết</b>' },
    { id: 'b', code: '102', status: 'paid', amountVnd: 9000, refundVnd: 0, createdAt: '2026-12-29T09:15:00.000Z' },
  ] });
  assert.match(html, /<h3 data-studio-item-title>.*studio\.plans\.product\.base/);
  assert.match(html, /class="studio-row__card-title"/);
  assert.match(html, /&lt;b&gt;Tết&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>Tết/);
  // Đơn cũ thiếu số người nhận vẫn hiện mã đơn làm tiêu đề.
  assert.match(html, /<h3 data-studio-item-title><!--[^>]*-->Mã đơn 102/);
  const filtered = views.studioPlans({ items: [] }, { filtered: true });
  assert.match(filtered, /studio\.plans\.filteredEmpty/);
  assert.match(filtered, /data-plan-status=""/);
  assert.match(views.studioPlans({ items: [] }), /studio\.plans\.empty/);

  for (const [locale, dictionary] of Object.entries({ vi, en })) {
    for (const kind of ['base', 'addon', 'grant']) {
      for (const count of [1, 20]) {
        const copy = translateUi(dictionary, locale, 'studio.plans.product.' + kind, { count });
        assert.match(copy, new RegExp(`\\b${count}\\b`), `${locale} ${kind}`);
      }
    }
    for (const key of ['filter.label', 'filter.all', 'sort.label', 'sort.newest', 'sort.oldest', 'code', 'card', 'filteredEmpty', 'clearFilter'])
      assert.ok(dictionary['studio.plans.' + key], `${locale}: ${key}`);
  }
  assert.equal(translateUi(en, 'en', 'studio.plans.product.addon', { count: 10 }), '10 more recipients');
});
