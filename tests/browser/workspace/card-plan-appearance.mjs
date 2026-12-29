import assert from 'node:assert/strict';
import { assertTextContrast } from '../shared/text-contrast.mjs';

async function mockPromotion(page) {
  const now = Date.now();
  const sale = {
    id: 'christmas-qa',
    name: 'Sale Giáng Sinh',
    percent: 53,
    basePriceVnd: 9000,
    listBasePriceVnd: 19000,
    endsAt: new Date(now + 7 * 86400000).toISOString(),
  };
  await page.route('**/api/designs/card-plan/config', async (route) => {
    const config = await (await route.fetch()).json();
    await route.fulfill({
      json: {
        ...config,
        active: true,
        purchasePaused: false,
        sale,
        serverNow: new Date().toISOString(),
        settings: { ...config.settings, basePriceVnd: sale.basePriceVnd, lockedEffects: ['petals', 'fireflies'] },
      },
    });
  });
}

const saleText =
  ':is(.landing-sale__name, .landing-sale__lead, .plan-sale-price__now, .plan-sale-price__was, .landing-sale__label, .landing-sale__time-label, .landing-sale__value, .landing-sale__unit-label, .landing-sale__off, .landing-sale__percent, .landing-sale__action)';

async function checkSaleAppearance(page, base) {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 880, height: 800 });
  await page.goto(base);
  const sale = page.locator('.landing-sale');
  await sale.waitFor();
  await page.locator('html[data-color-mode="dark"]').waitFor();
  await assertTextContrast(sale.locator(saleText));
  assert.equal(await sale.getAttribute('href'), '/explore');

  const featured = Promise.withResolvers();
  await page.route(
    '**/api/designs/studio-featured?location=explore',
    async (route) => {
      await featured.promise;
      await route.continue();
    },
    { times: 1 },
  );
  const offer = page.locator('.design-sets-page .landing-sale');
  const benefits = page.locator('#sale-benefits');
  try {
    await page.goto(base + '/explore');
    await offer.press('Enter');
    await benefits.waitFor();
    assert.equal(await offer.getAttribute('aria-expanded'), 'true');
  } finally {
    featured.resolve();
  }
  // Wait for the catalogue replacement. The promotion should keep its disclosure open.
  await page.locator('[data-set-preview]:enabled').first().waitFor();
  assert(await benefits.isVisible());
  await offer.press('Space');
  await benefits.waitFor({ state: 'hidden' });
  assert.equal(await offer.getAttribute('aria-expanded'), 'false');
  await assertTextContrast(offer.locator(saleText));
  // Giảm chuyển động: vệt sáng lướt qua dải sale không chạy.
  assert.equal(await offer.evaluate((el) => globalThis.getComputedStyle(el, '::before').animationName), 'none');

  if (process.env.SALE_SCREENSHOTS) {
    await offer.blur();
    await page.setViewportSize({ width: 390, height: 840 });
    await page.screenshot({ path: process.env.SALE_SCREENSHOTS + '/sale-explore-dark-mobile.png' });
  }
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.locator('html[data-color-mode="light"]').waitFor();
  for (const width of [2500, 1024, 561, 390, 320]) {
    await page.setViewportSize({ width, height: 840 });
    assert(await offer.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `Promotion fits at ${width}px`);
    if (process.env.SALE_SCREENSHOTS && [2500, 390].includes(width)) {
      await page.screenshot({ path: `${process.env.SALE_SCREENSHOTS}/sale-explore-light-${width}.png` });
    }
  }
  await assertTextContrast(offer.locator(saleText));
  await offer.locator('.landing-sale__action').click();
  await benefits.waitFor();
  assert.equal(await offer.getAttribute('aria-expanded'), 'true');
  await offer.locator('.landing-sale__action').click();
  await benefits.waitFor({ state: 'hidden' });
}

// Only this tab sees a promotion. Leave the server's prices and plan settings alone.
export async function checkPlanAppearance(context, base, draftUrl) {
  const page = await context.newPage();
  try {
    await mockPromotion(page);
    await checkSaleAppearance(page, base);
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1024, height: 850 });
    await page.goto(draftUrl);
    await page.locator('[data-editor-action="publish"]').click();
    const notice = page.locator('.cs-send-notice');
    await notice.waitFor();
    await assertTextContrast(notice.locator('h2, p, button'));
    assert(await notice.evaluate((el) => globalThis.getComputedStyle(el).backgroundColor !== 'rgb(255, 248, 236)'));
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
      await page.waitForFunction(
        () =>
          [...globalThis.document.querySelectorAll('.cs-choice[role=radio].is-plan-locked')].every((button) => {
            const label = button.querySelector('.cs-choice__label');
            const badge = button.querySelector('.cs-plan-badge');
            const a = label.getBoundingClientRect(),
              b = badge.getBoundingClientRect();
            return (
              a.width > 40 &&
              a.height <= 2 * parseFloat(globalThis.getComputedStyle(label).lineHeight) + 1 &&
              (a.right <= b.left || a.bottom <= b.top) &&
              button.scrollWidth <= button.clientWidth + 1
            );
          }),
        undefined,
        { timeout: 3000 },
      );
      await page.keyboard.press('Escape');
    }
  } finally {
    await page.close();
  }
}
