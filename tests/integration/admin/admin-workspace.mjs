import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium, request } from 'playwright';
import { registrationConsent } from '../../../web/js/shared/registration-consent.js';
import { captureAdminBaseline } from '../admin-qa/baseline.mjs';
import { runGiftModerationQa } from '../admin-qa/gift-moderation.mjs';
import { runStudioSetBrowserQa } from '../admin-qa/studio-set-browser.mjs';
import { runStudioStickerBrowserQa } from '../admin-qa/studio-sticker-browser.mjs';
import { checkResourceRowPricing } from '../admin-qa/resource-row-pricing.mjs';

const port = Number(process.env.ADMIN_QA_PORT || 4213);
const base = `http://127.0.0.1:${port}`;
const password = `QaAdmin${randomBytes(12).toString('hex')}8`;
const adminEmail = 'admin-workspace@example.test';
const ticketMessage = 'Yêu cầu QA kiểm tra bộ lọc và hiển thị hàng đợi hỗ trợ.';
const reviewPath = '/api/support/admin/requests';
const workflowPath = '/api/support/admin/work-items';
const auditPath = '/api/auth/admin/audit';
const adminPaths = ['/admin', '/admin/support', '/admin/journey', '/admin/accounts', '/admin/studio-catalog',
  '/admin/studio-resources', '/admin/privacy', '/admin/reports', '/admin/featured', '/admin/operations', '/admin/audit'];

async function screenshot(page, file) {
  const directory = process.env.ADMIN_QA_EVIDENCE_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: path.join(directory, file), fullPage: true, animations: 'disabled' });
}

async function apiJson(response, status) {
  const body = await response.json();
  assert.equal(response.status(), status, `${new URL(response.url()).pathname}${body.code ? ` (${body.code})` : ''}`);
  return body;
}

async function emailLogin(client, email, role) {
  const { user } = await apiJson(await client.post('/api/auth/login', { data: { email, password } }), 200);
  assert.equal(user.role, role);
  assert(!Object.hasOwn(user, 'passwordHash'));
  return user;
}

async function register(client, email, name) {
  const { user } = await apiJson(await client.post('/api/auth/register', { data: {
    email, name, password, confirmPassword: password, consent: registrationConsent(true, true),
  } }), 201);
  return user;
}

async function assertBoundaries({ guest, sender, member, admin }) {
  for (const [actor, code] of [[guest, 401], [sender, 403], [member, 403], [admin, 200]]) {
    for (const url of [reviewPath, workflowPath, auditPath, '/api/designs/admin/journey', '/api/auth/admin/accounts',
      '/api/designs/admin/studio-catalog?kind=set', '/api/auth/admin/operations', '/api/designs/admin/studio-featured',
      '/api/auth/admin/ops-report?kind=daily']) {
      const response = await actor.get(url);
      assert.equal(response.status(), code, url);
      assert.match(response.headers()['cache-control'], /no-store/);
    }
  }
  const journey = await apiJson(await admin.get('/api/designs/admin/journey'), 200);
  assert.equal(journey.storageConfigured, false);
  assert.equal(journey.collectionEnabled, false);
}

async function browserLogin(page) {
  await page.goto(base + '/login');
  const form = page.locator('#email-login-form');
  await form.locator('[name=email]').fill(adminEmail);
  await form.locator('[name=password]').fill(password);
  const login = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/login'
    && response.request().method() === 'POST');
  await form.getByRole('button', { name: /Đăng nhập|Sign in/ }).click();
  await apiJson(await login, 200);
  await page.waitForURL(url => url.pathname !== '/login');
}

