import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { authDestination, cancelGuestReturn, rememberAuthReturn, takeAuthReturn } from '../../../../web/js/core/auth-return.js';
import { clearInboxTarget, currentInboxTarget, inboxTarget, rememberInboxTarget } from '../../../../web/js/features/inbox/inbox-target.js';
import { withNetworkRetry } from '../../../../web/js/features/canvas-editor/studio-dialogs.js';
import { createGiftViews } from '../../../../web/js/pages/gifts.js';
import { freePhotoSlot, photoCoversText } from '../../../../web/js/features/card-studio/render/paper/card-layout.js';

test('Chỉ quay lại link hộp thư nội bộ hợp lệ, một lần và có thể hủy', t => {
  const previous = globalThis.location;
  globalThis.location = new URL('http://localhost:4100');
  t.after(() => {
    if (previous) globalThis.location = previous;
    else delete globalThis.location;
  });
  const path = '/to/abc123def4';
  for (const invalid of ['//example.org' + path, path + '?x=1', path + '#test', path + '/more',
    '/to/1234567', '/to/abc-defgh', '/to/01234567891234567', '/to/abc123def4/../abc123def4']) {
    assert.equal(authDestination(invalid), null);
  }
  rememberAuthReturn(path);
  assert.deepEqual(takeAuthReturn(), { path });
  assert.equal(takeAuthReturn(), null);
  rememberAuthReturn(path);
  cancelGuestReturn();
  assert.equal(takeAuthReturn(), null);
});

test('Trang kết quả phân biệt link sẵn sàng và trạng thái giao hộp thư', () => {
  const gift = { id: '1', slug: 'gift1', url: 'http://localhost/g/gift1', status: 'active',
    deliveryMode: 'single', access: { open: 'link', send: 'disabled', read: 'sender' } };
  const views = createGiftViews({ state: {}, buttonLink: () => '' });
  for (const [status, title] of [[undefined, 'Món quà đã sẵn sàng'], ['sent', 'Đã gửi vào hộp thư'],
    ['rejected', 'Chưa gửi được vào hộp thư'], ['unknown', 'Chưa xác nhận được việc giao thiệp']]) {
    const html = JSDOM.fragment(views.successPage(gift, status));
    assert.equal(html.querySelector('h1').textContent, title);
    assert.equal(html.querySelector('#share-link').value, gift.url);
    assert.equal(Boolean(html.querySelector('p[role="status"]')), ['unknown', 'rejected'].includes(status));
  }
});

test('Vị trí ảnh tính theo dòng chữ và cảnh báo chỉ khi ảnh nằm phía trên chữ', () => {
  const root = JSDOM.fragment('<div class="cs-card"><div class="cs-card__elements"><div class="cs-el"><div class="cs-el__text"><span>Lan</span></div></div><div class="cs-el cs-el--image"></div></div></div>');
  const card = root.firstChild;
  const photo = card.querySelector('.cs-el--image');
  const text = { left: 130, top: 200, width: 40, height: 20 };
  card.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300 });
  photo.getBoundingClientRect = () => ({ left: 100, top: 170, width: 80, height: 80 });
  card.ownerDocument.createRange = () => ({ selectNodeContents(node) { assert.equal(node.nodeType, 3); }, getClientRects: () => [text] });
  assert.equal(photoCoversText(card), true);
  photo.parentElement.prepend(photo);
  assert.equal(photoCoversText(card), false);
  photo.remove();
  const slot = freePhotoSlot(card);
  assert.ok(slot && (slot.y + slot.height < 400 || slot.y > 440 || slot.x + slot.width < 260 || slot.x > 340));
});

test('Hộp thư thuộc đúng người gửi và bản nháp, không đọc đích chung cũ hoặc đích hết hạn', t => {
  const now = Date.UTC(2026, 0, 1);
  t.mock.timers.enable({ apis: ['Date'], now });
  const storage = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key),
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'sessionStorage', previous);
    else delete globalThis.sessionStorage;
  });
  const a = { code: 'abcdef1234', displayName: 'An' };
  const b = { code: 'abcdefgh88', displayName: 'Bình' };
  storage.set('momevia:inbox-target', JSON.stringify({ ...a, at: now }));
  assert.equal(inboxTarget('me', 'b'), null);
  const saved = rememberInboxTarget('me', 'a', a);
  assert.equal(inboxTarget('me', 'b'), null);
  assert.equal(inboxTarget('other', 'a'), null);
  rememberInboxTarget('me', 'b', b);
  assert.deepEqual(inboxTarget('me', 'a'), saved);
  assert.deepEqual(currentInboxTarget(saved, saved.at + 21599999), saved);
  assert.equal(currentInboxTarget(saved, saved.at + 21600000), null);
  assert.equal(currentInboxTarget(saved, saved.at + 21600001), null);
  assert.equal(currentInboxTarget(saved, saved.at - 1), null);
  clearInboxTarget('me', 'a');
  assert.equal(inboxTarget('me', 'a'), null);
  assert.equal(inboxTarget('me', 'b').code, b.code);
});

test('Không thử lại lỗi nghiệp vụ hoặc yêu cầu bị hủy', async () => {
  for (const status of [403, 409, 422, 429, 0]) {
    const controller = new AbortController();
    if (!status) controller.abort();
    let calls = 0;
    const error = Object.assign(new Error('test'), { status });
    await assert.rejects(withNetworkRetry(async () => { calls++; throw error; }, 'publish',
      { signal: controller.signal }), error);
    assert.equal(calls, 1);
  }
});
