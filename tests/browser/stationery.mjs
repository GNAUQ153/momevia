import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';

const templates = [
  ['snowglobe-countdown', true], ['candle-wish-box', false],
  ['yearbook-tribute', false], ['sealed-garden', true],
];

export async function runStationeryBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    for (const locale of ['vi', 'en']) {
      const viewport = locale === 'vi' ? { width: 390, height: 900 } : { width: 1440, height: 1000 };
      const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
      try {
        await page.addInitScript(lang => globalThis.localStorage.setItem('momevia-locale', lang), locale);
        const errors = [], writes = [];
        page.on('pageerror', error => errors.push(error.message));
        page.on('request', request => {
          if (request.method() === 'POST') writes.push(new URL(request.url()).pathname);
        });
        for (const [id, invitation] of templates) {
          await page.goto(base + '/template/' + id + '?preview=1');
          const dialog = page.locator('.template-preview-dialog[open]');
          const stage = dialog.locator('.gift-runtime-stage');
          const element = id => stage.locator('[data-runtime-element="' + id + '"]');
          await element('stationery-illustration').waitFor();
          assert.equal(await page.locator('html').getAttribute('lang'), locale);
          assert((await element('stationery-illustration').locator('svg path').count()) >= 8, id);
          assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), viewport.width);
          if (process.env.BROWSER_ARTIFACT_DIR) {
            await page.evaluate(() => globalThis.document.fonts.ready);
            await dialog.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'stationery-' + id + '-' + locale + '.png') });
          }
          await element('open-gift').press('Enter');
          await element('scene-main-frame').waitFor();
          if (invitation) await element('event-date').waitFor();
          else {
            assert.equal(await element('memory-photo').count(), 0);
            await element('memory-art').waitFor();
          }
          await element('to-discover').click();
          const surprise = element('surprise');
          const fold = surprise.locator('details:not([open]) summary');
          if (await fold.count()) await fold.first().press('Enter');
          else await surprise.getByRole('button').first().press('Enter');
          await element('to-finish').click();
          await stage.locator('textarea').fill('Momevia test');
          await element('replay-gift').click();
          await element('skip-surprise').click();
          await element('scene-main-frame').waitFor();
        }
        assert.deepEqual(errors, []);
        assert.deepEqual(writes, []);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log('PASS stationery cards: four occasions, keyboard opening, interaction, reply, replay and skip in VI/EN.');
}
