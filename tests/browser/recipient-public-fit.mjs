import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

// The caller supplies existing published QA links privately. This test never starts a server.
export async function runRecipientPublicFit({ base, wish, demo, output }) {
  assert.ok(['http://127.0.0.1:4100', 'http://127.0.0.1:4110'].includes(base));
  const fixtures = [{ id: 'wish', url: wish, screenFit: true }, { id: 'demo', url: demo, screenFit: false }];
  for (const fixture of fixtures) {
    const target = new URL(fixture.url);
    assert.ok(target.origin === base && /^\/g\/[^/]+$/.test(target.pathname) && !target.username && !target.password);
  }
  const browser = await chromium.launch({ channel: 'msedge' });
  const rows = [];
  const errors = [];
  try {
    await fs.mkdir(output, { recursive: true });
    for (const fixture of fixtures) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
        locale: 'vi-VN', serviceWorkers: 'block', deviceScaleFactor: 2,
      });
      try {
        await context.route('**/*', route => {
          const req = route.request();
          const url = new URL(req.url());
          return url.origin === base && ['GET', 'HEAD'].includes(req.method())
            ? route.continue() : route.abort();
        });
        const page = await context.newPage();
        await page.goto(fixture.url);
        const stage = page.locator('.gift-runtime-stage');
        await stage.waitFor();
        assert.ok(new URL(page.url()).pathname === new URL(fixture.url).pathname);
        assert.equal(await page.locator('.gift-runtime-mode-public[data-screen-fit]').count(), Number(fixture.screenFit));
        const entryScene = await stage.getAttribute('aria-label');
        for (const [state, width, height] of [
          ['cover', 390, 844], ['content', 390, 844], ['rotated', 568, 320], ['landscape', 844, 390],
          ['compact', 320, 568], ['medium', 360, 640], ['tall', 393, 852], ['large', 412, 915], ['returned', 390, 844],
        ]) {
          if (state === 'content') {
            const button = stage.getByRole('button').first();
            await button.tap();
            await page.waitForFunction(previous => {
              const current = globalThis.document.querySelector('.gift-runtime-stage');
              return current && current.getAttribute('aria-label') !== previous && !current.inert;
            }, entryScene);
          }
          await page.setViewportSize({ width, height });
          await page.evaluate(async () => {
            const { document } = globalThis;
            await document.fonts.ready;
            await Promise.all([...document.querySelectorAll('.gift-runtime img')].map(img => img.decode().catch(() => {})));
            await new Promise(done => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(done)));
          });
          const data = await page.evaluate(() => {
            const { document, visualViewport, HTMLElement, getComputedStyle } = globalThis;
            const rect = el => {
              const r = el.getBoundingClientRect();
              return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
            };
            const vv = visualViewport;
            const root = document.scrollingElement;
            const main = document.querySelector('main');
            const boxes = Object.fromEntries(Object.entries({
              header: '#site-header', main: '#main', section: '.recipient-section', player: '.gift-runtime', stage: '.gift-runtime-stage',
            }).map(([key, selector]) => [key, rect(document.querySelector(selector))]));
            const controls = [...main.querySelectorAll('button:enabled, a[href], textarea, input:not([type=hidden]), select')]
              .filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.closest('[aria-hidden=true]'))
              .map(el => {
                const r = rect(el);
                return { name: el.getAttribute('aria-label') || el.name || el.textContent.trim(), ...r,
                  hit: el.contains(document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2)) };
              }).filter(r => r.w && r.h);
            const panels = [...main.querySelectorAll('*')].filter(el => el instanceof HTMLElement && el.clientWidth && el.clientHeight)
              .map(el => ({ node: el.tagName, css: [getComputedStyle(el).overflowX, getComputedStyle(el).overflowY],
                client: [el.clientWidth, el.clientHeight], scroll: [el.scrollWidth, el.scrollHeight] }))
              .filter(p => p.css.some(v => ['auto', 'scroll', 'overlay'].includes(v)));
            return { viewport: [vv.width, vv.height], doc: [root.scrollWidth, root.scrollHeight], boxes, panels, controls,
              scene: document.querySelector('.gift-runtime-stage').getAttribute('aria-label'),
              build: document.querySelector('[data-app-build]')?.dataset.appBuild };
          });
          const swipe = await swipeMargin(page, height);
          const file = fixture.id + '-' + state + '.png';
          await page.screenshot({ path: path.join(output, file), scale: 'css' });
          const row = { fixture: fixture.id, state, file, ...data, swipe };
          rows.push(row);
          const fail = message => errors.push(fixture.id + '/' + state + ' ' + message);
          const [w, h] = data.viewport;
          if (Math.abs(w - width) > 1 || Math.abs(h - height) > 1) fail('wrong viewport');
          if (Math.abs(data.doc[0] - w) > 1 || Math.abs(data.doc[1] - h) > 1) fail('document outside viewport');
          if (swipe.flat().some(value => Math.abs(value) > 1)) fail('page moved');
          if (Math.abs(data.boxes.header.bottom - data.boxes.section.y) > 1 || Math.abs(data.boxes.section.bottom - h) > 1) fail('section budget');
          for (const r of [data.boxes.stage, ...data.controls]) {
            if (r.x < -1 || r.y < -1 || r.right > w + 1 || r.bottom > h + 1) fail('clipped control or stage');
          }
          if (!data.controls.length || data.controls.some(r => !r.hit)) fail('control center unreachable');
          if (data.panels.some(p => p.css.some((mode, i) => mode === 'scroll' ||
            (['auto', 'overlay'].includes(mode) && p.scroll[i] > p.client[i] + 1)))) fail('scrollable panel');
        }
      } finally { await context.close(); }
    }
  } finally {
    await browser.close();
    await fs.writeFile(path.join(output, 'metrics.json'), JSON.stringify({ rows, errors }, null, 2));
  }
  assert.deepEqual(errors, []);
}

async function swipeMargin(page, height) {
  const position = () => page.evaluate(() => [globalThis.scrollX, globalThis.scrollY]);
  const before = await position();
  const input = await page.context().newCDPSession(page);
  try {
    const point = fraction => [{ x: 6, y: height * fraction }];
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(.75) });
    for (let i = 1; i <= 8; i++) {
      await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(.75 - i * .06) });
      await page.waitForTimeout(16);
    }
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(300);
    return [before, await position()];
  } finally {
    await input.detach();
    await page.evaluate(() => globalThis.scrollTo({ top: 0, left: 0, behavior: 'instant' }));
  }
}
