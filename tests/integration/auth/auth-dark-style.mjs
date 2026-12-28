import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { startSfxFixture } from '../runtime/sfx-fixture.mjs';

const outputRoot = path.join(process.cwd(), 'local/auth-qa');
fs.mkdirSync(outputRoot, { recursive: true });
const output = fs.mkdtempSync(path.join(outputRoot, 'dark-'));
const fixture = await startSfxFixture({ label: 'auth-dark' });
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined, headless: true });
const results = [];
try {
  for (const locale of ['vi', 'en']) {
    const context = await browser.newContext({ reducedMotion: 'reduce', colorScheme: 'dark' });
    await context.addInitScript(locale => localStorage.setItem('momevia-locale', locale), locale);
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const headerStyles = () => page.locator('#site-header').evaluate(header => ({
      background: globalThis.getComputedStyle(header).backgroundImage,
      logo: globalThis.getComputedStyle(header.querySelector('.brand-name')).color,
      announcement: globalThis.getComputedStyle(globalThis.document.querySelector('#announcement')).backgroundColor,
      lights: globalThis.getComputedStyle(header.querySelector('.festival-lights')).display,
    }));
    await page.goto(fixture.base);
    await page.locator('#site-header .brand').waitFor();
    const homeHeader = await headerStyles();
    for (const route of ['login', 'register']) for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 960 });
      await page.goto(`${fixture.base}/${route}`);
      await page.locator('.auth-submit').waitFor();
      await page.evaluate(() => globalThis.document.fonts.ready);
      assert.deepEqual(await headerStyles(), homeHeader);
      assert(await page.locator('#announcement').isVisible());
      assert(await page.locator('#site-header .login-trigger').isVisible());
      assert.equal(await page.locator('#site-header .nav-links').isVisible(), width >= 1000);
      assert.equal(await page.locator('#site-header .nav-toggle').isVisible(), width < 1000);
      const modeButton = page.locator('#site-header .color-mode-toggle');
      assert(await modeButton.isVisible());
      assert.equal(await modeButton.getAttribute('aria-pressed'), 'true');
      const lastButton = page.locator(width < 1000 ? '.nav-toggle' : '.nav-auth .login-trigger').first();
      const bounds = await lastButton.boundingBox();
      assert(bounds.x + bounds.width <= width + 1, `Header overflow at ${width}px (${locale})`);
      const styles = await page.evaluate(() => {
        const css = selector => globalThis.getComputedStyle(globalThis.document.querySelector(selector));
        return {
          classes: globalThis.document.body.className,
          body: css('body').backgroundColor,
          page: css('.auth-page').backgroundImage,
          panel: css('.auth-panel').backgroundColor,
          title: css('.auth-panel h1').color,
          input: css('.auth-input input').backgroundColor,
          submit: css('.auth-submit').backgroundImage,
          scroll: globalThis.document.documentElement.scrollWidth,
          width: globalThis.document.documentElement.clientWidth,
        };
      });
      assert.equal(styles.body, 'rgb(24, 17, 36)', JSON.stringify(styles));
      assert.match(styles.page, /radial-gradient/);
      assert.equal(styles.panel, 'rgb(33, 24, 50)');
      assert.equal(styles.title, 'rgb(255, 247, 255)');
      assert.equal(styles.input, 'rgb(49, 39, 66)');
      assert.match(styles.submit, /linear-gradient/);
      assert(styles.scroll <= styles.width + 1, JSON.stringify({ route, width, styles }));
      assert.equal(await page.locator('.auth-showcase').isVisible(), width > 990);
      assert.equal(await page.locator('[data-auth-provider]').count(), 2);
      if (route === 'login') {
        assert.equal(await page.locator('[data-auth-provider="zalo"] img').getAttribute('src'), '/assets/brand/zalo.svg');
        assert.equal(await page.locator('[data-auth-provider]:disabled').count(), 2);
      }
      const password = page.locator('input[name="password"]');
      await password.fill('AuthDarkFixture123');
      if (route === 'register') {
        const met = page.locator('.auth-password-rules [data-met="true"]');
        assert.equal(await met.count(), 3);
        // Màu đổi kèm transition (rất ngắn khi giảm chuyển động): chờ màu đổi xong rồi mới so.
        const metColor = 'rgb(137, 231, 187)';
        await page.waitForFunction(color => globalThis.getComputedStyle(
          globalThis.document.querySelector('.auth-password-rules [data-met="true"]')).color === color, metColor, { timeout: 2000 }).catch(() => {});
        assert.equal(await met.first().evaluate(n => globalThis.getComputedStyle(n).color), metColor);
      }
      const toggle = page.locator('[data-action="toggle-password"]').first();
      await toggle.focus(); await page.keyboard.press('Enter');
      assert.equal(await password.getAttribute('type'), 'text');
      await page.keyboard.press('Enter');
      assert.equal(await password.getAttribute('type'), 'password');
      await password.fill(''); await password.blur();
      if ([390, 1920].includes(width)) await page.screenshot({ path: path.join(output, `${route}-${locale}-${width}.png`), fullPage: true });
      results.push({ route, locale, width, styles });
    }
    // Locale switching keeps the same fields and restores their dark styling.
    await page.goto(fixture.base + '/login');
    const email = page.locator('input[name="email"]');
    await email.fill('auth-dark@example.test');
    await page.locator('.nav-actions [data-locale-select]').selectOption(locale === 'vi' ? 'en' : 'vi');
    assert.equal(await email.inputValue(), 'auth-dark@example.test');
    assert.equal(await page.locator('.auth-panel h1').evaluate(n => globalThis.getComputedStyle(n).color), 'rgb(255, 247, 255)');
    const mode = page.locator('[data-action="toggle-color-mode"]');
    const themeColor = page.locator('meta[name="theme-color"]');
    assert.equal(await mode.getAttribute('aria-pressed'), 'true');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.locator('.color-mode-toggle[aria-pressed="false"]').waitFor();
    assert.equal(await themeColor.getAttribute('content'), '#fff8f7');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.locator('.color-mode-toggle[aria-pressed="true"]').waitFor();
    assert.equal(await themeColor.getAttribute('content'), '#181124');
    await mode.press('Enter');
    assert.equal(await email.inputValue(), 'auth-dark@example.test');
    assert.equal(await mode.getAttribute('aria-pressed'), 'false');
    await page.reload();
    await page.locator('.auth-submit').waitFor();
    assert.equal(await mode.getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('.auth-panel').evaluate(n => globalThis.getComputedStyle(n).backgroundColor), 'rgb(255, 252, 253)');
    assert.equal(await email.evaluate(n => globalThis.getComputedStyle(n).borderColor), 'rgb(128, 109, 157)');
    await mode.click();
    await page.locator('.floating-tool--support').click();
    const support = page.locator('#support-form');
    await support.waitFor();
    assert.equal(await support.locator('.field > span').first().evaluate(n => globalThis.getComputedStyle(n).color), 'rgb(209, 194, 219)');
    await page.keyboard.press('Escape');
    await support.waitFor({ state: 'hidden' });
    for (const route of ['/explore', '/recover', '/verify-email']) {
      await page.goto(fixture.base + route);
      await page.locator('main :is(h1, .empty-state)').first().waitFor();
      assert.equal(await mode.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('body').evaluate(n => globalThis.getComputedStyle(n).backgroundColor), 'rgb(24, 17, 36)');
      if (await page.locator('.recovery-panel').count()) {
        assert.equal(await page.locator('.recovery-panel').evaluate(n => globalThis.getComputedStyle(n).backgroundColor), 'rgb(33, 24, 50)');
      }
    }
    await page.goto(fixture.base + '/design/new?type=greeting&selectedSet=cherry-post');
    await page.locator('.cs-stage-tab[data-stage="card"]').click();
    const card = page.locator('.cs-editor .cs-card').first();
    await card.waitFor();
    await page.evaluate(() => globalThis.document.fonts.ready);
    const snapshot = () => card.screenshot({ animations: 'disabled' });
    const darkCard = await snapshot();
    await page.locator('.cs-topbar .color-mode-toggle').click();
    assert.equal(await mode.getAttribute('aria-pressed'), 'false');
    assert((await snapshot()).equals(darkCard), 'Switching the interface palette must preserve the rendered card');
    // Sticker nằm trong nhóm Thành phần; thiệp chính và phong thư mỗi phần có mục sticker riêng.
    for (const [stage, tab] of [['card', 'card-stickers'], ['envelope', 'envelope-stickers']]) {
      await page.locator(`.cs-stage-tab[data-stage="${stage}"]`).click();
      const rail = page.locator('.cs-rail__item[data-tab="components"]');
      if (await rail.getAttribute('aria-expanded') !== 'true') await rail.click();
      if (await page.locator('.cs-panel__back').count()) await page.locator('.cs-panel__back').click();
      const target = page.locator(`[data-sub-tab="${tab}"]`);
      if (await target.getAttribute('aria-pressed') !== 'true') await target.click();
      // Panel nhớ chủ đề đang xem khi đổi giữa thiệp chính và phong thư: chỉ bấm khi đang ở lưới danh mục.
      const category = page.locator('[data-sticker-category="animated"]');
      if (await category.isVisible()) await category.click();
      assert.equal(await page.locator('.cs-sticker-results select').inputValue(), 'animated');
      const name = page.locator('.cs-sticker-tile__name').first();
      await name.waitFor();
      const colors = () => name.evaluate(node => [
        globalThis.getComputedStyle(node).color,
        globalThis.getComputedStyle(node.parentElement).backgroundColor,
      ]);
      const lightColors = await colors();
      assert.deepEqual(lightColors, ['rgb(43, 34, 48)', 'rgb(255, 255, 255)']);
      await mode.click();
      assert.deepEqual(await colors(), lightColors, 'Sticker names stay dark on white thumbnails');
      await mode.click();
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  // Exercise actual registration and sign-in after the stylesheet restoration.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const email = `auth-dark-${randomUUID()}@example.test`, password = 'AuthDarkFixture123';
  await page.goto(fixture.base + '/register');
  await page.locator('input[name="name"]').fill('Auth Dark QA');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirmPassword"]').fill(password);
  await page.locator('#auth-terms').check();
  await page.locator('#auth-privacy').check();
  const registration = page.waitForResponse('**/api/auth/register');
  await page.locator('.auth-submit').click();
  assert.equal((await registration).status(), 201);
  await page.waitForURL('**/studio');
  await context.clearCookies();
  await page.goto(fixture.base + '/login');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  const login = page.waitForResponse('**/api/auth/login');
  await page.locator('.auth-submit').click();
  assert.equal((await login).status(), 200);
  await page.waitForURL('**/studio');
  await context.close();
  fs.writeFileSync(path.join(output, 'measurements.json'), JSON.stringify(results, null, 2));
  console.log(`PASS Auth dark mode: ${results.length} VI/EN responsive screens, toggle/focus, locale, recovery panel and legacy registration/sign-in.`);
} finally {
  await browser.close();
  await fixture.close();
}
