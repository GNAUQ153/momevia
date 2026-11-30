import assert from 'node:assert/strict';
import { selectHeaderLocale } from './site-locale.mjs';
import path from 'node:path';
import { chromium } from 'playwright';
import { confirmGiftAccess } from './gift-access.mjs';

export async function runSenderJourneyBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const identity = await page.request.post(base + '/api/auth/login', {
      headers: { origin: base }, data: { email: 'env-qa@example.test', password: 'EnvFixturePass123' },
    });
    assert.equal(identity.status(), 200);
    const catalog = await (await page.request.get(base + '/api/catalog/templates')).json();
    const template = catalog.templates.find(item => item.id === 'snowglobe-countdown' && item.price === 0)
      || catalog.templates.find(item => item.price === 0);
    await page.goto(base + '/create/' + template.id);
    const workspace = page.locator('.editor-workspace.has-sender-journey.is-quick');
    const step = key => workspace.locator('[data-sender-step="' + key + '"]');
    const field = key => workspace.locator('[data-editor-field="binding.' + key + '"]');
    await step('write').waitFor();
    assert.equal(await step('write').getAttribute('aria-current'), 'step');
    await field('recipientName').fill('Minh Anh');
    await field('senderName').fill('Thảo');
    await field('message').fill('Chúc bạn một mùa thật ấm áp.');
    await workspace.locator('.editor-stage-scroll').getByText('Chúc bạn một mùa thật ấm áp.', { exact: true }).waitFor();
    assert.equal(await field('recipientName').inputValue(), 'Minh Anh');
    await step('wrap').click();
    const checkbox = workspace.locator('#sender-wrap-enabled');
    assert.equal(await checkbox.isChecked(), false);
    await checkbox.check();
    const pick = (group, value) => workspace.locator('[data-wrap-group="' + group + '"][data-wrap-value="' + value + '"]');
    await pick('envelope', 'folio').click();
    await pick('seal', 'ribbon').click();
    await pick('paper', 'sage').click();
    await pick('backdrop', 'night').click();
    const envelope = workspace.locator('.sender-envelope-preview .letter-desk');
    assert.equal(await envelope.getAttribute('data-paper'), 'sage');
    assert.equal(await envelope.getAttribute('data-backdrop'), 'night');
    await workspace.locator('[data-editor-action="undo"]').click();
    assert.equal(await envelope.getAttribute('data-backdrop'), 'lilac');
    await workspace.locator('[data-editor-action="redo"]').click();
    assert.equal(await envelope.getAttribute('data-backdrop'), 'night');

    if (process.env.BROWSER_ARTIFACT_DIR) {
      await page.evaluate(() => globalThis.document.fonts.ready);
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'sender-wrap-desktop.png'), fullPage: true });
    }
    await workspace.locator('[data-editor-action="save"]').click();
    await workspace.locator('.editor-save-status').filter({ hasText: 'Đã lưu' }).waitFor();
    const designId = new URL(page.url()).pathname.split('/').at(-1);
    const record = await (await page.request.get(base + '/api/designs/designs/' + designId)).json();
    assert.deepEqual(record.design.document.senderWrap, { envelope: 'folio', seal: 'ribbon', paper: 'sage', backdrop: 'night' });
    await page.reload();
    await step('wrap').click();
    assert.equal(await checkbox.isChecked(), true);
    assert.equal(await pick('paper', 'sage').getAttribute('aria-pressed'), 'true');
    assert.match(await envelope.innerText(), /Minh Anh/);
    const more = workspace.locator('.editor-more-tools > summary');
    await more.click();
    await workspace.locator('[data-editor-action="toggle-mode"]').click();
    const advanced = page.locator('.editor-workspace.has-sender-journey:not(.is-quick)');
    await advanced.locator('.editor-advanced-cta').waitFor({ state: 'attached' });
    assert.equal(await advanced.locator('.sender-guide').isHidden(), true);
    await advanced.locator('.editor-more-tools > summary').click();
    await advanced.locator('[data-editor-action="toggle-mode"]').click();
    assert.equal(await checkbox.isChecked(), true);
    assert.equal(await pick('paper', 'sage').getAttribute('aria-pressed'), 'true');

    await page.setViewportSize({ width: 390, height: 900 });
    await selectHeaderLocale(page, 'en');
    assert.match(await step('wrap').innerText(), /Wrap/);
    assert.equal(await checkbox.isChecked(), true);
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), 390);
    assert.equal(await workspace.locator('.sender-small-preview .letter-desk').isVisible(), true);
    assert.equal(await envelope.isHidden(), true);
    await selectHeaderLocale(page, 'vi');
    if (process.env.BROWSER_ARTIFACT_DIR) {
      await page.evaluate(() => globalThis.document.fonts.ready);
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'sender-wrap-mobile.png'), fullPage: true });
    }

    await step('review').click();
    assert.match(await workspace.locator('.sender-review-list').innerText(), /Có phong thư/);
    await workspace.locator('.sender-next').click();
    const preview = page.locator('.editor-preview-dialog[open]');
    const gate = preview.locator('.gift-letter-opening');
    await gate.locator('[data-letter-action="open"]').press('Enter');
    await preview.locator('.gift-runtime-stage').waitFor();
    await preview.locator('[data-editor-action="preview-reset"]').click();
    await gate.waitFor();
    assert.match(await gate.locator('.letter-address').innerText(), /Minh Anh/);
    await preview.getByRole('button', { name: 'Gửi', exact: true }).click();
    await confirmGiftAccess(page);
    await page.waitForURL('**/success/*');

    const slug = new URL(page.url()).pathname.split('/').at(-1);
    const recipient = await browser.newPage({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
    await recipient.goto(base + '/g/' + slug);
    const opened = recipient.locator('.gift-letter-opening');
    await opened.waitFor();
    assert.equal(await opened.locator('.letter-desk').getAttribute('data-paper'), 'sage');
    assert.match(await opened.locator('.letter-address').innerText(), /Minh Anh/);
    await selectHeaderLocale(recipient, 'en');
    assert.match(await opened.locator('.letter-address').innerText(), /Minh Anh/);
    assert.equal(await opened.isVisible(), true);
    await selectHeaderLocale(recipient, 'vi');
    if (process.env.BROWSER_ARTIFACT_DIR) {
      await recipient.evaluate(() => globalThis.document.fonts.ready);
      await recipient.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'sender-recipient-mobile.png'), fullPage: true });
    }
    await opened.locator('[data-letter-action="skip"]').click();
    await recipient.locator('.gift-runtime-stage').waitFor();
    await recipient.emulateMedia({ reducedMotion: 'no-preference' });
    await recipient.reload();
    await opened.locator('[data-letter-action="open"]').click();
    await opened.waitFor({ state: 'hidden' });
    await recipient.locator('.gift-runtime-stage').waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS Sender journey: live lettering, wrap choices, undo/redo, reload, locale, preview and published envelope.');
}
