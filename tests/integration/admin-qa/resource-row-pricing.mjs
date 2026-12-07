import assert from 'node:assert/strict';
import sharp from 'sharp';
import { catalogPricingVisible } from '../../../web/js/pages/admin-pricing.js';

async function checkCatalogUploads(page, base) {
  await page.goto(base + '/admin/studio-catalog?kind=resource');
  const launch = page.getByRole('button', { name: 'Thêm tài nguyên', exact: true });
  const dialog = page.locator('.catalog-upload-dialog[open]');
  const png = await sharp({ create: { width: 9, height: 6, channels: 3, background: '#ace' } }).png().toBuffer();
  const wav = Buffer.alloc(44 + 8820);
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(44100, 24); wav.writeUInt32LE(88200, 28); wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
  for (const audio of [false, true]) {
    await launch.click();
    const choices = dialog.locator('[name=itemId]');
    await dialog.locator('[name=destination]').selectOption(audio ? 'resource-audio' : 'resource-existing');
    if (audio) {
      await dialog.locator('[name=audioType]').selectOption('sfx');
    }
    const option = choices.locator(audio ? 'option[value^="sfx-"]' : 'option:not([value=""])').first();
    await option.waitFor({ state: 'attached' });
    const id = await option.getAttribute('value');
    await choices.selectOption(id);
    await dialog.locator('[name=file]').setInputFiles(audio ? { name: 'sample.wav', mimeType: 'audio/wav', buffer: wav }
      : { name: 'sample.png', mimeType: 'image/png', buffer: png });
    await dialog.locator('[name=author]').fill('QA');
    await dialog.locator('[name=license]').fill('Synthetic QA');
    const [saved] = await Promise.all([page.waitForResponse(r => r.request().method() === 'POST' &&
      new URL(r.url()).pathname.endsWith('/resource/' + id + (audio ? '/audio' : '/preview'))), dialog.locator('[data-upload-save]').click()]);
    assert.equal(saved.status(), 200);
    await dialog.locator('[data-upload-result] ' + (audio ? 'audio' : 'img')).waitFor();
    await dialog.locator('[data-upload-dismiss]').click();
  }
  await launch.click();
  await dialog.locator('[name=id]').fill('qa-new-resource');
  await dialog.locator('[name=nameVi]').fill('Tài nguyên QA');
  await dialog.locator('[name=nameEn]').fill('QA resource');
  await dialog.locator('[name=resourceType]').selectOption('music');
  await dialog.locator('[name=newAsset]').selectOption('audio');
  await dialog.locator('[data-upload-save]').click();
  await dialog.getByText('Đã lưu thông tin vào bản nháp.').waitFor();
  assert.equal(await dialog.locator('[name=destination]').inputValue(), 'resource-audio');
  await page.waitForFunction(() => globalThis.document.querySelector('.catalog-upload-dialog [name=itemId]')?.value === 'qa-new-resource');
  await dialog.locator('[name=file]').setInputFiles({ name: 'new.wav', mimeType: 'audio/wav', buffer: wav });
  await dialog.locator('[name=author]').fill('QA');
  await dialog.locator('[name=license]').fill('Synthetic QA');
  const [attached] = await Promise.all([page.waitForResponse(r => r.request().method() === 'POST' &&
    new URL(r.url()).pathname.endsWith('/resource/qa-new-resource/audio')), dialog.locator('[data-upload-save]').click()]);
  assert.equal(attached.status(), 200);
  await dialog.locator('[data-upload-result] audio').waitFor();
  await dialog.locator('[data-upload-dismiss]').click();
  await page.locator('[data-catalog-kind=topic]').click();
  await page.locator('[data-catalog-row]').first().waitFor();
  assert(!await launch.isVisible());
  await page.getByRole('button', { name: 'Thêm chủ đề' }).click();
  await page.locator('[data-catalog-edit] [name=id]').waitFor();
}

export async function checkResourceRowPricing({ browser, base, admin }) {
  const page = await browser.newPage({ storageState: await admin.storageState(), viewport: { width: 1440, height: 900 } });
  // Chưa bán lẻ: bảng tài nguyên không có cột Giá; chỉ kiểm tra tải tệp.
  if (!catalogPricingVisible) {
    try {
      await page.goto(base + '/admin/studio-resources');
      await page.locator('.admin-resource-compare__row').first().waitFor();
      assert.equal(await page.locator('form[data-row-price], [name=priceVnd], [name=pricing]').count(), 0);
      await checkCatalogUploads(page, base);
    } finally { await page.close(); }
    return;
  }
  try {
    await page.goto(base + '/admin/studio-resources');
    const id = 'effect-none';
    const quick = page.locator(`form[data-row-price="${id}"]`);
    const row = page.locator('.admin-resource-compare__row').filter({ has: quick });
    await row.getByRole('rowheader').getByText('Không', { exact: true }).waitFor();
    await row.getByRole('cell', { name: 'Hiệu ứng', exact: true }).waitFor();
    const path = '/api/designs/admin/studio-catalog/resource/' + id;
    const endpoint = base + path;
    const input = quick.getByRole('spinbutton');
    const save = quick.getByRole('button', { name: 'Lưu giá', exact: true });
    async function savePrice(value, status) {
      await input.fill(value);
      const result = page.waitForResponse(response => new URL(response.url()).pathname === path && response.request().method() === 'POST');
      await save.click();
      assert.equal((await result).status(), status);
    }
    await savePrice('89000', 200);
    await page.reload();
    assert.equal(await input.inputValue(), '89000');
    let { item } = await (await admin.get(endpoint)).json();
    assert.equal(item.draft.priceVnd, 89000);
    assert.equal(item.published.priceVnd, null);
    await row.locator('[data-resource-publish]').click();
    const command = page.locator('[data-resource-command-row="' + id + '"] form');
    await command.locator('[name=reason]').selectOption('scheduled');
    const published = page.waitForResponse(r => new URL(r.url()).pathname === path + '/publish' && r.request().method() === 'POST');
    await command.locator('[type=submit][value=publish]').click();
    assert.equal((await (await published).json()).item.published.priceVnd, 89000);
    await row.locator('[data-resource-publish]').waitFor({ state: 'detached' });
    await savePrice('0', 200);
    await quick.getByText('Miễn phí', { exact: true }).waitFor();
    ({ item } = await (await admin.get(endpoint)).json());
    assert.equal((await admin.post(endpoint, { data: { expectedRevision: item.revision, priceVnd: 42000 } })).status(), 200);
    await savePrice('5000', 409);
    await quick.locator('[data-resource-page]').click();
    await page.waitForFunction(id => globalThis.document.querySelector(`[data-row-price="${id}"] input`)?.value === '42000', id);
    await savePrice('', 200);
    await page.setViewportSize({ width: 390, height: 844 });
    await row.getByRole('button', { name: 'Cài đặt tài nguyên Không' }).click();
    await page.locator('[data-resource-edit] [name=priceVnd]').waitFor();
    await page.locator('[data-resource-close]').click();
    assert.equal(await input.inputValue(), '');
    assert(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.document.documentElement.clientWidth));
    await checkCatalogUploads(page, base);
    console.log('PASS Resource names, types, inline VND pricing, conflict handling and explicit mobile settings');
  } finally {
    await page.close();
  }
}
