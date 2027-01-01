import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { JSDOM } from 'jsdom';

// Bảng tài nguyên Card Studio trong admin: tab loại kèm số đếm, bảng phẳng, huy hiệu trạng thái,
// sắp xếp theo cột, chọn số dòng, phân trang có số trang và giữ cách xem trên URL.
function fixture(context, url = 'https://momevia.test/admin/studio-resources', routes = {}) {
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
      const routed = await routes.get?.(parsed.pathname);
      if (routed !== undefined) return routed;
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
    post: async (path, body) => routes.post?.(path, body) ?? {},
  };
  const host = window.document.getElementById('host');
  return { window, host, requests, api, item };
}

async function mount(context, url, routes) {
  const setup = fixture(context, url, routes);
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

test('Tài nguyên quản trị: chọn nhiều mục, kiểm tra nơi đang dùng trước khi ẩn và báo kết quả từng mục', async context => {
  const posts = [];
  let finishUsage;
  const usageGate = new Promise(resolve => { finishUsage = resolve; });
  const { host, requests, window } = await mount(context, undefined, {
    async post(path, body) {
      posts.push({ path, body });
      if (path.endsWith('/studio-resources/usage')) {
        await usageGate;
        return { setsLimited: false, missing: [], items: [
          { id: 'font-a', capability: 'studio', status: 'available', sets: [{ id: 's1' }, { id: 's2' }],
            drafts: { scanned: 40, matching: 3, limited: false }, publications: { scanned: 90, matching: 7, limited: false } },
          { id: 'font-new', capability: 'studio', status: 'available', sets: [],
            drafts: { scanned: 40, matching: 0, limited: false }, publications: { scanned: 90, matching: 0, limited: false } },
        ] };
      }
      if (path.includes('/bulk/resource/hide')) return { results: [
        { id: 'font-a', ok: true, item: {} },
        { id: 'font-new', ok: false, status: 409, code: 'STUDIO_CATALOG_REVISION_CONFLICT', messageKey: 'errors.conflict' },
      ] };
      return {};
    },
  });
  const bar = host.querySelector('[data-resource-bulk]');
  const pick = id => host.querySelector(`[data-resource-pick="${id}"]`);
  const pageBox = () => host.querySelector('[data-resource-pick-page]');
  assert.equal(bar.hidden, true, 'Chưa chọn gì thì chưa hiện thanh thao tác');
  assert.match(pick('font-a').getAttribute('aria-label'), /Chọn Tài nguyên font-a/);

  pick('font-a').click();
  pick('font-b').click();
  assert.equal(bar.hidden, false);
  assert.match(bar.textContent, /Đã chọn 2 tài nguyên/);
  const actions = () => [...bar.querySelectorAll('[data-resource-bulk-action]')].map(node => node.textContent.trim());
  // font-a đang dùng (ẩn được), font-b đã ẩn (hiện lại được); không mục nào cần xuất bản.
  assert.deepEqual(actions(), ['Ẩn (1)', 'Hiện lại (1)']);
  assert.equal(pageBox().indeterminate, true);
  assert.ok(pick('font-a').closest('tr').classList.contains('is-picked'));

  pageBox().click();
  assert.deepEqual(actions(), ['Xuất bản (2)', 'Ẩn (2)', 'Hiện lại (1)']);
  assert.equal(pageBox().checked, true);

  // Sang trang khác vẫn giữ các mục đã chọn.
  host.querySelector('.admin-resource-pager [data-resource-page="2"]').click();
  await wait(0);
  assert.equal(requests.at(-1).page, '2');
  assert.match(bar.textContent, /Đã chọn 4 tài nguyên/);
  assert.equal(pick('font-a').checked, true);

  bar.querySelector('[data-resource-bulk-action="hide"]').click();
  const panel = host.querySelector('[data-resource-bulk-panel]');
  assert.equal(panel.hidden, false);
  assert.match(panel.querySelector('h2').textContent, /Ẩn 2 tài nguyên/);
  assert.match(panel.textContent, /2 mục đã chọn không áp dụng được/);
  assert.match(panel.textContent, /Thiệp đã tạo, bản nháp và mẫu thiệp đang dùng vẫn giữ nguyên/);
  const confirm = panel.querySelector('[type="submit"]');
  assert.equal(confirm.disabled, true, 'Chờ kiểm tra nơi đang dùng xong mới cho xác nhận');
  assert.deepEqual(posts[0], { path: '/designs/admin/studio-resources/usage', body: { ids: ['font-a', 'font-new'] } });
  finishUsage();
  await wait(0);
  assert.equal(confirm.disabled, false);
  assert.match(panel.textContent, /1 trên 2 tài nguyên đang được dùng/);
  assert.match(panel.textContent, /2 mẫu thiệp - 3 bản nháp - 7 thiệp đã gửi/);

  // Không còn ô lý do: bấm xác nhận thì hỏi lại một lần nữa, chưa gửi lệnh.
  const form = panel.querySelector('[data-resource-bulk-form]');
  assert.equal(form.querySelector('select'), null);
  const submit = () => form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  submit();
  await wait(0);
  assert.equal(posts.length, 1, 'Bước hỏi lại chưa gửi lệnh');
  const ask = panel.querySelector('[data-resource-bulk-step="final"]');
  assert.equal(ask.hidden, false);
  assert.match(ask.textContent, /Chắc chắn ẩn 2 tài nguyên\?/);
  assert.equal(window.document.activeElement, ask.querySelector('[type="submit"]'));
  panel.querySelector('[data-resource-bulk-back]').click();
  assert.equal(ask.hidden, true);
  assert.equal(panel.querySelector('[data-resource-bulk-step="first"]').hidden, false);
  submit();
  submit();
  await wait(0);
  await wait(0);
  assert.deepEqual(posts[1], { path: '/designs/admin/studio-catalog/bulk/resource/hide', body: {
    reason: 'operational_correction', items: [{ id: 'font-a', expectedRevision: 1 }, { id: 'font-new', expectedRevision: 3 }] } });
  assert.match(panel.querySelector('h2').textContent, /Đã ẩn 1 tài nguyên/);
  assert.match(panel.textContent, /1 mục chưa thực hiện được/);
  assert.match(panel.textContent, /Tên mới · đã bị thay đổi trước đó nên được bỏ qua/);
  assert.equal(bar.hidden, true, 'Xong thì bỏ chọn');
  assert.equal(pick('font-a').checked, false);

  // Đổi bộ lọc thì bỏ chọn để không thao tác nhầm trên mục không còn thấy.
  panel.querySelector('[data-resource-bulk-cancel]').click();
  assert.equal(panel.hidden, true);
  pick('font-a').click();
  const filters = host.querySelector('[data-resource-filter]');
  filters.elements.status.value = 'published';
  filters.elements.status.dispatchEvent(new window.Event('change', { bubbles: true }));
  await wait(0);
  assert.equal(bar.hidden, true);
});

test('Tài nguyên quản trị: ẩn nhanh một hàng cho biết nơi đang dùng; trang chi tiết có người cập nhật và nguồn', async context => {
  const { host } = await mount(context, undefined, {
    get(pathname) {
      if (pathname.endsWith('/studio-resources/font-a/usage')) return { capability: 'studio', status: 'available', setsLimited: false,
        sets: [], drafts: { scanned: 10, matching: 2, limited: false }, publications: { scanned: 10, matching: 0, limited: false } };
      if (pathname.endsWith('/support/admin/assignees')) return { users: [{ id: 'admin-1', name: 'Lan' }] };
      if (pathname.endsWith('/studio-catalog/resource/font-a/history')) return {
        items: [{ revision: 2, action: 'hidden', actorId: 'admin-1', at: '2026-12-31T03:00:00.000Z' },
          { revision: 1, action: 'seed', at: '2026-12-01T03:00:00.000Z' }],
        pagination: { page: 1, totalPages: 1 } };
      if (pathname.endsWith('/studio-catalog/resource/font-a')) return { storage: { available: true }, item: {
        id: 'font-a', kind: 'resource', revision: 2, publishedRevision: 1, status: 'published', updatedAt: '2026-12-31T03:00:00.000Z',
        draft: { name: { vi: 'Tài nguyên font-a', en: 'Resource font-a' }, description: { vi: '', en: '' }, resourceType: 'font',
          definition: { token: 'missing' }, order: 1, rights: { license: 'OFL-1.1', author: 'Google', sourceUrl: 'https://fonts.google.com/' } },
        published: null } };
      return undefined;
    },
  });
  host.querySelector('[data-resource-inline="font-a"]').click();
  await wait(0);
  const row = host.querySelector('[data-resource-command-row="font-a"]');
  assert.match(row.querySelector('[data-inline-usage]').textContent, /Đang được dùng: 0 mẫu thiệp - 2 bản nháp - 0 thiệp đã gửi/);
  assert.match(row.textContent, /Chỉ gỡ khỏi danh sách chọn trong Card Studio/);

  host.querySelector('[data-resource-id="font-a"]').click();
  await wait(0);
  await wait(0);
  const detail = host.querySelector('[data-resource-detail]');
  assert.equal(detail.querySelector('[data-resource-last-actor]').textContent, 'Lan');
  assert.match(detail.querySelector('.admin-studio-resources__identity').textContent, /OFL-1\.1 · Google · URL nguồn/);
  assert.match(detail.querySelector('[data-resource-history]').textContent, /Lan/);
});
