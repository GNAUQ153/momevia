import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const stage = '.gift-runtime-stage';
async function enterReply(page) {
  const scene = page.locator(stage);
  for (const [action, next] of [['Mở món quà', 'Lời chúc'], ['Gửi một lời hồi đáp', 'Hồi đáp']]) {
    await scene.getByRole('button', { name: action, exact: true }).tap();
    await page.waitForFunction(name => {
      const el = globalThis.document.querySelector('.gift-runtime-stage');
      return el?.getAttribute('aria-label') === name && !el.inert;
    }, next);
  }
  await page.getByRole('button', { name: 'Viết lời hồi đáp' }).tap();
}

async function geometry(page, tag, output) {
  await page.evaluate(() => globalThis.document.fonts.ready);
  await page.waitForTimeout(180);
  const row = await page.evaluate(() => {
    const { document, visualViewport: vv } = globalThis;
    const dlg = document.querySelector('dialog[open]');
    const ui = dlg || document.querySelector('main');
    const root = document.scrollingElement;
    const rect = el => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
    const buttons = [...ui.querySelectorAll('button,a,input')].filter(el => el.checkVisibility() && el.offsetWidth)
      .map(el => {
        const r = rect(el);
        return { label: el.getAttribute('aria-label') || el.name || el.textContent.trim(), box: r, disabled: !!el.disabled,
          inside: el.contains(document.elementFromPoint(r[0] + r[2] / 2, r[1] + r[3] / 2)) };
      });
    const area = dlg?.querySelector('textarea');
    return { viewport: [vv.width, vv.height], doc: [root.scrollWidth, root.scrollHeight], buttons,
      panel: dlg && [dlg.clientWidth, dlg.clientHeight, dlg.scrollWidth, dlg.scrollHeight], area: area && {
        length: area.value.length, native: [area.clientWidth, area.clientHeight, area.scrollWidth, area.scrollHeight], offsets: [area.scrollLeft, area.scrollTop],
        selection: [area.selectionStart, area.selectionEnd, area.selectionDirection],
        field: rect(dlg.querySelector('.reply-page-window')), page: dlg.querySelector('output').textContent,
      } };
  });
  const position = () => page.evaluate(() => [globalThis.scrollX, globalThis.scrollY, globalThis.document.querySelector('dialog[open]')?.scrollTop || 0]);
  const before = await position(), c = await page.context().newCDPSession(page);
  try {
    const h = row.viewport[1];
    await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 2, y: h * .7 }] });
    for (let i = 1; i <= 5; i++) {
      await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 2, y: h * (.7 - i * .07) }] });
      await page.waitForTimeout(20);
    }
    await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(200);
  } finally { await c.detach(); }
  await page.screenshot({ path: path.join(output, tag + '.png'), scale: 'css' });
  return { tag, ...row, swipe: [before, await position()] };
}
function assertFit(r) {
  assert.ok(r.doc.every((n, i) => Math.abs(n - r.viewport[i]) <= 1), r.tag + ' document ' + r.doc);
  assert.deepEqual(r.swipe[0], r.swipe[1], r.tag + ' swipe');
  for (const b of r.buttons) {
    const [x, y, w, h] = b.box;
    assert.ok(x >= -1 && y >= -1 && x + w <= r.viewport[0] + 1 && y + h <= r.viewport[1] + 1, r.tag + ' clipped ' + b.label);
    assert.ok(w >= 44 && h >= 44 && (b.disabled || b.inside), r.tag + ' target ' + b.label);
  }
  for (const m of [r.panel, r.area?.native].filter(Boolean)) {
    assert.ok(m[2] <= m[0] + 1 && m[3] <= m[1] + 1, r.tag + ' scrollbar ' + m);
  }
  if (r.area) assert.deepEqual(r.area.offsets, [0, 0], r.tag + ' native scroll');
}

