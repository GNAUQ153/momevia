import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chromium } from 'playwright';

test('IndexedDB giữ bản tạm và tệp qua lần đóng tab, giới hạn khôi phục và nhận thiệp', async t => {
  const module = await readFile(new URL('../../../web/js/features/card-studio/guest-storage.js', import.meta.url));
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  t.after(() => browser.close());
  const context = await browser.newContext();
  await context.route('**/*', route => route.fulfill(route.request().url().endsWith('/guest.js')
    ? { contentType: 'text/javascript', body: module }
    : { contentType: 'text/html', body: '<!doctype html>' }));
  const open = async () => {
    const page = await context.newPage();
    await page.goto('https://guest.example.test/');
    await page.evaluate(async () => {
      globalThis.storage = await import('/guest.js');
      Date.now = () => 1_800_000_000_000;
    });
    return page;
  };
  const first = await open();
  const savedAt = await first.evaluate(async () => {
    const draft = {
      id: 'a', cardMode: 'greeting', cardSet: 'spring', edited: true,
      title: 'Tết', document: { text: 'Xin chào' },
      assets: [{ id: 'photo', body: new Blob(['abc'], { type: 'image/png' }) }],
    };
    const pending = globalThis.storage.writeGuestDraft(draft);
    draft.document.text = 'Changed after write';
    return pending;
  });
  await first.close();
  const page = await open();
  const restored = await page.evaluate(async () => {
    const { readGuestDraft, writeGuestDraft, findGuestDraft } = globalThis.storage;
    const draft = await readGuestDraft('a');
    const body = draft.assets[0].body;
    const { savedAt, ...copy } = draft;
    await writeGuestDraft({ ...copy, id: 'b', edited: false });
    await writeGuestDraft({ ...copy, id: 'c', cardMode: 'invitation' });
    return [draft.title, draft.document.text, body.type, await body.text(), await findGuestDraft(draft),
      await findGuestDraft({ ...draft, cardSet: null }), (await readGuestDraft('b')).edited];
  });
  assert.deepEqual(restored, ['Tết', 'Xin chào', 'image/png', 'abc', { id: 'a', savedAt }, null, false]);

  const locked = await page.evaluate(async () => {
    const { readGuestDraft, writeGuestDraft, findGuestDraft, removeGuestDraft } = globalThis.storage;
    const stale = await readGuestDraft('a');
    await writeGuestDraft({ ...stale, title: 'Mới' });
    const failure = fn => fn().then(() => null, error => error.name);
    const staleEdit = await failure(() => writeGuestDraft({ ...stale, title: 'Cũ' }));
    const staleClaim = await failure(() => writeGuestDraft({ ...stale, ownerId: 'x' }));
    const current = await readGuestDraft('a');
    const claims = await Promise.all(['x', 'y'].map(ownerId => failure(() => writeGuestDraft({ ...current, ownerId }))));
    const claimed = await readGuestDraft('a');
    const badSave = await failure(() => writeGuestDraft({ ...claimed, ownerId: null }));
    const badDelete = await failure(() => removeGuestDraft('a'));
    const offered = await findGuestDraft(current);
    await removeGuestDraft('a', claimed.ownerId);
    const staleTab = await failure(() => writeGuestDraft(current));
    return [staleEdit, staleClaim, claims.sort(), badSave, badDelete, claimed.title, offered, staleTab, await readGuestDraft('a')];
  });
  const conflict = 'InvalidStateError';
  assert.deepEqual(locked, [conflict, conflict, [conflict, null], conflict, conflict, 'Mới', null, conflict, null]);

  const owned = await page.evaluate(async () => {
    const { findOwnedGuestDrafts, readGuestDraft, writeGuestDraft, removeGuestDraft } = globalThis.storage;
    const base = await readGuestDraft('c');
    // Bản v1 bị gián đoạn sau khi gắn tài khoản không có khóa match.
    await new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open('momevia:guest-cards', 1);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('drafts', 'readwrite');
        transaction.oncomplete = () => { db.close(); resolve(); };
        transaction.onabort = () => { db.close(); reject(transaction.error); };
        for (const [id, ownerId, age] of [['old', 'x', 60], ['other', 'y', 20], ['expired', 'x', 86_400_000]]) {
          const savedAt = Date.now() - age;
          transaction.objectStore('drafts').put({ id, savedAt, draft: { ...base, id, ownerId, savedAt } });
        }
      };
    });
    const current = await readGuestDraft('b');
    const claimedAt = await writeGuestDraft({ ...current, ownerId: 'x' });
    const list = await findOwnedGuestDrafts('x');
    const latest = await writeGuestDraft({ ...await readGuestDraft('b'), title: 'Đang sửa' });
    const staleDelete = await removeGuestDraft('b', 'x', claimedAt).then(() => null, error => error.name);
    const title = (await readGuestDraft('b')).title;
    await removeGuestDraft('b', 'x', latest);
    return { list, staleDelete, title, deleted: await readGuestDraft('b'), expired: await readGuestDraft('expired') };
  });
  assert.deepEqual(owned, { list: [
    { id: 'b', cardMode: 'greeting', cardSet: 'spring', savedAt: savedAt + 1 },
    { id: 'old', cardMode: 'invitation', cardSet: 'spring', savedAt: savedAt - 60 },
  ], staleDelete: conflict, title: 'Đang sửa', deleted: null, expired: null });

  const expired = await page.evaluate(async () => {
    const { readGuestDraft, writeGuestDraft, findGuestDraft } = globalThis.storage;
    const draft = await readGuestDraft('c');
    const initial = Date.now();
    Date.now = () => initial + 86_400_000;
    const offered = await findGuestDraft(draft);
    const { savedAt, ...copy } = draft;
    await writeGuestDraft({ ...copy, id: 'd' });
    Date.now = () => initial;
    return [offered, await readGuestDraft('c'), (await readGuestDraft('d')).id];
  });
  assert.deepEqual(expired, [null, null, 'd']);
});
