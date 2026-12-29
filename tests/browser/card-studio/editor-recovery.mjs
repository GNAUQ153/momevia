import assert from 'node:assert/strict';

// Giả lập riêng phần lưu trữ của trang, không thay đổi cookie đăng nhập.
export async function verifyEditorRecovery(context, url, readDesign) {
  const page = await context.newPage();
  const savePath = '**/designs/designs/*/save';
  const backupReady = page.locator('.editor-save-status[data-tone=warning][title*="bản nháp tạm"]');
  const title = page.locator('.editor-title');
  const dialogs = [];
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.type());
    await dialog.accept();
  });
  await page.addInitScript(() => {
    const storage = globalThis.Storage.prototype;
    const write = storage.setItem;
    storage.setItem = function (key, value) {
      if (key.startsWith('momevia:canvas:recovery:')) throw new DOMException('Full', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  await page.goto(url);
  await title.click();
  await page.route(savePath, (route) => route.abort());
  await title.fill('Nháp khi bộ nhớ đầy');
  await backupReady.waitFor({ timeout: 6000 });
  await title.fill('Nháp mới nhất khi đầy');
  await backupReady.waitFor({ timeout: 6000 });
  const entry = await page.evaluate(() => globalThis.history.state);
  assert.equal(typeof entry.editorRecovery, 'string');
  assert(!JSON.stringify(entry).includes('Nháp mới nhất'));
  const fresh = await context.newPage();
  let prompted = false;
  fresh.on('dialog', async (dialog) => {
    prompted = true;
    await dialog.dismiss();
  });
  await fresh.goto(url);
  assert.equal(await fresh.locator('.editor-title').inputValue(), (await readDesign()).title);
  assert(!prompted);
  await fresh.close();
  await page.unroute(savePath);
  await page.reload();
  await page.locator('.editor-save-status[data-tone=saved]').waitFor({ timeout: 6000 });
  assert.deepEqual(dialogs, ['beforeunload', 'confirm']);
  assert.equal((await readDesign()).title, 'Nháp mới nhất khi đầy');
  assert.equal(await page.evaluate(() => globalThis.history.state.editorRecovery), undefined);
  console.log('PASS Quota fallback survived reload, stayed isolated from a new tab and synced the latest edit.');

  async function waitForCleanup() {
    await page.waitForFunction(
      () =>
        new Promise((resolve, reject) => {
          const open = globalThis.indexedDB.open('momevia:editor-recovery');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const count = db.transaction('drafts').objectStore('drafts').count();
            count.onsuccess = () => resolve(count.result === 0);
            db.close();
          };
        }),
      null,
      { timeout: 5000 },
    );
  }
  await waitForCleanup();
  await page.route(savePath, (route) => route.abort());
  await title.fill('Bỏ thay đổi đang chờ');
  await backupReady.waitFor({ timeout: 6000 });
  await page.locator('[data-editor-action=studio]').click();
  await page.waitForURL('**/studio');
  await waitForCleanup();
  assert.equal((await readDesign()).title, 'Nháp mới nhất khi đầy');
  console.log('PASS Server confirmation and explicit discard cleared the IndexedDB backup.');

  await page.goto(url);
  await title.click();
  await title.fill('Bản tạm hết hạn');
  await backupReady.waitFor({ timeout: 6000 });
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = globalThis.indexedDB.open('momevia:editor-recovery');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('drafts', 'readwrite');
          const cursor = tx.objectStore('drafts').openCursor();
          cursor.onsuccess = () => {
            if (!cursor.result) return tx.abort();
            cursor.result.update({ ...cursor.result.value, savedAt: Date.now() - 86_400_001 });
          };
          tx.onabort = () => reject(tx.error);
          tx.oncomplete = () => resolve();
          db.close();
        };
      }),
  );
  dialogs.length = 0;
  await page.reload();
  assert.equal(await title.inputValue(), 'Nháp mới nhất khi đầy');
  assert.deepEqual(dialogs, ['beforeunload']);
  await waitForCleanup();
  await page.close();
  console.log('PASS An expired fallback was removed on access without offering recovery.');

  const blocked = await context.newPage();
  await blocked.addInitScript(() => {
    for (const key of ['localStorage', 'sessionStorage', 'indexedDB']) {
      Object.defineProperty(globalThis, key, {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    }
  });
  await blocked.goto(url);
  const field = blocked.locator('.editor-title');
  await field.click({ timeout: 6000 });
  await context.setOffline(true);
  await blocked.waitForFunction(() => !globalThis.navigator.onLine);
  await field.fill('Chỉ còn bản trong tab');
  const warning = blocked.locator('[data-backup-warning]');
  await warning.waitFor({ timeout: 5000 });
  assert.match(await warning.innerText(), /Tránh đóng tab/);
  assert.equal((await readDesign()).title, 'Nháp mới nhất khi đầy');
  await context.setOffline(false);
  await blocked.locator('.editor-save-status[data-tone=saved]').waitFor({ timeout: 6000 });
  assert(await warning.isHidden());
  assert.equal((await readDesign()).title, 'Chỉ còn bản trong tab');
  await blocked.close();
  console.log('PASS Blocked storage getters did not break the editor. Offline warning cleared after reconnect.');
}
