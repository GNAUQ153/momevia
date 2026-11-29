import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium } from 'playwright';
import { templatePreviewDocument } from '../../web/js/shared/canvas/index.js';
import { defaultWrap } from '../../web/js/shared/canvas/sender-wrap.js';
import { runtimeVersionFor } from '../../web/js/shared/canvas/schema.js';

const samples = [
  ['snowglobe-countdown', 'christmas'],
  ['candle-wish-box', 'birthday'],
  ['yearbook-tribute', 'graduation'],
  ['sealed-garden', 'wedding'],
];

export async function runThreeOpeningBrowser(base) {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    const chunks = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (/\/three-card-[^/]+\.js$/.test(new URL(request.url()).pathname)) chunks.push(request.url());
    });
    await page.goto(base);
    assert.equal(await page.evaluate(() => {
      const canvas = globalThis.document.createElement('canvas');
      const context = canvas.getContext('webgl2');
      context?.getExtension('WEBGL_lose_context')?.loseContext();
      return Boolean(context);
    }), true, 'Chromium phải khởi động được WebGL2 qua SwiftShader');
    const cover = page.locator('[data-runtime-element="open-gift"]');
    const next = page.locator('[data-runtime-element="to-discover"]');
    const canvas = page.locator('canvas[data-three-card]');

    async function expectOpening(kind) {
      await page.waitForFunction(expected => {
        const node = globalThis.document.querySelector('canvas[data-three-card="' + expected + '"]');
        const width = node?.getBoundingClientRect().width;
        return width > 0 && width <= 390;
      }, kind);
      if (process.env.BROWSER_ARTIFACT_DIR) {
        const stillVisible = await page.evaluate(() => new Promise(resolve => {
          const node = globalThis.document.querySelector('canvas[data-three-card]');
          const start = globalThis.performance.now();
          const tick = time => {
            if (!node?.isConnected) resolve(false);
            else if (time - start >= 350) resolve(true);
            else globalThis.requestAnimationFrame(tick);
          };
          globalThis.requestAnimationFrame(tick);
        }));
        if (stillVisible) await page.screenshot({
          path: path.join(process.env.BROWSER_ARTIFACT_DIR, 'three-' + kind + '.png'), timeout: 2500,
        });
      }
    }

    for (const [id, kind] of samples) {
      await page.goto(base + '/template/' + id + '?preview=1');
      await cover.waitFor();
      assert.equal(await canvas.count(), 0);
      if (kind === 'christmas') assert.equal(chunks.length, 0, 'Three.js chỉ tải sau khi bấm mở');
      if (process.env.BROWSER_ARTIFACT_DIR) await page.evaluate(() => globalThis.document.fonts.ready);
      await cover.press('Enter');
      await expectOpening(kind);
      if (kind === 'christmas') assert.equal(chunks.length, 1, 'Chunk 3D được tải riêng');
      await next.waitFor();
      await canvas.waitFor({ state: 'detached' });
    }

    const id = 'candle-wish-box';
    const documentSnapshot = templatePreviewDocument({ id });
    const recipient = base + '/g/three-fixture';
    const wrap = { ...defaultWrap, envelope: 'pocket', seal: 'ribbon', paper: 'sage', backdrop: 'garden' };
    const publicFixture = wrapped => ({
      title: 'Three.js QA',
      templateId: id,
      documentSnapshot: wrapped ? { ...documentSnapshot, senderWrap: wrap } : documentSnapshot,
      runtimeVersion: runtimeVersionFor(documentSnapshot),
      replyPermissions: { canSend: false, canRead: false },
    });
    await page.route('**/api/gifts/gifts/three-fixture', route => route.fulfill({ json: { gift: publicFixture(true) } }));
    await page.goto(recipient);
    await page.locator('[data-letter-action="open"]').click();
    await canvas.waitFor({ state: 'visible' });
    assert.equal(await canvas.getAttribute('data-three-card'), 'wedding');
    await cover.waitFor();
    await canvas.waitFor({ state: 'detached' });
    await cover.click();
    await next.waitFor();
    assert.equal(await canvas.count(), 0);

    await page.unroute('**/api/gifts/gifts/three-fixture');
    await page.route('**/api/gifts/gifts/three-fixture', route => route.fulfill({ json: { gift: publicFixture(false) } }));
    await page.goto(recipient);
    await cover.click();
    await canvas.waitFor({ state: 'visible' });
    await page.locator('.gift-motion-control').click();
    await next.waitFor();
    assert.equal(await canvas.count(), 0);

    const still = await browser.newPage({ reducedMotion: 'reduce' });
    let requestedThree = false;
    still.on('request', request => { requestedThree ||= /\/three-card-[^/]+\.js$/.test(request.url()); });
    await still.goto(base + '/template/' + id + '?preview=1');
    await still.locator('[data-runtime-element="open-gift"]').press('Enter');
    await still.locator('[data-runtime-element="to-discover"]').waitFor();
    assert.equal(requestedThree, false);
    assert.equal(await still.locator('canvas[data-three-card]').count(), 0);

    const fallback = await browser.newPage();
    await fallback.addInitScript(() => {
      const getContext = globalThis.HTMLCanvasElement.prototype.getContext;
      globalThis.HTMLCanvasElement.prototype.getContext = function (type, ...options) {
        return type === 'webgl2' ? null : getContext.call(this, type, ...options);
      };
    });
    await fallback.goto(base + '/template/' + id + '?preview=1');
    await fallback.locator('[data-runtime-element="open-gift"]').press('Enter');
    await fallback.locator('[data-runtime-element="to-discover"]').waitFor();
    assert.equal(await fallback.locator('canvas[data-three-card]').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log('PASS Three.js: four models, lazy loading, public wrapping, motion toggle and WebGL fallback.');
}
