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
    // Lịch bắt đầu từ Giáng sinh và giữ các điều khiển khi tự chuyển.
    const originals = page.locator('.hz-frame:not([aria-hidden])');
    assert.equal(await originals.count(), 8);
    assert.equal(await page.locator('.hz-year__progress').count(), 0);
    assert.equal(await originals.first().getAttribute('data-occasion'), 'christmas');
    assert.match(await originals.first().innerText(), /Còn 20 ngày/);
    const carousel = page.locator('[data-hz-viewport]');
    const rotation = page.locator('[data-hz-year-toggle]');
    // Tạm dừng tự chạy trước khi lịch hiện ra: tự chạy bắt đầu sau 1 giây và ghi đè vị trí cuộn mỗi khung hình,
    // máy CI chậm sẽ đo trúng lúc đang trôi. Bấm bằng script để không cuộn trang trước khi dừng.
    await rotation.evaluate(button => button.click());
    assert.equal(await rotation.getAttribute('aria-pressed'), 'true');
    assert.equal(await carousel.getAttribute('data-free-scroll'), null, 'lịch chưa tự chạy trước khi đo');
    await carousel.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    const geometry = await carousel.evaluate(async viewport => {
      const track = viewport.querySelector('[data-hz-track]');
      const [first, second] = track.querySelectorAll('.hz-frame:not([aria-hidden])');
      const nextFrame = () => new Promise(resolve => {
        globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve));
      });
      const [firstFace, secondFace] = [first.firstElementChild, second.firstElementChild];
      const before = secondFace.getBoundingClientRect();
      const left = firstFace.getBoundingClientRect();
      const matrix = new globalThis.DOMMatrixReadOnly(globalThis.getComputedStyle(secondFace).transform);
      viewport.style.scrollSnapType = 'none';
      const initial = viewport.scrollLeft;
      const stride = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
      const resting = secondFace.style.transform;
      viewport.scrollLeft = initial + stride / 2;
      // Sự kiện cuộn có thể tới trễ một khung hình: chờ tới khi thẻ được vẽ lại theo vị trí mới.
      for (let frame = 0; frame < 30 && secondFace.style.transform === resting; frame++) await nextFrame();
      const moving = secondFace.getBoundingClientRect();
      viewport.scrollLeft = initial;
      viewport.style.scrollSnapType = '';
      await nextFrame();
      return {
        rise: left.top - before.top,
        smallerOnRight: left.width > before.width,
        layered: left.right > before.left && matrix.b > 0 && matrix.c === 0,
        growsToLeft: moving.width > before.width && moving.top > before.top,
      };
    });
    assert.ok(geometry.rise >= 29);
    assert.ok(geometry.smallerOnRight && geometry.layered && geometry.growsToLeft, JSON.stringify(geometry));
    const waitForIndex = index => page.waitForFunction(index => {
      const viewport = globalThis.document.querySelector('[data-hz-viewport]');
      const [first, second] = viewport.querySelector('[data-hz-track]').children;
      const stride = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
      return Math.abs(viewport.scrollLeft / stride - index) < .02;
    }, index);
    // Đo xong: cho lịch tự chạy lại.
    await rotation.evaluate(button => button.click());
    assert.equal(await rotation.getAttribute('aria-pressed'), 'false');
    const initial = await carousel.evaluate(viewport => viewport.scrollLeft);
    await page.waitForFunction(left => globalThis.document.querySelector('[data-hz-viewport]').scrollLeft > left + 70, initial);
    const sampleTravel = () => carousel.evaluate(async viewport => {
      const start = viewport.scrollLeft;
      await new Promise(resolve => globalThis.setTimeout(resolve, 400));
      return viewport.scrollLeft - start;
    });
    const normalTravel = await sampleTravel();
    const face = await originals.nth(2).locator('.hz-frame__surface').boundingBox();
    await page.mouse.move(face.x + face.width / 2, face.y + face.height / 2);
    await page.waitForFunction(() => {
      const lifted = globalThis.document.querySelector('.hz-frame:hover .hz-frame__surface');
      return lifted && globalThis.getComputedStyle(lifted).translate === '0px -14px';
    });
    const hoverTravel = await sampleTravel();
    assert.ok(normalTravel > 20 && hoverTravel > 0 && hoverTravel < normalTravel * .55);
    await page.mouse.move(0, 0);
    const next = page.locator('[data-hz-step="1"]');
    await rotation.click();
    assert.equal(await rotation.getAttribute('aria-pressed'), 'true');
    await carousel.evaluate(viewport => {
      const [first, second] = viewport.querySelector('[data-hz-track]').children;
      viewport.scrollLeft = 15 * (second.getBoundingClientRect().left - first.getBoundingClientRect().left);
    });
    await next.click();
    await waitForIndex(8);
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
    assert.equal(await rotation.isVisible(), false);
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
    await carousel.focus();
    await carousel.press('ArrowLeft');
    await waitForIndex(15);
    await carousel.press('ArrowRight');
    await waitForIndex(8);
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