export async function runReplyStep({ base, wish, revoked, build, output }) {
  assert.equal(base, 'http://127.0.0.1:4110');
  for (const url of [wish, revoked]) assert.ok(new URL(url).origin === base && /^\/g\/[^/]+$/.test(new URL(url).pathname));
  const apiPath = url => '/api/gifts/gifts/' + new URL(url).pathname.split('/').at(-1);
  const recorded = await fetch(base + apiPath(revoked) + '/status', { redirect: 'error' });
  assert.equal(recorded.status, 410);
  const gone = await recorded.json();
  assert.equal(gone.code, 'GIFT_REVOKED');
  const browser = await chromium.launch({ channel: 'msedge' });
  const report = { build, browser: browser.version(), rows: [], checks: [] };
  const record = async (p, tag) => {
    const row = await geometry(p, tag, output);
    report.rows.push(row);
    assertFit(row);
  };
  try {
    for (const [w, h] of [[390, 844], [568, 320]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true,
        deviceScaleFactor: 2, locale: 'vi-VN', serviceWorkers: 'block' });
      let revokeDuring = false, observed = false, expired = false, attempts = 0;
      try {
        await ctx.route('**/*', r => {
          const req = r.request(), u = new URL(req.url());
          if (u.origin !== base || !['HEAD', 'GET'].includes(req.method())) {
            if (req.method() === 'POST' && u.pathname.endsWith('/replies')) attempts++;
            return r.abort();
          }
          if (expired && u.pathname === apiPath(wish)) return r.fulfill({ status: 410, json: { code: 'GIFT_EXPIRED', messageKey: 'errors.gift.expired' } });
          if (revokeDuring && u.pathname === apiPath(wish) + '/status') {
            observed = true;
            return r.fulfill({ status: 410, json: gone });
          }
          return r.continue();
        });
        const page = await ctx.newPage();
        page.setDefaultTimeout(6500);
        const visit = async url => {
          await page.goto(url);
          assert.equal(await page.locator('[data-app-build]').getAttribute('data-app-build'), build);
        };
        await visit(revoked);
        await page.getByRole('heading', { name: /ngừng chia sẻ/ }).waitFor();
        await record(page, 'closed-initial-' + w);
        assert.equal(await page.locator('main a').getAttribute('href'), '/');
        await visit(wish);
        await enterReply(page);
        const dialog = page.getByRole('dialog'), area = dialog.locator('textarea');
        assert(await dialog.evaluate(el => {
          const description = globalThis.document.getElementById(el.getAttribute('aria-describedby'));
          return description && el.contains(description) && description.textContent.length > 0 &&
            description.textContent === globalThis.document.querySelector('.gift-runtime-reply-privacy')?.textContent;
        }), 'The composer must announce the same reply audience as the card');
        await record(page, 'editor-' + w);
        const ime = await ctx.newCDPSession(page);
        try {
          await ime.send('Input.imeSetComposition', { text: 'thư', selectionStart: 4, selectionEnd: 4 });
          await ime.send('Input.insertText', { text: 'thư' });
          assert.equal(await area.inputValue(), 'thư');
        } finally { await ime.detach(); }
        if (w === 390) {
          const baselineCopy = 'Cảm ơn vì đã gửi tặng một tấm thiệp rất đẹp. '.repeat(20);
          await area.fill(baselineCopy);
          await page.setViewportSize({ width: 390, height: 490 });
          await record(page, 'baseline-copy-390');
          assert.equal(await area.inputValue(), baselineCopy);
        }
        for (const edgeCase of ['Á'.repeat(1000), '\n'.repeat(999) + 'ư']) {
          await area.fill(edgeCase);
          await page.keyboard.press('Control+Home');
          await page.keyboard.press('Control+End');
          const fit = await area.evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1);
          assert.ok(fit && await area.inputValue() === edgeCase);
        }
        const sample = ('Cảm ơn bạn đã gửi thiệp 🌼. Mình sẽ đến!\nTiếng Việt: a\u0301, ơ, ư.\n\n').repeat(20);
        const value = sample.slice(0, 899) + '\n';
        await area.fill(value);
        assert.equal(await area.inputValue(), value);
        if (w === 390) await page.setViewportSize({ width: 390, height: 490 });
        await record(page, 'long-' + w);
        const counter = dialog.locator('output');
        const prev = dialog.getByRole('button', { name: 'Phần trước', exact: true });
        const next = dialog.getByRole('button', { name: 'Phần tiếp theo', exact: true });
        const pages = Number((await counter.innerText()).split('/')[1]);
        assert.ok(pages > 1);
        while (await prev.isEnabled()) await prev.tap();
        const starts = [];
        for (let i = 1; i <= pages; i++) {
          assert.equal((await counter.innerText()).trim(), i + ' / ' + pages);
          const dy = await area.evaluate(el => new globalThis.DOMMatrix(globalThis.getComputedStyle(el).transform).m42);
          const pageHeight = await dialog.locator('.reply-page-window').evaluate(el => el.clientHeight);
          assert.equal(Math.abs(dy), (i - 1) * pageHeight);
          // Use the browser's actual hit position in the native field, at the
          // first character of the displayed page, to verify line alignment.
          const surface = await dialog.locator('.reply-page-window').boundingBox();
          await page.touchscreen.tap(surface.x + 1, surface.y + 10);
          const at = await area.evaluate(el => el.selectionStart);
          assert.ok(i === 1 ? at === 0 : at > starts.at(-1), 'unreachable first line on page ' + i);
          starts.push(at);
          if (i < pages) await next.tap();
        }
        assert.equal(await area.inputValue(), value);
        // Select from page one to the final page using touch, then replace the
        // selected run using the browser's native editing and undo history.
        await area.evaluate((el, end) => { el.focus(); el.setSelectionRange(end - 1, end - 1); }, starts[1]);
        await page.keyboard.press('Shift+ArrowRight');
        assert.deepEqual(await area.evaluate(el => [el.selectionStart, el.selectionEnd]), [starts[1] - 1, starts[1]]);
        assert.equal((await counter.innerText()).trim(), '2 / ' + pages);
        await area.evaluate(el => { el.focus(); el.setSelectionRange(7, 7); });
        await page.waitForTimeout(100);
        await dialog.getByRole('button', { name: 'Chọn đoạn' }).tap();
        while (await next.isEnabled()) await next.tap();
        const surface = await dialog.locator('.reply-page-window').boundingBox();
        await page.touchscreen.tap(surface.x + 12, surface.y + 8);
        await page.waitForTimeout(200);
        const selection = () => area.evaluate(el => [el.selectionStart, el.selectionEnd, el.selectionDirection]);
        const [lo, hi] = await selection();
        assert.ok(lo === 7 && hi > 200, 'cross-page touch selection ' + [lo, hi]);
        await page.keyboard.insertText('Đến hẹn');
        assert.equal(await area.inputValue(), value.slice(0, lo) + 'Đến hẹn' + value.slice(hi));
        await page.keyboard.press('Control+z');
        assert.equal(await area.inputValue(), value);
        const clip = 'Chữ dán có dấu\n';
        await area.fill(clip);
        await page.keyboard.press('Control+a');
        await page.keyboard.press('Control+c');
        await area.fill(value);
        await area.evaluate(el => el.setSelectionRange(180, 555, 'backward'));
        const originalSelection = await selection();
        await page.setViewportSize({ width: 844, height: 390 });
        await record(page, 'rotated-' + w);
        assert.deepEqual(await selection(), originalSelection);
        await page.setViewportSize({ width: 568, height: 180 });
        await record(page, 'low-keyboard-' + w);
        assert.deepEqual(await selection(), originalSelection);
        await page.setViewportSize({ width: 844, height: 390 });
        await page.keyboard.press('Control+v');
        assert.equal(await area.inputValue(), value.slice(0, 180) + clip + value.slice(555));
        await area.fill(value);
        await area.evaluate(el => el.setSelectionRange(180, 555));
        await page.keyboard.press('Backspace');
        assert.equal(await area.inputValue(), value.slice(0, 180) + value.slice(555));
        const full = value + 'ầ'.repeat(100);
        await area.fill(full);
        await page.keyboard.insertText('x');
        assert.equal(await area.inputValue(), full);
        assert.equal(await area.evaluate(el => new FormData(el.form).get('message')), full);
        await area.evaluate(el => el.setSelectionRange(122, 478, 'backward'));
        const saved = await selection();
        await dialog.getByRole('button', { name: 'Quay lại thiệp' }).tap();
        await page.getByRole('button', { name: 'Viết lời hồi đáp' }).tap();
        assert.equal(await area.inputValue(), full);
        assert.deepEqual(await selection(), saved);
        await dialog.getByRole('button', { name: 'Quay lại thiệp' }).tap();
        await page.locator(stage).getByRole('button', { name: 'Xem lại món quà' }).tap();
        await page.waitForFunction(() => !globalThis.document.querySelector('.gift-runtime-stage')?.inert);
        await enterReply(page);
        assert.equal(await area.inputValue(), full);
        assert.deepEqual(await selection(), saved);
        await page.setViewportSize({ width: w, height: h });
        await record(page, 'restored-' + w);
        report.checks.push({ width: w, length: full.length, pages, crossPageEndpoints: [lo, hi],
          pageStarts: starts, simulatedIme: true, paste: true, delete: true, undo: true, selectionAfterRotation: true, selectionAfterScene: true });
        if (w === 390) await page.setViewportSize({ width: 390, height: 490 });
        revokeDuring = true;
        await page.getByRole('heading', { name: /ngừng chia sẻ/ }).waitFor({ timeout: 19000 });
        assert.ok(observed);
        assert.equal(await page.locator('dialog[open], .gift-runtime, textarea, .reply-step-launch').count(), 0);
        assert.ok(!(await page.locator('body').innerText()).includes('Cảm ơn bạn đã gửi'));
        await record(page, 'closed-during-' + w);
        await page.setViewportSize({ width: w, height: h });
        await page.getByRole('link', { name: 'Về trang chủ' }).tap();
        await page.waitForURL(base + '/');
        expired = true;
        await visit(wish);
        await page.getByRole('heading', { name: /hết thời gian/ }).waitFor();
        await record(page, 'expired-' + w);
        assert.equal(attempts, 0);
        report.checks.push({ width: w, initialReal410: true, replayed410OnStatusPoll: observed, simulatedExpiry: true, attemptedSubmissions: attempts });
      } finally { await ctx.close(); }
    }
    for (const legacy of [true, false]) {
      const ctx = await browser.newContext({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true,
        locale: 'vi-VN', serviceWorkers: 'block' });
      try {
        await ctx.route('**/*', async route => {
          const req = route.request(), url = new URL(req.url());
          if (url.origin !== base || !['HEAD', 'GET'].includes(req.method())) return route.abort();
          if (url.pathname !== apiPath(wish)) return route.continue();
          const response = await route.fetch({ maxRedirects: 0 });
          const data = await response.json();
          if (legacy) delete data.gift.documentSnapshot;
          else data.gift.replyPermissions.canSend = false;
          return route.fulfill({ response, json: data });
        });
        const page = await ctx.newPage();
        await page.goto(wish);
        if (legacy) {
          await page.locator('[data-action=open-gift]').tap();
          await page.locator('[data-action=reveal-gift]').tap();
          await page.getByRole('button', { name: 'Viết lời hồi đáp' }).tap();
          const area = page.locator('dialog[open] textarea');
          await area.fill('Lời nhắn từ trang thiệp cũ. '.repeat(32));
          const row = await geometry(page, 'legacy-simulated', output);
          report.rows.push(row);
          assertFit(row);
          assert.equal(await area.evaluate(el => new FormData(el.form).get('message')), await area.inputValue());
          await page.getByRole('button', { name: 'Quay lại thiệp' }).tap();
          await page.getByRole('button', { name: 'Viết lời hồi đáp' }).tap();
          assert.equal(await area.inputValue(), 'Lời nhắn từ trang thiệp cũ. '.repeat(32));
        } else {
          const scene = page.locator(stage);
          await scene.getByRole('button', { name: 'Mở món quà', exact: true }).tap();
          await scene.getByRole('button', { name: 'Gửi một lời hồi đáp', exact: true }).tap();
          await scene.locator('.gift-runtime-reply').waitFor();
          assert.equal(await page.getByRole('button', { name: 'Viết lời hồi đáp' }).count(), 0);
          assert.equal(await page.locator('textarea:visible').count(), 0);
        }
        report.checks.push({ simulated: legacy ? 'legacy-form' : 'send-permission-denied', pass: true });
      } finally { await ctx.close(); }
    }
  } finally {
    await browser.close();
    await fs.writeFile(path.join(output, 'metrics.json'), JSON.stringify(report, null, 2));
  }
}