async function assertNavigation(page, current, locale) {
  await page.waitForURL(url => url.pathname === current);
  const nav = page.getByRole('navigation', { name: locale === 'vi' ? 'Điều hướng quản trị' : 'Admin navigation' });
  await nav.waitFor();
  const toggle = nav.locator('.admin-nav-toggle');
  if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') === 'false') await toggle.press('Enter');
  for (const href of adminPaths) {
    const link = nav.getByRole('link').and(nav.locator(`a[href="${href}"]`));
    await link.waitFor();
    assert.equal(await link.getAttribute('aria-current'), href === current ? 'page' : null, href);
  }
  assert.equal(await nav.locator('a[aria-current=page]').count(), adminPaths.includes(current) ? 1 : 0);
  assert(await page.evaluate(() => {
    const root = globalThis.document.documentElement;
    return root.scrollWidth <= root.clientWidth;
  }), `Admin layout overflows horizontally at ${current}`);
  return nav;
}

async function checkAdminViews(browser, ticketCode) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', locale: 'vi-VN' });
  page.setDefaultTimeout(10_000);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await browserLogin(page);
  // Admin vào Quản trị bằng nút nổi bật trên header; menu tài khoản không lặp lại mục này.
  const account = page.locator('[aria-controls=account-menu]');
  await account.press('Enter');
  assert.equal(await page.locator('#account-menu a[href="/admin"]').count(), 0);
  // Admin xử lý hỗ trợ trong Quản trị: menu không có Hộp thư hỗ trợ, link /support chuyển sang /admin/support.
  assert.equal(await page.locator('#account-menu a[href="/support"]').count(), 0);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { globalThis.history.pushState(null, '', '/support'); globalThis.dispatchEvent(new globalThis.PopStateEvent('popstate')); });
  await page.waitForURL('**/admin/support');
  assert.equal(await page.locator('[data-support-inbox]').count(), 0);
  await page.locator('.site-header .nav-admin[href="/admin"]').click();
  let nav = await assertNavigation(page, '/admin', 'vi');
  await page.getByRole('heading', { level: 1, name: 'Tổng quan quản trị' }).waitFor();
  await page.locator('.admin-overview__metric-value').first().getByText('3', { exact: true }).waitFor();
  await screenshot(page, 'admin-overview-desktop.png');
  const support = nav.getByRole('link').and(nav.locator('a[href="/admin/support"]'));
  await support.press('Enter');
  await assertNavigation(page, '/admin/support', 'vi');
  await page.getByText(ticketCode, { exact: false }).waitFor();
  await page.locator('[data-work-open]').first().click();
  await page.getByText(ticketMessage, { exact: true }).waitFor();

  await page.route('**/api/support/admin/work-items?*', route => route.abort('failed'));
  await page.reload();
  await page.getByText('Chưa tải được yêu cầu hỗ trợ.', { exact: true }).waitFor();
  assert.equal(await page.getByText(ticketMessage, { exact: true }).count(), 0);
  await page.unroute('**/api/support/admin/work-items?*');

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileMenu = page.locator('[aria-controls=mobile-nav]');
  await mobileMenu.press('Enter');
  assert.equal(await page.locator('#mobile-nav a[href="/support"]').count(), 0);
  await page.locator('#mobile-nav').getByRole('link').and(page.locator('a[href="/admin"]')).click();
  nav = await assertNavigation(page, '/admin', 'vi');
  await nav.getByRole('link').and(nav.locator('a[href="/admin/support"]')).press('Enter');
  nav = await assertNavigation(page, '/admin/support', 'vi');
  await nav.getByRole('link').and(nav.locator('a[href="/admin/journey"]')).press('Enter');
  nav = await assertNavigation(page, '/admin/journey', 'vi');
  await page.getByText('Chưa cấu hình nơi lưu số liệu hành trình.', { exact: true }).waitFor();
  for (const [path, visible] of [['/admin/operations', 'Sức khỏe vận hành'],
    ['/admin/studio-resources', 'Tài nguyên Card Studio']]) {
    await page.locator(`nav.admin-workspace__nav a[href="${path}"]`).press('Enter');
    await assertNavigation(page, path, 'vi');
    await page.locator('.admin-workspace__content').getByText(visible, { exact: true }).first().waitFor();
    // Báo cáo Telegram chưa cấu hình: hiện trạng thái, có bản xem trước và nút gửi thử bị khóa.
    if (path === '/admin/operations') {
      const report = page.locator('[data-ops-report]');
      await report.getByText('Báo cáo Telegram', { exact: true }).waitFor();
      await report.getByText('Chưa cấu hình', { exact: true }).waitFor();
      await report.locator('.admin-ops-report__preview').getByText(/Momevia · Báo cáo ngày/).waitFor();
      assert.equal(await report.getByRole('button', { name: 'Gửi thử vào nhóm' }).isDisabled(), true);
      await report.locator('[data-ops-kind]').selectOption('weekly');
      await report.locator('.admin-ops-report__preview').getByText(/Momevia · Báo cáo tuần/).waitFor();
    }
  }
  await page.locator('nav.admin-workspace__nav a[href="/admin/accounts"]').press('Enter');
  await assertNavigation(page, '/admin/accounts', 'vi');
  const search = page.getByRole('searchbox', { name: 'Tìm tên hoặc email' });
  await search.fill('sender-workspace');
  await search.press('Enter');
  const accountRow = page.locator('[data-account-id]').filter({ hasText: 'sender-workspace@example.test' });
  await accountRow.press('Enter');
  const detail = page.locator('[data-account-edit]');
  await detail.locator('[name=action]').selectOption('lock');
  await detail.locator('[name=reason]').selectOption('security_review');
  await screenshot(page, 'admin-accounts-mobile.png');
  await detail.getByRole('button', { name: 'Áp dụng thay đổi' }).click();
  await page.getByText('Đã áp dụng thay đổi.', { exact: true }).waitFor();
  await page.locator('nav.admin-workspace__nav a[href="/admin/audit"]').press('Enter');
  await assertNavigation(page, '/admin/audit', 'vi');
  const locked = page.locator('.admin-module__item').filter({ hasText: 'account.locked' });
  await locked.getByText('Rà soát bảo mật', { exact: true }).waitFor();

  await page.goto(`${base}/admin/missing-workspace-route`);
  await page.getByText('Trang bạn yêu cầu không tồn tại.', { exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { level: 1, name: 'Tổng quan quản trị' }).count(), 0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base + '/admin');
  await page.locator('#site-header .nav-actions [data-locale-select]').selectOption('en');
  await page.waitForFunction(() => globalThis.document.documentElement.lang === 'en');
  await assertNavigation(page, '/admin', 'en');
  await page.getByRole('heading', { level: 1, name: 'Admin overview' }).waitFor();
  assert.deepEqual(pageErrors, []);
  await page.close();
}

