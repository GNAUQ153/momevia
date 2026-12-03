import test from 'node:test';
import assert from 'node:assert/strict';
import { createHref, createTarget } from '../../web/js/ui/create-dialog.js';

const link = (href, { inDialog = false } = {}) => ({
  matches: selector => selector === 'a[href]',
  closest: selector => (selector === 'dialog' && inDialog ? {} : null),
  getAttribute: () => href,
});

test('Nút tạo thiệp mở popup chọn loại; link đã có loại thiệp thì đi thẳng vào Studio', () => {
  const previous = globalThis.location;
  globalThis.location = { origin: 'https://momevia.example' };
  try {
    assert.deepEqual(createTarget(link('/design/new')), { set: null });
    assert.deepEqual(createTarget(link('/design/new?selectedSet=cherry-post')), { set: 'cherry-post' });
    assert.equal(createTarget(link('/design/new?type=greeting')), null);
    assert.equal(createTarget(link('/design/new?selectedSet=cherry-post&type=invitation')), null);
    assert.equal(createTarget(link('/design/abc')), null);
    assert.equal(createTarget(link('https://other.example/design/new')), null);
    assert.equal(createTarget(link('/design/new?selectedSet=<x>')), null, 'Mã bộ lạ không được đưa vào popup');
    assert.equal(createTarget(link('/design/new', { inDialog: true })), null, 'Link trong hộp thoại khác giữ hành vi riêng');
  } finally { globalThis.location = previous; }
  assert.equal(createHref('invitation'), '/design/new?type=invitation');
  assert.equal(createHref('greeting', 'y2k-starlight'), '/design/new?selectedSet=y2k-starlight&type=greeting');
});
