import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const settingsPath = '/api/designs/admin/community/settings';
const features = ['profiles', 'assets', 'publish', 'subscription', 'sales', 'payouts'];
const enabledFeatures = Object.fromEntries(features.map((name) => [name, true]));
const keyFields = ['clientId', 'apiKey', 'checksumKey'];
const keyGroups = ['payos', 'payout'];
const fixtureKey = (group, name) => `invalid-browser-fixture-${group}-${name}`;
const fixtureKeys = keyGroups.flatMap((group) => keyFields.map((name) => fixtureKey(group, name)));

async function readSettings(response) {
  assert.equal(response.status(), 200, 'Creator settings request succeeded');
  const body = await response.text();
  assert(fixtureKeys.every((value) => !body.includes(value)), 'Creator settings response keeps all credentials write-only');
  const { settings } = JSON.parse(body);
  const fields = ['annualFeeVnd', 'feeBps', 'source', 'sharedReady', 'privateReady', 'paymentReady', 'payoutReady', 'webhookUrl'];
  assert.deepEqual(Object.keys(settings.billing).sort(), fields.sort(), 'Billing response contains only its public configuration');
  return settings;
}

function waitForResponse(page, path, method = 'GET') {
  return page.waitForResponse((response) => new URL(response.url()).pathname === path && response.request().method() === method);
}

async function toggleStates(page) {
  await page.locator('[data-creator-feature-controls]:not(:disabled)').waitFor();
  return page.locator('[data-creator-feature]').evaluateAll((nodes) =>
    Object.fromEntries(nodes.map((node) => [node.dataset.creatorFeature, node.checked])));
}

async function assertSecretFieldsEmpty(page) {
  const inputs = page.locator('[data-creator-billing] input[type="password"]');
  assert.equal(await inputs.count(), fixtureKeys.length);
  assert(await inputs.evaluateAll((nodes) => nodes.every((node) => node.value === '' && node.autocomplete === 'new-password')),
    'Saved payOS keys never populate the payment or payout inputs');
}

async function openAdminPage(browser, base, cookie, { locale, viewport, colorScheme }) {
  const context = await browser.newContext({ viewport, colorScheme, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.addCookies([cookie]);
  await context.addInitScript((language) => localStorage.setItem('momevia-locale', language), locale);
  const blockedWrites = [];
  await context.route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base) return route.abort();
    const method = request.method();
    if (method === 'GET' || method === 'HEAD' || (method === 'POST' &&
        [settingsPath, '/api/auth/sessions/renew'].includes(url.pathname))) return route.continue();
    blockedWrites.push(url.pathname);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', () => errors.push('Creator Admin page error'));
  const [response] = await Promise.all([waitForResponse(page, settingsPath), page.goto(`${base}/admin/community`)]);
  await page.locator(`#creator-billing-title:visible`).waitFor();
  await page.locator(`html[lang="${locale}"][data-color-mode="${colorScheme}"]`).waitFor();
  return { context, page, settings: await readSettings(response), blockedWrites, errors };
}

async function assertNoOverflow(page) {
  assert(await page.locator('.creator-admin-settings, .creator-admin-settings .creator-settings').evaluateAll((nodes) =>
    nodes.every((node) => node.scrollWidth <= node.clientWidth + 1)), 'Creator configuration cards fit the viewport');
  assert(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth + 1),
    'Creator Admin page has no horizontal overflow');
}

async function save(page, control) {
  const [response] = await Promise.all([waitForResponse(page, settingsPath, 'POST'), control.click()]);
  const settings = await readSettings(response);
  await page.locator('[data-creator-feature-controls]:not(:disabled)').waitFor();
  return settings;
}

