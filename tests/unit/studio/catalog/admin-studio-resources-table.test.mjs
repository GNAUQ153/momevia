import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { JSDOM } from 'jsdom';

// Bảng tài nguyên Card Studio trong admin: tab loại kèm số đếm, bảng phẳng, huy hiệu trạng thái,
// sắp xếp theo cột, chọn số dòng, phân trang có số trang và giữ cách xem trên URL.
function fixture(context, url = 'https://momevia.test/admin/studio-resources') {
  const { window } = new JSDOM('<!doctype html><body><main id="host"></main></body>', { url });
  const keys = ['document', 'location', 'history', 'AbortController', 'AbortSignal', 'getSelection', 'matchMedia', 'CSS'];
  const previous = Object.fromEntries(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, {
    document: window.document, location: window.location, history: window.history,
    AbortController: window.AbortController, AbortSignal: window.AbortSignal,
    getSelection: () => window.getSelection(), matchMedia: () => ({ matches: true }), CSS: { escape: value => value },
  });
  context.after(() => {
    window.close();
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const requests = [];
  const item = (id, extra = {}) => {
    const draft = { name: { vi: 'Tài nguyên ' + id, en: 'Resource ' + id }, description: { vi: '', en: '' }, resourceType: 'font',
      definition: { token: 'missing-' + id }, order: 1 };
    return { id, kind: 'resource', revision: 1, publishedRevision: 1, status: 'published', draft, published: draft, ...extra };
  };
  const changed = item('font-new', { revision: 3, updatedAt: '2026-12-31T03:00:00.000Z' });
  changed.draft = { ...changed.draft, name: { vi: 'Tên mới', en: 'New name' } };
  const api = {
    get: async path => {
      const parsed = new URL(path, 'https://momevia.test/api');
      if (parsed.pathname.endsWith('/auth/admin/capabilities')) return { auditReasonCodes: ['operational_correction'] };
      const query = parsed.searchParams;
      requests.push(Object.fromEntries(query));
      const size = Number(query.get('size'));
      return {
        items: [item('font-a'), item('font-b', { status: 'hidden' }), item('font-c', { status: 'draft', publishedRevision: null, published: null }), changed],
        pagination: { page: Number(query.get('page')), pageSize: size, total: 240, totalPages: Math.ceil(240 / size) },
        typeCounts: { all: 240, background: 22, pattern: 19, frame: 5, font: 65, music: 50, sfx: 50, effect: 29 },
        storage: { available: true },
      };
    },
    post: async () => ({}),
  };
  const host = window.document.getElementById('host');
  return { window, host, requests, api };
}

async function mount(context, url) {
  const setup = fixture(context, url);
  const { mountAdminStudioResources } = await import('../../../../web/js/pages/admin/admin-studio-resources.js');
  const view = mountAdminStudioResources(setup.host, { api: setup.api });
  context.after(() => view.dispose());
  await view.ready;
  return setup;
}

test('Tài nguyên quản trị: tab loại có số đếm, huy hiệu trạng thái, phiên bản gọn và phân trang đầy đủ', async context => {
  const { host, requests, window } = await mount(context);
  assert.deepEqual(requests.at(-1), { kind: 'resource', page: '1', size: '25' });
  assert.deepEqual([...host.querySelectorAll('[data-type-count]')].map(node => node.textContent), ['240', '22', '19', '5', '65', '50', '50', '29']);
  assert.equal(host.querySelector('[data-resource-type=""]').getAttribute('aria-pressed'), 'true');
  assert.match(host.querySelector('[data-resource-total]').textContent, /1–4 trên 240 tài nguyên/);
  const state = id => host.querySelector(`.admin-resource-row:has([data-resource-sample="${id}"]) .resource-state-cell`);
  assert.ok(state('font-a').querySelector('.admin-status--active'));
  assert.ok(state('font-b').querySelector('.admin-status--review'));
  assert.equal(state('font-c').querySelector('.admin-status').className, 'admin-status');
  assert.match(state('font-new').textContent, /v3/);
  assert.match(state('font-new').textContent, /Có chỉnh sửa chưa công bố/);
  assert.doesNotMatch(state('font-a').textContent, /chưa công bố/);
  // Bảng phẳng: không còn bảng thẻ cũ; có cột Loại khi xem tất cả.
  assert.equal(host.querySelectorAll('.admin-resource-compare__row').length, 0);
  assert.ok(host.querySelector('thead .resource-type-cell'));
  const pager = host.querySelector('.admin-resource-pager');
  assert.deepEqual([...pager.querySelectorAll('.admin-pager__page')].map(node => node.textContent), ['1', '2', '3', '4', '10']);
  assert.equal(pager.querySelector('.is-first').disabled, true);
  assert.equal(pager.querySelector('.is-last').dataset.resourcePage, '10');
  assert.equal(pager.querySelector('[data-resource-jump] input').max, '10');

  host.querySelector('[data-resource-type="font"]').click();
  await wait(0);
  assert.equal(requests.at(-1).resourceType, 'font');
  assert.equal(host.querySelector('thead .resource-type-cell'), null, 'Đang lọc một loại thì bỏ cột Loại');
  host.querySelector('[data-resource-sort="name"]').click();
  await wait(0);
  assert.equal(requests.at(-1).sort, 'name-asc');
  assert.equal(host.querySelector('thead .resource-name-cell').getAttribute('aria-sort'), 'ascending');
  const size = host.querySelector('[data-resource-size]');
  size.value = '50';
  size.dispatchEvent(new window.Event('change', { bubbles: true }));
  await wait(0);
  assert.deepEqual(requests.at(-1), { kind: 'resource', page: '1', size: '50', resourceType: 'font', sort: 'name-asc' });
  const jump = host.querySelector('[data-resource-jump]');
  jump.elements.page.value = '4';
  jump.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await wait(0);
  assert.equal(requests.at(-1).page, '4');
  assert.deepEqual(Object.fromEntries(new URLSearchParams(window.location.search)), { type: 'font', sort: 'name-asc', size: '50', page: '4' });
});

test('Tài nguyên quản trị: mở lại link giữ nguyên bộ lọc', async context => {
  const { host, requests } = await mount(context, 'https://momevia.test/admin/studio-resources?type=music&status=hidden&q=sinh&sort=updated-desc&size=10&page=3&pricing=free&x=1');
  // Giá chưa bật trong admin nên bộ lọc giá bị bỏ qua; tham số lạ không được gửi lên server.
  assert.deepEqual(requests.at(-1), { kind: 'resource', page: '3', size: '10', resourceType: 'music', status: 'hidden', q: 'sinh', sort: 'updated-desc' });
  assert.equal(host.querySelector('[data-resource-filter]').elements.status.value, 'hidden');
  assert.equal(host.querySelector('[data-resource-type="music"]').getAttribute('aria-pressed'), 'true');
  assert.equal(host.querySelector('[data-resource-clear]').hidden, false);
});

test('Tài nguyên quản trị: giá trị lạ trên URL về mặc định, gõ tìm thì chờ dừng tay mới gọi server', async context => {
  const { host, requests, window } = await mount(context, 'https://momevia.test/admin/studio-resources?type=sticker&size=30&sort=name&page=-2');
  assert.deepEqual(requests.at(-1), { kind: 'resource', page: '1', size: '25' });
  const input = host.querySelector('[data-resource-filter] input[name="q"]');
  input.value = 'guitar';
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.equal(requests.length, 1, 'Chưa gọi server khi người dùng còn đang gõ');
  await wait(400);
  assert.equal(requests.at(-1).q, 'guitar');
  assert.equal(host.querySelector('[data-resource-clear]').hidden, false);
});
