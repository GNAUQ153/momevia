import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';

export async function runFestivalBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.setFixedTime(new Date('2026-12-05T02:00:00Z'));
    await page.goto(base);
    const season = page.locator('[data-season-campaign]');
    await season.waitFor({ state: 'visible' });
    assert.equal(await page.locator('.festival-lights').isVisible(), false);
    assert.match(await season.locator('[data-season-countdown]').innerText(), /19 ngày 15 giờ/);
    assert.equal(await season.getAttribute('data-season'), 'christmas');
    await season.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => globalThis.document.querySelectorAll('[data-season-campaign] .festival-particles i').length === 30);
    const tree = page.locator('[data-festival-tree]');
    await tree.press('Enter');
    assert.equal(await tree.getAttribute('aria-pressed'), 'true');

    const advent = page.locator('[data-festival-advent]');
    await advent.locator('summary').click();
    assert.equal(await advent.locator('[data-advent-day]:enabled').count(), 5);
    await advent.locator('[data-advent-day="5"]').press('Enter');
    assert.match(await advent.getByRole('status').innerText(), /Ngày 5/);
    await page.locator('.nav-actions [data-locale-select]').selectOption('en');
    await page.waitForFunction(() => globalThis.document.querySelector('[data-advent-result]').textContent.startsWith('Day 5.'));
    assert.equal(await page.locator('[data-season-toggle]').count(), 0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await page.waitForFunction(() => globalThis.document.documentElement.dataset.festivalStill === 'true');
    assert.equal(await page.locator('.festival-particles').count(), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(() => globalThis.document.documentElement.dataset.festivalStill === 'false');

    await page.locator('[data-season-link]').click();
    await page.locator('.design-sets-page .design-set').first().waitFor();
    assert.equal(new URL(page.url()).pathname, '/explore');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base);
    await season.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => globalThis.document.querySelectorAll('[data-season-campaign] .festival-particles i').length === 12);
    assert.equal(await page.locator('.festival-sleigh').count(), 0);
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), 390);
    if (process.env.BROWSER_ARTIFACT_DIR) {
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'festival-home-390.png'), fullPage: true });
    }

    await page.clock.setFixedTime(new Date('2027-01-05T02:00:00Z'));
    await page.goto(base);
    assert.equal(await season.count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS festival browser: December section, Advent, reduced motion, design sets and mobile snow.');
}
