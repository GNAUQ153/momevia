import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from 'playwright';
import sharp from 'sharp';
import jsQR from 'jsqr';
import { staticFile } from '../../src/gateway/static.mjs';
import { sendGiftSharePreview } from '../../src/modules/gifts/share-preview.mjs';

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.endsWith('/share-preview.jpg')) return void sendGiftSharePreview(req, res, null);
  if (url.pathname === '/js/app.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    return res.end();
  }
  staticFile(req, res, url, { preferSourceClient: true });
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
let browser;
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  const page = await browser.newPage({ viewport: { width: 1250, height: 850 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text().slice(0, 240)); });
  page.setDefaultTimeout(12000);
  await page.goto('http://127.0.0.1:' + server.address().port + '/success/demo');
  await page.evaluate(async () => {
    globalThis.document.documentElement.dataset.colorMode = 'dark';
    const { createStudioActions } = await import('/js/app/studio-actions.js');
    const { createActionDispatcher } = await import('/js/app/action-dispatcher.js');
    const { createGiftViews } = await import('/js/pages/gifts.js');
    const { createCardDesign } = await import('/js/shared/card-studio/index.js');
    const { downloadPublishedCover } = await import('/js/features/gifts/published-cover.js');
    const { t } = await import('/js/core/i18n.js');
    const design = createCardDesign({ templateId: 'cherry-post', copy: t });
    const cover = { id: 'demo', eventVersion: 1, document: { cardStudio: design, bindings: {
      recipientName: { value: 'Ngọc Ánh' }, senderName: { value: 'Minh' }, message: { value: 'Hẹn bạn chiều Chủ nhật nhé!' },
    } } };
    globalThis.version = 1;
    globalThis.downloadCover = templateId => {
      const document = { ...cover.document, artboard: { baseSize: { width: 375, height: 812 } },
        cardStudio: createCardDesign({ templateId, copy: t }) };
      return downloadPublishedCover({ get: async path => path.endsWith('/status')
        ? { eventVersion: 1 } : { cover: { ...cover, document } } }, 'demo');
    };
    navigator.canShare = () => true;
    navigator.share = async payload => { globalThis.sent = payload.url || payload.files[0].type; };
    const modal = globalThis.document.querySelector('#modal-root');
    const api = { get: async path => {
      if (path.endsWith('/status')) return { eventVersion: globalThis.version };
      globalThis.coverReads = (globalThis.coverReads || 0) + 1;
      return { cover };
    } };
    globalThis.warmStory = async () => {
      const { prepareStory } = await import('/js/features/gifts/social-share.js');
      const button = globalThis.document.querySelector('[data-action="story-share"]');
      const result = await prepareStory(button, api, new AbortController().signal);
      globalThis.preparedFile = result?.file;
      return !!result;
    };
    const dispatch = createActionDispatcher(createStudioActions({
      api,
      modal, openModal(body) { modal.innerHTML = '<div class="modal-backdrop"><div class="dialog"><button class="dialog-close icon-button">×</button>' + body + '</div></div>'; },
      setDisposeModal(fn) { globalThis.dispose = () => { fn(); modal.replaceChildren(); }; },
    }));
    const view = createGiftViews({ buttonLink: () => '' });
    globalThis.document.querySelector('#main').innerHTML = view.successPage({ id: 'demo', slug: 'demo', status: 'active',
      url: 'https://example.test/g/demo', inviteUrl: 'https://example.test/g/demo?invite=secret', access: { open: 'link' } });
    for (const action of ['social-share', 'story-share']) {
      globalThis.document.querySelector('[data-action="' + action + '"]').onclick = event => dispatch(action, event.currentTarget);
    }
  });
  // A positioned element must fill the far corner of a 2x export on WebKit too.
  assert.deepEqual(await page.evaluate(async () => {
    const { raster } = await import('/js/features/gifts/studio-art.js');
    const layer = globalThis.document.createElement('div');
    const mark = globalThis.document.createElement('div');
    Object.assign(mark.style, { position: 'absolute', top: '375px', left: '575px',
      width: '25px', height: '25px', backgroundColor: 'red' });
    layer.append(mark);
    const surface = await raster(layer, 400, new AbortController().signal);
    return [...surface.getContext('2d').getImageData(1175, 775, 1, 1).data];
  }), [255, 0, 0, 255]);
  const click = selector => page.locator(selector).click();
  const panel = page.locator('.social-panel');
  const regular = 'https://example.test/g/demo';
  async function coverPixels(template) {
    const pending = page.waitForEvent('download');
    await page.evaluate(id => globalThis.downloadCover(id), template);
    const image = sharp(await (await pending).path());
    const { width, height } = await image.metadata();
    assert.deepEqual([width, height], [750, 1624]);
    return image.resize(120).raw().toBuffer();
  }
  assert.ok(!(await coverPixels('cherry-post')).equals(await coverPixels('christmas-classic')),
    'Studio templates should export their own covers');
  async function verifyQr(source, height) {
    const image = sharp(source);
    const meta = await image.metadata();
    assert.deepEqual([meta.width, meta.height], [1080, height]);
    const { data, info } = await image.resize(540).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data, regular);
  }
  async function download() {
    const pending = page.waitForEvent('download');
    await click('[data-save]');
    return (await pending).path();
  }
  async function shot(label) {
    if (process.env.BROWSER_ARTIFACT_DIR) await page.screenshot({ path: process.env.BROWSER_ARTIFACT_DIR + '/social-' + label + '.png' });
  }
  async function ready() {
    await panel.locator('.social-stage[aria-busy="false"]').waitFor({ timeout: 20000 });
    assert.equal(await panel.locator('[data-save]').isEnabled(), true);
    assert.equal(await panel.locator('[data-save]').isVisible(), true, await panel.innerText());
    assert.equal(await panel.locator('[data-prepare]').isVisible(), false, await panel.innerText());
    assert.equal(await panel.locator('[data-retry]').isVisible(), false, await panel.innerText());
  }
  await click('[data-action="social-share"]');
  await ready();
  const switchState = await panel.evaluate(root => {
    const card = root.querySelector('[data-format="card"]');
    const before = card.getBoundingClientRect().top;
    card.click();
    return { shift: card.getBoundingClientRect().top - before, blank: root.querySelector('canvas').hidden };
  });
  assert.deepEqual(switchState, { shift: 0, blank: false });
  assert.equal(await panel.locator('[data-format]').count(), 3);
  assert.equal(await panel.locator('[data-platform]').count(), 0);
  assert.equal(await panel.locator('.social-custom').evaluate(el => el.open), false);
  await ready();
  await click('[data-format="envelope"]');
  await ready();
  assert.equal(await panel.locator('[data-toggle="qr"]').count(), 0);
  await verifyQr(await download(), 1920);
  await shot('envelope');
  await click('[data-send]');
  assert.equal(await page.evaluate(() => globalThis.sent), 'image/png');
  await page.evaluate(() => { navigator.canShare = () => false; });
  await panel.evaluate(root => {
    for (const choice of ['video', 'card', 'envelope', 'video', 'card']) {
      root.querySelector('[data-format="' + choice + '"]').click();
    }
  });
  await ready();
  assert.equal(await panel.locator('[data-format][aria-pressed="true"]').getAttribute('data-format'), 'card');
  assert.equal(await panel.locator('[data-send]').isVisible(), false);
  assert.equal(await panel.locator('[data-copy-image]').isVisible(), true);
  await shot('desktop');
  await page.evaluate(() => { navigator.canShare = () => true; });
  await click('.social-custom summary');
  const expandedTop = (await panel.locator('[data-format="card"]').boundingBox()).y;
  await click('[data-format="video"]');
  await panel.locator('[data-prepare]:enabled:visible').waitFor();
  assert.equal((await panel.locator('[data-format="card"]').boundingBox()).y, expandedTop);
  await click('[data-format="card"]');
  await ready();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 760 });
    assert.equal(await panel.locator('[data-send]').evaluate(button => {
      const box = button.getBoundingClientRect();
      return button.contains(globalThis.document.elementFromPoint(box.x + box.width / 2, box.bottom - 4));
    }), true, 'Share must stay reachable with options expanded at ' + width);
    await shot('expanded-' + width);
  }
  await page.setViewportSize({ width: 1250, height: 850 });
  await click('[data-toggle="name"]');
  await click('[data-toggle="message"]');
  await click('[data-layout="post"]');
  await click('[data-theme="night"]');
  await ready();
  await shot('options');
  await click('.social-custom summary');
  await shot('card');
  await page.setViewportSize({ width: 390, height: 844 });
  await ready();
  await shot('mobile');
  const firstRect = await panel.locator('[data-format="card"]').boundingBox();
  await click('[data-format="video"]');
  await panel.locator('[data-prepare]:enabled:visible').waitFor();
  assert.equal((await panel.locator('[data-format="card"]').boundingBox()).y, firstRect.y);
  await click('[data-format="card"]');
  await ready();
  assert.equal((await panel.locator('[data-format="card"]').boundingBox()).y, firstRect.y);
  assert.equal(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  assert.equal(await panel.locator('[data-send]').evaluate(button => {
    const box = button.getBoundingClientRect();
    return button.contains(globalThis.document.elementFromPoint(box.x + box.width / 2, box.bottom - 4));
  }), true);
  await verifyQr(await download(), 1350);
  await click('[data-send]');
  assert.equal(await page.evaluate(() => globalThis.sent), 'image/png');
  await click('[data-format="envelope"]');
  await click('[data-layout="square"]');
  await ready();
  assert.equal(await panel.locator('canvas').getAttribute('height'), '1080');
  const facebook = new URL(await page.locator('.social-facebook').getAttribute('href'));
  assert.equal(facebook.searchParams.get('u'), regular);
  assert.doesNotMatch(await panel.innerHTML(), /secret/);
  await click('[data-format="video"]');
  await click('[data-layout="story"]');
  await click('[data-prepare]:enabled');
  await click('[data-format="card"]');
  await ready();
  assert.equal(await panel.locator('video').isVisible(), false);
  await click('[data-format="video"]');
  await click('.social-custom summary');
  await click('[data-toggle="music"]');
  await click('.social-custom summary');
  await click('[data-prepare]');
  await shot('recording');
  await ready();
  await panel.locator('video').evaluate(video => video.play());
  await page.waitForFunction(() => globalThis.document.querySelector('.social-panel video').currentTime > .2);
  for (const time of [.25, 2.5, 5.5]) {
    const frame = await panel.locator('video').evaluate(async (video, second) => {
      video.pause();
      await new Promise(resolve => {
        video.addEventListener('seeked', resolve, { once: true });
        video.currentTime = second;
      });
      const canvas = globalThis.document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);
      return canvas.toDataURL().split(',')[1];
    }, time);
    await verifyQr(Buffer.from(frame, 'base64'), 1920);
  }
  await click('[data-send]');
  assert.match(await page.evaluate(() => globalThis.sent), /^video\/(webm|mp4)$/);
  if (process.env.BROWSER_ARTIFACT_DIR) {
    const pending = page.waitForEvent('download');
    await click('[data-save]');
    const clip = await pending;
    await clip.saveAs(process.env.BROWSER_ARTIFACT_DIR + '/social-' + clip.suggestedFilename());
  }
  await click('[data-format="card"]');
  await ready();
  assert.equal(await panel.locator('video').getAttribute('src'), null);
  await page.evaluate(() => { globalThis.version++; globalThis.sent = null; });
  await click('[data-send]');
  await panel.locator('[data-send]').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => globalThis.sent), null);
  assert.equal(await panel.locator('[data-format="video"]').isDisabled(), true);
  assert.equal(await panel.locator('canvas').isVisible(), false);
  assert.equal(await panel.locator('[data-prepare]').isVisible(), false);
  assert.equal(await panel.locator('[data-reload]').isVisible(), true);
  await shot('stale');
  await page.evaluate(() => { globalThis.dispose(); globalThis.version = 1; });
  await click('[data-action="social-share"]');
  await ready();
  await click('[data-format="video"]');
  await panel.locator('[data-prepare]:enabled:visible').waitFor();
  await page.evaluate(() => { globalThis.version++; });
  await click('[data-prepare]');
  await panel.locator('[data-reload]').waitFor();
  assert.equal(await panel.locator('canvas').isVisible(), false);
  await page.evaluate(() => { globalThis.dispose(); globalThis.version = 1; });
  await click('[data-action="social-share"]');
  await ready();
  await page.evaluate(() => { globalThis.version++; });
  await click('[data-save]');
  await panel.locator('[data-save]').waitFor({ state: 'hidden' });
  await page.evaluate(() => globalThis.dispose());
  await page.evaluate(() => {
    navigator.share = undefined;
    Object.defineProperty(navigator, 'clipboard', { value: { write: async ([item]) => {
      globalThis.copied = await item.getType('image/png');
    } } });
    globalThis.document.querySelector('[data-action="social-share"]').setAttribute('data-protected', '');
  });
  await click('[data-action="social-share"]');
  await ready();
  assert.equal(await page.evaluate(() => globalThis.coverReads), 3);
  await click('[data-copy-image]');
  const copied = await page.evaluate(async () => {
    const reader = new globalThis.FileReader();
    const result = new Promise(resolve => { reader.onload = () => resolve(reader.result); });
    reader.readAsDataURL(globalThis.copied);
    return result;
  });
  await verifyQr(Buffer.from(copied.split(',')[1], 'base64'), 1920);
  await verifyQr(await download(), 1920);
  await page.evaluate(() => { globalThis.version++; globalThis.copied = null; });
  await click('[data-copy-image]');
  await panel.locator('[data-copy-image]').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => globalThis.copied), null);
  for (const selector of ['[data-send]', '[data-format="card"]', '[data-format="video"]', '[data-toggle="name"]']) {
    assert.equal(await panel.locator(selector).isVisible(), false);
  }
  await page.evaluate(() => globalThis.dispose());
  const story = '[data-action="story-share"]';
  await page.evaluate(() => {
    globalThis.version = 1;
    globalThis.storyFiles = [];
    navigator.share = async payload => {
      globalThis.sharedKeys = Object.keys(payload);
      globalThis.storyFiles.push(...payload.files);
      throw new DOMException('Cancelled', 'AbortError');
    };
  });
  const downloads = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));
  assert.equal(await page.evaluate(() => globalThis.warmStory()), true);
  assert.equal(await page.evaluate(() => globalThis.storyFiles.length), 0);
  await click(story);
  await ready();
  assert.deepEqual(await page.evaluate(() => globalThis.sharedKeys), ['files']);
  assert.equal(await page.evaluate(() => globalThis.storyFiles[0] === globalThis.preparedFile), true);
  assert.equal(await panel.locator('[data-facebook-story]').isVisible(), false);
  assert.equal(await panel.locator('.story-destinations a').isVisible(), false);
  assert.match(await panel.locator('.story-hint').innerText(), /Facebook.*Story/);
  assert.equal(await panel.locator('[data-layout]').count(), 0);
  assert.equal(await panel.locator('[data-format]').count(), 3);
  assert.equal(await panel.locator('.story-destinations a').getAttribute('href'), 'https://www.facebook.com/stories/create/');
  assert.equal(await panel.locator('.social-help').innerText(), '');
  assert.doesNotMatch(await panel.innerHTML(), /secret/);
  const auto = await page.evaluate(async () => {
    const reader = new globalThis.FileReader();
    const result = new Promise(resolve => { reader.onload = () => resolve(reader.result); });
    reader.readAsDataURL(globalThis.storyFiles[0]);
    return result;
  });
  await verifyQr(Buffer.from(auto.split(',')[1], 'base64'), 1920);
  await shot('quick-story');
  await click('[data-format="card"]');
  await ready();
  assert.equal(await page.evaluate(() => globalThis.storyFiles.length), 1);
  await click('[data-send]');
  assert.deepEqual(await page.evaluate(() => globalThis.storyFiles.map(f => f.name)), ['momevia-envelope.png', 'momevia-card.png']);
  assert.deepEqual(downloads, []);
  await page.evaluate(() => {
    globalThis.dispose();
    navigator.share = async () => { throw new DOMException('User activation expired', 'NotAllowedError'); };
  });
  await click(story);
  await ready();
  await panel.locator('.social-help').waitFor();
  assert.match(await panel.locator('.social-help').innerText(), /Chọn ứng dụng|Choose app/);
  await page.evaluate(() => {
    navigator.share = async ({ files }) => { globalThis.retried = files[0].name; };
  });
  await click('[data-send]');
  await page.waitForFunction(() => globalThis.retried === 'momevia-envelope.png');
  assert.deepEqual(downloads, []);
  await page.evaluate(() => { globalThis.dispose(); navigator.canShare = () => false; });
  await page.setViewportSize({ width: 320, height: 568 });
  await click(story);
  await ready();
  assert.equal(await panel.locator('[data-send]').isVisible(), false);
  await click('.story-destinations summary');
  assert.match(await panel.locator('.story-destinations').innerText(), /Instagram.*Zalo.*TikTok/);
  // Capture the navigation without visiting Facebook or handing it a real card.
  await panel.locator('.story-destinations a').evaluate(link => link.addEventListener('click', event => {
    event.preventDefault();
    globalThis.creator = link.href;
  }));
  const storyDownload = page.waitForEvent('download');
  await click('[data-facebook-story]');
  await verifyQr(await (await storyDownload).path(), 1920);
  assert.equal(await page.evaluate(() => globalThis.creator), 'https://www.facebook.com/stories/create/');
  assert.equal(await panel.locator('.story-destinations a').isVisible(), true);
  await shot('quick-story-download');
  await page.evaluate(async () => {
    globalThis.dispose();
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => { globalThis.storyFiles.push(...files); };
    await globalThis.warmStory();
    globalThis.version++;
  });
  await click(story);
  await panel.locator('[data-reload]').waitFor();
  assert.equal(await panel.locator('.story-destinations').isVisible(), false);
  assert.equal(await page.evaluate(() => globalThis.storyFiles.length), 2);
  await page.evaluate(() => globalThis.dispose());
  assert.deepEqual(errors, []);
  console.log('PASS social sharing, QR decode, video playback and version guard');
} finally {
  await browser?.close();
  server.close();
}
