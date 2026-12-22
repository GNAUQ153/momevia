import assert from 'node:assert/strict';
import test from 'node:test';
import { requestReader } from '../../../web/js/features/gifts/reader-request.js';

const endpoint = '/gifts/gifts/qa-roster-recipient';
const receiptError = { status: 403, messageKey: 'recipient.error.receipt' };

test('Backend cũ yêu cầu mã ở status nhưng cho hiển thị form ở endpoint chi tiết', async () => {
  const query = '?invite=qa-invite';
  const gate = { gift: { deliveryMode: 'roster', nameRequired: true, passwordRequired: true } };
  const signal = new AbortController().signal;
  const calls = [];
  const api = { async get(url, options) {
    calls.push(url);
    assert.equal(options.signal, signal);
    if (calls.length === 1) throw receiptError;
    return gate;
  } };
  assert.equal(await requestReader(api, endpoint, query, signal), gate);
  assert.deepEqual(calls, [endpoint + '/status?invite=qa-invite&view=reader-v1', endpoint + query]);
});

test('Chỉ thử endpoint chi tiết khi thiếu mã nhận và gặp đúng lỗi từ status', async () => {
  for (const [query, error] of [
    ['?r=invalid', receiptError], ['?r=', receiptError],
    ['', { status: 403, messageKey: 'errors.gift.permission' }],
    ['', { status: 403, code: 'GIFT_PASSWORD_REQUIRED' }],
    ['', { status: 410 }], ['', { status: 503 }],
  ]) {
    const calls = [];
    const api = { async get(url) { calls.push(url); throw error; } };
    await assert.rejects(requestReader(api, endpoint, query), failure => failure === error);
    assert.equal(calls.length, 1);
  }
});
