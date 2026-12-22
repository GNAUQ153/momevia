import test from 'node:test';
import assert from 'node:assert/strict';
import { trackSessionActivity } from '../../../../web/js/core/session-activity.js';

test('Chỉ thao tác thật ở tab đang hiển thị mới gia hạn, giới hạn tần suất và hủy khi đăng xuất', async t => {
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  const handlers = new Map();
  const view = {
    hidden: true,
    addEventListener(type, handler, { signal }) {
      handlers.set(type, handler);
      signal.addEventListener('abort', () => handlers.delete(type));
    },
  };
  const fire = (type, extra) => handlers.get(type)({ type, isTrusted: true, ...extra });
  const controller = new AbortController();
  let calls = 0;
  const api = { async post(path, body, options) {
    assert.equal(path, '/auth/sessions/renew');
    assert.deepEqual(body, { expectedUserId: 'a' });
    assert.equal(options.signal, controller.signal);
    calls++;
    if (calls === 2) throw Object.assign(new Error('busy'), { retryAfterSeconds: 45 });
    return { renewAfterSeconds: 3600 };
  } };
  trackSessionActivity(view, api, 'a', controller.signal);
  await fire('keydown');
  view.hidden = false;
  await fire('input', { isTrusted: false });
  await fire('pointermove', { buttons: 0 });
  assert.equal(calls, 0);
  await Promise.all([fire('pointerdown'), fire('keydown'), fire('input')]);
  now += 3599_000;
  await fire('wheel');
  assert.equal(calls, 1);
  now += 1000;
  await fire('touchmove');
  now += 44_000;
  await fire('keydown');
  assert.equal(calls, 2);
  now += 1000;
  await fire('pointermove', { buttons: 1 });
  assert.equal(calls, 3);
  controller.abort();
  assert.equal(handlers.size, 0);
});

test('Có mạng trở lại chỉ thử gia hạn cho thao tác thật, gần đây ở tab đang mở', async t => {
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  const view = new EventTarget();
  view.navigator = { onLine: false };
  const document = { defaultView: view, hidden: false, addEventListener(type, callback) {
    if (type === 'input') this.input = () => callback({ type, isTrusted: true });
  } };
  const controller = new AbortController();
  let calls = 0;
  trackSessionActivity(document, { async post() {
    calls++;
    return { renewAfterSeconds: 3600 };
  } }, 'owner', controller.signal);
  async function reconnect() {
    view.navigator.onLine = true;
    view.dispatchEvent(new Event('online'));
    await Promise.resolve();
    view.navigator.onLine = false;
  }
  await reconnect();
  await document.input();
  now += 61_000;
  await reconnect();
  await document.input();
  document.hidden = true;
  await reconnect();
  document.hidden = false;
  await reconnect();
  await document.input();
  await document.input();
  assert.equal(calls, 0);
  await reconnect();
  await reconnect();
  await document.input();
  await reconnect();
  assert.equal(calls, 1);
  now += 3600_000;
  await document.input();
  controller.abort();
  await reconnect();
  assert.equal(calls, 1);
});

test('Lỗi mạng giữa lúc gia hạn chỉ được thử lại một lần cho cùng thao tác', async () => {
  const controller = new AbortController();
  let online, input, calls = 0;
  const document = {
    defaultView: { navigator: { onLine: true }, addEventListener(type, handler) { if (type === 'online') online = handler; } },
    addEventListener(type, handler) { if (type === 'input') input = handler; },
  };
  trackSessionActivity(document, { async post() {
    calls++;
    throw Object.assign(new Error('offline'), { status: 0 });
  } }, 'owner', controller.signal);
  await input({ type: 'input', isTrusted: true });
  await online();
  await online();
  assert.equal(calls, 2);
  controller.abort();
});
