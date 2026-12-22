import test from 'node:test';
import assert from 'node:assert/strict';
import { textShortcut } from '../../../../web/js/features/card-studio/studio/editing/text-toolbar.js';

// Giả lập sự kiện phím: code theo vị trí phím (không đổi theo bộ gõ tiếng Việt).
const press = (code, { shift = false, meta = false, alt = false, key } = {}) => ({
  code, key: key ?? code.replace(/^Key/, '').toLowerCase(), ctrlKey: !meta, metaKey: meta, shiftKey: shift, altKey: alt,
});

test('Phím tắt bật/tắt định dạng theo trạng thái hiện tại của đoạn chữ', () => {
  assert.deepEqual(textShortcut(press('KeyB'), { weight: 400 }), { key: 'bold', patch: { weight: 700 } });
  assert.deepEqual(textShortcut(press('KeyB'), { weight: 800 }), { key: 'bold', patch: { weight: 400 } });
  assert.deepEqual(textShortcut(press('KeyI'), {}), { key: 'italic', patch: { italic: true } });
  assert.deepEqual(textShortcut(press('KeyU', { meta: true }), { underline: true }), { key: 'underline', patch: { underline: false } });
  assert.deepEqual(textShortcut(press('KeyX', { shift: true }), {}), { key: 'strike', patch: { strike: true } });
  assert.deepEqual(textShortcut(press('KeyK', { shift: true }), { uppercase: true }), { key: 'uppercase', patch: { uppercase: false } });
});

test('Căn lề và cỡ chữ bằng Ctrl+Shift; cỡ chữ không vượt giới hạn của thiệp', () => {
  assert.deepEqual(textShortcut(press('KeyL', { shift: true }), {}), { key: 'align', patch: { align: 'left' } });
  assert.deepEqual(textShortcut(press('KeyE', { shift: true }), {}), { key: 'align', patch: { align: 'center' } });
  assert.deepEqual(textShortcut(press('KeyR', { shift: true }), {}), { key: 'align', patch: { align: 'right' } });
  assert.deepEqual(textShortcut(press('Period', { shift: true, key: '>' }), { size: 32 }), { key: 'size', patch: { size: 33 } });
  assert.deepEqual(textShortcut(press('Comma', { shift: true, key: '<' }), { size: 8 }), { key: 'size', patch: { size: 8 } });
  assert.deepEqual(textShortcut(press('Period', { shift: true, key: '>' }), { size: 200 }), { key: 'size', patch: { size: 200 } });
});

test('Không bắt phím của trình duyệt hoặc Studio (lưu, hoàn tác, sao chép, Alt)', () => {
  for (const event of [press('KeyS'), press('KeyZ'), press('KeyC'), press('KeyD'), press('KeyZ', { shift: true }),
    press('KeyB', { alt: true }), press('KeyB', { shift: true }), { code: 'KeyB', key: 'b', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }])
    assert.equal(textShortcut(event, { weight: 400 }), null);
});
