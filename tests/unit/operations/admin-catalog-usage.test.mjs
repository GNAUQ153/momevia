import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { createCardDesign, studioStickerRef } from '../../../web/js/shared/card-studio/index.js';
import { designCatalogUses, rankCatalogUsage } from '../../../src/modules/card-plans/catalog-usage.mjs';
import { createCardPlanAdmin } from '../../../src/modules/card-plans/admin-data.mjs';
import { mountAdminDashboard } from '../../../web/js/pages/admin/admin-dashboard.js';

const item = (kind, id, extra = {}) => ({ kind, id, draft: { name: { vi: 'Bản nháp ' + id, en: 'Draft ' + id }, topics: [] },
  published: { name: { vi: 'Tên ' + id, en: 'Name ' + id }, topics: [], ...extra } });
const catalog = [
  item('set', 'cherry-post', { topics: ['love', 'spring'] }),
  item('set', 'my-set', { topics: ['love'] }),
  item('sticker', 'cherry'), item('sticker', 'daisy'), item('sticker', 'heart-stamp'), item('sticker', 'postmark'), item('sticker', 'badge'),
  item('resource', 'pattern-gingham', { resourceType: 'pattern' }),
  item('topic', 'love'), item('topic', 'spring'),
];

test('Mục kho của một thiết kế: bộ mẫu dựng sẵn, bộ trong kho, sticker kho và tài nguyên', () => {
  const builtin = createCardDesign({ templateId: 'cherry-post', copy: key => key });
  const uses = designCatalogUses(builtin);
  assert.deepEqual([...uses.set], ['cherry-post']);
  assert.ok(uses.sticker.has('cherry') && uses.sticker.has('daisy'));
  assert.ok(uses.resource.has('pattern-gingham'));
  // Lựa chọn mặc định (không hoa văn, phông thường) không phải mục kho.
  assert.equal([...uses.resource].some(id => id === null || id === 'pattern-none'), false);

  const authored = createCardDesign({ copy: key => key });
  authored.templateId = 'catalog-set:my-set:3';
  authored.card.elements.push({ id: 'e1', type: 'sticker', props: { sticker: studioStickerRef('badge', 2, { width: 120, height: 120, motion: 'none' }) } });
  const managed = designCatalogUses(authored);
  assert.deepEqual([...managed.set], ['my-set']);
  assert.ok(managed.sticker.has('badge'));

  // Thiệp trắng, thiệp cũ không có Card Studio hoặc dữ liệu hỏng không làm lỗi phép đếm.
  assert.equal(designCatalogUses(createCardDesign({ copy: key => key })).set.size, 0);
  for (const broken of [null, undefined, 'x', {}, { templateId: 'catalog-set:bad', card: null }]) {
    const empty = designCatalogUses(broken);
    assert.equal(empty.set.size + empty.sticker.size + empty.resource.size, 0);
  }
});

test('Xếp hạng mục dùng nhiều nhất: mỗi thiệp tính một lần, chủ đề theo bộ thiết kế, mục đã gỡ và giới hạn 10', () => {
  const cherry = () => createCardDesign({ templateId: 'cherry-post', copy: key => key });
  const repeated = cherry();
  // Cùng một sticker dán hai lần trong một thiệp vẫn chỉ tính một thiệp.
  repeated.card.elements.push({ id: 'e2', type: 'sticker', props: { sticker: 'cherry' } });
  const authored = createCardDesign({ copy: key => key });
  authored.templateId = 'catalog-set:gone-set:1';
  const result = rankCatalogUsage([cherry(), repeated, authored, null], catalog);

  assert.equal(result.gifts, 4);
  assert.deepEqual(result.set.map(({ id, count, removed }) => [id, count, removed]), [['cherry-post', 2, false], ['gone-set', 1, true]]);
  assert.deepEqual(result.set[0].name, { vi: 'Tên cherry-post', en: 'Name cherry-post' });
  assert.equal(result.set[1].name, null);
  assert.equal(result.sticker.find(row => row.id === 'cherry').count, 2);
  assert.deepEqual(result.resource.find(row => row.id === 'pattern-gingham'), {
    id: 'pattern-gingham', count: 2, name: { vi: 'Tên pattern-gingham', en: 'Name pattern-gingham' }, resourceType: 'pattern', removed: false });
  // Bộ đã gỡ khỏi kho không có chủ đề; hai thiệp cherry-post góp vào "love" và "spring".
  assert.deepEqual(result.topic.map(({ id, count }) => [id, count]), [['love', 2], ['spring', 2]]);

  // Bằng số thì xếp theo mã cho ổn định; chỉ giữ 10 mục đầu.
  const many = Array.from({ length: 12 }, (_, index) => {
    const design = createCardDesign({ copy: key => key });
    design.templateId = 'catalog-set:set-' + String(index).padStart(2, '0') + ':1';
    return design;
  });
  const top = rankCatalogUsage(many, []);
  assert.equal(top.set.length, 10);
  assert.deepEqual(top.set.slice(0, 2).map(row => row.id), ['set-00', 'set-01']);
});

