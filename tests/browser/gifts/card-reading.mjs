import assert from 'node:assert/strict';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, devices } from 'playwright';
import { confirmGiftAccess } from './gift-access.mjs';

const paragraphs = [
  'Mình vẫn nhớ buổi chiều hai đứa đi bộ vòng quanh hồ rồi ghé vào quán nhỏ trú mưa. Lúc ấy, mình chỉ biết là muốn gặp bạn thêm một lần nữa.',
  'Sau này, những điều mình nhớ nhất lại thường rất bình thường. Một tin nhắn hỏi đã về đến nhà chưa. Một ly cà phê được để dành. Hay lúc bạn ngồi cạnh mình, chẳng cần nói gì.',
  'Có những chuyện mình hay giữ trong lòng vì không biết bắt đầu từ đâu. Hôm nay mình muốn viết ra, để bạn biết mình đã để ý và trân trọng từng điều nhỏ như thế.',
  'Nếu một hôm nào đó đọc lại bức thư này, mình mong hai đứa vẫn nhớ cách đã kiên nhẫn lắng nghe nhau, kể cả vào những ngày chẳng có gì dễ dàng.',
];
const closing = 'Hẹn nhau thêm nhiều mùa nữa nhé.';
const pastedUrl = 'https://example.test/buoi-gap';
const ending = `\n\n(${pastedUrl}).\n\n${closing}`;
const letter = (paragraphs.join('\n\n') + '\n\n').repeat(10).slice(0, 5000 - ending.length) + ending;

async function swipeUp(context, page, locator) {
  const bounds = await locator.boundingBox();
  assert(bounds && bounds.height > 160);
  const input = await context.newCDPSession(page);
  const x = Math.round(bounds.x + bounds.width / 2);
  const y = Math.round(bounds.y + bounds.height * 0.7);
  try {
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const distance of [24, 48, 72, 96, 120]) {
      await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - distance }] });
      await delay(32);
    }
    // Let the finger rest before lifting so the next control tap does not stop an active fling.
    await delay(120);
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction((node) => node.scrollTop > 0, await locator.elementHandle());
  } finally {
    await input.detach();
  }
}

