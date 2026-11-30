import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const stage = '.gift-runtime-stage';
const modes = ['touch', 'mouse'].flatMap(input => ['label', 'center', 'edge'].map(point => ({ input, point })))
  .concat([{ input: 'keyboard', point: 'Enter' }, { input: 'keyboard', point: 'Space' }]);

function measure(button) {
  const doc = button.ownerDocument;
  const label = button.querySelector('.gift-runtime-control-label');
  const range = doc.createRange();
  range.selectNodeContents(label);
  const text = range.getBoundingClientRect();
  const rect = button.getBoundingClientRect();
  const box = r => ({ x: r.x, y: r.y, w: r.width, h: r.height });
  const center = r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
  const points = { label: center(text), center: center(rect), edge: { x: rect.left + Math.min(3, rect.width / 4), y: center(rect).y } };
  for (const p of Object.values(points)) {
    const hit = doc.elementFromPoint(p.x, p.y);
    p.inside = button.contains(hit);
    p.layer = hit?.closest('[data-runtime-element]')?.dataset.runtimeElement;
  }
  const note = doc.querySelector('[data-runtime-element="cover-note"]');
  const icon = button.querySelector('.gift-control-illustration');
  return { button: box(rect), text: box(text), points, className: button.className,
    icon: icon && box(icon.getBoundingClientRect()), note: note && box(note.getBoundingClientRect()),
    zOrder: [globalThis.getComputedStyle(button).zIndex, note && globalThis.getComputedStyle(note).zIndex],
    textContained: text.left >= rect.left && text.right <= rect.right && text.top >= rect.top && text.bottom <= rect.bottom };
}

async function checkAction(browser, base, fixture, action, output, build) {
  const context = await browser.newContext({ isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    viewport: { width: fixture.width, height: fixture.height }, locale: 'vi-VN', serviceWorkers: 'block' });
  try {
    await context.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      const safe = ['GET', 'HEAD'].includes(req.method()) ||
        (fixture.preview && req.method() === 'POST' && url.pathname === '/api/designs/template-trial');
      return url.origin === base && safe ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(fixture.url);
    if (fixture.preview) await page.getByRole('link', { name: /Chỉnh thử.*Make a Wish/ }).click();
    else assert.ok(new URL(page.url()).pathname === new URL(fixture.url).pathname);
    assert.equal(await page.locator('[data-app-build]').getAttribute('data-app-build'), build);
    const player = page.locator('.gift-runtime-mode-' + (fixture.preview ? 'preview' : 'public'));
    const button = player.getByRole('button', { name: 'Mở món quà', exact: true });
    await button.waitFor();
    if (fixture.preview) await button.scrollIntoViewIfNeeded();
    await page.evaluate(() => globalThis.document.fonts.ready);
    await page.waitForTimeout(350);
    let tabStops = 0, focusVisible = false;
    if (action.input === 'keyboard') {
      while (tabStops < 100 && !await button.evaluate(el => el === el.ownerDocument.activeElement)) {
        await page.keyboard.press('Tab');
        tabStops++;
      }
      focusVisible = await button.evaluate(el => el.matches(':focus-visible'));
      assert.ok(focusVisible, 'Tab did not reach the visible opening button');
    }
    const before = await player.locator(stage).getAttribute('aria-label');
    assert.equal(before, 'Mở quà');
    const geom = await button.evaluate(measure);
    const trace = await player.locator(stage).evaluateHandle(el => {
      const result = { from: [], pointer: null, clicks: 0 };
      const opener = el.querySelector('[data-runtime-element="open-gift"]');
      new globalThis.MutationObserver(records => {
        for (const record of records) result.from.push(record.oldValue);
      }).observe(el, { attributes: true, attributeFilter: ['aria-label'], attributeOldValue: true });
      const doc = el.ownerDocument;
      doc.addEventListener('pointerdown', e => {
        result.pointer = { type: e.pointerType, layer: e.target.closest('[data-runtime-element]')?.dataset.runtimeElement,
          tag: e.target.tagName, inside: opener.contains(e.target) };
      }, { capture: true, once: true });
      opener.addEventListener('click', () => result.clicks++);
      return result;
    });
    const photograph = action.input === 'touch' && action.point === 'label';
    if (photograph) await page.screenshot({ path: path.join(output, fixture.id + '-cover.png'), scale: 'css' });
    if (action.input === 'keyboard') await page.keyboard.press(action.point);
    else {
      const { x, y } = geom.points[action.point];
      if (action.input === 'touch') await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    }
    const settled = await page.waitForFunction(({ selector, expected }) => {
      const current = globalThis.document.querySelector(selector);
      return current?.getAttribute('aria-label') === expected && !current.inert;
    }, { selector: stage, expected: fixture.next }, { timeout: 3200 }).then(() => true, () => false);
    await page.waitForTimeout(350);
    const actual = await trace.jsonValue();
    const after = await player.locator(stage).getAttribute('aria-label');
    if (photograph) await page.screenshot({ path: path.join(output, fixture.id + '-after.png'), scale: 'css' });
    const hit = action.input === 'keyboard' ? focusVisible : geom.points[action.point].inside &&
      actual.pointer?.inside && actual.pointer.type === action.input;
    const pass = Boolean(hit && settled && actual.clicks === 1 && actual.from.length === 1 && actual.from[0] === before && after === fixture.next);
    return { fixture: fixture.id, ...action, before, after, settled, actual, geom, tabStops, focusVisible, pass };
  } finally { await context.close(); }
}

export async function runOpenGiftHitTest({ base, wish, demo, build, output }) {
  assert.equal(base, 'http://127.0.0.1:4110');
  for (const link of [wish, demo]) {
    const url = new URL(link);
    assert.ok(url.origin === base && /^\/g\/[^/]+$/.test(url.pathname));
  }
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge' });
  const report = { build, browser: browser.version(), rows: [] };
  const fixtures = [
    { id: 'preview-390', url: base + '/explore', preview: true, width: 390, height: 844, next: 'Lời chúc' },
    { id: 'public-568', url: wish, width: 568, height: 320, next: 'Lời chúc' },
    { id: 'public-390', url: wish, width: 390, height: 844, next: 'Lời chúc' },
    { id: 'demo-390', url: demo, width: 390, height: 844, next: 'Bất ngờ' },
  ];
  try {
    for (const fixture of fixtures) {
      const actions = fixture.id === 'demo-390' ? modes.slice(0, 3) : modes;
      for (const action of actions) {
        report.rows.push(await checkAction(browser, base, fixture, action, output, build));
      }
    }
  } finally {
    await browser.close();
    await fs.writeFile(path.join(output, 'hit-test.json'), JSON.stringify(report, null, 2));
  }
  const failures = report.rows.filter(row => !row.pass || !row.geom.textContained || Math.min(row.geom.button.w, row.geom.button.h) < 44)
    .map(row => [row.fixture, row.input, row.point, row.pass, row.geom.textContained]);
  assert.deepEqual(failures, [], 'Expected each visible label inside the button and exactly one scene change per activation: ' + JSON.stringify(failures));
}
