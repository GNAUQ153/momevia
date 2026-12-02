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
    const lights = page.locator('.festival-lights');
    await lights.waitFor({ state: 'visible' });
    assert.match(await page.locator('[data-season-countdown]').innerText(), /19 ngày 15 giờ/);
    // Horizon: lịch 8 dịp bắt đầu từ Giáng sinh, khối ghim trượt ngang trên desktop, dải chữ có nút dừng.
    assert.equal(await page.locator('.hz-hero').getAttribute('data-season'), 'christmas');
    assert.equal(await page.locator('.hz-frame').count(), 8);
    assert.equal(await page.locator('.hz-frame').first().getAttribute('data-occasion'), 'christmas');
    assert.match(await page.locator('.hz-frame').first().innerText(), /Còn 20 ngày/);
    assert.equal(await page.locator('[data-hz-year]').getAttribute('data-hz-mode'), 'pinned');
    const tickerToggle = page.locator('[data-hz-ticker-toggle]');
    await tickerToggle.click();
    assert.equal(await tickerToggle.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.hz-ticker[data-paused]').count(), 1);
    await page.waitForFunction(() => globalThis.document.querySelectorAll('.festival-particles i').length === 30);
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
    await page.waitForFunction(() => globalThis.document.querySelectorAll('.festival-particles i').length === 12);
    assert.equal(await page.locator('.festival-sleigh').count(), 0);
    assert.equal(await page.locator('[data-hz-year]').getAttribute('data-hz-mode'), 'swipe');
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), 390);
    if (process.env.BROWSER_ARTIFACT_DIR) {
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'festival-home-390.png'), fullPage: true });
    }

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS festival browser: countdown, header, calendar, system motion preference, design sets and mobile snow.');
}
