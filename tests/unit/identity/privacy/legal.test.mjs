import test from 'node:test';
import assert from 'node:assert/strict';
import { legalPages, legalPage, paymentAvailability } from '../../../../web/js/pages/policies.js';
import { escapeHtml } from '../../../../web/js/shared/locale.js';

test('Bốn chính sách có đủ tiêu đề và nội dung', () => {
  assert.deepEqual(Object.keys(legalPages), ['general','payment','privacy','content']);
  for (const key of Object.keys(legalPages)) {
    const html = legalPage(key);
    assert(html.includes(escapeHtml(legalPages[key].title)));
    assert(html.includes('data-link'));
    assert.match(html, /data-action="support"/);
    assert.match(html, /aria-current="page"/);
  }
  assert.match(legalPage('privacy'), /data-support-topic="privacy"/);
  assert.match(legalPage('privacy'), /href="\/privacy-center"/);
  assert.match(legalPage('content'), /data-support-topic="copyright"/);
  assert.match(legalPage('payment'), /data-support-topic="payment"/);
});
test('Trạng thái thanh toán phản ánh cấu hình của Gói thiệp', () => {
  assert.match(legalPage('payment'), /data-policy-payment>[^]*?Kiểm tra khả năng thanh toán/);
  assert.equal(paymentAvailability(null), 'unknown');
  assert.equal(paymentAvailability({ active: 'false' }), 'unknown');
  assert.equal(paymentAvailability({ active: false }), 'unavailable');
  assert.equal(paymentAvailability({ active: true, purchasePaused: true }), 'paused');
  assert.equal(paymentAvailability({ active: true, purchasePaused: false, payment: 'demo' }), 'simulated');
  assert.equal(paymentAvailability({ active: true, purchasePaused: false, payment: 'payos', simulated: true }), 'simulated');
  assert.equal(paymentAvailability({ active: true, purchasePaused: false, payment: 'payos' }), 'available');
  assert.equal(paymentAvailability({ active: true, purchasePaused: false, payment: null }), 'unknown');
});
