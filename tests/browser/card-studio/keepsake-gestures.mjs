import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { chromium } from 'playwright';

test('Keepsake handles follow a touch on a scaled, rotated card and open once on release', async (t) => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const bundle = await build({
    entryPoints: ['web/js/features/card-studio/render/keepsake.js'],
    format: 'iife',
    globalName: 'keepsakes',
    bundle: true,
    write: false,
  });
  await page.route('http://localhost/css/card-openings/chapter-keepsakes.css', (route) =>
    route.fulfill({ path: 'web/css/card-openings/chapter-keepsakes.css', contentType: 'text/css' }),
  );
  await page.setContent(
    '<base href="http://localhost/"><meta name="viewport" content="width=device-width,initial-scale=1"><main></main>',
  );
  await page.addStyleTag({
    content:
      'main { width: 550px; height: 680px; transform-origin: top left; transform: translate(35px,30px) scale(.55) rotate(7deg); }',
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const session = await page.context().newCDPSession(page);
  const touch = (type, x, y) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }],
    });
  for (const [kind, selector, result] of [
    ['peel-letter', '#tape', '#secret'],
    ['ribbon-diploma', '#ribbon', '#degree'],
    ['tear-ticket', '#pull', '#ticket'],
  ]) {
    const mount = () =>
      page.evaluate(
        (kind) =>
          globalThis.document
            .querySelector('main')
            .replaceChildren(globalThis.keepsakes.renderKeepsake({ kind }, { interactive: true })),
        kind,
      );
    await mount();
    const handle = page.locator(selector);
    await page.waitForFunction(
      () => globalThis.document.querySelector('.cs-keepsake').shadowRoot.querySelector('link').sheet,
    );
    const initial = await handle.boundingBox();
    const x = initial.x + initial.width / 2,
      y = initial.y + initial.height / 2;
    await touch('touchStart', x, y);
    await touch('touchMove', x + 15, y + 4);
    const moved = await handle.boundingBox();
    assert(Math.abs(moved.x - initial.x - 15) < 2);
    await touch('touchCancel');
    assert(await page.locator(result).isHidden());
    assert(Math.abs((await handle.boundingBox()).x - initial.x) < 1);
    await touch('touchStart', x, y);
    await touch('touchMove', x + 42, y);
    assert(await page.locator(result).isHidden());
    await touch('touchEnd');
    await page.locator(result).waitFor();
    if (kind === 'ribbon-diploma') {
      assert(await page.locator('#diploma').evaluate((el) => el.scrollHeight <= el.clientHeight + 1));
    }
    await mount();
    await handle.tap();
    await page.locator(result).waitFor();
    await mount();
    await handle.press('Enter');
    await page.locator(result).waitFor();
  }
});
