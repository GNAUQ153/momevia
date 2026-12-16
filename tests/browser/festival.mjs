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
    assert.equal(await page.locator('#home-guide').innerText(), 'Tạo thiệp mang dấu ấn của bạn');
    assert.equal(await season.locator('.landing-kicker').innerText(), 'BỘ SƯU TẬP THÁNG 12');
    assert.equal(await season.locator('#home-season').innerText(), 'Giáng sinh này, gửi một lời chúc riêng');
    assert.equal(await page.locator('.festival-lights').isVisible(), false);
    // Lịch bắt đầu từ Giáng sinh và tự chuyển ngang.
    const originals = page.locator('.hz-frame:not([aria-hidden])');
    assert.equal(await originals.count(), 8);
    assert.equal(await page.locator('.hz-year__progress').count(), 0);
    assert.equal(await originals.first().getAttribute('data-occasion'), 'christmas');
    assert.match(await originals.first().innerText(), /Còn 20 ngày/);
    const carousel = page.locator('[data-hz-viewport]');
    const calendar = page.locator('[data-hz-year]');
    assert.equal(await calendar.getByRole('button').count(), 0);
    const photos = await originals.locator('.hz-frame__art img').evaluateAll(images => images.map(img => img.getAttribute('src')));
    assert.equal(new Set(photos).size, 8);
    assert.ok(photos.every(src => /^\/assets\/occasion-photos\/[a-z-]+\.webp$/.test(src)));
    await carousel.focus();
    await page.mouse.move(0, 0);
    assert.equal(await carousel.getAttribute('data-free-scroll'), null, 'đo bố cục khi đã lấy nét vùng cuộn');
    const geometry = await carousel.evaluate(async viewport => {
      const track = viewport.querySelector('[data-hz-track]');
      const [first, second, , fourth] = track.querySelectorAll('.hz-frame:not([aria-hidden])');
      const nextFrame = () => new Promise(resolve => {
        globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve));
      });
      const [firstFace, secondFace] = [first.firstElementChild, second.firstElementChild];
      const before = secondFace.getBoundingClientRect();
      const beforeTop = before.top - track.getBoundingClientRect().top;
      const left = firstFace.getBoundingClientRect();
      const right = fourth.firstElementChild.getBoundingClientRect();
      const heading = viewport.parentElement.querySelector('.hz-year__heading');
      const headingGap = left.top - heading.getBoundingClientRect().bottom;
      const matrix = new globalThis.DOMMatrixReadOnly(globalThis.getComputedStyle(secondFace).transform);
      viewport.style.scrollSnapType = 'none';
      const initial = viewport.scrollLeft;
      const stride = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
      const resting = secondFace.style.transform;
      viewport.scrollLeft = initial + stride / 2;
      // Sự kiện cuộn có thể tới trễ một khung hình: chờ tới khi thẻ được vẽ lại theo vị trí mới.
      for (let frame = 0; frame < 30 && secondFace.style.transform === resting; frame++) await nextFrame();
      const moving = secondFace.getBoundingClientRect();
      const movingTop = moving.top - track.getBoundingClientRect().top;
      viewport.scrollLeft = initial;
      viewport.style.scrollSnapType = '';
      await nextFrame();
      return {
        rise: left.top - right.top,
        headingGap,
        cardWidth: firstFace.offsetWidth,
        cardHeight: firstFace.offsetHeight,
        smallerOnRight: right.width <= left.width * .9 && before.width > right.width,
        tilt: Math.atan2(matrix.b, matrix.a) * 180 / Math.PI,
        layered: left.right > before.left,
        growsToLeft: moving.left < before.left && moving.width > before.width && movingTop > beforeTop,
      };
    });
    assert.ok(geometry.rise >= 15, JSON.stringify(geometry));
    assert.ok(geometry.headingGap >= 0 && geometry.headingGap <= 76, JSON.stringify(geometry));
    assert.ok(geometry.cardWidth >= 315 && geometry.cardWidth <= 325, JSON.stringify(geometry));
    assert.ok(Math.abs(geometry.cardHeight - geometry.cardWidth * 4 / 3) <= 2, JSON.stringify(geometry));
    assert.ok(Math.abs(geometry.tilt - 4) <= .05, JSON.stringify(geometry));
    assert.ok(geometry.smallerOnRight && geometry.layered && geometry.growsToLeft, JSON.stringify(geometry));
    const waitForIndex = index => page.waitForFunction(index => {
      const viewport = globalThis.document.querySelector('[data-hz-viewport]');
      const [first, second] = viewport.querySelector('[data-hz-track]').children;
      const stride = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
      return Math.abs(viewport.scrollLeft / stride - index) < .02;
    }, index);
    await carousel.evaluate(viewport => viewport.blur());
    await originals.first().locator('img').evaluate(img => img.decode());
    const initial = await carousel.evaluate(viewport => viewport.scrollLeft);
    await page.waitForFunction(left => globalThis.document.querySelector('[data-hz-viewport]').scrollLeft > left + 70, initial);
    const sampleTravel = () => carousel.evaluate(async viewport => {
      const start = viewport.scrollLeft;
      await new Promise(resolve => globalThis.setTimeout(resolve, 400));
      return viewport.scrollLeft - start;
    });
    const normalTravel = await sampleTravel();
    assert.ok(normalTravel > 20);
    const active = originals.nth(2);
    const face = await active.locator('.hz-frame__surface').boundingBox();
    await page.mouse.move(face.x + face.width / 2, face.y + face.height / 2);
    await page.waitForFunction(() => {
      const card = globalThis.document.querySelector('.hz-frame[data-year-preview]');
      if (!card?.previousElementSibling || !card.nextElementSibling) return false;
      const bounds = frame => frame.querySelector('.hz-frame__surface').getBoundingClientRect();
      const selected = bounds(card);
      return globalThis.getComputedStyle(card.querySelector('.hz-frame__surface')).translate === '0px -8px' &&
        bounds(card.previousElementSibling).right < selected.left &&
        selected.right < bounds(card.nextElementSibling).left;
    });
    assert.equal(await active.getAttribute('data-year-preview'), '');
    assert.ok(Math.abs(await sampleTravel()) < 1);
    await page.mouse.move(0, 0);
    assert.equal(await carousel.locator('[data-year-preview]').count(), 0);
    await season.scrollIntoViewIfNeeded();
    await season.locator('.festival-particles i').first().waitFor({ state: 'attached' });
    assert.equal(await season.locator('.festival-particles i').count(), 30);
    const snowHeight = await season.locator('.festival-particles').evaluate(layer => layer.offsetHeight === layer.parentElement.offsetHeight);
    assert.equal(snowHeight, true);
    await verifySeasonEnvelope(season);
    await page.locator('.nav-actions [data-locale-select]').selectOption('en');
    await page.waitForFunction(() => globalThis.document.documentElement.lang === 'en');
    assert.equal(await page.locator('#home-guide').innerText(), 'Create a card in three steps');
    assert.equal(await season.locator('.landing-kicker').innerText(), 'DECEMBER COLLECTION');
    assert.equal(await season.locator('#home-season').innerText(), 'Christmas cards');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await page.waitForFunction(() => globalThis.document.documentElement.dataset.festivalStill === 'true');
    assert.equal(await page.locator('.festival-particles').count(), 0);
    assert.equal(await calendar.getByRole('button').count(), 0);
    await carousel.scrollIntoViewIfNeeded();
    assert.equal(await carousel.getAttribute('data-free-scroll'), null);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(() => globalThis.document.documentElement.dataset.festivalStill === 'false');

    await page.locator('[data-season-link]').click();
    await page.locator('.design-sets-page .design-set[data-themes~="christmas"]:not([hidden])').first().waitFor();
    assert.equal(new URL(page.url()).pathname, '/explore');
    assert.equal(new URL(page.url()).searchParams.get('style'), 'christmas');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base);
    await season.scrollIntoViewIfNeeded();
    await season.locator('.festival-particles i').first().waitFor({ state: 'attached' });
    assert.equal(await season.locator('.festival-particles i').count(), 12);
    await verifySeasonEnvelope(season);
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
  console.log('PASS festival browser: Interactive December envelope, carousel, reduced motion and design sets.');
}