export async function runCreatorSettingsBrowser(base, adminCookie) {
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/u, 'Creator Admin browser writes require the architecture loopback fixture');
  assert.equal(new URL(adminCookie.url).origin, base, 'The administrator cookie belongs to the isolated fixture');
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const desktop = await openAdminPage(browser, base, adminCookie, {
      locale: 'vi', viewport: { width: 1440, height: 900 }, colorScheme: 'light',
    });
    const { page, settings: initial } = desktop;
    const form = page.locator('[data-creator-billing]');
    const source = form.locator('#creator-payos-source');
    const annualFee = form.locator('#creator-annual-fee');
    const profitFee = form.locator('#creator-profit-fee');
    const submit = form.getByRole('button', { name: 'Lưu phí và thanh toán' });
    const master = page.locator('[data-creator-settings]');
    assert.equal(await page.locator('#creator-billing-title').innerText(), 'Phí và thanh toán');
    assert.equal(await annualFee.inputValue(), '');
    assert.equal(await profitFee.inputValue(), '');
    assert.equal(await source.inputValue(), 'shared');
    assert.equal(initial.billing.privateReady || initial.billing.payoutReady, false);
    assert.deepEqual(await toggleStates(page), enabledFeatures);
    await assertNoOverflow(page);

    for (const name of features) {
      const control = page.locator(`[data-creator-feature="${name}"]`);
      const expected = { ...enabledFeatures, [name]: false };
      assert.deepEqual((await save(page, control)).features, expected);
      await page.reload();
      assert.deepEqual(await toggleStates(page), expected, `The ${name} switch is independent and persists on reload`);
      assert.deepEqual((await save(page, control)).features, enabledFeatures);
    }
    assert.equal((await save(page, master)).enabled, false);
    assert.deepEqual(await toggleStates(page), enabledFeatures);
    for (const tab of ['membership', 'finance']) {
      const [response] = await Promise.all([
        waitForResponse(page, `/api/designs/admin/community/${tab}`),
        page.locator(`[data-admin-tab="${tab}"]`).click(),
      ]);
      assert.equal(response.status(), 200, `Administrators can read ${tab} while intake is paused`);
      await page.locator(`#creator-panel-${tab}:visible`).waitFor();
    }
    assert.equal((await save(page, master)).enabled, true);

    await annualFee.fill('240000');
    await profitFee.fill('2.75');
    await source.selectOption('private');
    assert.equal(await page.locator('[data-creator-webhook]').isVisible(), false, 'Never copy the previous channel URL before saving');
    await form.locator('.creator-billing-payout summary').click();
    for (const group of keyGroups) for (const name of keyFields)
      await form.locator(`#creator-${group}-${name}`).fill(fixtureKey(group, name));
    const { billing } = await save(page, submit);
    assert.equal(billing.annualFeeVnd, 240000);
    assert.equal(billing.feeBps, 275);
    assert.equal(billing.source, 'private');
    assert.equal(billing.privateReady && billing.paymentReady && billing.payoutReady, true);
    await assertSecretFieldsEmpty(page);

    const mobile = await openAdminPage(browser, base, adminCookie, {
      locale: 'en', viewport: { width: 390, height: 844 }, colorScheme: 'dark',
    });
    assert.deepEqual(mobile.settings.billing, billing);
    assert.deepEqual(await toggleStates(mobile.page), enabledFeatures);
    assert.equal(await mobile.page.locator('#creator-billing-title').innerText(), 'Fees and payments');
    assert.equal(await mobile.page.locator('#creator-annual-fee').inputValue(), '240000');
    assert.equal(await mobile.page.locator('#creator-profit-fee').inputValue(), '2.75');
    assert.equal(await mobile.page.locator('#creator-payos-source').inputValue(), 'private');
    const webhook = mobile.page.locator('#creator-payos-webhook');
    assert.equal(await webhook.inputValue(), `${base}/api/designs/creator/payments/webhook`);
    assert.equal(await webhook.evaluate((input) => input.readOnly), true);
    await mobile.page.locator('.creator-billing-payout summary').click();
    await assertSecretFieldsEmpty(mobile.page);
    await assertNoOverflow(mobile.page);
    await mobile.page.setViewportSize({ width: 320, height: 720 });
    await assertNoOverflow(mobile.page);

    await annualFee.fill('');
    await profitFee.fill('');
    await source.selectOption(initial.billing.source);
    const restored = await save(page, submit);
    assert.deepEqual(restored.features, enabledFeatures);
    assert.equal(restored.enabled, true);
    assert.equal(restored.billing.source, initial.billing.source);
    assert.equal(restored.billing.annualFeeVnd, initial.billing.annualFeeVnd);
    assert.equal(restored.billing.feeBps, initial.billing.feeBps);
    assert.equal(restored.billing.privateReady && restored.billing.payoutReady, true, 'Blank credential fields preserve saved keys');
    assert.deepEqual([...desktop.blockedWrites, ...mobile.blockedWrites], []);
    assert.deepEqual([...desktop.errors, ...mobile.errors], []);
    await mobile.context.close();
    await desktop.context.close();
    console.log('PASS  Creator Admin: six switches, private payment and payout settings, masked keys and responsive layout');
  } finally {
    await browser.close();
  }
}
