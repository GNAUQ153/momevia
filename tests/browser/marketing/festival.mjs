import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';
import vi from '../../../web/assets/locales/vi.json' with { type: 'json' };
import en from '../../../web/assets/locales/en.json' with { type: 'json' };

export async function runFestivalBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // Ghi lại để báo rõ khi bức tường thiệp không tải xong (lỗi chỉ gặp trên CI).
    const trace = [];
    page.on('console', (entry) => {
      if (entry.type() === 'error') trace.push('console: ' + entry.text());
    });
    page.on('requestfailed', (request) => trace.push('failed: ' + request.url() + ' ' + request.failure()?.errorText));
    // Lời gọi danh mục và các module bức tường tải động: có mặt nghĩa là việc tải đã bắt đầu.
    const watched = /studio-catalog|card-studio\/(?:preview|preview-dialog|card-text|render\/card)\.js/u;
    page.on('response', (response) => {
      if (watched.test(response.url())) trace.push(response.status() + ' ' + response.url());
    });
    // Request đã gửi mà chưa nhận xong (kể cả đã có header) cho biết việc tải đang treo ở đâu.
    const pending = new Map();
    page.on('request', (request) => pending.set(request, request.url()));
    for (const done of ['requestfinished', 'requestfailed']) page.on(done, (request) => pending.delete(request));
    const diagnose = () => ({ errors, trace, pending: [...pending.values()] });
    await page.clock.setFixedTime(new Date('2026-12-05T02:00:00Z'));
    await page.goto(base);
    await page.locator('#home-guide').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#home-guide').innerText(), 'Tạo thiệp mang dấu ấn của bạn');
    // Trang chủ không còn section Bộ sưu tập tháng 12, kể cả trong tháng 12.
    assert.equal(await page.locator('.landing-season, [data-season-campaign], [data-season-envelope]').count(), 0);
    assert.equal(await page.locator('.festival-lights').isVisible(), false);
    const wall = page.locator('[data-hz-year]');
    const browse = wall.locator('.hz-browse');
    const rows = wall.locator('.hz-row');
    assert.equal(await browse.getAttribute('href'), '/explore');
    assert.equal(await browse.innerText(), 'Mở kho thiệp');
    assert.equal(await wall.getByRole('heading', { level: 2 }).innerText(), vi['home.horizon.wall.title']);
    assert.equal(await wall.locator('select, details, [data-wall-pause], [data-occasion]').count(), 0);
    await page.mouse.move(0, 0);
    await showCardWall(wall, rows, diagnose);
    const positions = () =>
      rows.evaluateAll((tracks) => tracks.map((track) => track.children[3].getBoundingClientRect().x));
    const start = await positions();
    await page.waitForFunction(([first, second]) => {
      const x = [...globalThis.document.querySelectorAll('.hz-row')].map(
        (row) => row.children[3].getBoundingClientRect().x,
      );
      return x[0] < first - 4 && x[1] > second + 4;
    }, start);
    const sample = rows.first().locator('.hz-sample').nth(3);
    const box = await sample.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction(() => {
      const paper = globalThis.document.querySelector('.hz-sample:hover .hz-paper');
      return paper && paper.getBoundingClientRect().width > paper.offsetWidth * 1.03;
    });
    const still = await positions();
    await page.waitForTimeout(240);
    assert.equal((await positions())[0], still[0]);
    await sample.click();
    const preview = page.locator('dialog.cs-preview[open]');
    assert.equal(await preview.locator('h2').innerText(), await sample.getAttribute('aria-label'));
    await preview.locator('.cs-env__seal').press('Enter');
    await preview.locator('.cs-env__items.is-settled').waitFor();
    await preview.locator('[data-editor-action="preview-use"]').click();
    const create = page.locator('dialog.create-dialog[open]');
    const use = new URL(await create.locator('.create-choice').first().getAttribute('href'), base);
    assert.equal(use.searchParams.get('selectedSet'), await sample.getAttribute('data-wall-set'));
    await page.keyboard.press('Escape');
    await page.locator('.nav-actions [data-locale-select]').selectOption('en');
    await page.waitForFunction(() => globalThis.document.documentElement.lang === 'en');
    assert.equal(await page.locator('#home-guide').innerText(), 'Create a card in three steps');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await page.waitForFunction(() => globalThis.document.documentElement.dataset.festivalStill === 'true');
    assert.equal(await page.locator('.festival-particles').count(), 0);
    await showCardWall(wall, rows, diagnose);
    assert.equal(await wall.locator('[data-loop]').count(), 0);
    assert.equal(await browse.innerText(), 'Browse cards');
    assert.equal(await wall.getByRole('heading', { level: 2 }).innerText(), en['home.horizon.wall.title']);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(() => globalThis.document.documentElement.dataset.festivalStill === 'false');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base);
    assert.equal(await page.locator('.festival-sleigh').count(), 0);
    await showCardWall(wall, rows, diagnose);
    await rows.first().locator('button').first().focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(
      await rows
        .first()
        .locator('button')
        .nth(1)
        .evaluate((node) => node === globalThis.document.activeElement),
      true,
    );
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), 390);
    if (process.env.BROWSER_ARTIFACT_DIR) {
      await page.screenshot({
        path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'festival-home-390.png'),
        fullPage: true,
      });
    }

    await browse.click();
    await page.waitForURL(new URL('/explore', base).href);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS festival browser: Card wall, reduced motion and design sets; no December section on home.');
}

async function showCardWall(wall, rows, diagnose) {
  // The rows are created only after the wall intersects the viewport.
  const heading = wall.getByRole('heading', { level: 2 });
  await heading.evaluate((node) => node.scrollIntoView({ block: 'start', behavior: 'instant' }));
  const content = wall.locator('[data-wall]');
  await wall
    .locator('[data-wall][aria-busy="false"]')
    .waitFor({ state: 'attached' })
    .catch(async (error) => {
      const state = await wall
        .evaluate((node) => ({
          html: node.querySelector('[data-wall]')?.outerHTML.slice(0, 600),
          rect: JSON.stringify(node.getBoundingClientRect()),
          viewport: node.ownerDocument.defaultView.innerHeight,
          ready: node.ownerDocument.readyState,
        }))
        .catch((reason) => ({ html: 'evaluate failed: ' + reason.message }));
      throw new Error(`Card wall did not finish loading: ${JSON.stringify({ ...state, ...diagnose() })}`, {
        cause: error,
      });
    });
  assert.equal(await rows.count(), 2, `Expected two card rows. Wall content: ${(await content.innerText()).trim()}`);
  await rows.nth(1).waitFor();
}