export async function runCardReadingBrowser(
  base,
  { email, password },
  { browserType = chromium, device = 'Pixel 7' } = {},
) {
  assert.equal(letter.length, 5000);
  const browser = await browserType.launch({
    channel: browserType === chromium ? process.env.BROWSER_CHANNEL || undefined : undefined,
  });
  const profile = devices[device];
  const mobile = await browser.newContext({ ...profile, reducedMotion: 'reduce' });
  const errors = [];
  const watchErrors = (page) => page.on('pageerror', (error) => errors.push(error.message));
  const shot = async (page, name) => {
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, `${device}-${name}.png`) });
  };
  try {
    const sender = await mobile.newPage();
    watchErrors(sender);
    await sender.goto(base + '/login');
    const form = sender.locator('#email-login-form');
    await form.locator('[name="email"]').fill(email);
    await form.locator('[name="password"]').fill(password);
    await form.locator('[type="submit"]').tap();
    await sender.waitForURL('**/studio');
    await sender.locator('.studio-space__greeting').waitFor();
    await sender.goto(base + '/explore', { waitUntil: 'domcontentloaded' });

    async function filter(id) {
      await sender.locator('.design-set__use[data-design-set-name]:visible').first().waitFor();
      await sender.locator('.design-sets-filters__toggle[aria-expanded="false"]').tap();
      await sender.locator(`.design-filter:has(input[value="${id}"])`).tap();
      await sender.waitForURL((url) => url.searchParams.get('style') === id);
      return sender.locator('.design-sets-results .design-set:not([hidden])');
    }
    const gratitude = await filter('gratitude');
    assert.deepEqual(await gratitude.locator('h3').allTextContents(), ['Cảm ơn vì có bạn']);
    await gratitude.locator('[data-set-preview]').tap();
    const preview = sender.getByRole('dialog', { name: 'Cảm ơn vì có bạn', exact: true });
    await preview.locator('.cs-env__seal').tap();
    await preview.locator('.cs-env__items.is-settled [data-item="card"]').tap();
    await preview.locator('.cs-viewer__card').getByText('Cảm ơn vì có bạn', { exact: true }).waitFor();
    await shot(sender, 'gratitude');
    await preview.locator('[data-editor-action="preview-close"]').tap();
    await sender.goto(base + '/explore', { waitUntil: 'domcontentloaded' });

    const longLetter = await filter('long-letter');
    assert.deepEqual(await longLetter.locator('h3').allTextContents(), ['Thư dài gửi người thương']);
    await longLetter.locator('.design-set__use').tap();
    await sender.locator('dialog.create-dialog[open] .create-choice--greeting').tap();
    await sender.waitForURL(/\/design\/[\da-f-]{36}$/);
    const studio = sender.locator('.cs-studio');
    const action = (name) => studio.locator(`[data-editor-action="${name}"]`);
    const input = (name) => studio.locator(`[data-card-binding="${name}"]:visible`);
    const contentPanel = async () => {
      const card = studio.locator('.cs-rail__item[data-tab="card"]');
      await card.waitFor();
      if ((await card.getAttribute('aria-expanded')) !== 'true') await card.tap();
      await studio.locator('[data-send-details]').waitFor();
    };
    await contentPanel();
    await input('recipientName').fill('Mai');
    await input('senderName').fill('An');
    assert.equal(await input('message').getAttribute('maxlength'), '5000');
    await input('message').fill(letter);
    await input('message').blur();
    await studio.getByText('5000 / 5000 ký tự', { exact: true }).waitFor();
    await studio.locator('.editor-save-status[data-tone="saved"]').waitFor();
    await sender.reload();
    await contentPanel();
    await input('message').waitFor();
    assert.equal(await input('message').inputValue(), letter);

    await action('publish').tap();
    await confirmGiftAccess(sender, { send: 'disabled' });
    await sender.waitForURL(/\/success\//);
    const link = await sender.locator('#share-link').inputValue();
    assert.equal(new URL(link).origin, base);

    const recipientDevices = [
      profile,
      { viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true },
      { viewport: { width: 1440, height: 900 } },
    ];
    for (const settings of recipientDevices) {
      const context = await browser.newContext({ ...settings, reducedMotion: 'reduce' });
      try {
        const reader = await context.newPage();
        watchErrors(reader);
        await reader.goto(link);
        const player = reader.locator('.cs-player');
        const interact = (control) => (settings.hasTouch ? control.tap() : control.click());
        await interact(player.locator('.cs-env__seal'));
        await interact(player.locator('.cs-player__read'));
        const viewer = player.locator('.cs-viewer:visible');
        const card = viewer.locator('.cs-viewer__card');
        const art = viewer.locator('.cs-viewer__art');
        const zoom = viewer.getByRole('group', { name: 'Thu phóng khi xem thiệp' });
        const bigger = zoom.getByRole('button', { name: 'Phóng to', exact: true });
        const smaller = zoom.getByRole('button', { name: 'Thu nhỏ', exact: true });
        await card.waitFor();
        assert.equal(
          await card.locator('.cs-el__message').evaluate((node) => globalThis.getComputedStyle(node).userSelect),
          'text',
        );
        const read = viewer.getByRole('button', { name: 'Đọc lời nhắn', exact: true });
        await read.waitFor();
        await reader.evaluate(
          () =>
            new Promise((resolve) => {
              globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve));
            }),
        );
        const fittedWidth = (await card.boundingBox()).width;
        for (let step = 0; step < 4; step++) await interact(bigger);
        const zoomedWidth = (await card.boundingBox()).width;
        assert(await bigger.isDisabled());
        assert(
          zoomedWidth > fittedWidth * 2.9,
          `${settings.viewport.width}px: 300% grew from ${fittedWidth}px to ${zoomedWidth}px`,
        );
        if (settings === profile && browserType === chromium) await swipeUp(context, reader, art);
        await shot(reader, `letter-zoom-${settings.viewport.width}`);
        const panned = await art.evaluate((node) => {
          node.scrollTo(node.scrollWidth, node.scrollHeight);
          return [node.scrollLeft, node.scrollTop];
        });
        assert(panned[0] > 0 && panned[1] > 0, `${settings.viewport.width}px: reach the far edges of the zoomed card`);
        await interact(smaller);
        const fit = zoom.getByRole('button', { name: /^Vừa khung.*200%$/ });
        await interact(fit);
        assert(Math.abs((await card.boundingBox()).width - fittedWidth) < 1);
        assert(await smaller.isDisabled());
        assert.equal(
          await reader.evaluate(() => globalThis.document.documentElement.scrollWidth),
          settings.viewport.width,
        );

        await interact(read);
        const dialog = reader.getByRole('dialog', { name: 'Đọc lời nhắn', exact: true });
        const body = dialog.locator('.cs-message-reader__body');
        const sheet = body.locator('.cs-message-reader__sheet');
        const fullMessage = sheet.locator('.cs-message-reader__text');
        assert.equal(await fullMessage.textContent(), letter);
        assert.equal(
          await fullMessage.getByRole('link', { name: pastedUrl, exact: true }).getAttribute('href'),
          pastedUrl,
        );
        await sheet.getByText('Gửi người thương', { exact: true }).waitFor();
        assert.equal(await sheet.locator('.cs-card__paper [stroke="#9f5567"]').count(), 1);
        assert.equal(await sheet.locator('.cs-el--sticker').count(), await card.locator('.cs-el--sticker').count());
        const sheetWidth = (await sheet.boundingBox()).width;
        assert(
          sheetWidth >= fittedWidth - 1,
          `${settings.viewport.width}px: expanded paper width ${sheetWidth}px, fitted card ${fittedWidth}px`,
        );
        const signature = sheet.getByText('An', { exact: true });
        await reader.evaluate(() => globalThis.document.fonts.ready);
        await reader.waitForFunction(() => {
          const paper = globalThis.document.querySelector('.cs-message-reader__sheet');
          const text = paper?.querySelector('.cs-message-reader__text');
          const name = [...(paper?.querySelectorAll('.cs-el__text') ?? [])].find((node) => node.textContent === 'An');
          return text && name && name.getBoundingClientRect().top >= text.getBoundingClientRect().bottom;
        });
        const size = await body.evaluate((node) => {
          const message = node.querySelector('.cs-message-reader__text');
          const font = Number.parseFloat(globalThis.getComputedStyle(message).fontSize);
          return {
            width: node.clientWidth,
            scrollWidth: node.scrollWidth,
            height: node.clientHeight,
            scrollHeight: node.scrollHeight,
            font: font * Number.parseFloat(node.style.getPropertyValue('--reading-scale')),
          };
        });
        assert(size.scrollHeight > size.height && size.scrollWidth <= size.width && size.font >= 16);
        await shot(reader, `letter-reader-${settings.viewport.width}`);
        if (settings === profile && browserType === chromium) await swipeUp(context, reader, body);
        await body.evaluate((node) => {
          node.scrollTop = node.scrollHeight;
        });
        assert(await body.evaluate((node) => node.scrollHeight - node.clientHeight - node.scrollTop < 2));
        assert((await signature.boundingBox()).y < settings.viewport.height);
        await shot(reader, `letter-signature-${settings.viewport.width}`);
        await interact(dialog.getByRole('button', { name: 'Đóng', exact: true }));
        await dialog.waitFor({ state: 'detached' });
        assert(await read.evaluate((node) => node === node.ownerDocument.activeElement));
        await interact(viewer.getByRole('button', { name: 'Quay lại phong thư' }));
        await zoom.waitFor({ state: 'hidden' });
      } finally {
        await context.close();
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${browserType.name()} ${device}: filter and preview gratitude, compose/save/reopen 5000 characters, publish to loopback, zoom and read on phone and desktop.`,
    );
  } finally {
    await browser.close();
  }
}
