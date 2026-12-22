import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as settle } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { openCardPlanDialog } from '../../../web/js/features/card-plan/plan-dialog.js';

const settings = { basePriceVnd: 9000, baseRecipients: 20, addonPriceVnd: 4000, addonRecipients: 10, lockedEffects: [], lockedStickers: [], lockMusic: true };
const state = {
  active: true, purchasePaused: false, payment: 'payos', revision: 5, serverNow: new Date().toISOString(), sale: null, settings,
  plan: { paid: false, capacity: 0, used: 0, remaining: 0 }, usage: { stickers: [], effects: [], music: false, mode: 'manual' },
  quote: { base: true, blocks: 0, amountVnd: 9000, recipients: 20 },
};

function fixture(context) {
  const { window } = new JSDOM('<!doctype html><body></body>');
  const keys = ['document', 'AbortController', 'AbortSignal', 'addEventListener', 'removeEventListener', 'location', 'BroadcastChannel'];
  const previous = Object.fromEntries(keys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const assigned = [];
  Object.assign(globalThis, {
    document: window.document, AbortController: window.AbortController, AbortSignal: window.AbortSignal,
    addEventListener: window.addEventListener.bind(window), removeEventListener: window.removeEventListener.bind(window),
    location: { assign: url => assigned.push(url) }, BroadcastChannel: undefined,
  });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  context.after(() => {
    window.close();
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const orders = [];
  const request = async (path, body) => {
    if (path.endsWith('/card-plan/orders')) {
      orders.push(body);
      return { order: { id: 'order-1', status: 'pending', checkoutUrl: 'https://pay.payos.vn/web/order-1' } };
    }
    return structuredClone(state);
  };
  return { window, assigned, orders, request };
}

test('Quay lại từ payOS (bfcache): hộp thoại mở lại với nút Thanh toán bấm được, giữ số người nhận, mã thao tác mới', async t => {
  const { window, assigned, orders, request } = fixture(t);
  const result = openCardPlanDialog({ request, designId: 'design-1', dialogs: new Set() });
  await settle();
  const first = window.document.querySelector('dialog');
  assert.ok(first);
  first.querySelector('.card-plan-dialog__step:last-child').click();
  first.querySelector('.card-plan-dialog__pay').click();
  await settle();
  assert.equal(assigned.length, 1);
  assert.equal(assigned[0], 'https://pay.payos.vn/web/order-1');
  assert.equal(first.querySelector('.card-plan-dialog__pay').disabled, true);

  // Trang tải bình thường (không từ bộ nhớ đệm) không đụng tới hộp thoại.
  window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: false }));
  assert.equal(first.isConnected, true);

  window.dispatchEvent(new window.PageTransitionEvent('pageshow', { persisted: true }));
  await settle();
  const second = window.document.querySelector('dialog');
  assert.ok(second && second !== first);
  assert.equal(first.isConnected, false);
  const pay = second.querySelector('.card-plan-dialog__pay');
  assert.equal(pay.disabled, false);
  // Chỉ quay lại, giá không đổi: không hiện thông báo "giá đã thay đổi".
  assert.equal(second.querySelector('.card-plan-dialog__error').hidden, true);

  pay.click();
  await settle();
  assert.equal(assigned.length, 2);
  assert.equal(orders.length, 2);
  assert.equal(orders[1].blocks, 1);
  assert.notEqual(orders[1].idempotencyKey, orders[0].idempotencyKey);

  second.querySelector('[data-plan-close]').click();
  assert.equal(await result, 'redirect');
});
