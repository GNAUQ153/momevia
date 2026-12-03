import assert from 'node:assert/strict';
import { selectLocaleFromOtherTab } from './site-locale.mjs';
import path from 'node:path';
import { chromium } from 'playwright';
import { CARD_TEMPLATE_IDS } from '../../web/js/shared/card-studio/index.js';

// Trang chủ sau khi gỡ kho mẫu: Hero là phong thư Card Studio, mục nổi bật là các bộ thiết kế.
const screens = [[1614, 1040], [1440, 900], [1024, 768], [820, 1180], [768, 1024], [390, 844], [320, 740]];
const SET_COUNT = CARD_TEMPLATE_IDS.length;

export async function runHomeBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    for (const language of ['vi', 'en']) {
      const context = await browser.newContext({ reducedMotion: 'reduce', hasTouch: true });
      try {
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        if (language === 'en') await context.addInitScript(() => localStorage.setItem('momevia-locale', 'en'));
        for (const [width, height] of screens) {
          await page.setViewportSize({ width, height });
          await page.goto(base);
          const hero = page.locator('main > .mkt-hero');
          await hero.getByRole('heading', { level: 1 }).waitFor();
          const primary = hero.locator('[data-home-create]');
          const browse = hero.locator('.mkt-actions a[href="/explore"]');
          assert.equal(await page.locator('html').getAttribute('lang'), language);
          assert.equal(await page.locator('main > .mkt-journey').count(), 1);
          assert.equal(await page.locator('.mkt-journey [data-mkt-step]').count(), 5);
          // Hero dùng đúng bộ render phong thư của Studio.
          await hero.locator('[data-hero-card] .cs-env').waitFor({ state: 'attached' });
          const [headingBox, primaryBox, browseBox] = await Promise.all([
            hero.getByRole('heading', { level: 1 }).boundingBox(), primary.boundingBox(), browse.boundingBox(),
          ]);
          assert(headingBox.y + headingBox.height <= primaryBox.y, `${width}: headline precedes actions`);
          assert(primaryBox.height >= 44 && browseBox.height >= 44 && browseBox.y + browseBox.height <= height, `${width}: both actions fit the first screen`);
          const card = await hero.locator('[data-hero-card]').boundingBox();
          assert(card.width > 100 && card.height > 100, `${width}: hero envelope has room`);
          if (width >= 768) assert(headingBox.x + headingBox.width <= card.x + 1, `${width}: envelope and heading have distinct columns`);
          // Mục nổi bật: đủ bộ thiết kế, mỗi bộ mở Studio với đúng bộ đó.
          const sets = page.locator('#home-featured-gifts .design-set');
          assert.equal(await sets.count(), SET_COUNT);
          for (const link of await page.locator('#home-featured-gifts .design-set__use').all()) {
            assert.match(await link.getAttribute('href'), /^\/design\/new\?selectedSet=[a-z0-9-]+$/);
          }
          assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), width, `${width}: no horizontal overflow`);
          if (width === 1024) {
            const toggle = page.locator('#site-header [data-action="toggle-menu"]');
            const compactMenu = page.locator('#mobile-nav');
            assert.equal(await page.locator('#site-header .nav-links').isVisible(), false, 'desktop links collapse at 1024px');
            await toggle.click();
            await compactMenu.waitFor({ state: 'visible' });
            assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
            assert.equal(await compactMenu.locator('a[href="/explore"]').isVisible(), true);
            assert.equal(await compactMenu.locator('a[href="/creator"], a[href="/pricing"], a[href="/favorites"]').count(), 0);
            await toggle.press('Escape');
            await compactMenu.waitFor({ state: 'hidden' });
            assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
          }
          if (width === 1440) {
            const selector = page.locator('.nav-actions [data-locale-select]');
            assert.deepEqual(await selector.locator('option').allTextContents(), ['VI', 'EN']);
            const otherLanguage = language === 'vi' ? 'en' : 'vi';
            await selector.selectOption(otherLanguage);
            await page.waitForFunction(value => globalThis.document.documentElement.lang === value, otherLanguage);
            await selector.selectOption(language);
            await page.waitForFunction(value => globalThis.document.documentElement.lang === value, language);
            assert.deepEqual(await page.locator('#site-header .nav-links > a, #site-header .nav-explore__trigger').evaluateAll(links => links.map(link => link.getAttribute('href'))), ['/', '/explore', '/about']);
            // Rê chuột vào "Khám phá mẫu" mở danh mục; rời chuột khỏi menu thì đóng.
            const exploreMenu = page.locator('#nav-explore-menu');
            await page.locator('.nav-explore__trigger').hover();
            await exploreMenu.waitFor();
            assert.deepEqual(await exploreMenu.locator('a').evaluateAll(links => links.map(link => link.getAttribute('href'))),
              ['/explore', '/explore?type=greeting', '/explore?type=invitation', '/explore?style=birthday,graduation,meetup']);
            await exploreMenu.locator('a').nth(1).hover();
            assert.equal(await exploreMenu.isVisible(), true, 'Di chuột xuống menu không làm menu đóng');
            await page.mouse.move(10, 600);
            await exploreMenu.waitFor({ state: 'hidden' });
            assert.equal(await page.locator('.nav-explore__trigger').getAttribute('aria-expanded'), 'false');
          }
          if (width !== 390 && width !== 1440) continue;
          // Mỗi loại thiệp có một mẫu xem trước và một liên kết mở trang trống.
          const choices = hero.locator('.home-create-dialog');
          await primary.click();
          await choices.waitFor({ state: 'visible' });
          for (const [mode, sample] of [['greeting', 'cherry-post'], ['invitation', 'editorial-noir']]) {
            const option = choices.locator(`.card-type-option[data-mode="${mode}"]`);
            await option.locator('.cs-env.is-open').waitFor();
            // Mẫu xem trước đã gắn sẵn loại thiệp: vào thẳng Studio, không hỏi lại loại.
            assert.equal(await option.locator(`a[href="/design/new?selectedSet=${sample}&type=${mode}"]`).count(), 1);
            assert.equal(await option.locator(`a[href="/design/new?type=${mode}"]`).count(), 1);
          }
          assert.equal(await choices.locator('[data-home-create-close]').evaluate(node => node === node.ownerDocument.activeElement), true);
          await page.keyboard.press('Escape');
          await choices.waitFor({ state: 'hidden' });
          assert.equal(await primary.evaluate(node => node === node.ownerDocument.activeElement), true);
          // Demo mở quà trong hành trình vẫn dẫn tới hộp chọn loại thiệp.
          const showcase = page.locator('main > .mkt-journey');
          const toggle = showcase.locator('[data-mkt-gift-toggle]');
          const create = showcase.locator('[data-home-create-after-demo]');
          await showcase.locator('[data-mkt-step="open"]').click();
          await toggle.press('Enter');
          assert.equal(await create.isVisible(), true);
          await create.press('Enter');
          await choices.waitFor({ state: 'visible' });
          await page.keyboard.press('Escape');
          await choices.waitFor({ state: 'hidden' });
          await showcase.locator('[data-mkt-step="create"]').click();
          const question = page.locator('#home-faq details summary').first();
          await question.press('Enter');
          assert.equal(await question.evaluate(node => node.parentElement.open), true);
          await question.press('Enter');
          if (process.env.BROWSER_ARTIFACT_DIR && width === 390) {
            await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, `home-${language}-390.png`), fullPage: true });
          }
        }
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(base + '/#how-it-works');
        await waitForHowHeading(page);
        await verifyLetterDemo(page, language);
        // Khám phá mở trang bộ thiết kế; quay lại giữ trang chủ.
        await page.locator('.mkt-hero .mkt-actions a[href="/explore"]').click();
        await page.waitForURL(new URL('/explore', base).href);
        await page.locator('.design-sets-page .design-set').first().waitFor();
        assert.equal(await page.locator('.design-sets-page .design-set').count(), SET_COUNT);
        await page.locator('.design-sets-page .cs-env.is-open').first().waitFor({ state: 'attached' });
        assert.equal(await page.locator('#template-search, .catalog-grid, [data-action="toggle-favorite"]').count(), 0);
        await page.goBack();
        await page.locator('.mkt-hero h1').waitFor();
        // Bỏ qua điều hướng bằng bàn phím, không tạo history/hash phụ.
        await page.goto(base);
        await page.locator('.mkt-hero h1').waitFor();
        const skip = page.locator('#site-header .skip-link');
        await skip.focus();
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#main').evaluate(node => node === node.ownerDocument.activeElement), true);
        assert.equal(page.url(), new URL('/', base).href);
        // Link cũ của kho mẫu, Yêu thích, Creator và Bảng giá chuyển về trang bộ thiết kế.
        for (const legacy of ['/template/sunny-wishes', '/favorites', '/creator', '/pricing']) {
          await page.goto(base + legacy);
          await page.waitForURL(new URL('/explore', base).href);
          await page.locator('.design-sets-page').waitFor();
        }
        assert.deepEqual(errors, []);
      } finally { await context.close(); }
    }
    console.log('PASS Browser home VI/EN: seven viewports, Card Studio hero, design sets, create choices, letter demo, how-it-works, legacy redirects.');
  } finally { await browser.close(); }
}

