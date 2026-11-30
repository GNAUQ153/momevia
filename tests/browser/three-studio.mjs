import assert from 'node:assert/strict';
import { selectHeaderLocale } from './site-locale.mjs';
import path from 'node:path';
import { chromium } from 'playwright';
import { confirmGiftAccess } from './gift-access.mjs';

export async function runThreeStudioBrowser(base) {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const identity = await page.request.post(base + '/api/auth/login', {
      headers: { origin: base }, data: { email: 'env-qa@example.test', password: 'EnvFixturePass123' },
    });
    assert.equal(identity.status(), 200);
    await page.goto(base + '/create/snowglobe-countdown');
    const entry = page.locator('[data-editor-action="edit-three"]');
    const studio = page.locator('.three-studio[open]');
    const field = key => studio.locator('[data-three-field="' + key + '"]');
    const action = key => studio.locator('[data-three-action="' + key + '"]');
    const canvas = studio.locator('canvas');
    const save = page.locator('[data-editor-action="save"]');
    const workspace = page.locator('.editor-workspace');
    await workspace.locator('[data-editor-field="binding.recipientName"]').fill('Minh Anh');
    await workspace.locator('[data-editor-field="binding.senderName"]').fill('Trúc');
    await workspace.locator('[data-editor-field="binding.message"]').fill('Chúc bạn một mùa Giáng sinh thật ấm áp!');
    await entry.click();
    await studio.locator('canvas[data-three-print="scene"]').waitFor();
    await field('model').selectOption('graduation');
    await field('palette').selectOption('midnight');
    await field('finish').selectOption('satin');
    await field('sparkles').uncheck();
    assert.equal(await canvas.getAttribute('data-three-card'), 'graduation');
    assert.equal(await canvas.getAttribute('data-finish'), 'satin');

    const bounds = await canvas.boundingBox();
    const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 130, y, { steps: 5 });
    await page.mouse.up();
    assert.equal(Number(await field('angle').inputValue()), 24);
    await field('angle').press('ArrowRight');
    assert.equal(await canvas.getAttribute('data-angle'), '25');
    await action('play').click();
    if (process.env.BROWSER_ARTIFACT_DIR) {
      await page.evaluate(() => globalThis.document.fonts.ready);
      await studio.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'editor-3d-desktop.png') });
    }
    await action('apply').click();
    await studio.waitFor({ state: 'detached' });
    assert(await entry.evaluate(node => node === globalThis.document.activeElement));
    await workspace.locator('[data-editor-action="undo"]').click();
    await entry.click();
    assert.equal(await field('model').inputValue(), 'christmas');
    await page.keyboard.press('Escape');
    await workspace.locator('[data-editor-action="redo"]').click();
    await save.click();
    await workspace.locator('.editor-save-status').filter({ hasText: 'Đã lưu' }).waitFor();

    const designId = new URL(page.url()).pathname.split('/').at(-1);
    const record = await (await page.request.get(base + '/api/designs/designs/' + designId)).json();
    const expected = { model: 'graduation', palette: 'midnight', finish: 'satin', angle: 25, sparkles: false, controlId: 'open-gift' };
    assert.deepEqual(record.design.document.opening3d, expected);
    await page.reload();
    await page.setViewportSize({ width: 390, height: 844 });
    await selectHeaderLocale(page, 'en');
    await entry.click();
    await studio.locator('canvas[data-three-print="scene"]').waitFor();
    assert.equal(await field('angle').inputValue(), '25');
    assert.equal(await studio.locator('[data-locale-select]').count(), 0);
    await studio.getByRole('heading', { name: '3D card opening' }).waitFor();
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), 390);
    const mobileDialog = await studio.boundingBox(), mobileCanvas = await canvas.boundingBox();
    const mobileApply = await action('apply').boundingBox();
    assert(mobileCanvas.width >= mobileDialog.width - 45);
    assert(mobileApply.y + mobileApply.height <= 844);
    if (process.env.BROWSER_ARTIFACT_DIR) {
      await action('play').click();
      await studio.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'editor-3d-mobile.png') });
    }
    await action('reset').click();
    assert.equal(await field('model').inputValue(), 'christmas');
    assert.equal(await field('angle').inputValue(), '-18');
    await action('close').click();
    await selectHeaderLocale(page, 'vi');

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('[data-editor-action="preview"]').click();
    const preview = page.locator('.editor-preview-dialog[open]');
    await preview.locator('[data-runtime-element="open-gift"]').click();
    const custom = host => host.locator('canvas[data-three-card="graduation"][data-angle="25"][data-palette="midnight"]');
    await custom(preview).waitFor();
    await preview.locator('[data-runtime-element="to-discover"]').waitFor();
    await preview.getByRole('button', { name: 'Gửi', exact: true }).click();
    await confirmGiftAccess(page);
    await page.waitForURL('**/success/*');
    const slug = new URL(page.url()).pathname.split('/').at(-1);
    const recipient = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const response = await recipient.request.get(base + '/api/gifts/gifts/' + slug);
    const { gift } = await response.json();
    assert.deepEqual(gift.documentSnapshot.opening3d, expected);
    await recipient.goto(base + '/g/' + slug);
    await recipient.locator('[data-runtime-element="open-gift"]').press('Enter');
    await custom(recipient).waitFor();
    await recipient.locator('[data-runtime-element="to-discover"]').waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS Canvas 3D: live controls, drag and keyboard, undo/redo, reload, mobile VI/EN, real publication and recipient rendering.');
}
