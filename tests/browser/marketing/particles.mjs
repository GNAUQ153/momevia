import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Animation Engine, lớp hạt nặng (giai đoạn 4): PixiJS vẽ pháo hoa/cánh hoa dưới CSP thật của máy chủ,
// dừng khi giảm chuyển động, giải phóng canvas khi nghỉ và quay về DOM khi QA ép 'dom'.
export async function runParticlesBrowser(base) {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' || message.text().includes('PixiJS')) errors.push(message.text());
    });
    await page.addInitScript(() => {
      globalThis.particleQaViolations = [];
      globalThis.document.addEventListener('securitypolicyviolation', (event) =>
        globalThis.particleQaViolations.push(event.violatedDirective),
      );
      // Headless chạy WebGL bằng phần mềm; bỏ cờ failIfMajorPerformanceCaveat để kiểm tra được đường PixiJS.
      const getContext = globalThis.HTMLCanvasElement.prototype.getContext;
      globalThis.HTMLCanvasElement.prototype.getContext = function (type, options) {
        const rest = options ? { ...options } : options;
        if (rest) delete rest.failIfMajorPerformanceCaveat;
        return getContext.call(this, type, rest);
      };
    });
    const mount = async () => {
      await page.goto(base + '/about');
      await page.locator('main h1').waitFor();
      await page.evaluate(async () => {
        const { motionEngine } = await import('/js/engines/index.js');
        const stage = globalThis.document.createElement('div');
        stage.id = 'particle-qa';
        Object.assign(stage.style, { position: 'fixed', inset: '0', zIndex: '10000' });
        globalThis.document.body.append(stage);
        const engine = motionEngine();
        globalThis.particleQaMotion = engine.createMotion(() => true);
        globalThis.particleQa = (id, extra = {}) => {
          globalThis.particleQaDone = false;
          return Promise.resolve(
            engine.playAmbience(stage, { id, speed: 'fast', density: 'normal', ...extra }, globalThis.particleQaMotion),
          ).then(() => {
            globalThis.particleQaDone = true;
          });
        };
      });
    };
    const count = (selector) => page.locator('#particle-qa ' + selector).count();
    await mount();

    for (const id of ['B07', 'B02']) {
      await page.evaluate((id) => {
        void globalThis.particleQa(id);
      }, id);
      await page.locator(`#particle-qa [data-gift-effect="${id}"]`).waitFor({ state: 'attached' });
      await page.locator('#particle-qa canvas.gift-particle-canvas').waitFor({ state: 'attached', timeout: 15000 });
      await page.waitForFunction(() => globalThis.particleQaDone, null, { timeout: 15000 });
      assert.equal(await count('[data-gift-effect]'), 0, `${id}: lớp đánh dấu được gỡ khi xong`);
      assert.equal(await count('.gift-particle, .gift-firework-spark'), 0, `${id}: không rơi về DOM khi có WebGL`);
    }
    assert.equal(await count('canvas'), 1, 'Mọi lượt dùng chung một canvas');

    // Giảm chuyển động giữa chừng: dừng ngay, không chờ hết lượt.
    await page.evaluate(() => {
      void globalThis.particleQa('B04', { speed: 'slow' });
    });
    await page.locator('#particle-qa [data-gift-effect="B04"]').waitFor({ state: 'attached' });
    await page.waitForTimeout(300);
    await page.evaluate(() => globalThis.particleQaMotion.cancel());
    await page.waitForFunction(() => globalThis.particleQaDone, null, { timeout: 1500 });
    assert.equal(await count('[data-gift-effect]'), 0);
    // Cảnh nghỉ thì trả WebGL context.
    await page.waitForFunction(() => !globalThis.document.querySelector('#particle-qa canvas'), null, {
      timeout: 12000,
    });
    assert.deepEqual(
      await page.evaluate(() => globalThis.particleQaViolations),
      [],
      'PixiJS chạy được với CSP của trang',
    );

    // QA ép DOM: hiệu ứng cũ, không tải canvas.
    await page.evaluate(() => globalThis.localStorage.setItem('momevia:engine:particles', 'dom'));
    await mount();
    await page.evaluate(() => {
      void globalThis.particleQa('B07');
    });
    await page.locator('#particle-qa .gift-firework-spark').first().waitFor({ state: 'attached' });
    await page.waitForFunction(() => globalThis.particleQaDone, null, { timeout: 10000 });
    assert.equal(await count('canvas'), 0);
    assert.deepEqual(errors, []);
    console.log(
      'PASS  Particles: PixiJS vẽ hạt nặng dưới CSP, dừng khi giảm chuyển động, giải phóng canvas, quay về DOM khi ép',
    );
  } finally {
    await browser.close();
  }
}
