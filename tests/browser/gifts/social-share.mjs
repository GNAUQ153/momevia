import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from 'playwright';
import sharp from 'sharp';
import jsQR from 'jsqr';
import { assertTextContrast } from '../shared/text-contrast.mjs';
import { staticFile } from '../../../src/gateway/static.mjs';
import { sendGiftSharePreview } from '../../../src/modules/gifts/share-preview.mjs';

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
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text().slice(0, 240));
  });
  page.setDefaultTimeout(12000);
  await page.goto('http://127.0.0.1:' + server.address().port + '/success/demo');
  await page.evaluate(async () => {
    globalThis.document.documentElement.dataset.colorMode = 'dark';
    const { createStudioActions } = await import('/js/app/studio-actions.js');
    const { createActionDispatcher } = await import('/js/app/action-dispatcher.js');
    const { createGiftViews } = await import('/js/pages/gifts.js');
    const { createCardDesign } = await import('/js/shared/card-studio/index.js');
    const { publishedPicture } = await import('/js/features/gifts/published-cover.js');
    const { t } = await import('/js/core/i18n.js');
    const design = createCardDesign({ templateId: 'cherry-post', copy: t });
    const cover = {
      id: 'demo',
      eventVersion: 1,
      document: {
        cardStudio: design,
        bindings: {
          recipientName: { value: 'Ngọc Ánh' },
          senderName: { value: 'Minh' },
          message: { value: 'Hẹn bạn chiều Chủ nhật nhé!' },
        },
      },
    };
    globalThis.version = 1;
    // Ảnh bìa dùng cho ảnh story: vẽ gấp đôi artboard rồi trả về PNG dạng data URL.
    globalThis.renderCover = async (templateId) => {
      const document = {
        ...cover.document,
        artboard: { baseSize: { width: 375, height: 812 } },
        cardStudio: createCardDesign({ templateId, copy: t }),
      };
      const picture = await publishedPicture({ ...cover, document }, '/api/gifts/gifts/mine/demo/cover');
      const canvas = globalThis.document.createElement('canvas');
      canvas.width = picture.width * 2;
      canvas.height = picture.height * 2;
      canvas.getContext('2d').drawImage(picture.image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png');
    };
    navigator.canShare = () => true;
    navigator.share = async (payload) => {
      globalThis.sent = payload.url || payload.files[0].type;
    };
    const modal = globalThis.document.querySelector('#modal-root');
    const api = {
      get: async (path) => {
        if (path.endsWith('/status')) return { eventVersion: globalThis.version };
        globalThis.coverReads = (globalThis.coverReads || 0) + 1;
        return { cover };
      },
    };
    globalThis.warmStory = async () => {
      const { prepareStory } = await import('/js/features/gifts/social-share.js');
      const button = globalThis.document.querySelector('[data-action="story-share"]');
      const result = await prepareStory(button, api, new AbortController().signal);
      globalThis.preparedFile = result?.file;
      return !!result;
    };
    const dispatch = createActionDispatcher(
      createStudioActions({
        api,
        modal,
        openModal(body) {
          modal.innerHTML =
            '<div class="modal-backdrop"><div class="dialog"><button class="dialog-close icon-button">×</button>' +
            body +
            '</div></div>';
        },
        setDisposeModal(fn) {
          globalThis.dispose = () => {
            fn();
            modal.replaceChildren();
          };
        },
      }),
    );
    const view = createGiftViews({
      buttonLink: (url, label, style) => '<a class="btn ' + style + '" href="' + url + '">' + label + '</a>',
    });
    const main = globalThis.document.querySelector('#main');
    globalThis.renderGift = (overrides) => {
      main.innerHTML = view.successPage({
        id: 'demo',
        slug: 'demo',
        status: 'active',
        hasCardStudio: true,
        contentEdit: { edited: 0, available_edit: 1 },
        url: 'https://example.test/g/demo',
        inviteUrl: 'https://example.test/g/demo?invite=secret',
        access: { open: 'link' },
        ...overrides,
      });
      for (const button of main.querySelectorAll('[data-action="social-share"], [data-action="story-share"]')) {
        button.onclick = (event) => dispatch(button.dataset.action, event.currentTarget);
      }
    };
    globalThis.renderGift();
  });
  // A positioned element must fill the far corner of a 2x export on WebKit too.
  assert.deepEqual(
    await page.evaluate(async () => {
      const { raster } = await import('/js/features/gifts/studio-art.js');
      const layer = globalThis.document.createElement('div');
      const mark = globalThis.document.createElement('div');
      Object.assign(mark.style, {
        position: 'absolute',
        top: '375px',
        left: '575px',
        width: '25px',
        height: '25px',
        backgroundColor: 'red',
      });
      layer.append(mark);
      const surface = await raster(layer, 400, new AbortController().signal);
      return [...surface.getContext('2d').getImageData(1175, 775, 1, 1).data];
    }),
    [255, 0, 0, 255],
  );
  const click = (selector) => page.locator(selector).click();
  const panel = page.locator('.social-panel');
  const regular = 'https://example.test/g/demo';
  async function coverPixels(template) {
    const data = await page.evaluate((id) => globalThis.renderCover(id), template);
    const image = sharp(Buffer.from(data.split(',')[1], 'base64'));
    const { width, height } = await image.metadata();
    assert.deepEqual([width, height], [750, 1624]);
    return image.resize(120).raw().toBuffer();
  }
  assert.ok(
    !(await coverPixels('cherry-post')).equals(await coverPixels('christmas-classic')),
    'Studio templates should export their own covers',
  );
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
    if (process.env.BROWSER_ARTIFACT_DIR)
      await page.screenshot({ path: process.env.BROWSER_ARTIFACT_DIR + '/social-' + label + '.png' });
  }
  async function ready() {
    await panel.locator('.social-stage[aria-busy="false"]').waitFor({ timeout: 20000 });
    assert.equal(await panel.locator('[data-save]').isEnabled(), true);
    assert.equal(await panel.locator('[data-save]').isVisible(), true, await panel.innerText());
    assert.equal(await panel.locator('[data-prepare]').isVisible(), false, await panel.innerText());
    assert.equal(await panel.locator('[data-retry]').isVisible(), false, await panel.innerText());
  }
  const launchImage = '[data-share-format="envelope"]';
  const launchVideo = '[data-share-format="video"]';
  const launch = page.locator('.social-launch');
  async function checkPrimary(group, selector) {
    const primary = group.locator('.btn--dark:visible');
    assert.equal(await primary.count(), 1);
    assert(await primary.evaluate((button, selector) => button.matches(selector), selector));
    await assertTextContrast(primary, { checkFill: true });
    await assertTextContrast(group.locator('.btn--outline:visible, .btn--text:visible, .social-facebook:visible'));
  }
  // Trang chia sẻ: Sao chép link là nút chính duy nhất; các nút tạo story là thao tác tùy chọn nên đều viền mỏng.
  async function checkCardPrimary(group) {
    assert.equal(await group.locator('.btn--dark:visible').count(), 0);
    assert.equal(await launch.locator('.btn--outline').count(), await launch.locator('.btn').count());
    await assertTextContrast(group.locator('.share-copy-primary'), { checkFill: true });
    await assertTextContrast(group.locator('.btn--outline:visible, .btn--text:visible, .social-facebook:visible'));
  }
  const card = page.locator('.success-card');
  await page.evaluate(() =>
    globalThis.renderGift({ deliveryMode: 'single', access: { open: 'link', send: 'invite' } }),
  );
  assert.equal(
    await card.locator('.share-option .social-facebook').count(),
    0,
    'Do not offer Facebook on an invitation URL',
  );
  const publicShare = new URL(await card.locator('.social-facebook').getAttribute('href'));
  assert.equal(publicShare.searchParams.get('u'), regular);
  assert.doesNotMatch(publicShare.href, /secret/);
  for (const overrides of [
    { hasCardStudio: false },
    { passwordProtected: true },
    { recipientMode: 'self' },
    { deliveryMode: 'roster' },
  ]) {
    await page.evaluate((value) => globalThis.renderGift(value), overrides);
    assert.equal(await launch.locator(launchVideo).count(), 0);
    assert.equal(await launch.locator(launchImage).count(), 1);
    assert.doesNotMatch(await launch.innerText(), /video/i);
  }
  await page.evaluate(() => {
    globalThis.savedRecorder = globalThis.MediaRecorder;
    globalThis.MediaRecorder = undefined;
    globalThis.renderGift();
  });
  assert.equal(await launch.locator(launchVideo).count(), 0);
  assert.equal(await launch.locator(launchImage).count(), 1);
  await checkCardPrimary(card);
  await click(launchImage);
  await ready();
  assert.equal(await panel.locator('[data-format="video"]').count(), 0);
  await page.evaluate(() => {
    globalThis.dispose();
    globalThis.MediaRecorder = globalThis.savedRecorder;
    globalThis.document.documentElement.dataset.colorMode = 'light';
    globalThis.renderGift({ inviteUrl: null });
  });
  assert.equal(await launch.locator(launchVideo).innerText(), 'Tạo video 6 giây');
  async function checkHeading(heading) {
    const font = await heading.evaluate((el) => {
      const style = globalThis.getComputedStyle(el);
      return [style.fontFamily, style.letterSpacing];
    });
    assert.match(font[0], /^["']?Be Vietnam Pro/);
    assert.equal(font[1], 'normal');
  }
  await checkHeading(launch.locator('h2'));
  await checkCardPrimary(card);
  assert.equal(await launch.locator('.social-facebook').count(), 0);
  // Không còn nút tải ảnh bìa; Chỉnh sửa thiệp nằm cuối hàng thao tác của link chính.
  assert.equal(await card.locator('[data-action="download-cover"]').count(), 0);
  assert.equal(await card.locator('.share-option .share-owner-actions [data-action="edit-published-gift"]').count(), 1);
  // Facebook nằm trong menu Chia sẻ, cùng bảng chia sẻ của máy.
  const shareMenu = card.locator('.share-option .share-menu');
  assert.equal(await shareMenu.locator('.share-menu__list [data-action="share-gift"]').count(), 1);
  assert.equal(await shareMenu.locator('.share-menu__list .social-facebook').count(), 1);
  assert.equal(await card.locator('.share-option .social-facebook').count(), 1);
  await shareMenu.locator('summary').click();
  await assertTextContrast(shareMenu.locator('.share-menu__list :is(a, button)'));
  await shareMenu.locator('summary').click();
  // Tạo story không đóng khung riêng: không nền, chỉ một đường kẻ mảnh phía trên.
  assert.deepEqual(
    await launch.evaluate((el) => {
      const style = globalThis.getComputedStyle(el);
      return [style.backgroundColor, style.borderTopStyle, style.borderBottomStyle];
    }),
    ['rgba(0, 0, 0, 0)', 'solid', 'none'],
  );
  for (const width of [1250, 320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await launch.scrollIntoViewIfNeeded();
    assert.equal(await launch.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
    await shot('launch-' + width);
  }
  await page.setViewportSize({ width: 1250, height: 850 });
  const wallPattern = () =>
    page.locator('.success-section').evaluate((section) => {
      const style = globalThis.getComputedStyle(section, '::before');
      return [style.backgroundImage, style.backgroundSize, style.backgroundPosition, style.maskImage];
    });
  await page.evaluate(() => {
    globalThis.document.documentElement.dataset.festival = 'christmas';
  });
  assert.equal(
    await card.evaluate((el) => globalThis.getComputedStyle(el).outlineStyle),
    'none',
    'Only one border on the share card',
  );
  const lightPattern = await wallPattern();
  assert.notEqual(lightPattern[0], 'none');
  await page.evaluate(() => {
    globalThis.document.documentElement.dataset.colorMode = 'dark';
    globalThis.renderGift();
  });
  assert.deepEqual(await wallPattern(), lightPattern, 'Both themes must use the same seasonal wall pattern');
  assert.doesNotMatch(await launch.innerHTML(), /secret/);
  await checkCardPrimary(card);
  await assertTextContrast(launch.locator('h2, p'));
  await assertTextContrast(card.locator('.sender-share-guide strong, .share-link button, .share-option p'));
  await launch.scrollIntoViewIfNeeded();
  await shot('launch-dark');
  await click(launchImage);
  await ready();
  await checkHeading(panel.locator('h2'));
  await checkPrimary(panel, '[data-send]');
  const options = panel.locator('.social-custom');
  const summary = options.locator('summary');
  const fit = async (width, height, open) => {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(
      (expected) => globalThis.document.querySelector('.social-custom').open === expected,
      open,
    );
  };
  assert.equal(await panel.locator('[data-format]:visible, [data-layout]:visible').count(), 6);
  assert.equal(await panel.locator('[data-save]').innerText(), 'Tải ảnh');
  await panel.locator('[data-format="card"]').focus();
  await fit(390, 860, false);
  assert.equal(await summary.evaluate((node) => node.ownerDocument.activeElement === node), true);
  await fit(994, 681, true);
  assert(
    await panel.evaluate((root) => {
      const dialog = root.closest('.dialog');
      return dialog.scrollHeight <= dialog.clientHeight + 1;
    }),
  );
  await shot('image-preview');
  await summary.press('Enter');
  await fit(390, 860, false);
  await fit(1250, 850, false);
  await click('.social-custom summary');
  const switchState = await panel.evaluate((root) => {
    const card = root.querySelector('[data-format="card"]');
    const before = card.getBoundingClientRect().top;
    card.click();
    return { shift: card.getBoundingClientRect().top - before, blank: root.querySelector('canvas').hidden };
  });
  assert.deepEqual(switchState, { shift: 0, blank: false });
  assert.equal(await panel.locator('[data-format]').count(), 3);
  assert.equal(await panel.locator('[data-platform]').count(), 0);
  assert.equal(await panel.locator('.social-custom').evaluate((el) => el.open), true);
  await ready();
  await click('[data-format="envelope"]');
  await ready();
  assert.equal(await panel.locator('[data-toggle="qr"]').count(), 0);
  await verifyQr(await download(), 1920);
  await shot('envelope');
  await click('[data-send]');
  assert.equal(await page.evaluate(() => globalThis.sent), 'image/png');
  await page.evaluate(() => {
    navigator.canShare = () => false;
  });
  await panel.evaluate((root) => {
    for (const choice of ['video', 'card', 'envelope', 'video', 'card']) {
      root.querySelector('[data-format="' + choice + '"]').click();
    }
  });
  await ready();
  assert.equal(await panel.locator('[data-format][aria-pressed="true"]').getAttribute('data-format'), 'card');
  assert.equal(await panel.locator('[data-send]').isVisible(), false);
  assert.equal(await panel.locator('[data-copy-image]').isVisible(), true);
  await checkPrimary(panel, '[data-save]');
  await shot('desktop');
  await page.evaluate(() => {
    navigator.canShare = () => true;
  });
  const expandedTop = (await panel.locator('[data-format="card"]').boundingBox()).y;
  await click('[data-format="video"]');
  await panel.locator('[data-prepare]:enabled:visible').waitFor();
  assert.equal((await panel.locator('[data-format="card"]').boundingBox()).y, expandedTop);
  await click('[data-format="card"]');
  await ready();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 760 });
    assert.equal(
      await panel.locator('[data-send]').evaluate((button) => {
        const box = button.getBoundingClientRect();
        return button.contains(globalThis.document.elementFromPoint(box.x + box.width / 2, box.bottom - 4));
      }),
      true,
      'Share must stay reachable with options expanded at ' + width,
    );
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
  await click('.social-custom summary');
  const firstRect = await panel.locator('[data-format="card"]').boundingBox();
  await click('[data-format="video"]');
  await panel.locator('[data-prepare]:enabled:visible').waitFor();
  assert.equal((await panel.locator('[data-format="card"]').boundingBox()).y, firstRect.y);
  await click('[data-format="card"]');
  await ready();
  assert.equal((await panel.locator('[data-format="card"]').boundingBox()).y, firstRect.y);
  assert.equal(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
  assert.equal(
    await panel.locator('[data-send]').evaluate((button) => {
      const box = button.getBoundingClientRect();
      return button.contains(globalThis.document.elementFromPoint(box.x + box.width / 2, box.bottom - 4));
    }),
    true,
  );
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
  await page.evaluate(() => globalThis.dispose());
  await click(launchVideo);
  await panel
    .locator('.social-recording')
    .filter({ hasText: /Đang tạo video/ })
    .waitFor();
  await page.waitForFunction(() => globalThis.document.querySelector('.social-recording progress').value > 0);
  assert.equal(await panel.locator('[data-format="video"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await panel.locator('[data-layout="story"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await panel.locator('[data-save]').isVisible(), false);
  assert.equal(await panel.locator('[data-prepare]').isVisible(), false);
  assert.equal(await options.evaluate((el) => el.open), false);
  await fit(994, 681, true);
  await shot('video-preview');
  await ready();
  assert.equal(await panel.locator('.social-recording').isVisible(), false);
  assert.equal(await panel.locator('video').isVisible(), true);
  await checkPrimary(panel, '[data-send]');
  assert.equal(await options.evaluate((el) => el.open), true);
  assert(
    await panel.evaluate((root) => {
      const dialog = root.closest('.dialog');
      return dialog.scrollHeight <= dialog.clientHeight + 1;
    }),
  );
  await shot('video-expanded');
  await fit(390, 844, false);
  await click('.social-custom summary');
  await click('[data-toggle="music"]');
  await click('.social-custom summary');
  await click('[data-prepare]');
  await shot('recording');
  await ready();
  assert.equal(await panel.locator('[data-save]').innerText(), 'Tải video');
  assert.equal(await panel.locator('[data-send]').innerText(), 'Chia sẻ video');
  assert.match(await panel.locator('.social-help').innerText(), /sẵn sàng/);
  await page.waitForFunction(() => globalThis.document.querySelector('.social-panel video').readyState >= 2);
  await shot('video-ready');
  await panel.locator('video').evaluate((video) => video.play());
  await page.waitForFunction(() => globalThis.document.querySelector('.social-panel video').currentTime > 0.2);
  const duration = await panel.locator('video').evaluate((video) => video.duration);
  assert.ok(duration >= 5.5 && duration < 7, 'Unexpected video duration ' + duration);
  for (const time of [0.25, 2.5, 5.5]) {
    const frame = await panel.locator('video').evaluate(async (video, second) => {
      video.pause();
      await new Promise((resolve) => {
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
  const pendingClip = page.waitForEvent('download');
  await click('[data-save]');
  const clip = await pendingClip;
  assert.match(clip.suggestedFilename(), /^momevia\.(mp4|webm)$/);
  assert.equal(await clip.failure(), null);
  assert.match(await panel.locator('.social-help').innerText(), /tệp vừa tải/);
  if (process.env.BROWSER_ARTIFACT_DIR)
    await clip.saveAs(process.env.BROWSER_ARTIFACT_DIR + '/social-' + clip.suggestedFilename());
  await click('.social-custom summary');
  await click('[data-format="card"]');
  await ready();
  assert.equal(await panel.locator('video').getAttribute('src'), null);
  await page.evaluate(() => {
    globalThis.version++;
    globalThis.sent = null;
  });
  await click('[data-send]');
  await panel.locator('[data-send]').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => globalThis.sent), null);
  assert.equal(await panel.locator('[data-format="video"]').isDisabled(), true);
  assert.equal(await panel.locator('canvas').isVisible(), false);
  assert.equal(await panel.locator('[data-prepare]').isVisible(), false);
  assert.equal(await panel.locator('[data-reload]').isVisible(), true);
  await shot('stale');
  await page.evaluate(() => {
    globalThis.dispose();
    globalThis.version = 1;
  });
  // Simulate a browser returning a non-empty but unreadable recording.
  await page.evaluate(() => {
    const createUrl = URL.createObjectURL;
    URL.createObjectURL = (blob) => {
      if (!blob.type.startsWith('video/')) return createUrl(blob);
      URL.createObjectURL = createUrl;
      return createUrl(new Blob(['invalid'], { type: blob.type }));
    };
  });
  await click(launchVideo);
  await panel.locator('[data-retry]').waitFor({ timeout: 20000 });
  assert.equal(await panel.locator('[data-save], [data-send]').filter({ visible: true }).count(), 0);
  assert.match(await panel.locator('.social-status').innerText(), /Chưa tạo được video/);
  await panel.locator('canvas:visible').waitFor();
  assert.equal(await panel.locator('video').isVisible(), false);
  await click('.social-custom summary');
  await click('[data-format="envelope"]');
  await ready();
  await page.evaluate(() => globalThis.dispose());
  await click(launchImage);
  await ready();
  await click('.social-custom summary');
  await click('[data-format="video"]');
  await panel.locator('[data-prepare]:enabled:visible').waitFor();
  await page.evaluate(() => {
    globalThis.version++;
  });
  await click('[data-prepare]');
  await panel.locator('[data-reload]').waitFor();
  assert.equal(await panel.locator('canvas').isVisible(), false);
  await page.evaluate(() => {
    globalThis.dispose();
    globalThis.version = 1;
  });
  await click(launchImage);
  await ready();
  await page.evaluate(() => {
    globalThis.version++;
  });
  await click('[data-save]');
  await panel.locator('[data-save]').waitFor({ state: 'hidden' });
  await page.evaluate(() => globalThis.dispose());
  await page.evaluate(() => {
    navigator.share = undefined;
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        write: async ([item]) => {
          globalThis.copied = await item.getType('image/png');
        },
        writeText: async (value) => {
          globalThis.copiedText = value;
        },
      },
    });
    globalThis.renderGift({ passwordProtected: true });
  });
  // Không có bảng chia sẻ: ảnh story vẽ khi bấm nên nút Đăng Story hiện ngay, Facebook thành nút riêng.
  assert.equal(await page.locator('[data-action="story-share"]').isVisible(), true);
  assert.equal(await card.locator('.share-menu').count(), 0);
  assert.equal(await card.locator('.share-option .btn.social-facebook').count(), 1);
  const priorReads = await page.evaluate(() => globalThis.coverReads);
  await click(launchImage);
  await ready();
  assert.equal(await page.evaluate(() => globalThis.coverReads), priorReads);
  await click('[data-copy-image]');
  const copied = await page.evaluate(async () => {
    const reader = new globalThis.FileReader();
    const result = new Promise((resolve) => {
      reader.onload = () => resolve(reader.result);
    });
    reader.readAsDataURL(globalThis.copied);
    return result;
  });
  await verifyQr(Buffer.from(copied.split(',')[1], 'base64'), 1920);
  await verifyQr(await download(), 1920);
  await page.evaluate(() => {
    globalThis.version++;
    globalThis.copied = null;
  });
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
    navigator.share = async (payload) => {
      globalThis.sharedKeys = Object.keys(payload);
      globalThis.storyFiles.push(...payload.files);
      throw new DOMException('Cancelled', 'AbortError');
    };
    globalThis.renderGift();
  });
  const downloads = [];
  page.on('download', (download) => downloads.push(download.suggestedFilename()));
  // Máy có bảng chia sẻ: nút Đăng Story chỉ hiện khi ảnh story đã tạo xong.
  assert.equal(await page.locator(story).isVisible(), false);
  assert.equal(await page.evaluate(() => globalThis.warmStory()), true);
  assert.equal(await page.locator(story).isVisible(), true);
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
  assert.equal(
    await panel.locator('.story-destinations a').getAttribute('href'),
    'https://www.facebook.com/stories/create/',
  );
  assert.equal(await panel.locator('.social-help').innerText(), '');
  assert.doesNotMatch(await panel.innerHTML(), /secret/);
  const auto = await page.evaluate(async () => {
    const reader = new globalThis.FileReader();
    const result = new Promise((resolve) => {
      reader.onload = () => resolve(reader.result);
    });
    reader.readAsDataURL(globalThis.storyFiles[0]);
    return result;
  });
  await verifyQr(Buffer.from(auto.split(',')[1], 'base64'), 1920);
  await shot('quick-story');
  await click('[data-format="card"]');
  await ready();
  assert.equal(await page.evaluate(() => globalThis.storyFiles.length), 1);
  await click('[data-send]');
  assert.deepEqual(await page.evaluate(() => globalThis.storyFiles.map((f) => f.name)), [
    'momevia-envelope.png',
    'momevia-card.png',
  ]);
  assert.deepEqual(downloads, []);
  await page.evaluate(() => {
    globalThis.dispose();
    navigator.share = async () => {
      throw new DOMException('User activation expired', 'NotAllowedError');
    };
  });
  await click(story);
  await ready();
  await panel.locator('.social-help').waitFor();
  assert.match(await panel.locator('.social-help').innerText(), /Chọn ứng dụng|Choose app/);
  await page.evaluate(() => {
    navigator.share = async ({ files }) => {
      globalThis.retried = files[0].name;
    };
  });
  await click('[data-send]');
  await page.waitForFunction(() => globalThis.retried === 'momevia-envelope.png');
  assert.deepEqual(downloads, []);
  await page.evaluate(() => {
    globalThis.dispose();
    navigator.canShare = () => false;
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await click(story);
  await ready();
  assert.equal(await panel.locator('[data-send]').isVisible(), false);
  await click('.story-destinations summary');
  assert.match(await panel.locator('.story-destinations').innerText(), /Instagram.*Zalo.*TikTok/);
  // Capture the navigation without visiting Facebook or handing it a real card.
  await panel.locator('.story-destinations a').evaluate((link) =>
    link.addEventListener('click', (event) => {
      event.preventDefault();
      globalThis.creator = link.href;
    }),
  );
  const storyDownload = page.waitForEvent('download');
  await click('[data-facebook-story]');
  await verifyQr(await (await storyDownload).path(), 1920);
  assert.equal(await page.evaluate(() => globalThis.creator), 'https://www.facebook.com/stories/create/');
  assert.equal(await panel.locator('.story-destinations a').isVisible(), true);
  await shot('quick-story-download');
  await page.evaluate(async () => {
    globalThis.dispose();
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => {
      globalThis.storyFiles.push(...files);
    };
    await globalThis.warmStory();
    globalThis.version++;
  });
  await click(story);
  await panel.locator('[data-reload]').waitFor();
  assert.equal(await panel.locator('.story-destinations').isVisible(), false);
  assert.equal(await page.evaluate(() => globalThis.storyFiles.length), 2);
  await page.evaluate(() => globalThis.dispose());
  // Người nhận chia sẻ lên story: dùng API công khai của thiệp, ẩn tên/lời chúc và chép sẵn link thiệp.
  await page.evaluate(async () => {
    const { openSocialShare } = await import('/js/features/gifts/social-share.js');
    const { createCardDesign } = await import('/js/shared/card-studio/index.js');
    const { t } = await import('/js/core/i18n.js');
    const modal = globalThis.document.querySelector('#modal-root');
    globalThis.paths = [];
    globalThis.sent = null;
    navigator.canShare = () => true;
    navigator.share = async (payload) => {
      globalThis.sent = payload.files[0].type;
    };
    const dispose = openSocialShare({
      openModal(body) {
        modal.innerHTML = '<div class="modal-backdrop"><div class="dialog">' + body + '</div></div>';
      },
      modal,
      api: {
        get: async (path) => {
          globalThis.paths.push(path);
          return { status: 'active', eventVersion: 0 };
        },
      },
      slug: 'demo',
      id: 'demo',
      url: 'https://example.test/g/demo',
      recipient: {
        statusQuery: '?r=receipt',
        document: {
          cardStudio: createCardDesign({ templateId: 'cherry-post', copy: t }),
          bindings: {
            recipientName: { value: 'Ngọc Ánh' },
            senderName: { value: 'Minh' },
            message: { value: 'Lời chúc riêng tư' },
          },
        },
      },
    });
    globalThis.dispose = () => {
      dispose();
      modal.replaceChildren();
    };
  });
  await ready();
  assert.equal(await panel.locator('h2').innerText(), 'Chia sẻ thiệp lên story');
  assert.equal(await panel.locator('.social-story-hint').isVisible(), true);
  assert.equal(await panel.locator('[data-layout="story"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await panel.locator('[data-toggle="name"]').isChecked(), false);
  await verifyQr(await download(), 1920);
  await click('[data-send]');
  assert.equal(await page.evaluate(() => globalThis.sent), 'image/png');
  assert.equal(await page.evaluate(() => globalThis.copiedText), regular);
  await page.waitForFunction(() => /Liên kết/.test(globalThis.document.querySelector('.social-help').textContent));
  const paths = await page.evaluate(() => globalThis.paths);
  assert(
    paths.length > 0 && paths.every((path) => path === '/gifts/gifts/demo/status?r=receipt'),
    JSON.stringify(paths),
  );
  await shot('recipient');
  await page.evaluate(() => globalThis.dispose());
  assert.deepEqual(errors, []);
  console.log('PASS social sharing, QR decode, video playback and version guard');
} finally {
  await browser?.close();
  server.close();
}