test('API top mục dùng nhiều nhất: chỉ Admin, đọc thiệp đã gửi một lần trong 10 phút', async () => {
  let clock = Date.parse('2026-12-28T10:00:00.000Z');
  let reads = 0;
  const gift = design => ({ result: { gift: { documentSnapshot: { cardStudio: design } } } });
  const admin = createCardPlanAdmin({
    service: {}, store: {}, env: {}, now: () => clock,
    designsRepository: { read: () => ({ publications: {
      a: gift(createCardDesign({ templateId: 'cherry-post', copy: key => key })),
      b: gift(createCardDesign({ templateId: 'cherry-post', copy: key => key })),
      c: { result: { gift: { documentSnapshot: { elements: [] } } } },
    } }) },
    catalog: { usageItems: async () => { reads++; return catalog; } },
  });
  const actor = { sub: 'admin-1', role: 'admin' };
  await assert.rejects(admin.catalogUsage({ sub: 'u1', role: 'user' }), { status: 403 });
  await assert.rejects(admin.catalogUsage(null), { status: 401 });

  const [first, same] = await Promise.all([admin.catalogUsage(actor), admin.catalogUsage(actor)]);
  assert.equal(reads, 1);
  assert.equal(first, same);
  assert.equal(first.gifts, 3);
  assert.equal(first.computedAt, '2026-12-28T10:00:00.000Z');
  assert.deepEqual(first.set.map(({ id, count }) => [id, count]), [['cherry-post', 2]]);

  clock += 9 * 60_000;
  await admin.catalogUsage(actor);
  assert.equal(reads, 1);
  clock += 2 * 60_000;
  assert.equal((await admin.catalogUsage(actor)).computedAt, '2026-12-28T10:11:00.000Z');
  assert.equal(reads, 2);
});

test('Tổng quan quản trị: khung Dùng nhiều nhất có 4 nhóm, thanh ngang và liên kết tới kho', async context => {
  const { window } = new JSDOM('<!doctype html><body><main id="host"></main></body>', { url: 'https://momevia.test/admin' });
  const keys = ['document', 'location', 'history', 'AbortController', 'AbortSignal'];
  const previous = Object.fromEntries(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, { document: window.document, location: window.location, history: window.history,
    AbortController: window.AbortController, AbortSignal: window.AbortSignal });
  context.after(() => {
    window.close();
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const usage = rankCatalogUsage([
    createCardDesign({ templateId: 'cherry-post', copy: key => key }),
    createCardDesign({ templateId: 'cherry-post', copy: key => key }),
    Object.assign(createCardDesign({ copy: key => key }), { templateId: 'catalog-set:my-set:1' }),
    Object.assign(createCardDesign({ copy: key => key }), { templateId: 'catalog-set:gone-set:1' }),
  ], catalog);
  usage.computedAt = '2026-12-28T03:05:00.000Z';
  const requests = [];
  const api = { get: async path => {
    requests.push(path);
    if (path.includes('catalog-usage')) return usage;
    if (path.startsWith('/auth/')) return { accounts: 3, support: 0, queues: {}, catalog: null };
    throw new Error('offline');
  } };
  const host = window.document.getElementById('host');
  const view = mountAdminDashboard(host, { api });
  await view.ready;
  await wait(0);
  assert.equal(requests.filter(path => path.includes('catalog-usage')).length, 1);

  const panel = host.querySelector('[data-usage]');
  assert.match(panel.querySelector('h2').textContent, /Dùng nhiều nhất/);
  assert.deepEqual([...panel.querySelectorAll('[data-usage-kind]')].map(button => button.getAttribute('aria-pressed')), ['true', 'false', 'false', 'false']);
  const rows = [...panel.querySelectorAll('.admin-usage__row')];
  assert.equal(rows.length, 3);
  assert.equal(rows[0].querySelector('a').textContent, 'Tên cherry-post');
  assert.equal(rows[0].querySelector('a').getAttribute('href'), '/admin/studio-catalog?kind=set&q=cherry-post');
  assert.match(rows[0].querySelector('.admin-usage__value').textContent, /2 thiệp[\s\S]*50% thiệp đã gửi/);
  assert.equal(rows[0].querySelector('.admin-usage__bar').style.getPropertyValue('--value'), '1.0000');
  assert.equal(rows[1].querySelector('.admin-usage__bar').style.getPropertyValue('--value'), '0.5000');
  // Bằng số thiệp thì xếp theo mã. Bộ đã gỡ khỏi kho: hiện mã, không có liên kết.
  assert.equal(rows[1].querySelector('a'), null);
  assert.match(rows[1].textContent, /gone-set[\s\S]*Đã gỡ khỏi kho/);
  assert.equal(rows[2].querySelector('a').textContent, 'Tên my-set');
  assert.match(panel.querySelector('.admin-usage__note').textContent, /Tính trên 4 thiệp đã gửi, cập nhật lúc 10:05/);

  // Chuyển nhóm chỉ vẽ lại khung này, nút vẫn giữ nguyên để không mất focus.
  const topicButton = panel.querySelector('[data-usage-kind="topic"]');
  topicButton.click();
  assert.equal(host.querySelector('[data-usage-kind="topic"]'), topicButton);
  assert.equal(topicButton.getAttribute('aria-pressed'), 'true');
  assert.deepEqual([...panel.querySelectorAll('.admin-usage__row a')].map(link => link.textContent), ['Tên love', 'Tên spring']);
  assert.match(panel.querySelector('.admin-usage__note').textContent, /Chủ đề lấy theo bộ thiết kế/);
  panel.querySelector('[data-usage-kind="resource"]').click();
  const pattern = [...panel.querySelectorAll('.admin-usage__row')].find(row => row.textContent.includes('Tên pattern-gingham'));
  assert.match(pattern.textContent, /Hoa văn/);
  view.dispose();
});
