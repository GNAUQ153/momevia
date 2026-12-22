import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as settle } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { openCardPlanDialog } from '../../../web/js/features/card-plan/plan-dialog.js';

const settings = { basePriceVnd: 19000, baseRecipients: 20, addonPriceVnd: 9000, addonRecipients: 10, lockedEffects: [], lockedStickers: [], lockMusic: true };
const base = {
  active: true, purchasePaused: false, payment: 'payos', vouchers: true, revision: 5, serverNow: new Date().toISOString(), sale: null, settings,
  plan: { paid: false, capacity: 0, used: 0, remaining: 0 }, usage: { stickers: [], effects: [], music: false, mode: 'manual' },
  quote: { base: true, blocks: 0, amountVnd: 19000, recipients: 20 },
};

function fixture(context, { state = base, order = () => ({ id: 'order-1', status: 'pending', checkoutUrl: 'https://pay.payos.vn/web/order-1' }), percent = 50 } = {}) {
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
  // Đóng hộp thoại còn mở để ngừng lượt kiểm tra giá định kỳ trước khi gỡ DOM giả.
  const life = new window.AbortController();
  context.after(() => {
    life.abort();
    window.close();
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const orders = [];
  const checks = [];
  const request = async (path, body) => {
    if (path.endsWith('/card-plan/voucher')) {
      checks.push(body.code);
      if (body.code !== 'TET2027') throw Object.assign(new Error('Mã không đúng'), { status: 422, messageKey: 'cardPlan.voucher.error.unknown' });
      return { voucher: { code: 'TET2027', percent } };
    }
    if (path.endsWith('/card-plan/orders')) {
      orders.push(body);
      return { order: order(orders.length) };
    }
    return structuredClone(state);
  };
  const result = openCardPlanDialog({ request, designId: 'design-1', dialogs: new Set(), signal: life.signal });
  const find = selector => window.document.querySelector(selector);
  const apply = async code => {
    await settle();
    const input = find('.card-plan-voucher__input');
    assert.ok(input);
    input.value = code;
    find('.card-plan-voucher__button').click();
  };
  return { window, assigned, orders, checks, result, find, apply, digits: selector => find(selector).textContent.replace(/\D/g, '') };
}

test('Áp mã giảm giá: hiện số tiền giảm, gửi đúng mã và số tiền; bỏ mã thì về giá cũ', async t => {
  const { find, apply, digits, orders, assigned } = fixture(t);
  await apply('tet-sai');
  await settle();
  assert.ok(find('.card-plan-voucher__message.is-error'));
  assert.equal(digits('.plan-sale-price__now'), '19000');
  // Chỉ có một dòng giá thì không lặp lại trên tổng tiền; có mã hoặc mua thêm mới hiện chi tiết.
  assert.equal(find('.card-plan-dialog__lines').hidden, true);
  await apply('TET2027');
  await settle();
  assert.equal(find('.card-plan-voucher__applied').hidden, false);
  assert.equal(find('.card-plan-dialog__lines').hidden, false);
  assert.equal(digits('.card-plan-dialog__discount'), '9500');
  assert.equal(digits('.card-plan-dialog__total .plan-sale-price__now'), '9500');
  find('.card-plan-dialog__step:last-child').click();
  assert.equal(digits('.card-plan-dialog__total .plan-sale-price__now'), '14000');
  find('.card-plan-voucher__remove').click();
  assert.equal(find('.card-plan-dialog__discount'), null);
  assert.equal(digits('.card-plan-dialog__total .plan-sale-price__now'), '28000');
  await apply('TET2027');
  await settle();
  assert.equal(find('.card-plan-voucher__applied').hidden, false);
  find('.card-plan-dialog__pay').click();
  await settle();
  assert.equal(assigned.length, 1);
  assert.deepEqual([orders[0].voucherCode, orders[0].expectedAmountVnd, orders[0].blocks], ['TET2027', 14000, 1]);
});

test('Gõ mã mà chưa bấm Áp dụng: nút Thanh toán và phím Enter chỉ áp mã, chưa tạo đơn', async t => {
  const { window, find, checks, orders, assigned } = fixture(t);
  await settle();
  const input = find('.card-plan-voucher__input');
  assert.ok(input);
  input.value = 'TET2027';
  find('.card-plan-dialog__pay').click();
  await settle();
  assert.equal(find('.card-plan-voucher__applied').hidden, false);
  assert.deepEqual([checks.length, orders.length], [1, 0]);
  find('.card-plan-voucher__remove').click();
  input.value = 'TET2027';
  const enter = new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  input.dispatchEvent(enter);
  assert.equal(enter.defaultPrevented, true);
  await settle();
  assert.equal(find('.card-plan-voucher__applied').hidden, false);
  assert.equal(orders.length, 0);
  find('.card-plan-dialog__pay').click();
  await settle();
  assert.equal(assigned.length, 1);
});

test('Mã hết lượt lúc thanh toán: bỏ mã, về giá gốc và báo lý do tại ô nhập', async t => {
  const { find, apply, digits, orders } = fixture(t, { order: () => {
    throw Object.assign(new Error('Mã này đã hết lượt sử dụng.'), { status: 409, messageKey: 'cardPlan.voucher.error.usedUp' });
  } });
  await apply('TET2027');
  await settle();
  assert.equal(find('.card-plan-voucher__applied').hidden, false);
  find('.card-plan-dialog__pay').click();
  await settle();
  assert.ok(find('.card-plan-voucher__message.is-error'));
  assert.equal(orders.length, 1);
  assert.equal(find('.card-plan-voucher__message').textContent, 'Mã này đã hết lượt sử dụng.');
  assert.deepEqual([digits('.card-plan-dialog__total .plan-sale-price__now'), find('.card-plan-dialog__pay').disabled, find('.card-plan-voucher__input').disabled],
    ['19000', false, false]);
});

test('Giá đổi khi đang thanh toán: hộp thoại mở lại, giữ mã và số người nhận', async t => {
  const { find, apply, orders, assigned } = fixture(t, { order: count => {
    if (count === 1) throw Object.assign(new Error('đổi giá'), { status: 409, messageKey: 'cardPlan.error.quoteChanged' });
    return { id: 'order-2', status: 'pending', checkoutUrl: 'https://pay.payos.vn/web/order-2' };
  } });
  await apply('TET2027');
  await settle();
  assert.equal(find('.card-plan-voucher__applied').hidden, false);
  const first = find('dialog');
  find('.card-plan-dialog__step:last-child').click();
  find('.card-plan-dialog__pay').click();
  await settle();
  assert.ok(find('dialog') && find('dialog') !== first);
  assert.equal(find('.card-plan-voucher__applied').hidden, false);
  assert.equal(find('.card-plan-dialog__error').hidden, false);
  find('.card-plan-dialog__pay').click();
  await settle();
  assert.equal(assigned.length, 1);
  assert.deepEqual([orders[1].voucherCode, orders[1].blocks], ['TET2027', 1]);
});

test('Mã giảm hết tiền: nút đổi thành mở miễn phí và hộp thoại báo đã mở gói', async t => {
  const { find, apply, orders, assigned, result } = fixture(t, { percent: 100, order: () => ({ id: 'order-1', status: 'paid' }) });
  await apply('TET2027');
  await settle();
  assert.equal(find('.card-plan-voucher__applied').hidden, false);
  assert.equal(find('.card-plan-dialog__secure').hidden, true);
  find('.card-plan-dialog__pay').click();
  assert.equal(await result, 'paid');
  assert.deepEqual([orders[0].expectedAmountVnd, assigned.length], [0, 0]);
});

test('Máy chủ chưa nhận được mã giảm giá thì không hiện ô nhập mã', async t => {
  const { find } = fixture(t, { state: { ...base, vouchers: false } });
  await settle();
  assert.ok(find('dialog'));
  assert.equal(find('.card-plan-voucher'), null);
});
