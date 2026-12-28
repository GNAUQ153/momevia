import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
import { staticFile } from '../../../src/gateway/static.mjs';
import { createCardDesign } from '../../../web/js/shared/card-studio/index.js';
import { assertTextContrast } from '../shared/text-contrast.mjs';

// Exercise the recipient route and the real card player against scoped reader responses.
const server = createServer((req, res) => {
  staticFile(req, res, new URL(req.url, 'http://localhost'), { preferSourceClient: true });
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  page.setDefaultTimeout(20000);
  await page.route('https://**/*', route => route.abort());
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  const documentSnapshot = { cardStudio: createCardDesign({ templateId: 'cherry-post' }), bindings: {
    recipientName: { value: 'Ngọc' }, senderName: { value: 'An' }, message: { value: 'Chúc mừng!' },
  } };
  const gift = {
    id: 'fixture', recipientName: 'Ngọc', deliveryMode: 'single', documentSnapshot,
    shareable: true, url: base + '/g/fixture',
    replyPermissions: { canRead: true, canSend: true, replyAudience: 'link' },
  };
  const createdAt = '2026-01-15T12:00:00Z';
  const replies = Array.from({ length: 12 }, (_, i) => ({ name: 'Minh', message: 'Lời chúc ' + i, createdAt }));
  replies[1].message = 'Chúc mừng!\n' + 'A'.repeat(950);
  let fail = false;
  await page.route('**/api/**', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith('/status')) return route.fulfill({ json: { gift } });
    if (url.pathname.endsWith('/replies')) {
      requests.push(request.method() + url.search);
      if (fail) return route.fulfill({ status: 503, json: {} });
      if (request.method() === 'POST') replies.push({ ...request.postDataJSON(), createdAt });
      return route.fulfill({ json: { replies } });
    }
    return route.fulfill({ json: {} });
  });
  const read = page.locator('.cs-player__read');
  const form = page.locator('.cs-viewer .reply-card');
  const entries = page.locator('.recipient-replies article');
  async function open(query = '') {
    requests.length = 0;
    await page.goto(gift.url + query, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Chạm vào phong thư để mở' }).tap();
    await read.waitFor();
    assert.deepEqual(requests, []);
    await read.tap();
    await read.waitFor({ state: 'hidden' });
  }
  await open();
  await entries.first().waitFor();
  assert.equal(await entries.count(), 10);
  await page.getByRole('button', { name: 'Xem thêm lời đáp' }).tap();
  assert.equal(await entries.count(), 12);
  await page.getByRole('button', { name: 'Chế độ tối' }).click();
  await page.locator('html[data-color-mode=dark]').waitFor();
  await assertTextContrast(page.locator('.recipient-replies :is(h2, strong, p, time, button):visible, .recipient-share__button'));
  assert.ok(await entries.evaluateAll(items => items.every((item, index) => {
    const box = item.getBoundingClientRect();
    return box.width >= item.scrollWidth - 1 && (!index || items[index - 1].getBoundingClientRect().bottom <= box.top);
  })));
  await form.locator('input').fill('Hải Yến');
  await form.locator('textarea').fill('Chào <b>bạn</b>!');
  await form.locator('button[type=submit]').tap();
  await entries.first().getByText('Chào <b>bạn</b>!', { exact: true }).waitFor();
  assert.equal(await entries.locator('b').count(), 0);
  assert.deepEqual(requests, ['GET', 'POST', 'GET']);
  for (const [width, height] of [[390, 844], [320, 568], [844, 390], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await form.locator('input').focus();
    await page.waitForFunction(() => {
      const stage = globalThis.document.querySelector('.cs-viewer__stage').getBoundingClientRect();
      const share = globalThis.document.querySelector('.recipient-share__button').getBoundingClientRect();
      return stage.height > 0 && stage.bottom <= share.top && share.bottom <= globalThis.innerHeight;
    });
  }
  fail = true;
  await page.setViewportSize({ width: 320, height: 568 });
  const refresh = page.getByRole('button', { name: 'Tải lại lời đáp' });
  await refresh.click();
  await page.getByText('Chưa tải được lời đáp.').waitFor();
  assert.equal(await entries.count(), 0);
  fail = false;
  await refresh.click();
  await entries.first().waitFor();
  gift.replyPermissions = { canRead: false, canSend: true, replyAudience: 'sender' };
  await open();
  await form.waitFor();
  assert.equal(await entries.count(), 0);
  assert.deepEqual(requests, []);
  gift.replyPermissions = { canRead: false, canSend: false, repliesDisabled: true };
  await open();
  assert.equal(await form.count(), 0);
  assert.deepEqual(requests, []);
  gift.replyPermissions = { canRead: true, canSend: false, replyAudience: 'link' };
  await open();
  await entries.first().waitFor();
  assert.equal(await form.count(), 0);
  assert.deepEqual(requests, ['GET']);
  const paged = createCardDesign({ templateId: 'cherry-post' });
  const photo = structuredClone(paged.card.elements.find(element => element.type === 'image'));
  photo.props.assetId = 'page-2-photo';
  paged.pages = [{ id: 'main', title: '' },
    { id: 'second', title: 'Trang hai', card: { ...paged.card, elements: [photo] } }];
  const greeting = gift.documentSnapshot.cardStudio;
  gift.documentSnapshot.cardStudio = paged;
  let imageRequests = 0;
  await page.route('**/assets/page-2-photo', async route => {
    imageRequests++;
    const response = await page.request.get(base + '/assets/momevia-mark.webp');
    await route.fulfill({ response, headers: { 'content-type': 'image/webp', 'cache-control': 'private, no-store' } });
  });
  const pagePhotoResponse = page.waitForResponse(response => response.url().endsWith('/page-2-photo') && response.ok());
  await open();
  await pagePhotoResponse;
  assert.equal(imageRequests, 1, 'Trang kế tiếp yêu cầu ảnh trước khi người xem bấm');
  const next = page.locator('.cs-page-nav button').last();
  for (const [width, height] of [[320, 568], [390, 844], [430, 932], [844, 390]]) {
    await page.setViewportSize({ width, height });
    // Thiệp nhiều trang: nút Chia sẻ bản gọn nằm bên trái cùng hàng chuyển trang, không đè nút Trang sau.
    await page.waitForFunction(() => {
      const nav = globalThis.document.querySelector('.cs-viewer .cs-page-nav--with-action');
      const button = nav?.querySelector('.cs-page-nav__pager button:last-child');
      const share = nav?.querySelector(':scope > .recipient-share__button');
      if (!button || !share) return false;
      const nextBox = button.getBoundingClientRect();
      const shareBox = share.getBoundingClientRect();
      return nextBox.height > 0 && shareBox.left >= 0 && shareBox.right <= nextBox.left
        && nextBox.right <= globalThis.innerWidth && nextBox.bottom <= globalThis.innerHeight
        && button.contains(globalThis.document.elementFromPoint(nextBox.x + nextBox.width / 2, nextBox.y + nextBox.height / 2));
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await next.tap();
  await page.locator('.cs-page-nav__label').filter({ hasText: /^Trang hai$/ }).waitFor();
  await page.waitForFunction(() => globalThis.document.querySelector('.cs-viewer__card img[src$="/page-2-photo"]')?.naturalWidth > 0);
  assert.equal(imageRequests, 1, 'Dùng lại đúng ảnh đã tải dù phản hồi private, no-store');
  gift.documentSnapshot.cardStudio = greeting;
  for (const mode of ['self', 'roster']) {
    gift.shareable = false;
    gift.recipientMode = mode === 'self' ? 'self' : 'list';
    gift.deliveryMode = mode === 'self' ? undefined : 'roster';
    gift.receiptId = 'first';
    gift.replyPermissions.canSend = true;
    replies.splice(1);
    await open('?invite=invitation&r=first');
    await entries.first().waitFor();
    assert.equal(await entries.count(), 1);
    assert.match(await form.innerText(), /Bạn chỉ xem được hồi đáp của mình/);
    assert.deepEqual(requests, ['GET?invite=invitation&r=first']);
  }
  gift.documentSnapshot.cardStudio = createCardDesign({ mode: 'invitation' });
  await page.goto(gift.url + '?r=first', { waitUntil: 'domcontentloaded' });
  requests.length = 0;
  await page.locator('.cs-env__seal, .cs-env__open-surface').first().tap();
  await page.locator('.cs-viewer__card').waitFor();
  assert.equal(await read.count(), 0);
  assert.equal(await entries.count(), 0);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log('PASS recipient replies, scoped reads, refresh, permissions and story placement');
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