async function verifySeasonEnvelope(season) {
  assert.equal(await season.locator('[data-festival-tree], [data-festival-advent], [data-season-countdown]').count(), 0);
  const experience = season.locator('.landing-season__art .cs-experience');
  const envelope = experience.locator('.cs-env');
  await envelope.waitFor();
  assert.equal(await experience.evaluate(node => globalThis.getComputedStyle(node).backgroundImage), 'none');
  assert.equal(await envelope.evaluate(node => node.classList.contains('is-open')), false);
  await envelope.locator('.cs-env__seal').press('Enter');
  await envelope.locator('.cs-env__items.is-settled').waitFor();
  const card = envelope.locator('[data-item="card"]');
  const language = await season.page().locator('html').getAttribute('lang');
  assert.equal(await card.getByText(language === 'vi' ? 'Giáng sinh' : 'Christmas', { exact: true }).count(), 1);
  const photo = card.locator('.cs-photo__window img');
  assert.equal(await photo.getAttribute('src'), '/assets/occasion-photos/christmas.webp');
  await photo.evaluate(image => image.decode());
  assert.equal(await envelope.locator('[data-item="photo"] img').getAttribute('src'), '/assets/occasion-photos/christmas.webp');
  assert.equal(await envelope.locator('[data-item="sticker"] svg image').getAttribute('href'),
    '/assets/card-studio/christmas-stickers/christmas-ribbon-tree.png');
  const viewer = experience.locator('dialog.cs-viewer[open]');
  for (const [kind, content] of [
    ['card', '.cs-viewer__card'],
    ['sticker', '.cs-viewer__sticker'],
    ['record', '.cs-viewer__record-player'],
    ['photo', '.cs-viewer__photo--plain img'],
  ]) {
    const item = envelope.locator(`[data-item="${kind}"]`);
    await item.click();
    await viewer.locator(content).waitFor();
    await viewer.locator('.cs-viewer__back').click();
    await viewer.waitFor({ state: 'hidden' });
    assert.equal(await item.evaluate(node => node === node.ownerDocument.activeElement), true);
  }
  const flap = envelope.locator('.cs-env__close-flap');
  // Trên cảnh 3D, tâm nút có thể nằm dưới thiệp vừa trở lại phong thư.
  await flap.press('Enter');
  await flap.waitFor({ state: 'hidden' });
  await experience.locator('.cs-env:not(.is-open)').waitFor();
}
