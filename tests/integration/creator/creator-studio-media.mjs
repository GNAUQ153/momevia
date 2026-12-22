import sharp from 'sharp';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { confirmGiftAccess } from '../../browser/gifts/gift-access.mjs';

const image = { name: 'cherry-blossom.webp', mimeType: 'image/webp',
  buffer: readFileSync(new URL('../../../web/assets/stationery-kit/stickers/cherry-blossom.webp', import.meta.url)) };
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const designPath = id => `/designs/designs/${id}`;

function requestFor(page, path, method = 'POST') {
  return page.waitForResponse(response => response.request().method() === method && new URL(response.url()).pathname === '/api' + path);
}

async function payload(response, status) {
  const data = await response.json();
  assert.equal(response.status(), status, `${new URL(response.url()).pathname}: ${data.code || data.message || response.status()}`);
  return data;
}

async function cropFromPicker(page, trigger, { destination = 'design', adjust = true } = {}) {
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()]);
  await picker.setFiles(image);
  const dialog = page.locator('dialog.creator-image-editor');
  await dialog.waitFor();
  if (adjust) {
    await dialog.locator('[name=ratio]').selectOption('square');
    await dialog.getByRole('button', { name: 'Xoay 90°', exact: true }).press('Enter');
    await dialog.locator('[name=zoom]').fill('1.5');
    await dialog.locator('[name=horizontal]').fill('0.3');
    await dialog.locator('[name=vertical]').fill('0.6');
    assert(await dialog.locator('canvas').evaluate(canvas => canvas.width === canvas.height && canvas.width > 0), 'Crop preview is square');
  }
  if (destination === 'library') await dialog.locator('[name=destination][value=library]').check();
  await dialog.locator('button[type=submit]').press('Enter');
  await dialog.waitFor({ state: 'detached' });
}

async function layout(page) {
  await page.evaluate(async () => {
    await globalThis.document.fonts.ready;
    await new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)));
  });
}

function stickerMetrics(body) {
  const measure = node => {
    const { top, bottom, height, left, right } = node.getBoundingClientRect();
    return { top, bottom, height, left, right };
  };
  return {
    body: measure(body),
    actions: [...body.querySelectorAll('.cs-creator-sticker-actions [data-sticker-action]')].map(measure),
    first: [...body.querySelectorAll('.cs-sticker-categories .cs-sticker-category')].slice(0, 3).map(measure),
    scroll: body.scrollTop, overflow: body.scrollWidth - body.clientWidth,
  };
}