async function checkDeniedViews(browser, storageStates) {
  for (const storageState of storageStates) {
    const context = await browser.newContext({ storageState, locale: 'vi-VN' });
    try {
      const page = await context.newPage();
      for (const url of adminPaths) {
        await page.goto(base + url);
        await page.getByText('Bạn cần quyền quản trị viên để truy cập.', { exact: true }).waitFor();
        assert.equal(await page.getByRole('navigation', { name: 'Điều hướng quản trị' }).count(), 0);
      }
    } finally {
      await context.close();
    }
  }
}

assert(Number.isInteger(port) && port >= 1024 && port <= 65_535 && ![4100, 4110].includes(port));
const directory = await mkdtemp(path.join(os.tmpdir(), 'momevia-admin-workspace-'));
const clients = [];
let app, browser;
try {
  // This harness always uses fresh JSON and no payment provider or database.
  Object.assign(process.env, {
    NODE_ENV: 'test', MOMEVIA_DATA_DIR: directory, PUBLIC_BASE_URL: base, ALLOWED_ORIGINS: '',
    HTTPS_CERT_FILE: '', HTTPS_KEY_FILE: '', IDENTITY_STORAGE: 'json', SUPPORT_STORAGE: 'json',
    DESIGNS_STORAGE: 'json', GIFTS_STORAGE: 'json',
    CANVAS_READ_ENABLED: 'true', CANVAS_EDIT_ENABLED: 'true', CANVAS_PUBLISH_ENABLED: 'true',
    RECIPIENT_NAMING_ENABLED: 'true', RECIPIENT_NAMING_OWNER_IDS: '', MOMEVIA_PERF_INTERVAL_MS: '0',
    MVP_JOURNEY_STORAGE: '', MVP_JOURNEY_ENABLED: 'false',
    AUTH_REQUIRE_EMAIL_VERIFICATION: 'false', PASSWORD_BREACH_LOOKUP: 'false', DEMO_AUTH_ENABLED: 'false',
    RECOVERY_MAIL_URL: '', RECOVERY_MAIL_TOKEN: '', PAYMENT_ENABLED: 'false', PAYMENT_LIVE_ENABLED: 'false',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '',
    GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', ZALO_APP_ID: '', ZALO_APP_SECRET: '',
    MYSQL_PASSWORD: '', JWT_SECRET: randomBytes(32).toString('hex'), INTERNAL_SERVICE_KEY: randomBytes(32).toString('hex'),
    TEST_ACCOUNT_ENABLED: 'true', TEST_ACCOUNT_NAME: 'Admin QA workspace', TEST_ACCOUNT_EMAIL: adminEmail,
    TEST_ACCOUNT_PASSWORD: password, TEST_ACCOUNT_ROLE: 'admin',
  });
  const { createHttpApp } = await import('../../../src/server/app.mjs');
  app = await createHttpApp();
  await once(app.listen(port), 'listening');
  async function context() {
    const client = await request.newContext({ baseURL: base });
    clients.push(client);
    return client;
  }
  const [guest, sender, member, admin] = await Promise.all(Array.from({ length: 4 }, context));
  await emailLogin(admin, adminEmail, 'admin');
  const senderEmail = 'sender-workspace@example.test', memberEmail = 'member-workspace@example.test';
  const members = await context();
  await register(members, senderEmail, 'QA Sender');
  const registeredMember = await register(members, memberEmail, 'QA Sender 2');
  // Role Creator đã gỡ: Admin không gán được nữa.
  await apiJson(await admin.post(`/api/auth/admin/users/${registeredMember.id}/role`, { data: { role: 'creator' } }), 400);
  await emailLogin(sender, senderEmail, 'sender');
  await emailLogin(member, memberEmail, 'sender');
  await captureAdminBaseline({ apiJson, guest, sender });
  if (!process.argv.includes('--baseline')) {
    const { requests: empty } = await apiJson(await admin.get(reviewPath), 200);
    assert.deepEqual(empty, []);
    const { ticket } = await apiJson(await sender.post('/api/support/requests', { data: {
      name: 'QA Sender', email: senderEmail, topic: 'Yêu cầu khác', message: ticketMessage,
    } }), 201);
    await assertBoundaries({ guest, sender, member, admin });
    await runGiftModerationQa({ admin, guest, sender, lockedGuest: await context(), apiJson });
    const { requests } = await apiJson(await admin.get(reviewPath), 200);
    assert(requests.some(item => item.code === ticket.code && item.message === ticketMessage));
    console.log('PASS Admin API guards for signed-out, sender, second sender and admin sessions, live support ticket and unconfigured Journey');
    browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
    await runStudioSetBrowserQa({ browser, base, admin, sender, guest, apiJson });
    await runStudioStickerBrowserQa({ browser, base, admin, sender, guest, apiJson });
    await checkResourceRowPricing({ browser, base, admin });
    await checkAdminViews(browser, ticket.code);
    await checkDeniedViews(browser, [undefined, await sender.storageState(), await member.storageState()]);
    console.log('PASS Admin email login, account navigation, workspace routes, keyboard, mobile, VI/EN, missing route and load error');
  }
} finally {
  await browser?.close();
  await Promise.all(clients.map(client => client.dispose()));
  if (app?.server.listening) {
    const closed = once(app.server, 'close');
    app.server.close();
    await closed;
  }
  await app?.close();
  await rm(directory, { recursive: true, force: true });
}