function waitForHowHeading(page) {
  return page.waitForFunction(() => {
    if (globalThis.location.hash !== '#how-it-works' || globalThis.scrollY === 0) return false;
    const heading = globalThis.document.getElementById('mkt-experience-title')?.getBoundingClientRect();
    const header = globalThis.document.getElementById('site-header')?.getBoundingClientRect();
    return heading && header && heading.top >= header.bottom - 1 && heading.bottom <= globalThis.innerHeight;
  });
}

async function verifyLetterDemo(page, language) {
  const demo = page.locator('[data-home-letter]');
  const input = demo.locator('textarea');
  const preview = demo.locator('[data-letter-preview]');
  const flip = demo.locator('[data-letter-flip]');
  const reset = demo.locator('[data-letter-reset]');
  const count = demo.locator('[data-letter-count]');
  const sample = await input.inputValue();
  const draft = 'Gửi bạn <một điều thật riêng> & một lời cảm ơn.';
  const writes = [];
  const trackRequests = request => {
    if (request.url().includes('/api/') && request.method() !== 'GET') writes.push(request.method());
  };
  page.on('request', trackRequests);
  try {
    await input.fill(draft);
    assert.equal(await preview.textContent(), draft);
    assert.equal(await preview.locator('*').count(), 0, 'Demo renders the draft as plain text');
    assert.equal((await count.textContent()).trim(), `${draft.length}/160`);
    await demo.locator('[data-swatch="peach"] input').press('ArrowRight');
    assert.equal(await demo.getAttribute('data-letter-theme'), 'mint');
    assert(await demo.locator('[data-swatch="mint"] input').isChecked());

    await flip.press('Enter');
    assert.equal(await demo.getAttribute('data-letter-side'), 'cover');
    assert.equal(await demo.locator('[data-letter-message]').getAttribute('aria-hidden'), 'true');
    assert.equal(await demo.locator('[data-letter-cover]').getAttribute('aria-hidden'), 'false');
    const motionDuration = await demo.locator('.mkt-example__postcard').evaluate(node =>
      Number.parseFloat(node.ownerDocument.defaultView.getComputedStyle(node).transitionDuration));
    assert(motionDuration < 0.001, 'Reduced motion removes the visible flip animation');
    await flip.press('Enter');
    assert.equal(await demo.getAttribute('data-letter-side'), 'message');

    const other = language === 'vi' ? 'en' : 'vi';
    await selectLocaleFromOtherTab(page, other);
    assert.equal(await input.inputValue(), draft);
    assert.equal(await preview.textContent(), draft);
    assert.equal(await demo.getAttribute('data-letter-theme'), 'mint');
    await input.clear();
    assert.equal((await preview.textContent()).trim(), other === 'en' ? 'Your message will appear here.' : 'Lời nhắn của bạn sẽ hiện ở đây.');
    await reset.press('Enter');
    assert.notEqual(await input.inputValue(), sample, 'Reset uses the selected language');
    await selectLocaleFromOtherTab(page, language);
    assert.equal(await input.inputValue(), sample);
    assert.equal(await preview.textContent(), sample);
    assert.equal(await demo.locator('.mkt-example__footer a').getAttribute('href'), '/explore');
    assert.deepEqual(writes, [], 'Using the demo sends no write requests');
  } finally {
    page.off('request', trackRequests);
  }
}

