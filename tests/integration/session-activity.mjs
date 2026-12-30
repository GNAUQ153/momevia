import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createHttpApp } from '../../src/server/app.mjs';
import { sessionTtlSeconds } from '../../src/shared/security.mjs';
import { registrationConsent } from '../../web/js/shared/registration-consent.js';
import { verifyEditorRecovery } from '../browser/card-studio/editor-recovery.mjs';

const root = await mkdtemp(join(tmpdir(), 'momevia-activity-'));
Object.assign(process.env, {
  MOMEVIA_DATA_DIR: root, NODE_ENV: 'test', IDENTITY_STORAGE: 'json', DESIGNS_STORAGE: 'json',
  GIFTS_STORAGE: 'json', SUPPORT_STORAGE: 'json', CANVAS_READ_ENABLED: 'true', CANVAS_EDIT_ENABLED: 'true',
  PAYMENT_ENABLED: 'false', PAYMENT_LIVE_ENABLED: 'false',
});
const config = { baseUrl: 'http://127.0.0.1', jwtSecret: randomUUID(), internalKey: randomUUID(), giftTtlDays: 365 };
let app, browser;
try {
  app = await createHttpApp(config);
  // Khi bật cờ này, máy chủ cắt kết nối của mọi lần ghi thiết kế như lúc mất mạng thật. Giả lập ngoại tuyến của
  // Playwright có thể bị gỡ khi trang đang rời đi, lúc đó trang nhận sự kiện online và lưu tiếp (trình duyệt thật không như vậy).
  let dropDesignWrites = false;
  const [handleRequest] = app.server.listeners('request');
  app.server.removeAllListeners('request');
  app.server.on('request', (req, res) => {
    if (dropDesignWrites && req.method !== 'GET' && req.url.startsWith('/api/designs/')) return req.socket.destroy();
    return handleRequest(req, res);
  });
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const base = config.baseUrl + ':' + app.server.address().port;
  config.baseUrl = base;
  const { sessions, service } = app.modules.identity;
  const email = 'active@example.test', password = 'SessionTest123!';
  const res = await fetch(base + '/api/auth/register', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, name: 'QA', password, confirmPassword: password, consent: registrationConsent(true, true) }),
  });
  assert.equal(res.status, 201);
  const user = service.users.get((await res.json()).user.id);
  // Hai phiên còn hai phút. Chỉ dịch đồng hồ trong lúc tạo dữ liệu JSON đồng bộ.
  const now = Date.now;
  function almostExpired() {
    Date.now = () => now() - (sessionTtlSeconds - 120) * 1000;
    try { return sessions.create(user); } finally { Date.now = now; }
  }
  const active = almostExpired(), idle = almostExpired();
  const original = sessions.find(active), untouched = sessions.find(idle);
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  async function open(token) {
    const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1400, height: 900 } });
    await context.addCookies([{ name: 'session', value: token, url: base, httpOnly: true, sameSite: 'Lax' }]);
    return context.newPage();
  }
  const other = await open(idle);
  await other.goto(base + '/studio');
  await other.locator('[data-studio-search]').waitFor();
  const page = await open(active);
  const context = page.context();
  let renewals = 0;
  const renewalPath = '/api/auth/sessions/renew';
  page.on('request', req => { if (req.url().endsWith(renewalPath)) renewals++; });
  await page.goto(base + '/design/new?selectedSet=cherry-post&type=greeting');
  const title = page.locator('.editor-title');
  await title.waitFor();
  const url = page.url();
  const read = async () => (await (await page.request.get(base + '/api/designs/designs/' + url.split('/').pop())).json()).design;
  await title.dispatchEvent('keydown', { key: 'a' });
  await page.mouse.move(10, 10);
  assert.equal(renewals, 0);
  const renewed = page.waitForResponse('**' + renewalPath);
  await title.click();
  assert.equal((await renewed).status(), 200);
  await title.fill('Đang soạn thiệp');
  await page.locator('.editor-save-status[data-tone=saved]').waitFor();
  assert.equal((await read()).title, 'Đang soạn thiệp');
  const cookie = (await context.cookies(base)).find(row => row.name === 'session');
  assert(cookie.httpOnly && cookie.sameSite === 'Lax');
  const updated = sessions.find(cookie.value);
  assert.equal(updated.jti, original.jti);
  assert(updated.exp >= now() / 1000 + sessionTtlSeconds - 20);
  assert.equal(renewals, 1);
  assert.deepEqual(sessions.find(idle), untouched);
  assert.equal((await other.context().cookies(base)).find(row => row.name === 'session').value, idle);
  Date.now = () => now() + 180_000;
  try {
    assert.equal(sessions.find(idle), null);
    assert.equal(sessions.find(active), null);
    assert.equal(sessions.find(cookie.value).sub, user.id);
  } finally { Date.now = now; }
  console.log('PASS Active editor renewed once, second browser expired at original time.');

  sessions.revoke(cookie.value);
  const failed = page.waitForResponse('**/designs/designs/*/save');
  await title.fill('Giữ bản này sau đăng nhập');
  assert.equal((await failed).status(), 401);
  const again = page.locator('[data-login-again]');
  await again.waitFor();
  const next = context.waitForEvent('page');
  await again.click();
  const login = await next;
  const form = login.locator('#email-login-form');
  await form.locator('[name=email]').fill(email);
  await form.locator('[name=password]').fill(password);
  await form.locator('[type=submit]').click();
  await login.waitForURL('**/studio');
  await login.close();
  await page.bringToFront();
  await page.locator('.editor-save-status[data-tone=saved]').waitFor({ timeout: 5000 });
  assert.equal((await read()).title, 'Giữ bản này sau đăng nhập');
  await title.fill('Tên mới nhất sau khi đăng nhập');
  await title.press('Control+s');
  await page.locator('.editor-save-status[data-tone=saved]').waitFor();
  assert.equal(page.url(), url);
  assert.equal((await read()).title, 'Tên mới nhất sau khi đăng nhập');
  assert.equal(sessions.find(cookie.value), null);
  assert(await again.isHidden());
  console.log('PASS Revoked session stayed invalid, sign-in in another tab restored saving without reload.');

  // Một tab khác đã đổi tài khoản trước lần tự lưu đầu tiên, không qua lỗi hết phiên.
  const different = await context.request.post(base + '/api/auth/register', {
    data: { email: 'second@example.test', name: 'Second QA', password, confirmPassword: password,
      consent: registrationConsent(true, true) },
  });
  assert.equal(different.status(), 201);
  const switched = page.waitForResponse('**/designs/designs/*/save');
  await title.fill('Nháp sau khi đổi tài khoản');
  const mismatch = await switched;
  console.log('Save after account switch', mismatch.status(), (await mismatch.json()).messageKey);
  assert.equal(mismatch.status(), 409);
  assert.equal((await mismatch.json()).messageKey, 'trial.otherPending');
  await again.waitFor();
  const drafts = await (await context.request.get(base + '/api/designs/designs')).json();
  assert.equal(drafts.designs.length, 0);
  let attempts = 0;
  page.on('request', req => { if (req.url().endsWith('/save')) attempts++; });
  const checked = page.waitForResponse('**/api/auth/me');
  await page.locator('[data-editor-action=retry-save]').click();
  await checked;
  assert.equal(attempts, 0);
  assert.equal((await context.request.post(base + '/api/auth/login', { data: { email, password } })).status(), 200);
  assert.equal((await read()).title, 'Tên mới nhất sau khi đăng nhập');
  await page.locator('[data-editor-action=retry-save]').click();
  await page.locator('.editor-save-status[data-tone=saved]').waitFor();
  assert.equal((await read()).title, 'Nháp sau khi đổi tài khoản');
  console.log('PASS Account switch paused saving and kept the draft until the original owner returned.');

  // Đăng nhập đúng tài khoản nhưng mất mạng khi tab soạn thảo kiểm tra lại phiên.
  sessions.revoke((await context.cookies(base)).find(row => row.name === 'session').value);
  const expired = page.waitForResponse('**/designs/designs/*/save');
  await title.fill('Đợi đăng nhập lại');
  assert.equal((await expired).status(), 401);
  await again.waitFor();
  assert.equal((await context.request.post(base + '/api/auth/login', { data: { email, password } })).status(), 200);
  await context.setOffline(true);
  await page.waitForFunction(() => !globalThis.navigator.onLine);
  const interrupted = page.waitForEvent('requestfailed', req => req.url().endsWith('/api/auth/me'));
  await page.locator('[data-editor-action=retry-save]').click();
  await interrupted;
  await title.fill('Sửa tiếp khi mất mạng');
  await context.setOffline(false);
  await page.locator('.editor-save-status[data-tone=saved]').waitFor({ timeout: 5000 });
  assert.equal((await read()).title, 'Sửa tiếp khi mất mạng');
  console.log('PASS Reconnecting after an interrupted owner check saved the latest edits automatically.');

  const recoveryKey = 'momevia:canvas:recovery:v2:' + user.id + ':' + url.split('/').pop();
  const recovery = () => page.evaluate(key => JSON.parse(globalThis.sessionStorage.getItem(key)), recoveryKey);
  async function answerDialog(type, accept, trigger) {
    const handled = page.waitForEvent('dialog', { timeout: 5000 }).then(async dialog => {
      const actual = dialog.type();
      if (accept) await dialog.accept();
      else await dialog.dismiss();
      assert.equal(actual, type);
    });
    await Promise.all([handled, trigger()]);
  }
  const leaveEditor = accept => answerDialog('confirm', accept, () => page.locator('[data-editor-action=studio]').click());
  const closeTab = accept => answerDialog('beforeunload', accept, () => page.close({ runBeforeUnload: true }));
  const saveRoute = '**/designs/designs/*/save';
  await page.route(saveRoute, route => route.abort(), { times: 1 });
  await title.fill('Thử lại sau lỗi mạng');
  await page.locator('.editor-save-status[data-tone=warning]').waitFor({ timeout: 5000 });
  assert.equal(await page.evaluate(() => globalThis.navigator.onLine), true);
  await page.locator('[data-editor-action=retry-save]').click();
  await page.locator('.editor-save-status[data-tone=saved]').waitFor({ timeout: 5000 });
  assert.equal((await read()).title, 'Thử lại sau lỗi mạng');
  console.log('PASS One failed save while still online kept the edit and manual retry succeeded.');

  const back = page.locator('[data-editor-action=studio]');
  const waiting = page.locator('.editor-save-status[data-tone=saving]').filter({ hasText: /vui lòng chờ|please wait/i });
  const saved = page.locator('.editor-save-status[data-tone=saved]');
  // Máy chủ đã ghi nhưng trình duyệt mất phản hồi mà không có sự kiện offline/online.
  const writes = [];
  const traceSave = async route => {
    writes.push(route.request().postDataJSON());
    if (writes.length !== 1) return route.continue();
    const response = await route.fetch();
    assert.equal(response.status(), 200);
    await route.abort();
  };
  const beforeLostReply = (await read()).revision;
  await page.route(saveRoute, traceSave);
  await title.fill('Mất phản hồi');
  await page.locator('.editor-save-status[data-tone=warning]').waitFor({ timeout: 5000 });
  assert.equal((await read()).title, 'Mất phản hồi');
  await title.fill('Viết tiếp khi chờ gửi lại');
  await saved.waitFor({ timeout: 10000 });
  await page.unroute(saveRoute, traceSave);
  assert.equal(writes.length, 3);
  assert.deepEqual(writes[0], writes[1]);
  assert.equal((await read()).revision, beforeLostReply + 2);
  assert.equal((await read()).title, 'Viết tiếp khi chờ gửi lại');
  assert.equal(await recovery(), null);
  console.log('PASS A lost response retried automatically, committed once and preserved newer edits.');
  async function holdNextSave() {
    const gate = Promise.withResolvers();
    await page.route(saveRoute, async route => {
      await gate.promise;
      await route.continue();
    }, { times: 1 });
    return gate.resolve;
  }
  const releaseFirst = await holdNextSave();
  const beforeExit = attempts;
  await title.fill('Lưu khi bấm về Studio');
  await back.click();
  await waiting.waitFor({ timeout: 5000 });
  await back.click();
  assert.equal(page.url(), url);
  assert.equal(attempts, beforeExit + 1);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  releaseFirst();
  await page.waitForURL('**/studio', { timeout: 5000 });
  assert.equal((await read()).title, 'Lưu khi bấm về Studio');
  assert.equal(await recovery(), null);
  console.log('PASS Repeated exit clicks waited for one confirmed save without blocking the screen.');

  await page.goBack();
  await title.waitFor({ timeout: 5000 });
  const releaseEdit = await holdNextSave();
  await title.fill('Đang đợi lưu');
  await back.click();
  await waiting.waitFor({ timeout: 5000 });
  await title.fill('Tiếp tục soạn khi chờ');
  releaseEdit();
  await saved.waitFor({ timeout: 5000 });
  assert.equal(page.url(), url);
  assert.equal((await read()).title, 'Tiếp tục soạn khi chờ');
  console.log('PASS Editing during the wait canceled navigation and saved the newer version.');

  const releaseClose = await holdNextSave();
  await title.fill('Ở lại sau khi hủy đóng tab');
  await back.click();
  await waiting.waitFor({ timeout: 5000 });
  await closeTab(false);
  releaseClose();
  await saved.waitFor({ timeout: 5000 });
  assert.equal(page.url(), url);
  assert.equal((await read()).title, 'Ở lại sau khi hủy đóng tab');
  console.log('PASS Canceling a native close canceled the pending in-app exit without stopping the save.');

  const releaseSlow = await holdNextSave();
  await title.fill('Đợi máy chủ chậm');
  const firstForwardSave = page.waitForRequest(saveRoute, { timeout: 5000 });
  await page.evaluate(() => globalThis.history.forward());
  await firstForwardSave;
  await waiting.waitFor({ timeout: 5000 });
  await page.waitForURL(url);
  const beforeSecondForward = attempts;
  const forwarded = page.waitForURL('**/studio', { timeout: 5000 });
  await page.evaluate(() => globalThis.history.forward());
  await forwarded;
  await page.waitForURL(url);
  assert.equal(attempts, beforeSecondForward);
  await page.locator('.editor-save-status[data-tone=warning]').waitFor({ timeout: 15000 });
  assert.equal(page.url(), url);
  assert.equal((await recovery()).value.title, 'Đợi máy chủ chậm');
  releaseSlow();
  await page.waitForURL('**/studio', { timeout: 5000 });
  assert.equal((await read()).title, 'Đợi máy chủ chậm');
  await page.goBack();
  await title.waitFor({ timeout: 5000 });
  console.log('PASS History navigation waited through the slow-save warning, then resumed after confirmation.');

  await page.route(saveRoute, route => route.abort());
  await title.fill('Bản khác chưa lưu');
  await back.click();
  await page.locator('.editor-save-status[data-tone=warning]').waitFor({ timeout: 5000 });
  assert.equal(page.url(), url);
  await leaveEditor(false);
  assert.equal((await recovery()).value.title, 'Bản khác chưa lưu');
  await title.fill('Sửa tiếp sau khi bấm Hủy');
  await leaveEditor(false);
  assert.equal((await recovery()).value.title, 'Sửa tiếp sau khi bấm Hủy');
  await leaveEditor(true);
  await page.waitForURL('**/studio');
  assert.equal(await recovery(), null);
  assert.equal((await read()).title, 'Đợi máy chủ chậm');
  await page.unroute(saveRoute);
  console.log('PASS Cancel twice retained edits. Confirmed in-app exit removed only the unsaved copy.');

  await page.goto(url);
  await title.waitFor();
  await context.setOffline(true);
  await page.waitForFunction(() => !globalThis.navigator.onLine);
  await title.click();
  await title.fill('Đóng lần một');
  await closeTab(false);
  assert.equal(await title.inputValue(), 'Đóng lần một');
  await title.fill('Sửa tiếp sau khi hủy đóng tab');
  await closeTab(false);
  assert.equal((await recovery()).value.title, 'Sửa tiếp sau khi hủy đóng tab');
  const resumed = page.waitForResponse('**' + renewalPath, { timeout: 5000 });
  await context.setOffline(false);
  assert.equal((await resumed).status(), 200);
  await page.locator('.editor-save-status[data-tone=saved]').waitFor({ timeout: 5000 });
  assert.equal((await read()).title, 'Sửa tiếp sau khi hủy đóng tab');
  assert.equal(await recovery(), null);
  console.log('PASS Browser warned again after cancel and edit. Reconnect retried recent activity and saved.');

  const clean = await context.newPage();
  await clean.goto(url);
  await clean.locator('.editor-title').click();
  let warned = false;
  clean.on('dialog', async dialog => { warned = true; await dialog.accept(); });
  await Promise.all([clean.waitForEvent('close'), clean.close({ runBeforeUnload: true })]);
  assert.equal(warned, false);
  await page.bringToFront();
  await context.setOffline(true);
  await page.waitForFunction(() => !globalThis.navigator.onLine);
  // Giả lập ngoại tuyến của Playwright không giữ được tới lúc trang rời đi hẳn (cả khi gỡ tab lẫn khi chuyển trang):
  // máy chủ test cắt mọi lần ghi cho tới khi đọc xong, như lúc mất mạng thật.
  dropDesignWrites = true;
  await title.fill('Bỏ phần chưa lưu');
  await answerDialog('beforeunload', true, () => page.goto('about:blank'));
  const designPath = base + '/api/designs/designs/' + url.split('/').pop();
  assert.equal((await (await context.request.get(designPath)).json()).design.title, 'Sửa tiếp sau khi hủy đóng tab');
  await page.close();
  await context.setOffline(false);
  const server = await context.request.get(designPath);
  assert.equal((await server.json()).design.title, 'Sửa tiếp sau khi hủy đóng tab');
  dropDesignWrites = false;
  console.log('PASS Clean tab closed without warning. Confirmed dirty tab close kept the last saved version.');

  // Mở lại cùng thiệp ở tab mới. Giữ phản hồi lưu để mô phỏng máy chủ đã ghi nhưng trình duyệt chưa biết.
  const reopened = await context.newPage();
  let unexpectedDialog = false;
  reopened.on('dialog', async dialog => { unexpectedDialog = true; await dialog.dismiss(); });
  await reopened.goto(url);
  const reopenedTitle = reopened.locator('.editor-title');
  await reopenedTitle.click();
  assert.equal(unexpectedDialog, false);
  assert.equal(await reopenedTitle.inputValue(), 'Sửa tiếp sau khi hủy đóng tab');
  assert.equal(await reopened.evaluate(key => globalThis.sessionStorage.getItem(key), recoveryKey), null);
  console.log('PASS Opening the design in a fresh tab did not restore discarded changes.');
  const committed = Promise.withResolvers();
  const release = Promise.withResolvers();
  let saves = 0;
  await reopened.route(saveRoute, async route => {
    saves++;
    const response = await route.fetch().catch(error => committed.reject(error));
    if (!response) return;
    committed.resolve(response.status());
    await release.promise;
    if (!reopened.isClosed()) await route.fulfill({ response });
  });
  try {
    const sent = reopened.waitForRequest(saveRoute, { timeout: 5000 });
    await reopenedTitle.fill('Đã đến máy chủ');
    await sent;
    assert.equal(await committed.promise, 200);
    await reopenedTitle.fill('Chưa gửi đi');
    await reopened.locator('.editor-save-status[data-tone=saving]').waitFor();
    reopened.removeAllListeners('dialog');
    const handled = reopened.waitForEvent('dialog', { timeout: 5000 }).then(async dialog => {
      await dialog.accept();
      assert.equal(dialog.type(), 'beforeunload');
    });
    await Promise.all([handled, reopened.waitForEvent('close'), reopened.close({ runBeforeUnload: true })]);
    assert.equal(saves, 1);
    const latest = await context.request.get(base + '/api/designs/designs/' + url.split('/').pop());
    assert.equal((await latest.json()).design.title, 'Đã đến máy chủ');
    console.log('PASS Closing before the save response retained the committed change and dropped the unsent edit.');
  } finally { release.resolve(); }

  // Đóng cả ngữ cảnh, bỏ qua hộp thoại và không phụ thuộc sự kiện khi thoát của trang.
  const forced = await open(almostExpired());
  await forced.goto(url);
  const forcedTitle = forced.locator('.editor-title');
  const renewal = forced.waitForResponse('**' + renewalPath);
  await forcedTitle.click();
  assert.equal((await renewal).status(), 200);
  const lastToken = (await forced.context().cookies(base)).find(row => row.name === 'session').value;
  const lastSession = sessions.find(lastToken);
  assert(lastSession.exp >= now() / 1000 + sessionTtlSeconds - 20);
  await forced.context().setOffline(true);
  await forced.waitForFunction(() => !globalThis.navigator.onLine);
  await forcedTitle.fill('Bị đóng cưỡng chế');
  await forced.context().close();
  assert.deepEqual(sessions.find(lastToken), lastSession);
  try {
    Date.now = () => (lastSession.exp - 1) * 1000;
    assert.equal(sessions.find(lastToken).jti, lastSession.jti);
    Date.now = () => lastSession.exp * 1000;
    assert.equal(sessions.find(lastToken), null);
  } finally { Date.now = now; }
  const afterForce = await context.request.get(base + '/api/designs/designs/' + url.split('/').pop());
  assert.equal((await afterForce.json()).design.title, 'Đã đến máy chủ');
  console.log('PASS Forced context close left the last token deadline unchanged and unsent edits off the server.');

  await verifyEditorRecovery(context, url, async () => {
    const response = await context.request.get(base + '/api/designs/designs/' + url.split('/').pop());
    return (await response.json()).design;
  });

  const studio = await context.newPage();
  await studio.goto(base + '/studio');
  const search = studio.locator('[data-studio-search]');
  await search.waitFor();
  const logout = studio.locator('[data-action=logout]');
  const menu = studio.locator('[data-action=account-menu]');
  await menu.click();
  const logoutPath = '**/api/auth/logout';
  const failedLogout = studio.waitForEvent('requestfailed', req => req.url().endsWith('/api/auth/logout'));
  await studio.route(logoutPath, route => route.abort(), { times: 1 });
  await logout.click();
  await failedLogout;
  const searched = studio.waitForResponse(response => {
    const target = new URL(response.url());
    return target.pathname.startsWith('/api/studio/') && target.searchParams.get('q') === 'Chưa đăng xuất';
  }, { timeout: 5000 });
  await search.fill('Chưa đăng xuất');
  assert.equal((await searched).status(), 200);
  assert.equal(await search.inputValue(), 'Chưa đăng xuất');
  assert.equal((await (await context.request.get(base + '/api/auth/me')).json()).user.id, user.id);
  if (!await logout.isVisible()) await menu.click();
  const gate = Promise.withResolvers();
  let logoutRequests = 0;
  await studio.route(logoutPath, async route => {
    logoutRequests++;
    await gate.promise;
    await route.continue();
  });
  await logout.dblclick();
  gate.resolve();
  await studio.waitForURL(base + '/', { timeout: 5000 });
  assert.equal(logoutRequests, 1);
  assert.equal((await (await context.request.get(base + '/api/auth/me')).json()).user, null);
  console.log('PASS Logout could be retried after a network error and a double click sent one request.');
} finally {
  await browser?.close();
  if (app?.server.listening) await new Promise(resolve => app.server.close(resolve));
  await app?.close();
  await rm(root, { recursive: true, force: true });
}
