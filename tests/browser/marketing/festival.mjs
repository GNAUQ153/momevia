import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import vi from '../../../web/assets/locales/vi.json' with { type: 'json' };
import en from '../../../web/assets/locales/en.json' with { type: 'json' };

export async function runFestivalBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(new Date('2026-12-05T02:00:00Z'));
    await page.goto(base);
    const guide = page.locator('#home-guide');
    await guide.waitFor();
    assert.equal(await guide.innerText(), vi['home.steps.heading']);
    assert.equal(await page.locator('.landing-season, [data-season-campaign], [data-season-envelope], [data-hz-year]').count(), 0);
    assert.equal(await page.locator('.festival-lights').isVisible(), false);

    const demo = page.locator('[data-home-interactive]');
    const player = demo.locator('[data-interactive-player]');
    const seal = player.locator('.cs-env__seal');
    await demo.locator('.landing-interactive__stage').scrollIntoViewIfNeeded();
    await seal.waitFor();
    await seal.press('Enter');
    await player.locator('.cs-env__items.is-settled').waitFor();
    await demo.locator('[data-interactive-reset]').click();
    await seal.waitFor();
    assert(await seal.evaluate(node => node.ownerDocument.activeElement === node));

    await demo.locator('[data-home-create]').click();
    const create = page.locator('dialog.create-dialog[open]');
    await create.waitFor();
    assert.equal(await create.locator('[data-mode="greeting"]').getAttribute('href'), '/design/new?type=greeting');
    await page.keyboard.press('Escape');
    await create.waitFor({ state: 'hidden' });

    await page.locator('.nav-actions [data-locale-select]').selectOption('en');
    await page.waitForFunction(() => globalThis.document.documentElement.lang === 'en');
    assert.equal(await guide.innerText(), en['home.steps.heading']);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await page.waitForFunction(() => globalThis.document.documentElement.dataset.festivalStill === 'true');
    assert.equal(await page.locator('.festival-particles').count(), 0);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base);
    assert.equal(await page.locator('.festival-sleigh').count(), 0);
    await demo.locator('.landing-interactive__stage').scrollIntoViewIfNeeded();
    await seal.waitFor();
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), 390);
    await page.locator('.tet-hero [data-home-explore]').click();
    await page.waitForURL(new URL('/explore', base).href);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS festival browser: interactive demo, keyboard reset, create choices, locale and reduced motion.');
}
