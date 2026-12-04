import assert from 'node:assert/strict';

export async function checkResourceRowPricing({ browser, base, admin }) {
  const page = await browser.newPage({ storageState: await admin.storageState(), viewport: { width: 1440, height: 900 } });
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
    console.log('PASS Resource names, types, inline VND pricing, conflict handling and explicit mobile settings');
  } finally {
    await page.close();
  }
}
