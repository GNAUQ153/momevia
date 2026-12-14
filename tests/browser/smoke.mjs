import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

// Chạy trong fixture của tests/integration/architecture.mjs, không dùng service/data local.
export async function runBrowserSmoke(base) {
  const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}) });
  try {
    const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
    const errors = [];
    const failures = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.url().startsWith(base) && response.status() >= 400) failures.push(`${response.status()} ${new URL(response.url()).pathname}`); });
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    await page.goto(base + '/');
    await page.locator('#main .landing-hero').waitFor();
    await page.goto(base + '/register');
    const email = `browser-${randomUUID()}@example.test`;
    const password = 'BrowserRegression123';
    await page.locator('#register-form input[name="name"]').fill('Browser QA');
    await page.locator('#register-form input[name="email"]').fill(email);
    await page.locator('#register-form input[name="password"]').fill(password);
    await page.locator('#register-form input[name="confirmPassword"]').fill(password);
    await page.locator('#auth-terms').check();
    await page.locator('#auth-privacy').check();
    await page.locator('#register-form button[type="submit"]').click();
    await page.waitForURL('**/studio');
    await page.locator('.dashboard-heading').first().waitFor();
    // Kho mẫu, Yêu thích và Creator đã gỡ: link cũ về trang bộ thiết kế của Card Studio.
    for (const legacy of ['/creator', '/favorites']) {
      await page.goto(base + legacy);
      await page.waitForURL('**/explore');
    }
    await page.locator('.design-sets-page .design-set__use').first().click();
    // "Dùng bộ này" mở popup chọn loại thiệp trước khi vào Studio.
    await page.locator('dialog.create-dialog[open] .create-choice--greeting').click();
    await page.waitForURL(url => /^\/design\/[0-9a-f-]{36}$/.test(url.pathname));
    const action = name => page.locator(`.cs-studio [data-editor-action="${name}"]`);
    await action('preview').waitFor();
    assert.equal(await action('save').count(), 0);
    // New delivery collects recipient details later; sender name and message block this draft.
    await action('publish').click();
    const notice = page.getByRole('region', { name: 'Hoàn thiện thiệp trước khi gửi' });
    await notice.getByText('Còn 2 mục cần kiểm tra').waitFor();
    await page.locator('.editor-error').waitFor({ state: 'hidden' });
    assert.equal(await notice.getByRole('heading').evaluate(node => node === node.ownerDocument.activeElement), true);
    for (const [key, label, value, remaining] of [
      ['senderName', 'Tên người gửi', 'Browser QA', 1],
      ['message', 'Lời nhắn', 'Browser refactor regression', 0],
    ]) {
      await notice.getByRole('button', { name: label, exact: true }).click();
      const input = page.locator(`[data-card-binding="${key}"]`);
      assert.equal(await input.evaluate(node => node === node.ownerDocument.activeElement), true);
      await input.fill(value);
      if (remaining) await notice.getByText(`Còn ${remaining} mục cần kiểm tra`).waitFor();
    }
    await notice.waitFor({ state: 'hidden' });
    await page.locator('.editor-save-status[data-tone="saved"]').filter({ hasText: 'Đã lưu' }).waitFor();
    await action('publish').click();
    await confirmGiftAccess(page);
    await page.waitForURL('**/success/*');
    await page.locator('[data-action="qr"]').click();
    await page.locator('.qr-image').waitFor();
    assert((await page.locator('.qr-image').getAttribute('src')).startsWith('data:image/gif;base64,'));
    await page.setViewportSize({ width: 390, height: 844 });
    const qrDialog = page.locator('#modal-root .dialog');
    const close = qrDialog.locator('.dialog-close');
    await assertBackgroundInert(page, true);
    await close.focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await qrDialog.evaluate(node => node.contains(node.ownerDocument.activeElement)), true);
    await page.keyboard.press('Tab');
    assert.equal(await close.evaluate(node => node === node.ownerDocument.activeElement), true);
    if (process.env.BROWSER_ARTIFACT_DIR) {
      const directory = path.resolve(process.env.BROWSER_ARTIFACT_DIR);
      fs.mkdirSync(directory, { recursive: true });
      await page.screenshot({ path: path.join(directory, 'qr-mobile.png'), fullPage: true });
    }
    await page.keyboard.press('Escape');
    await qrDialog.waitFor({ state: 'detached' });
    await assertBackgroundInert(page, false);
    // No reply card was added while editing. Allowing replies at publish must still give a new guest the form.
    const guest = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await guest.goto(await page.locator('#share-link').inputValue());
    await guest.getByRole('button', { name: 'Chạm vào phong thư để mở' }).press('Enter');
    await guest.locator('.cs-player .cs-env__items.is-risen [data-item="card"]').press('Enter');
    await guest.locator('.cs-player [data-response-page]').getByRole('button', { name: 'Gửi lời đáp' }).waitFor();
    await guest.close();
    await page.request.post(base + '/api/auth/logout');
    await page.goto(base + '/login');
    await page.locator('#email-login-form input[name="email"]').fill(email);
    await page.locator('#email-login-form input[name="password"]').fill(password);
    await page.locator('#email-login-form button[type="submit"]').click();
    await page.waitForURL('**/studio');
    assert.deepEqual(errors, [], 'Browser JavaScript errors');
    assert.deepEqual(failures, [], 'Local HTTP resource/API failures');
    console.log('PASS Browser: register/login, legacy redirects, Card Studio publication and local QR (isolated data)');
  } finally { await browser.close(); }
}
import { confirmGiftAccess } from './gift-access.mjs';

async function assertBackgroundInert(page, expected) {
  for (const selector of ['#main', '#site-header', '#site-footer', '.site-tools']) {
    assert.equal(await page.locator(selector).evaluate(node => node.inert), expected, selector);
  }
  const floatingCta = page.locator('[data-floating-cta]');
  if (await floatingCta.count()) {
    assert.equal(await floatingCta.evaluate(node => node.inert), expected, '[data-floating-cta]');
  }
}
