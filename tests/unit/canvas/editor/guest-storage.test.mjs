import test from 'node:test';
import assert from 'node:assert/strict';
import { findGuestDraft, findOwnedGuestDrafts, readGuestDraft, removeGuestDraft, writeGuestDraft } from '../../../../web/js/features/card-studio/guest-storage.js';

test('Không báo đã lưu hay mất bản tạm khi trình duyệt chặn IndexedDB', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'indexedDB', previous);
    else delete globalThis.indexedDB;
  });
  const draft = { id: 'guest', cardMode: 'greeting', cardSet: null, assets: [] };
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: undefined });
  await assert.rejects(writeGuestDraft(draft), { name: 'NotSupportedError' });
  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true, get() { throw new DOMException('Storage denied', 'SecurityError'); },
  });
  await assert.rejects(findGuestDraft(draft), { name: 'SecurityError' });
  await assert.rejects(findOwnedGuestDrafts('x'), { name: 'SecurityError' });
  await assert.rejects(readGuestDraft(draft.id), { name: 'SecurityError' });
  await assert.rejects(writeGuestDraft(draft), { name: 'SecurityError' });
  await assert.rejects(removeGuestDraft(draft.id), { name: 'SecurityError' });
});

test('Không dò bản tạm gắn tài khoản khi chưa có người dùng', async () => {
  for (const invalid of [null, undefined, '', '  ', {}]) assert.deepEqual(await findOwnedGuestDrafts(invalid), []);
});

test('Dữ liệu không thể sao chép bị từ chối trước khi ghi đè bản đang có', async () => {
  await assert.rejects(writeGuestDraft({ id: 'guest', document: { field() {} } }), { name: 'DataCloneError' });
});
