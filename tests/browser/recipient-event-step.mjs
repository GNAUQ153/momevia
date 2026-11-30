import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const stage = '.gift-runtime-stage';
async function advance(page, button) {
  const previous = await page.locator(stage).getAttribute('aria-label');
  await button.tap();
  await page.waitForFunction(old => {
    const current = globalThis.document.querySelector('.gift-runtime-stage');
    return current && current.getAttribute('aria-label') !== old && !current.inert;
  }, previous);
}

async function measure(page, name, out) {
  await page.evaluate(() => globalThis.document.fonts.ready);
  await page.waitForTimeout(250);
  const row = await page.evaluate(() => {
    const { document, visualViewport: vv, getComputedStyle } = globalThis;
    const active = document.querySelector('dialog[open]') || document.querySelector('main');
    const visible = el => el.getClientRects().length > 0 && el.checkVisibility();
    const rect = el => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right };
    };
    const viewport = [vv.width, vv.height];
    const controls = [...active.querySelectorAll('button,a[href],input,select,textarea')].filter(visible).map(el => {
      const r = rect(el);
      return { ...r, name: el.getAttribute('aria-label') || el.name || el.textContent.trim(), disabled: !!el.disabled,
        hit: el.contains(document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2)) };
    });
    const panels = [active, ...active.querySelectorAll('*')].filter(visible).filter(el =>
      [getComputedStyle(el).overflowX, getComputedStyle(el).overflowY].some(v => ['scroll', 'auto'].includes(v)))
      .map(el => ({ node: el.tagName, client: [el.clientWidth, el.clientHeight], scroll: [el.scrollWidth, el.scrollHeight] }));
    return { viewport, doc: [document.scrollingElement.scrollWidth, document.scrollingElement.scrollHeight],
      scene: document.querySelector('.gift-runtime-stage').getAttribute('aria-label'), controls, panels,
      stage: rect(document.querySelector('.gift-runtime-stage')), dialog: active.tagName === 'DIALOG' && rect(active) };
  });
  await page.screenshot({ path: path.join(out, name + '.png'), scale: 'css' });
  const positions = () => page.evaluate(() => {
    const dialog = globalThis.document.querySelector('dialog[open]');
    return [globalThis.scrollX, globalThis.scrollY, dialog?.scrollLeft || 0, dialog?.scrollTop || 0];
  });
  const swipe = [await positions()];
  const input = await page.context().newCDPSession(page);
  try {
    const x = row.dialog ? row.dialog.x + 3 : 3;
    const h = row.viewport[1];
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: h * .7 }] });
    for (let i = 1; i <= 6; i++) {
      await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: h * (.7 - i * .06) }] });
      await page.waitForTimeout(16);
    }
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(150);
    swipe.push(await positions());
  } finally { await input.detach(); }
  return { name, ...row, swipe };
}

function verify(row, controls = row.controls) {
  const [w, h] = row.viewport;
  assert.deepEqual(row.swipe[0], row.swipe[1], row.name + ' swipe');
  assert.ok(Math.abs(row.doc[0] - w) <= 1 && Math.abs(row.doc[1] - h) <= 1, row.name + ' document');
  for (const p of row.panels) assert.ok(p.scroll.every((v, i) => v <= p.client[i] + 1), row.name + ' panel ' + p.node);
  for (const c of controls) {
    assert.ok(c.x >= -1 && c.y >= -1 && c.right <= w + 1 && c.bottom <= h + 1, row.name + ' clipped: ' + c.name);
    assert.ok(c.w >= 44 && c.h >= 44, row.name + ' small: ' + c.name + ' ' + c.w + 'x' + c.h);
    if (!c.disabled) assert.ok(c.hit, row.name + ' covered: ' + c.name);
  }
}

