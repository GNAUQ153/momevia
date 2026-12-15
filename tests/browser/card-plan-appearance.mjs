import assert from 'node:assert/strict';
import { assertTextContrast } from './text-contrast.mjs';

// Only this tab sees a promotion. Leave the server's prices and plan settings alone.
export async function checkPlanAppearance(context, base, draftUrl) {
  const page = await context.newPage();
  try {
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.route('**/api/designs/card-plan/config', async route => {
      const config = await (await route.fetch()).json();
      const sale = { name: 'Sale Giáng Sinh', percent: 53, basePriceVnd: 9000, listBasePriceVnd: 19000,
        endsAt: new Date(Date.now() + 10 * 86400000).toISOString() };
      await route.fulfill({ json: { ...config, active: true, purchasePaused: false, sale,
        settings: { ...config.settings, basePriceVnd: sale.basePriceVnd, lockedEffects: ['petals', 'fireflies'] } } });
    });
    await page.setViewportSize({ width: 880, height: 800 });
    await page.goto(base);
    await page.locator('.landing-sale').waitFor();
    await page.locator('html[data-color-mode="dark"]').waitFor();
    await assertTextContrast(page.locator('.landing-sale :is(.landing-sale__name, .landing-sale__lead, .plan-sale-price__now, .plan-sale-price__was, .landing-sale__time, .landing-sale__action)'));
    await page.setViewportSize({ width: 320, height: 740 });
    assert(await page.locator('.landing-sale').evaluate(el => el.scrollWidth <= el.clientWidth));

    await page.setViewportSize({ width: 1024, height: 850 });
    await page.goto(draftUrl);
    await page.locator('[data-editor-action="publish"]').click();
    const notice = page.locator('.cs-send-notice');
    await notice.waitFor();
    await assertTextContrast(notice.locator('h2, p, button'));
    assert(await notice.evaluate(el => globalThis.getComputedStyle(el).backgroundColor !== 'rgb(255, 248, 236)'));
    await notice.locator('.cs-send-notice__close').click();
    await page.locator('.cs-rail__item[data-tab="effects"]').click();
    assert.equal(await page.locator('.cs-ambient-options .is-plan-locked').count(), 0);
    const locked = page.locator('.cs-choice[role=radio].is-plan-locked');
    await locked.first().waitFor({ state: 'attached' });
    await page.evaluate(() => globalThis.document.fonts.ready);
    assert.equal(await locked.count(), 2);
    for (const width of [1024, 390, 320]) {
      await page.setViewportSize({ width, height: 850 });
      const trigger = page.locator('.cs-effects .cs-choice-menu__trigger');
      await trigger.click();
      await locked.first().waitFor();
      await page.waitForFunction(() => [...globalThis.document.querySelectorAll('.cs-choice[role=radio].is-plan-locked')].every(button => {
        const label = button.querySelector('.cs-choice__label');
        const badge = button.querySelector('.cs-plan-badge');
        const a = label.getBoundingClientRect(), b = badge.getBoundingClientRect();
        return a.width > 40 && a.height <= 2 * parseFloat(globalThis.getComputedStyle(label).lineHeight) + 1 &&
          (a.right <= b.left || a.bottom <= b.top) && button.scrollWidth <= button.clientWidth + 1;
      }), undefined, { timeout: 3000 });
      await page.keyboard.press('Escape');
    }
  } finally {
    await page.close();
  }
}
