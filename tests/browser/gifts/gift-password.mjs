import assert from 'node:assert/strict';
import sharp from 'sharp';
import jsQR from 'jsqr';
import { confirmGiftAccess } from './gift-access.mjs';

export async function checkGiftPasswordBrowser(browser, page, recipient, designUrl) {
  // Publish the same saved design with a password, then open its QR in a guest session.
  const originalLink = await page.locator('#share-link').inputValue();
  await page.goto(designUrl);
  // The previous draft uses self entry. This fixture tests password-only access with a fixed recipient.
  await page.locator('.cs-rail__item[data-tab="card"]').click();
  const panel = page.locator('.cs-panel');
  const manual = panel.getByRole('radio', { name: 'Một người', exact: true });
  if (!(await manual.isVisible())) await panel.getByText('Thông tin gửi thiệp', { exact: true }).click();
  await manual.click();
  await page.locator('.editor-save-status[data-tone="saved"]').waitFor();
  await page.locator('.cs-studio [data-editor-action="publish"]').click();
  const passwordDialog = page.getByRole('dialog', { name: 'Quyền truy cập', exact: true });
  await passwordDialog.locator('[name="delivery-mode"][value="single"]').check();
  const protection = passwordDialog.getByRole('checkbox', { name: 'Đặt mật khẩu' });
  assert.equal(await protection.isChecked(), false);
  await protection.check();
  const passwordInput = passwordDialog.getByLabel('Mật khẩu mở thiệp', { exact: false });
  await passwordInput.fill('123');
  assert.equal(await passwordInput.evaluate((input) => input.checkValidity()), false);
  await protection.uncheck();
  assert.equal(await passwordInput.isHidden(), true);
  await protection.check();
  assert.equal(await passwordInput.inputValue(), '');
  assert.equal(await passwordInput.evaluate((input) => input.checkValidity()), false);
  const giftPassword = 'Mai🎁';
  await passwordInput.fill(giftPassword);
  const send = passwordDialog.getByRole('combobox', { name: /^Gửi hồi đáp/ });
  const read = passwordDialog.getByRole('combobox', { name: 'Đọc hồi đáp', exact: true });
  // The saved draft has its reply card on. The final permissions can override that preference.
  assert.equal(await send.inputValue(), 'link');
  assert.equal(await read.isVisible(), true);
  await send.selectOption('disabled');
  assert.equal(await read.isVisible(), false);
  await send.selectOption('link');
  await read.selectOption('link');
  await send.selectOption('disabled');
  assert.equal(await read.isVisible(), false);
  await confirmGiftAccess(page, { send: 'disabled' });
  await page.waitForURL(/\/success\//);
  await page.getByText('Thiệp có mật khẩu.', { exact: false }).waitFor();
  const protectedLink = await page.locator('#share-link').inputValue();
  assert.equal(new URL(protectedLink).search, '');
  assert.equal(await page.locator('.share-option').count(), 1);
  assert.notEqual(protectedLink, originalLink);
  await page.locator('[data-action="qr"]').first().click();
  const image = await sharp(await page.locator('.qr-image').first().screenshot())
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const qrLink = jsQR(new Uint8ClampedArray(image.data), image.info.width, image.info.height)?.data;
  assert.equal(qrLink, protectedLink);
  await recipient.goto(qrLink);
  const passwordForm = recipient.locator('[data-gift-password]');
  const gate = recipient.locator('[data-recipient-gate]');
  const player = recipient.locator('.cs-player');
  const enterPassword = async (value) => {
    await passwordForm.getByLabel('Mật khẩu mở thiệp').fill(value);
    await passwordForm.getByRole('button').click();
  };
  await passwordForm.waitFor();
  assert.equal(await gate.count(), 0);
  assert.equal(await player.count(), 0);
  await enterPassword('sai!');
  await passwordForm.getByRole('alert').filter({ hasText: 'Mật khẩu chưa đúng.' }).waitFor();
  await enterPassword(giftPassword);
  await player.locator('.cs-env').waitFor();
  assert.equal(await gate.count(), 0);
  await recipient.reload();
  await player.locator('.cs-env__seal').click();
  await player.locator('.cs-env.is-open').waitFor();
  const newTab = await recipient.context().newPage();
  await newTab.goto(protectedLink);
  await newTab.locator('.cs-player .cs-env').waitFor();
  assert.equal(await newTab.locator('[data-recipient-gate]').count(), 0);
  await newTab.close();
  const fresh = await browser.newContext();
  const guest = await fresh.newPage();
  await guest.goto(protectedLink);
  await guest.locator('[data-gift-password]').waitFor();
  await fresh.close();
  console.log(
    'PASS Protected QR, wrong and correct password, direct opening, reload, second tab and fresh browser session.',
  );
}
