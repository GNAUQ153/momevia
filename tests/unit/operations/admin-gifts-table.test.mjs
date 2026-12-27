import assert from 'node:assert/strict';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { mountAdminGifts, pageWindow } from '../../../web/js/pages/admin/admin-gifts.js';

test('Phân trang thiệp quản trị hiện trang đầu, cuối và hai bên trang hiện tại', () => {
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageWindow(1, 18), [1, 2, 3, 4, null, 18]);
  assert.deepEqual(pageWindow(5, 18), [1, null, 4, 5, 6, null, 18]);
  // Khoảng trống chỉ một trang thì hiện luôn số trang đó thay cho dấu "…".
  assert.deepEqual(pageWindow(4, 18), [1, 2, 3, 4, 5, null, 18]);
  assert.deepEqual(pageWindow(18, 18), [1, null, 15, 16, 17, 18]);
});

function fixture(context, url = 'https://momevia.test/admin/gifts') {
  const { window } = new JSDOM('<!doctype html><body><main id="host"></main></body>', { url });
  const keys = ['document', 'location', 'history', 'AbortController', 'AbortSignal', 'getSelection', 'matchMedia'];
  const previous = Object.fromEntries(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, {
    document: window.document, location: window.location, history: window.history,
    AbortController: window.AbortController, AbortSignal: window.AbortSignal,
    getSelection: () => window.getSelection(), matchMedia: () => ({ matches: true }),
  });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  context.after(() => {
    window.close();
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const requests = [];
  const item = (index, extra = {}) => ({ id: `gift-${index}`, slug: `slug-${index}`, title: `Thiệp ${index}`, ownerId: 'u1', ownerName: 'Minh',
    ownerEmail: 'minh@example.test', createdAt: '2026-12-20T02:00:00.000Z', expiresAt: '2027-12-20T02:00:00.000Z', replies: index,
    mode: 'list', recipients: 3, status: 'active', moderation: { status: 'active', revision: 2 }, plan: null, ...extra });
  const api = {
    get: async path => {
      const query = new URL(path, 'https://momevia.test/api').searchParams;
      requests.push(Object.fromEntries(query));
      const size = Number(query.get('size'));
      return { editSettings: { available_edit: 1, revision: 0, writable: true },
        counts: { all: 45, active: 40, expired: 3, revoked: 1, blocked: 1 },
        pagination: { page: Number(query.get('page')), pageSize: size, total: 45, totalPages: Math.ceil(45 / size) },
        items: [item(1, { contentEdit: { edited: 1, available_edit: 2 } }), item(2, { moderation: { status: 'blocked', revision: 4 } })] };
    },
    post: async () => ({}),
  };
  const host = window.document.getElementById('host');
  return { window, host, requests, view: mountAdminGifts(host, { api }) };
}

test('Bảng thiệp quản trị: số đếm theo trạng thái, sắp xếp, cỡ trang và mở chi tiết ngay dưới hàng', async context => {
  const { window, host, requests, view } = fixture(context);
  await view.ready;
  assert.deepEqual(requests.at(-1), { page: '1', size: '20', sort: 'created', dir: 'desc' });
  assert.equal(host.querySelectorAll('tbody.admin-gift-row').length, 2);
  assert.deepEqual([...host.querySelectorAll('[data-count]')].map(node => node.textContent), ['45', '40', '3', '1', '1']);
  assert.match(host.querySelector('[data-gifts-total]').textContent, /1–2 trên 45 thiệp/);
  assert.equal(host.querySelector('th[aria-sort="descending"] [data-sort]').dataset.sort, 'created');
  assert.deepEqual([...host.querySelectorAll('.admin-gifts__page')].map(node => node.textContent), ['1', '2', '3']);

  // Bấm vào hàng mở chi tiết: giới hạn chỉnh sửa và nút chặn nằm trong phần chi tiết; thiệp bị chặn có nút mở lại.
  const first = host.querySelector('[data-gift="gift-1"]');
  assert.equal(first.querySelector('.admin-gift-row__detail').hidden, true);
  first.querySelector('.admin-gift-row__main td.is-number').click();
  assert.equal(first.querySelector('[data-gift-toggle]').getAttribute('aria-expanded'), 'true');
  assert.equal(first.querySelector('.admin-gift-row__detail').hidden, false);
  assert.ok(first.querySelector('.admin-gift-detail [data-edit-limit]'));
  assert.equal(first.querySelector('[data-moderate]').dataset.moderate, 'block');
  assert.equal(host.querySelector('[data-gift="gift-2"] [data-moderate]').dataset.moderate, 'restore');
  assert.equal(host.querySelector('[data-gift="gift-2"] .admin-gift-row__link'), null);

  // Sắp xếp: bấm cột đang chọn thì đổi chiều, bấm cột khác thì giảm dần; hàng đang mở vẫn mở sau khi tải lại.
  host.querySelector('[data-sort="created"]').click();
  await wait(0);
  assert.deepEqual(requests.at(-1), { page: '1', size: '20', sort: 'created', dir: 'asc' });
  assert.equal(host.querySelector('th[aria-sort="ascending"] [data-sort]').dataset.sort, 'created');
  assert.equal(host.querySelector('[data-gift="gift-1"] .admin-gift-row__detail').hidden, false);
  host.querySelector('[data-sort="replies"]').click();
  await wait(0);
  assert.deepEqual(requests.at(-1), { page: '1', size: '20', sort: 'replies', dir: 'desc' });

  // Thẻ trạng thái, cỡ trang và số trang đều ghi vào địa chỉ để chia sẻ được đúng màn hình đang xem.
  host.querySelector('.admin-gifts__status [data-status="blocked"]').click();
  await wait(0);
  assert.equal(requests.at(-1).status, 'blocked');
  assert.equal(host.querySelector('.admin-gifts__status [data-status="blocked"]').getAttribute('aria-pressed'), 'true');
  const size = host.querySelector('[data-gifts-size]');
  size.value = '50';
  size.dispatchEvent(new window.Event('change'));
  await wait(0);
  assert.equal(requests.at(-1).size, '50');
  assert.equal(window.location.search, '?status=blocked&size=50&sort=replies');

  // Ô tìm kiếm tự áp dụng sau khi ngừng gõ; nút Xóa lọc đưa mọi bộ lọc về mặc định.
  const count = requests.length;
  const search = host.querySelector('[name="q"]');
  search.value = 'Lan';
  search.dispatchEvent(new window.Event('input'));
  search.value = 'Lan Anh';
  search.dispatchEvent(new window.Event('input'));
  assert.equal(requests.length, count);
  await wait(400);
  assert.equal(requests.length, count + 1);
  assert.equal(requests.at(-1).q, 'Lan Anh');
  host.querySelector('[data-clear-gift-filters]').click();
  await wait(0);
  assert.equal(requests.at(-1).q, undefined);
  assert.equal(requests.at(-1).status, undefined);
  view.dispose();
});

test('Bảng thiệp quản trị đọc bộ lọc, sắp xếp và cỡ trang từ địa chỉ, bỏ qua giá trị lạ', async context => {
  const { requests, view } = fixture(context, 'https://momevia.test/admin/gifts?size=100&sort=expires&dir=asc&page=2&status=nope&mode=list');
  await view.ready;
  assert.deepEqual(requests[0], { page: '2', size: '100', sort: 'expires', dir: 'asc', mode: 'list' });
  view.dispose();
});