export async function runInvitationStep({ base, url, gift, build, output, simulated = false, expired = false }) {
  assert.equal(base, 'http://127.0.0.1:4110');
  assert.equal(new URL(url).origin, base);
  assert.match(new URL(url).pathname, /^\/g\/[^/]+$/);
  const browser = await chromium.launch({ channel: 'msedge' });
  const rows = [];
  const invitation = simulated ? { ...gift.invitation, venue: 'Sảnh tiệc ở khu vườn phía Đông, '.repeat(12).slice(0, 300) } : gift.invitation;
  if (simulated && expired) invitation.eventAt = new Date(Date.now() - 86400000).toISOString();
  await fs.mkdir(output, { recursive: true });
  try {
    for (const [width, height] of [[568, 320], [844, 390]]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'vi-VN',
        reducedMotion: width === 844 ? 'reduce' : 'no-preference', hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      try {
        const endpoint = '/api/gifts/gifts/' + new URL(url).pathname.split('/').at(-1);
        await context.route('**/*', async route => {
          const req = route.request(), u = new URL(req.url());
          if (u.origin !== base || !['GET', 'HEAD'].includes(req.method())) return route.abort();
          if (simulated && u.pathname === endpoint) {
            const response = await route.fetch({ maxRedirects: 0 });
            const data = await response.json();
            data.gift.rsvp = { status: null, canRespond: true, partySize: 1, note: '' };
            data.gift.invitation = invitation;
            return route.fulfill({ response, json: data });
          }
          return route.continue();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(6500);
        await page.goto(url);
        await page.locator(stage).waitFor();
        assert.equal(await page.locator('[data-app-build]').getAttribute('data-app-build'), build);
        const record = async name => {
          const r = await measure(page, name + '-' + width, output);
          rows.push(r);
          return r;
        };
        await page.setViewportSize({ width, height });
        verify(await record('cover'));
        await advance(page, page.locator(stage).getByRole('button', { name: 'Mở', exact: true }));
        const launcher = page.getByRole('button', { name: 'Thông tin sự kiện', exact: true });
        const dialog = page.getByRole('dialog');
        async function details(name) {
          const scene = await page.locator(stage).getAttribute('aria-label');
          await launcher.tap();
          await dialog.waitFor();
          const r = await record(name);
          verify(r);
          const link = dialog.getByRole('link', { name: /Chỉ đường/ });
          const maps = new URL(await link.getAttribute('href'));
          assert.equal(maps.origin, 'https://www.google.com');
          assert.equal(maps.searchParams.get('query'), invitation.venue);
          const text = await dialog.innerText();
          assert.ok(text.includes('Người gửi đã cập nhật'));
          const venue = dialog.locator('.recipient-event-venue');
          const paragraphs = [await venue.locator('p').textContent()];
          const next = venue.getByRole('button', { name: 'Phần tiếp theo' });
          while (await next.isVisible() && await next.isEnabled()) {
            await next.tap();
            paragraphs.push(await venue.locator('p').textContent());
            verify(await record(name + '-venue-' + paragraphs.length));
          }
          assert.equal(paragraphs.join(''), invitation.venue);
          if (paragraphs.length > 1) {
            await venue.getByRole('button', { name: 'Phần trước' }).tap();
            assert.equal(await venue.locator('p').textContent(), paragraphs.at(-2));
          }
          const expectedDate = await page.evaluate(inv => new Intl.DateTimeFormat('vi', { dateStyle: 'long', timeStyle: 'short', timeZone: inv.timeZone }).format(new Date(inv.eventAt)), invitation);
          assert.ok(text.includes(expectedDate));
          assert.ok((await dialog.locator('.gift-event-countdown').innerText()).trim());
          // Read the app-generated local calendar, without downloading or visiting a map.
          await page.evaluate(() => {
            const proto = globalThis.HTMLAnchorElement.prototype;
            const click = proto.click;
            const create = URL.createObjectURL;
            let calendarUrl;
            URL.createObjectURL = function (blob) {
              const url = create.call(URL, blob);
              if (blob.type.startsWith('text/calendar')) {
                globalThis.calendarEvidence = blob.text();
                calendarUrl = url;
                URL.createObjectURL = create;
              }
              return url;
            };
            proto.click = function () {
              if (this.download && this.href === calendarUrl) {
                proto.click = click;
              } else click.call(this);
            };
          });
          await dialog.getByRole('button', { name: 'Lưu lịch sự kiện' }).tap();
          const ics = await page.evaluate(() => globalThis.calendarEvidence);
          assert.ok(ics.includes('SEQUENCE:' + gift.eventVersion) && ics.includes('UID:' + gift.id + '@momevia.io.vn'));
          assert.ok(ics.includes('LOCATION:' + invitation.venue.replace(/[,;]/g, '\\$&')));
          assert.ok(ics.includes('DTSTART:' + new Date(invitation.eventAt).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')));
          await dialog.getByRole('button', { name: 'Quay lại thiệp' }).tap();
          await dialog.waitFor({ state: 'hidden' });
          assert.equal(await page.locator(stage).getAttribute('aria-label'), scene);
          assert.ok(await launcher.evaluate(el => el === el.ownerDocument.activeElement));
        }
        verify(await record('opened'));
        await details('event');
        await advance(page, page.locator(stage).getByRole('button', { name: 'Đọc lời mời' }));
        await advance(page, page.locator(stage).getByRole('button', { name: /Thời gian.*địa điểm/ }));
        verify(await record('details-scene'));
        await details('event-from-details');
        await launcher.tap();
        await page.setViewportSize({ width: 390, height: 844 });
        await dialog.waitFor({ state: 'hidden' });
        await page.locator('[data-event-tools] a:visible').waitFor();
        await page.setViewportSize({ width, height });
        await launcher.waitFor();
        const attendance = page.locator('.recipient-event-actions').getByRole('button', { name: 'Bạn sẽ đến chứ?' });
        await advance(page, attendance);
        const sourceScene = await page.locator(stage).getAttribute('aria-label');
        assert.equal(sourceScene, 'Xác nhận tham dự');
        await page.locator('.recipient-event-actions [data-show-rsvp]').tap();
        if (simulated) {
          verify(await record('rsvp-guests'));
          if (expired) assert.ok(await dialog.locator('[data-party-step="1"]').isDisabled());
          else {
            await dialog.locator('[data-party-step="1"]').tap();
            assert.equal(await dialog.locator('[name="partySize"]').inputValue(), '2');
          }
          await dialog.getByRole('button', { name: 'Phần tiếp theo' }).tap();
          if (expired) {
            for (const button of await dialog.locator('button[name=status]').all()) assert.ok(await button.isDisabled());
            assert.ok(await dialog.locator('textarea').isDisabled());
            assert.ok((await dialog.locator('[data-rsvp-feedback]').innerText()).trim());
          } else await dialog.locator('textarea').fill('Hẹn gặp ở buổi trà!');
          verify(await record('rsvp-options'));
        } else {
          assert.equal(await dialog.locator('form').count(), 0);
          assert.ok((await dialog.locator('.recipient-step-form').innerText()).trim());
          verify(await record('rsvp-state'));
        }
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        assert.equal(await page.locator(stage).getAttribute('aria-label'), sourceScene);
        if (simulated && !expired) {
          await page.locator('.recipient-event-actions [data-show-rsvp]').tap();
          assert.equal(await dialog.locator('[name="partySize"]').inputValue(), '2');
          await dialog.getByRole('button', { name: 'Phần tiếp theo' }).tap();
          assert.equal(await dialog.locator('textarea').inputValue(), 'Hẹn gặp ở buổi trà!');
        }
        if (!simulated) {
          await advance(page, page.locator(stage).getByRole('button', { name: 'Trước' }));
          const secret = page.locator('[data-show-scratch]');
          await secret.tap();
          verify(await record('secret-before'));
          const widget = dialog.locator('.gift-runtime-scratch-progress');
          await widget.getByRole('button', { name: 'Mở ngay' }).tap();
          await widget.locator('canvas').waitFor({ state: 'hidden' });
          const pages = widget.locator('.gift-tactile-pager');
          const nextPart = pages.getByRole('button', { name: 'Phần tiếp theo' });
          const copy = widget.locator('.gift-scratch-area [role=status]');
          const pieces = [await copy.textContent()];
          while (await nextPart.isVisible() && await nextPart.getAttribute('aria-disabled') !== 'true') {
            await nextPart.tap();
            const next = await copy.textContent();
            assert.notEqual(next, pieces.at(-1));
            pieces.push(next);
          }
          const source = gift.documentSnapshot.elements.find(el => el.props.kind === 'scratch-ticket');
          assert.equal(pieces.join(''), source.props.entries[0].body);
          verify(await record('secret-revealed'));
          await dialog.getByRole('button', { name: 'Quay lại thiệp' }).tap();
          assert.ok(await secret.evaluate(el => el === el.ownerDocument.activeElement));
        }
      } finally { await context.close(); }
    }
  } finally {
    await browser.close();
    await fs.writeFile(path.join(output, 'metrics.json'), JSON.stringify({ build, simulated, expired, rows }, null, 2));
  }
}