export async function checkCreatorStudioMedia({ browser, baseURL, a, call, shots }) {
  const base = new URL(baseURL);
  assert(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Creator media QA requires a local fixture');
  const pages = [];
  const pageErrors = [];
  async function open(viewport, storageState) {
    const page = await browser.newPage({ baseURL, viewport, storageState, reducedMotion: 'reduce' });
    pages.push(page);
    page.on('pageerror', error => pageErrors.push(error.message));
    page.setDefaultTimeout(20000);
    await page.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
    return page;
  }
  async function shot(page, name) {
    if (shots) await page.screenshot({ path: join(shots, `creator-media-${name}.png`), fullPage: true });
  }

  try {
    const { design } = await call(a, '/designs/designs', { source: { kind: 'blank' }, presetId: 'envelope-basic',
      editor: 'card', cardMode: 'greeting', mutationId: randomUUID() }, 201);
    const path = designPath(design.id);
    design.document.bindings.recipientName.value = 'Người nhận QA';
    design.document.bindings.senderName.value = 'Tác giả QA';
    design.document.bindings.message.value = 'Chúc bạn có một ngày thật đẹp.';
    await call(a, `${path}/save`, { document: design.document, title: 'Creator media QA', expectedRevision: design.revision, mutationId: randomUUID() });

    const owner = await open(desktop, await a.storageState());
    const panel = owner.locator('.cs-panel__body');
    const action = name => owner.locator(`.cs-studio [data-editor-action="${name}"]`);
    const upload = panel.locator('[data-sticker-action=upload]');
    async function openPanel(group, name = group) {
      const rail = owner.locator(`.cs-rail__item[data-tab="${group}"]`);
      if (await rail.getAttribute('aria-expanded') !== 'true') await rail.click();
      const select = owner.locator('.cs-subnav__select:visible');
      if (await select.count() && await select.locator(`option[value="${name}"]`).count()) {
        if (await select.inputValue() !== name) await select.selectOption(name);
        return;
      }
      const sub = owner.locator(`[data-sub-tab="${name}"]:visible`);
      if (await sub.count() && await sub.getAttribute('aria-pressed') !== 'true') await sub.click();
    }
    async function addDesignAsset(trigger) {
      const [response] = await Promise.all([requestFor(owner, `${path}/assets`), cropFromPicker(owner, trigger)]);
      const { asset } = await payload(response, 201);
      assert.equal(asset.width, asset.height, 'Uploaded bytes must reflect the square crop');
      assert(asset.bytes <= 2 * 1024 * 1024 && asset.mime === 'image/png');
      return asset.id;
    }
    const surface = key => panel.locator(`[data-creator-surface="${key}"]`);
    const media = {};
    const surfaces = [
      ['paper', 'card-paper', 'card'], ['envelope', 'envelope', 'envelope'], ['envelope', 'envelope', 'liner'],
      ['envelope', 'background', 'background'], ['effects', 'effects', 'backgroundEffect'],
    ];
    await owner.goto(`/design/${design.id}`);
    for (const [group, tab, key] of surfaces) {
      await openPanel(group, tab);
      const editor = surface(key);
      media[key] = await addDesignAsset(editor.getByRole('button', { name: 'Tải ảnh lên', exact: true }));
      await editor.locator(`.cs-creator-sample[src$="/${media[key]}"]`).waitFor();
      if (key === 'backgroundEffect') {
        await editor.getByRole('slider', { name: 'Cỡ hình' }).fill('60');
        await editor.locator('[data-value=float]').click();
      } else {
        await editor.getByRole('slider', { name: 'Độ đậm' }).fill('72');
        await editor.getByRole('slider', { name: 'Thu phóng' }).fill('143');
        await editor.getByRole('slider', { name: 'Vị trí ngang' }).fill('35');
        await editor.getByRole('slider', { name: 'Vị trí dọc' }).fill('65');
      }
      if (key === 'backgroundEffect') await shot(owner, 'effects-desktop');
    }

    const animation = surface('backgroundEffect');
    const choose = animation.locator('.cs-creator-effect-upload input');
    const prepare = '/designs/creator/effects/prepare';
    const bad = requestFor(owner, prepare);
    await choose.setInputFiles(image);
    assert.equal((await bad).status(), 422);
    await animation.locator('[role=status]').filter({ hasText: 'GIF' }).waitFor();
    assert.equal(await owner.locator('dialog.creator-image-editor').count(), 0);
    const frames = await Promise.all(['#f5ba29','#c83975','#8262ca'].map((color,i) => sharp(Buffer.from(
      `<svg width="96" height="96" xmlns="http://www.w3.org/2000/svg"><path fill="${color}" transform="rotate(${i * 15} 48 48)" d="M48 2Q51 44 94 48Q51 52 48 94Q45 52 2 48Q45 44 48 2Z"/></svg>`))
      .ensureAlpha().raw().toBuffer()));
    const loop = await sharp(Buffer.concat(frames), { raw: { width: 96, height: 288, pageHeight: 96, channels: 4 } })
      .webp({ lossless: true, delay: [150,200,250], loop: 0 }).toBuffer();
    const [picker] = await Promise.all([owner.waitForEvent('filechooser'),
      animation.getByRole('button', { name: 'Thêm hiệu ứng động' }).click()]);
    const ready = requestFor(owner, prepare);
    const attached = requestFor(owner, path + '/assets');
    await picker.setFiles({ name: 'star.webp', mimeType: 'image/webp', buffer: loop });
    assert.deepEqual((await payload(await ready, 200)).frameDelays, [150,200,250]);
    media.backgroundEffect = (await payload(await attached, 201)).asset.id;
    const sample = animation.locator('.cs-creator-sample.cs-effect-frames');
    await sample.waitFor();
    await sample.evaluate(img => img.decode());
    await animation.getByRole('slider', { name: 'Tốc độ phát' }).fill('150');
    await animation.getByRole('slider', { name: 'Cỡ hình' }).fill('60');
    await animation.locator('[data-value=float]').click();
    assert.equal(await sample.evaluate(img => img.getAnimations()[0].playState), 'paused');
    await shot(owner, 'animation');
    await openPanel('stickers', 'card-stickers');
    await upload.waitFor();
    await panel.getByRole('button', { name: 'Sticker của tôi', exact: true }).waitFor();
    await panel.getByRole('button', { name: 'Sticker cộng đồng', exact: true }).waitFor();
    await layout(owner);
    await shot(owner, 'sticker-desktop');
    media.cardSticker = await addDesignAsset(upload);
    await panel.getByRole('button', { name: 'Chỉnh ảnh', exact: true }).click();
    const reedit = owner.locator('dialog.creator-image-editor');
    await reedit.waitFor();
    await shot(owner, 'crop');
    await reedit.locator('[data-image-editor=rotate]').click();
    const [cropped] = await Promise.all([requestFor(owner, path + '/assets'), reedit.locator('button[type=submit]').click()]);
    const updated = (await payload(cropped, 201)).asset.id;
    assert.notEqual(updated, media.cardSticker);
    media.cardSticker = updated;

    await openPanel('stickers', 'envelope-stickers');
    await cropFromPicker(owner, upload, { destination: 'library' });
    const library = owner.locator('dialog.creator-library');
    const stickerName = 'Hoa anh đào QA';
    await library.locator('#creator-library-name').fill(stickerName);
    const [savedSticker] = await Promise.all([requestFor(owner, '/designs/creator/assets'), library.locator('[data-library-form] button[type=submit]').click()]);
    const { asset: privateSticker } = await payload(savedSticker, 200);
    assert(privateSticker.id);
    const selectSticker = library.locator('.creator-sticker').filter({ hasText: stickerName }).locator('[data-library=pick]');
    const [envelopeUpload] = await Promise.all([requestFor(owner, `${path}/assets`), selectSticker.click()]);
    media.envelopeSticker = (await payload(envelopeUpload, 201)).asset.id;
    await library.waitFor({ state: 'detached' });

    await openPanel('items');
    media.photo = await addDesignAsset(panel.getByRole('button', { name: 'Tải ảnh đính kèm', exact: true }));
    await openPanel('items', 'items');
    await panel.getByRole('button', { name: 'Thêm sticker', exact: true }).click();
    media.itemSticker = await addDesignAsset(upload);
    await owner.locator('.editor-save-status[data-tone=saved]').waitFor();

    function assertSaved(saved) {
      const model = saved.document.cardStudio;
      for (const [, , key] of surfaces) {
        const entry = model[key];
        assert.equal(entry?.assetId, media[key], key);
        if (key === 'backgroundEffect') {
          assert.equal(entry.imageSize, 60);
          assert.equal(entry.motion, 'float');
          assert.deepEqual(entry.frameDelays, [150,200,250]);
          assert.equal(entry.frameSpeed, 1.5);
        } else {
          assert.deepEqual([entry.imageOpacity, entry.imageZoom, entry.focusX, entry.focusY], [72, 1.43, .35, .65], key);
        }
      }
      assert(model.card.elements.some(element => element.props.assetId === media.cardSticker));
      assert(model.envelope.stickers.some(element => element.props.assetId === media.envelopeSticker));
      assert.equal(model.items.sticker?.assetId, media.itemSticker);
      assert.equal(model.items.photo?.assetId, media.photo);
      const declared = new Set(saved.document.assets.map(asset => asset.assetId));
      for (const assetId of Object.values(media)) assert(declared.has(assetId), `Missing attachment ${assetId}`);
      assert(!declared.has(privateSticker.id), 'The private library ID must not appear in the draft assets');
    }
    assertSaved((await call(a, path)).design);
    await owner.reload({ waitUntil: 'domcontentloaded' });
    await openPanel('stickers', 'envelope-stickers');
    await owner.setViewportSize(mobile);
    await upload.waitFor();
    await panel.getByRole('button', { name: 'Sticker của tôi', exact: true }).waitFor();
    await panel.getByRole('button', { name: 'Sticker cộng đồng', exact: true }).waitFor();
    await panel.evaluate(body => { body.scrollTop = 0; });
    await layout(owner);
    const metrics = await panel.evaluate(stickerMetrics);
    const contained = (rect, viewport) => rect.top >= viewport.top - 1 && rect.bottom <= viewport.bottom + 1;
    assert(metrics.overflow <= 1 && metrics.actions.length === 3 && metrics.first.length === 3
      && [...metrics.actions, ...metrics.first].every(rect => rect.height >= 44 && contained(rect, metrics.body)),
    'Mobile actions and first category row must be visible: ' + JSON.stringify(metrics));
    await shot(owner, 'sticker-mobile');
    await panel.evaluate(body => { body.scrollTop = 155; });
    await layout(owner);
    const sticky = await panel.evaluate(stickerMetrics);
    assert(sticky.scroll > 0 && sticky.actions.every(rect => contained(rect, sticky.body)), 'Sticker actions must remain visible while categories scroll');
    await shot(owner, 'sticker-sticky-mobile');
    assertSaved((await call(a, path)).design);

    await owner.setViewportSize(desktop);
    await action('preview').click();
    const preview = owner.getByRole('dialog').filter({ has: owner.locator('.cs-player') });
    await preview.locator(`.cs-env__back image[href$="/${media.envelope}"]`).waitFor({ state: 'attached' });
    await shot(owner, 'preview-desktop');
    await preview.locator('[data-editor-action=preview-close]').click();
    await action('publish').click();
    await confirmGiftAccess(owner);
    await owner.waitForURL(/\/success\//);
    const link = await owner.locator('#share-link').inputValue();
    assert.equal(new URL(link).origin, base.origin);

    const recipient = await open(mobile);
    const privateMedia = await recipient.request.get(`/api${path}/assets/${media.envelope}`);
    assert.equal(privateMedia.status(), 401, 'Recipient cannot access design-scoped media directly');
    assert.equal((await recipient.request.get(`/api/designs/creator/assets/${privateSticker.id}`)).status(), 401);
    await recipient.emulateMedia({ reducedMotion: 'no-preference' });
    await recipient.goto(link);
    const player = recipient.locator('.cs-player').first();
    await player.waitFor();
    const outside = player.locator(`.cs-env__back image[href*="/${media.envelope}"]`);
    await outside.waitFor({ state: 'attached' });
    const publicAsset = new URL(await outside.getAttribute('href'), base);
    assert.equal(publicAsset.origin, base.origin);
    assert.notEqual(publicAsset.pathname, `/api${path}/assets/${media.envelope}`);
    assert.equal((await recipient.request.get(publicAsset.href)).status(), 200, 'Recipient has the issued media URL');
    await player.locator('.cs-env__seal, .cs-env__open-surface').click();
    await player.locator('.cs-env__items.is-risen [data-item=photo]').waitFor({ state: 'attached' });
    const particle = player.locator('.cs-ambient__particle[data-effect="custom-image"] img').first();
    await particle.waitFor({ state: 'attached' });
    await particle.evaluate(img => img.decode());
    assert((await particle.getAttribute('src')).includes(media.backgroundEffect));
    assert.equal(await particle.evaluate(img => img.getAnimations()[0].playbackRate), 1.5);
    const positions = await particle.evaluate(img => {
      const animation = img.getAnimations()[0];
      animation.pause();
      return [0, 180, 400].map(time => {
        animation.currentTime = time;
        return globalThis.getComputedStyle(img).objectPosition;
      });
    });
    assert.equal(new Set(positions).size, 3);
    const toggle = player.locator('.cs-ambient-toggle');
    await toggle.click();
    await toggle.click();
    assert.equal(await particle.evaluate(img => img.getAnimations()[0].playState), 'running');
    await toggle.click();
    assert.equal(await particle.evaluate(img => img.getAnimations()[0].playState), 'paused');
    await toggle.click();
    await shot(recipient, 'recipient-mobile');
    assert.deepEqual(pageErrors, []);
    console.log('PASS Creator Studio media: upload/crop, five surfaces, sliders, private sticker library, items, sticky mobile picker, save/reload, preview, issued link and recipient media');
  } finally {
    await Promise.all(pages.map(page => page.close()));
  }
}
