import assert from 'node:assert/strict';

export async function checkRecipientSwitch(page, shareLink, firstToken, nextName, { confirmChange = false } = {}) {
  const shared = new URL(shareLink);
  if (!shared.searchParams.has('invite')) shared.searchParams.set('invite', 'qa-invite');
  shared.hash = 'qa-recipient';
  const personal = new URL(shared);
  personal.searchParams.set('r', firstToken);
  await page.goto(personal.href);
  const switchButton = page.locator('.recipient-shell .recipient-change-name');
  await switchButton.waitFor();
  const historyLength = await page.evaluate(() => globalThis.history.length);
  if (confirmChange) {
    page.once('dialog', (dialog) => dialog.dismiss());
    await switchButton.click();
    assert.equal(page.url(), personal.href);
    assert.equal(await switchButton.isVisible(), true);
    page.once('dialog', (dialog) => dialog.accept());
  }
  await switchButton.click();

  const form = page.locator('[data-recipient-gate]');
  const name = form.locator('[name=cardName]');
  await name.waitFor();
  assert.equal(page.url(), shared.href);
  assert.equal(await page.evaluate(() => globalThis.history.length), historyLength);
  await page.reload();
  assert.equal(await name.inputValue(), '');

  const detailPath = shared.pathname.replace('/g/', '/api/gifts/gifts/');
  const nextView = page.waitForResponse(async (response) => {
    const url = new URL(response.url());
    if (![detailPath, detailPath + '/status'].includes(url.pathname) || !url.searchParams.has('r')) return false;
    if (url.searchParams.get('r') === firstToken || response.status() !== 200) return false;
    return (await response.json()).gift?.recipientName === nextName;
  });
  await name.fill(nextName);
  await form.locator('[type=submit]').click();
  await nextView;
  await switchButton.waitFor();
}
