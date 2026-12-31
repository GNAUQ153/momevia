import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';
import { selectHeaderLocale } from '../shared/site-locale.mjs';
import en from '../../../web/assets/locales/en.json' with { type: 'json' };

export async function runLocaleBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const capture = (page, name) => {
      if (process.env.BROWSER_ARTIFACT_DIR)
        return page.screenshot({
          path: path.join(process.env.BROWSER_ARTIFACT_DIR, name),
        });
    };
    const login = `${base}/login`;
    const locale = page.locator('.nav-actions [data-locale-select]');
    const html = page.locator('html');
    const input = page.locator('#email-login-form input[name=password]');
    await page.goto(login);
    await page.getByRole('heading', { name: 'Rất vui khi bạn quay lại!' }).waitFor();
    assert.equal(await html.getAttribute('lang'), 'vi');
    assert.equal(await page.locator('[data-locale-select]').count(), 1);
    await input.fill('SyntheticFixture123');
    await input.evaluate((element) => element.setSelectionRange(3, 8));
    const original = await input.elementHandle();
    let requestCount = 0;
    page.on('request', (request) => {
      if (request.url().includes('/api/')) requestCount++;
    });
    await page.route('**/assets/locales/en.json', (route) => route.fulfill({ body: '{broken json' }));
    await locale.selectOption('en');
    await page
      .locator('.nav-actions [data-locale-error]')
      .getByText(/Chưa tải được ngôn ngữ/)
      .waitFor();
    assert.equal(await locale.inputValue(), 'vi');
    await page.unroute('**/assets/locales/en.json');
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.route('**/assets/locales/en.json', async (route) => {
      await gate;
      await route.continue();
    });
    const response = page.waitForResponse('**/assets/locales/en.json');
    await locale.selectOption('en');
    await locale.selectOption('vi');
    release();
    assert.match((await response).headers()['content-type'], /application\/json/);
    await locale.selectOption('en');
    await page.getByRole('heading', { name: 'Welcome back!' }).waitFor();
    assert.equal(await html.getAttribute('lang'), 'en');
    assert.equal(await page.title(), 'Sign in - Momevia');
    assert.equal(await input.inputValue(), 'SyntheticFixture123');
    assert.deepEqual(await input.evaluate((element) => [element.selectionStart, element.selectionEnd]), [3, 8]);
    assert.equal(await input.evaluate((element, previous) => element === previous, original), true);
    assert.equal(await requestCount, 0);
    assert.equal(await page.locator('input[name=password]').getAttribute('placeholder'), 'Enter your password');
    await page.locator('input[name=email]').fill('locale-browser-test@example.test');
    const loginResponse = page.waitForResponse('**/api/auth/login');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    const loginError = await loginResponse;
    assert.equal(loginError.status(), 401);
    assert.equal((await loginError.json()).error, 'Email hoặc mật khẩu không chính xác.');
    await page.locator('#auth-form-error').getByText('The email address or password is incorrect.').waitFor();
    const other = await context.newPage();
    await other.goto(login);
    await other.getByRole('heading', { name: 'Welcome back!' }).waitFor();
    await locale.selectOption('vi');
    await other.getByRole('heading', { name: 'Rất vui khi bạn quay lại!' }).waitFor();
    await page.locator('#auth-form-error').getByText('Email hoặc mật khẩu không chính xác.').waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Rất vui khi bạn quay lại!' }).waitFor();
    await locale.selectOption('en');
    await page.getByRole('heading', { name: 'Welcome back!' }).waitFor();
    await page.goto(base);
    const homeHeading = page.locator('.landing-hero h1');
    await homeHeading.waitFor();
    const header = page.locator('#site-header');
    const headerSizes = await header.evaluate((node) => {
      const style = (selector) => globalThis.getComputedStyle(node.querySelector(selector));
      return {
        row: node.querySelector('.nav-inner').getBoundingClientRect().height,
        gap: style('.nav-links').columnGap,
        nav: style('.nav-links a').fontSize,
        active: style('.nav-links a[aria-current="page"]').fontWeight,
        other: style('.nav-links > a:not([aria-current])').fontWeight,
        button: style('.login-trigger').fontSize,
        locale: style('[data-locale-select]').fontSize,
      };
    });
    assert.deepEqual(headerSizes, {
      row: 72,
      gap: '10px',
      nav: '15px',
      active: '600',
      other: '500',
      button: '14px',
      locale: '14px',
    });
    assert.equal(
      (await homeHeading.innerText()).replace(/\s+/g, ' ').trim(),
      en['home.tet.title'].replace(/\s+/g, ' '),
    );
    await capture(page, 'locale-home-en-desktop.png');
    // Khám phá giờ là trang bộ thiết kế của Card Studio, dịch theo ngôn ngữ đang chọn.
    await page.goto(base + '/explore');
    await page.getByRole('heading', { name: en['designSets.title'] }).waitFor();
    assert.equal(await page.locator('.design-sets-page .design-set__use').first().innerText(), en['designSets.use']);
    await page.goto(login);
    await page.locator('#email-login-form input[name="email"]').fill('env-qa@example.test');
    await input.fill('EnvFixturePass123');
    await page.locator('#email-login-form button[type="submit"]').click();
    const account = page.locator('[data-action="account-menu"]');
    await account.waitFor();
    assert.equal(await page.locator('#site-header .nav-auth').count(), 0);
    await account.focus();
    await page.keyboard.press('Enter');
    assert.equal(await account.getAttribute('aria-expanded'), 'true');
    assert.equal(
      await page
        .locator('#account-menu a')
        .first()
        .evaluate((el) => el === el.ownerDocument.activeElement),
      true,
    );
    await page.keyboard.press('Tab');
    assert.equal(
      await page
        .locator('#account-menu a')
        .nth(1)
        .evaluate((el) => el === el.ownerDocument.activeElement),
      true,
    );
    await page.keyboard.press('Escape');
    assert.equal(await account.getAttribute('aria-expanded'), 'false');
    assert.equal(await account.evaluate((el) => el === el.ownerDocument.activeElement), true);
    await page.locator('[data-action="support"]').first().click();
    const support = page.getByRole('dialog');
    assert.equal(await support.locator('[data-locale-select]').count(), 0);
    assert.equal(await support.getAttribute('aria-labelledby'), await support.locator('h2').getAttribute('id'));
    await page.keyboard.press('Escape');
    await support.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(base + '/explore');
    await page.locator('#site-header .avatar-button').waitFor();
    await selectHeaderLocale(page, 'vi');
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), 320);
    const targets = await page
      .locator('#site-header :is([data-locale-select], .avatar-button, .nav-toggle)')
      .evaluateAll((controls) =>
        controls.map((control) => {
          const { width, height } = control.getBoundingClientRect();
          return { width, height };
        }),
      );
    assert.equal(targets.length, 3);
    assert(targets.every(({ width, height }) => width >= 44 && height >= 44));
    await account.press('Enter');
    const menuText = page.locator('#account-menu a').first();
    assert.equal(await menuText.evaluate((node) => globalThis.getComputedStyle(node).fontSize), '15px');
    const menuBounds = await page.locator('#account-menu').boundingBox();
    assert(menuBounds.x >= 0 && menuBounds.x + menuBounds.width <= 320);
    await capture(page, 'header-account-320.png');
    await page.keyboard.press('Escape');
    await context.close();

    const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await mobile.addInitScript(() => {
      Object.defineProperty(globalThis, 'localStorage', {
        get() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });
    const mobilePage = await mobile.newPage();
    for (const route of ['/login', '/register', '/recover']) {
      await mobilePage.goto(base + route);
      const entry = route === '/login' || route === '/register';
      // Đăng nhập/đăng ký dùng nút hỗ trợ nổi; trang khôi phục giữ nút hỗ trợ trong nội dung.
      const supportTrigger = mobilePage.locator(
        entry ? '.site-tools .floating-tool--support' : 'main [data-action="support"]',
      );
      await supportTrigger.waitFor();
      if (entry)
        assert.equal(
          await mobilePage.locator('main [data-action="support"]').count(),
          0,
          route + ' has no duplicate support button',
        );
      assert.equal(
        await mobilePage.locator('#site-footer').isVisible(),
        !entry,
        route + ' footer visibility follows the Auth layout',
      );
      const policies = mobilePage.locator(
        route === '/register'
          ? 'main .auth-consent a'
          : route === '/login'
            ? 'main .auth-policy-note a'
            : 'footer a[href="/policies/privacy"]',
      );
      if (entry) assert.equal(await policies.count(), 2, route + ' exposes both policy links');
      for (const link of await policies.all()) {
        await link.scrollIntoViewIfNeeded();
        // The dock reveals focused controls; native scrolling alone does not
        // account for fixed overlays when a link already intersects the viewport.
        await link.focus();
        assert.equal(
          await link.evaluate((element) => {
            const rect = element.getClientRects()[0];
            const hit = element.ownerDocument.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            return Boolean(hit && element.contains(hit));
          }),
          true,
          route + ' policy link is not covered',
        );
        assert.equal(await link.evaluate((element) => element.ownerDocument.activeElement === element), true);
      }
      await supportTrigger.press('Enter');
      await mobilePage.getByRole('dialog').waitFor();
      await mobilePage.keyboard.press('Escape');
      await mobilePage.getByRole('dialog').waitFor({ state: 'hidden' });
    }
    await mobilePage.goto(login);
    await mobilePage.locator('#site-header .nav-actions [data-locale-select]').selectOption('en');
    await mobilePage.getByRole('heading', { name: 'Welcome back!' }).waitFor();
    await mobilePage.locator('#site-header [data-action="toggle-menu"]').click();
    await mobilePage.locator('#mobile-nav').waitFor({ state: 'visible' });
    await mobilePage.keyboard.press('Escape');
    await mobilePage.locator('#mobile-nav').waitFor({ state: 'hidden' });
    await mobilePage.goto(base + '/explore');
    await mobilePage.locator('.design-sets-page .design-set').first().waitFor();
    await mobilePage.getByRole('button', { name: 'Mở menu' }).click();
    await selectHeaderLocale(mobilePage, 'en');
    await mobilePage.getByRole('heading', { name: en['designSets.title'], exact: true }).waitFor();
    assert.equal(await mobilePage.locator('#mobile-nav [data-locale-select]').count(), 0);
    await mobilePage.locator('#mobile-nav a').first().focus();
    await mobilePage.keyboard.press('Escape');
    const menu = mobilePage.getByRole('button', { name: 'Open menu' });
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    assert.equal(await menu.evaluate((element) => element === element.ownerDocument.activeElement), true);
    await mobilePage.route(
      (url) =>
        url.pathname === '/api/gifts/gifts/locale-recipient/status' && url.searchParams.get('view') === 'reader-v1',
      (route) =>
        route.fulfill({
          json: { gift: { recipientMode: 'self', nameRequired: true } },
        }),
    );
    await mobilePage.goto(base + '/g/locale-recipient');
    const recipientGate = mobilePage.locator('[data-recipient-gate]');
    const recipient = recipientGate.locator('input[name="cardName"]');
    await recipient.fill('Minh Anh');
    const originalRecipient = await recipient.elementHandle();
    await selectHeaderLocale(mobilePage, 'en');
    assert.equal(await recipientGate.getByRole('heading').innerText(), en['recipient.gate.title']);
    assert.equal(await recipient.inputValue(), 'Minh Anh');
    assert.equal(await recipient.evaluate((element, previous) => element === previous, originalRecipient), true);
    assert.equal(await mobilePage.locator('#site-header').isVisible(), true);
    await mobile.close();
    console.log(
      'PASS Browser locale: VI default, EN/VI in-place form, failed load and retry, no API refetch, reload and tab sync, mobile blocked storage.',
    );
  } finally {
    await browser.close();
  }
}
