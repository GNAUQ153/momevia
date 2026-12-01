import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { createHttpApp } from '../../src/server/app.mjs';
import { registrationConsent } from '../../web/js/shared/registration-consent.js';
import { clickEditorTool } from './editor-tools.mjs';

const templates = {
  'birthday-dinner': ['Birthday Dinner', true],
  'disco-birthday': ['Disco Birthday', true],
  'liquid-chrome': ['Liquid Chrome', true],
  'christmas-classic': ['Christmas Classic', false],
  'christmas-bow': ['Christmas Bow', false],
  'graduation-pink': ['Graduation Pink', false],
  'graduation-cap': ['Graduation Cap', false],
};
const baseline = process.argv.includes('--baseline');
const videoFixture = process.env.ORIGINAL_SEVEN_QA_VIDEO && path.resolve(process.env.ORIGINAL_SEVEN_QA_VIDEO);
const out = process.env.BROWSER_ARTIFACT_DIR && path.resolve(process.env.BROWSER_ARTIFACT_DIR);
const legacyId = 'mot-ky-niem';
const tempRoot = await fs.realpath(os.tmpdir());
const fixtureName = process.env.ORIGINAL_SEVEN_QA_FIXTURE;
const storage = fixtureName
  ? path.resolve(tempRoot, fixtureName)
  : await fs.mkdtemp(path.join(tempRoot, 'momevia-original-seven-'));
assert.equal(path.dirname(storage), tempRoot, 'Fixture must be a direct child of the OS temporary folder');
assert.match(path.basename(storage), /^momevia-original-seven-[a-z\d-]+$/i);
await fs.mkdir(storage, { recursive: true });
assert.equal(await fs.realpath(storage), storage, 'Fixture must use its own directory');
const isolation = path.join(storage, 'original-seven-fixture.json');
const fixture = await fs.readFile(isolation, 'utf8').then(JSON.parse).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});
if (!fixture) {
  assert.deepEqual(await fs.readdir(storage), [], 'Only an empty or previously marked QA directory is allowed');
}
assert(!baseline || !fixture, 'Use an empty fixture for the pre-change baseline');
const qaIdentity = fixture?.account ?? {
  email: `${randomUUID()}@example.test`,
  password: 'OriginalSevenFixture2026',
  name: 'Người gửi kiểm thử',
};
const secrets = fixture?.secrets ?? {
  jwtSecret: randomBytes(32).toString('hex'),
  internalKey: randomBytes(32).toString('hex'),
};
await fs.writeFile(isolation, JSON.stringify({ ...fixture, account: qaIdentity, secrets }));
if (out) await fs.mkdir(out, { recursive: true });

Object.assign(process.env, {
  NODE_ENV: 'test', MOMEVIA_DATA_DIR: storage,
  IDENTITY_STORAGE: 'json', CATALOG_STORAGE: 'json', CHECKOUT_STORAGE: 'json',
  GIFTS_STORAGE: 'json', SUPPORT_STORAGE: 'json', DESIGNS_STORAGE: 'json',
  MVP_JOURNEY_STORAGE: 'json', MVP_JOURNEY_ENABLED: 'false',
  PAYMENT_ENABLED: 'false', PAYMENT_LIVE_ENABLED: 'false', TEST_ACCOUNT_ENABLED: 'false',
  CANVAS_READ_ENABLED: 'true', CANVAS_EDIT_ENABLED: 'true', CANVAS_PUBLISH_ENABLED: 'true',
  CANVAS_LIBRARY_DATABASE: '', LOCAL_VIDEO_QA_ENABLED: String(Boolean(videoFixture)), SFX_CREATE_ENABLED: 'true',
});
const config = {
  ...secrets, baseUrl: 'http://127.0.0.1', demoEnabled: false, adminCode: '', testAccount: null,
  giftTtlDays: 365, googleId: '', googleSecret: '', zaloId: '', zaloSecret: '',
};
const app = await createHttpApp(config, { staticOptions: { preferSourceClient: true } });
await new Promise((resolve, reject) => {
  app.server.once('error', reject);
  app.server.listen(0, '127.0.0.1', resolve);
});
const base = config.baseUrl = `http://127.0.0.1:${app.server.address().port}`;
const report = [];
let browser;

const action = (page, key) => page.locator(`[data-editor-action="${key}"]`);
const field = (page, key) => page.locator(`[data-editor-field="${key}"]`);
const stage = host => host.locator('.gift-runtime-stage');
const screenshot = (page, name) => out && page.screenshot({ path: path.join(out, name + '.png') });
const endpoint = designId => `/api/designs/designs/${designId}`;

async function json(request, url, options = {}, expected = 200) {
  const response = await request.fetch(base + url, options);
  const payload = await response.json().catch(() => null);
  assert.equal(response.status(), expected, `${url}: ${JSON.stringify(payload)}`);
  return payload;
}

async function context(viewport, reducedMotion = 'reduce') {
  const ctx = await browser.newContext({ viewport, reducedMotion, locale: 'vi-VN', hasTouch: viewport.width <= 420 });
  await ctx.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  await ctx.addInitScript(() => globalThis.localStorage.setItem('momevia-locale', 'vi'));
  return ctx;
}

async function save(page) {
  await action(page, 'save').click();
  await page.locator('.editor-save-status').filter({ hasText: 'Đã lưu' }).waitFor();
}

async function publish(page, opened = false) {
  if (!opened) await action(page, 'preview').click();
  await action(page, 'preview-send').click();
  const access = page.getByRole('dialog', { name: 'Quyền truy cập món quà' });
  for (const [name, value] of Object.entries({ open: 'link', send: 'link', read: 'sender' })) {
    await field(access, name).selectOption(value);
  }
  await access.getByRole('button', { name: 'Xuất bản và lấy link' }).click();
  await page.waitForURL('**/success/*');
  return new URL(page.url()).pathname.split('/').at(-1);
}

async function catalog(page, id, title, capture = false) {
  await page.goto(base + '/explore');
  await page.locator('#catalog-grid [data-template-id]').first().waitFor();
  await page.locator('#template-search').fill(title);
  const entry = page.locator(`#catalog-grid [data-template-id="${id}"]`);
  assert.equal(await entry.locator('.template-card__price').getAttribute('data-price-tier'), 'free', id);
  if (capture) await screenshot(page, id + '-catalog');
  await entry.locator('.template-card__title').click();
  await page.waitForURL(`**/template/${id}`);
}

async function fillBindings(page, suffix, recipientName = 'Nguyễn Ánh Mai') {
  const bindings = { recipientName, senderName: 'Đặng Minh An', message: `Mừng ngày đặc biệt của bạn. ${suffix}` };
  for (const [key, value] of Object.entries(bindings)) {
    const input = field(page, 'binding.' + key);
    if (key === 'recipientName' && !await input.isVisible()) continue;
    await input.fill(value);
  }
  return bindings;
}

async function checkLegacy(page) {
  const data = await json(page.request, '/api/catalog/templates');
  const unrelated = data.templates.find(row => row.id === 'garden-tea');
  assert(unrelated && unrelated.price === 0);
  assert.equal(unrelated.scenes, 9);
  await page.goto(base + '/template/' + unrelated.id);
  await page.getByRole('button', { name: 'Xem thử' }).click();
  const preview = page.locator('dialog.template-preview-dialog[open]');
  const before = await stage(preview).getAttribute('aria-label');
  await clickElement(stage(preview), 'open-gift', true);
  await page.waitForFunction(old => {
    const current = globalThis.document.querySelector('dialog.template-preview-dialog[open] .gift-runtime-stage');
    return current && !current.inert && current.getAttribute('aria-label') !== old;
  }, before);
  await screenshot(page, 'unrelated-garden-tea-opened');
  await page.keyboard.press('Escape');
  if (fixture?.legacy) {
    const { design } = await json(page.request, endpoint(fixture.legacy.id));
    const { gift } = await json(page.request, '/api/gifts/gifts/' + fixture.legacy.slug);
    assert.deepEqual(design.document, fixture.legacy.doc, 'Pre-change saved draft');
    assert.deepEqual(gift.documentSnapshot, fixture.legacy.snapshot, 'Pre-change published snapshot');
    await page.goto(base + '/g/' + fixture.legacy.slug);
    await stage(page).getByRole('button', { name: 'Lật góc khung ảnh' }).click();
    await stage(page).getByText('Mừng ngày đặc biệt của bạn. Bản nháp cũ.', { exact: true }).waitFor();
    await screenshot(page, 'legacy-gift-opened');
    return { sameDraft: true, samePublishedSnapshot: true, unrelated: unrelated.id };
  }
  await page.goto(base + '/template/' + legacyId);
  await page.getByRole('link', { name: 'Dùng mẫu' }).click();
  await field(page, 'binding.senderName').waitFor();
  await fillBindings(page, 'Bản nháp cũ.');
  const id = new URL(page.url()).pathname.split('/').at(-1);
  await save(page);
  const { design } = await json(page.request, endpoint(id));
  const slug = await publish(page);
  const { gift } = await json(page.request, '/api/gifts/gifts/' + slug);
  const persisted = { id, slug, doc: design.document, snapshot: gift.documentSnapshot };
  await fs.writeFile(isolation, JSON.stringify({ account: qaIdentity, secrets, legacy: persisted }));
  await page.goto(base + '/g/' + slug);
  await stage(page).getByRole('button', { name: 'Lật góc khung ảnh' }).waitFor();
  await screenshot(page, 'legacy-gift-cover');
  return { baselineGift: true, unrelated: unrelated.id };
}

function element(host, id) {
  return host.locator(`[data-runtime-element="${id}"]`);
}

async function clickElement(host, id, keyboard = false) {
  const box = element(host, id);
  await box.waitFor();
  const internal = box.getByRole('button').first();
  const control = await internal.count() ? internal : box;
  const bounds = await control.boundingBox();
  assert(bounds?.width >= 24 && bounds?.height >= 24, `Touch target too small for ${id}: ${JSON.stringify(bounds)}`);
  if (keyboard) {
    await control.focus();
    await control.press('Enter');
  } else {
    await control.click();
  }
}

async function openCover(host, keyboard = false) {
  await stage(host).waitFor();
  await clickElement(stage(host), 'open-gift', keyboard);
  await element(stage(host), 'open-card').waitFor();
}

async function openAndCaptureBurst(page, name) {
  const collect = async () => {
    if (!out) return;
    await page.waitForFunction(() => {
      const particle = globalThis.document.querySelector('[data-studio-particles="burst"] .gift-studio-particle--burst');
      return particle && Number(globalThis.getComputedStyle(particle).opacity) > .2;
    });
    await screenshot(page,name);
  };
  await Promise.all([openCover(page),collect()]);
}

async function startMotionProbe(page) {
  await page.evaluate(() => {
    const stage = globalThis.document.querySelector('.gift-runtime-stage');
    const nodes = () => [...stage.querySelectorAll('[data-runtime-element="open-gift"], [data-runtime-element="open-gift"] *, .gift-studio-envelope-lift')];
    const identify = node => [node.tagName, node.getAttribute('class'), node.getAttribute('role')].join(':');
    const samples = [];
    let started = 0;
    const firstVisible = {};
    const host = stage.closest('.recipient-section') || stage.closest('.gift-runtime');
    let firstBurst;
    let frame;
    const clock = time => {
      if (started) {
        const moving = nodes().filter(node => node.getAnimations().some(animation => animation.playState === 'running'));
        if (moving.length) samples.push({ time, moving: moving.map(identify) });
        const particle = host.querySelector('[data-studio-particles="burst"] .gift-studio-particle--burst');
        if (firstBurst === undefined && particle && Number(globalThis.getComputedStyle(particle).opacity) > .08)
          firstBurst = Math.round(time - started);
        for (const node of stage.querySelectorAll('.gift-studio-envelope-lift')) {
          const item = ['card','music','album','video'].find(key => node.classList.contains('gift-stationery-item--' + key));
          if (item && !Object.hasOwn(firstVisible, item) && Number(globalThis.getComputedStyle(node).opacity) > .07)
            firstVisible[item] = Math.round(time - started);
        }
      }
      frame = globalThis.requestAnimationFrame(clock);
    };
    stage.addEventListener('click', () => { started = globalThis.performance.now(); }, { once: true, capture: true });
    frame = globalThis.requestAnimationFrame(clock);
    globalThis.stopOriginalMotionProbe = () => {
      globalThis.cancelAnimationFrame(frame);
      return { samples, firstVisible, firstBurst };
    };
  });
}

function checkStudioOpening({ samples, firstVisible, firstBurst }) {
  assert(samples.length > 1, 'Opening must paint a sequence of actual Chrome animation frames');
  assert(samples.some(frame => frame.moving.some(value => value.includes('gift-studio-envelope-lift'))), 'Item motion must run during opening');
  const times = ['card','music','album','video'].map(key => firstVisible[key]);
  assert(times.every(Number.isFinite) && times.every((time, i) => !i || time > times[i - 1]),
    'Card, record, album and video must become visible in order: ' + JSON.stringify(firstVisible));
  assert(firstBurst >= 650 && firstBurst < 1150, 'Burst became visible outside the opening interval: ' + firstBurst);
}

async function checkEnvelopeAtmosphere(page, id, mobile) {
  const host = page.locator('.recipient-section');
  if (!mobile) {
    const clipped = await stage(page).locator('[data-runtime-element="envelope-response"],[data-runtime-element="envelope-replay"]').evaluateAll(buttons =>
      buttons.filter(button => {
        const rect = button.getBoundingClientRect();
        const stageRect = button.closest('.gift-runtime-stage').getBoundingClientRect();
        return rect.bottom > Math.min(globalThis.innerHeight, stageRect.bottom) + 1;
      }).map(button => button.dataset.runtimeElement));
    assert.deepEqual(clipped, [], 'Opened-envelope buttons must fit under the preview');
  }
  const expectedBackdrop = id === 'birthday-dinner' ? 'gingham' : id === 'disco-birthday' ? 'spotlight' : 'wash';
  assert.equal(await host.getAttribute('data-studio-atmosphere'), expectedBackdrop);
  const backdrop = await host.evaluate(node => globalThis.getComputedStyle(node).backgroundImage);
  assert.match(backdrop, expectedBackdrop === 'gingham' ? /repeating-linear-gradient/ : /radial-gradient/);
  const fall = host.locator('[data-studio-particles="fall"]');
  const shape = id.startsWith('christmas') ? 'snow' : id === 'birthday-dinner' ? 'petal' : 'confetti';
  assert.equal(await fall.getAttribute('data-studio-particle-shape'), shape);
  const particles = fall.locator('.gift-studio-particle');
  assert.equal(await particles.count(), mobile ? 12 : 23);
  const animation = await particles.first().evaluate(node => {
    const [track] = node.getAnimations();
    return { infinite:track.effect.getTiming().iterations === Infinity, duration:track.effect.getTiming().duration };
  });
  assert(animation.infinite && animation.duration === 10000);
  const burst = host.locator('[data-studio-particles="burst"]');
  assert.equal(await burst.locator('.gift-studio-particle--burst').count(),58);
  assert.equal(await burst.locator('.gift-studio-particle--shower').count(),27);
  const music = element(stage(page), 'open-music');
  const video = element(stage(page), 'open-video');
  const musicArt = id === 'disco-birthday' ? 'cassette' : 'record';
  const videoArt = id === 'disco-birthday' ? 'camera' : id === 'birthday-dinner' ? 'bow' : 'film';
  assert.equal(await music.locator('[data-studio-media]').getAttribute('data-studio-media'),musicArt);
  assert.equal(await video.locator('[data-studio-media]').getAttribute('data-studio-media'),videoArt);
  if (musicArt === 'record') {
    assert(await music.locator('.gift-studio-record-image').evaluate(async img => { await img.decode(); return img.naturalWidth === 736; }));
  } else {
    assert.equal(await music.locator('.gift-studio-tape-reel').count(),2);
    assert.equal(await video.locator('.gift-studio-video-viewfinder').count(),1);
  }
  return { backdrop:expectedBackdrop, fall:shape, count:await particles.count(), music:musicArt, video:videoArt };
}

async function studioEnvelopeGeometry(page, min, max) {
  const art = page.locator('.gift-runtime-stage .gift-stationery-envelope > svg.gift-stationery-studio');
  const visual = await art.evaluate(svg => {
    const { x, y, width, height } = svg.getBoundingClientRect();
    const liner = svg.querySelector('pattern image')?.getAttribute('href');
    return { x, y, width, height, liner };
  });
  assert(visual.width >= min && visual.width <= max, 'Source-size envelope frame: ' + JSON.stringify(visual));
  assert(Math.abs(visual.width / visual.height - 600 / 560) < .01);
  assert.match(visual.liner, /studio-liner\.svg$/);
  return visual;
}

async function readDesign(page) {
  const id = new URL(page.url()).pathname.split('/').at(-1);
  return (await json(page.request, endpoint(id))).design;
}

async function selectLayer(page, doc, model) {
  const scene = doc.scenes.find(row => row.elementIds.includes(model.id));
  assert(scene, 'Editable element must belong to a scene');
  await action(page, 'scene-select').and(page.locator(`[data-id="${scene.id}"]`)).click();
  await page.locator('[data-tab="layers"]').click();
  await page.locator(`.editor-layers [data-id="${model.id}"]`).click();
}

async function modifyLayout(page, design, label, { titleId, attachPhoto, attachAlbum, attachPlayback }) {
  const cardTitle = design.document.elements.find(model => model.id === titleId);
  assert.equal(cardTitle?.type, 'text', 'The headline is an editable text layer');
  await clickEditorTool(page, 'toggle-mode');
  await selectLayer(page, design.document, cardTitle);
  if (!cardTitle.props.textBinding) {
    await action(page, 'inline-text').click();
    const inline = page.locator('.editor-artboard').getByRole('textbox', { name: 'Chữ trên thiệp' });
    await inline.fill(label);
    await inline.press('Control+Enter');
    await page.locator('.editor-artboard').getByText(label, { exact: true }).waitFor();
    await selectLayer(page, design.document, cardTitle);
  }
  const geometry = page.locator('.editor-geometry');
  if (!await field(page, 'layout.x').isVisible()) await geometry.locator('summary').click();
  const xInput = field(page, 'layout.x');
  const x = Number(await xInput.inputValue()) + 4;
  await xInput.fill(String(x));
  await xInput.press('Tab');
  const opacity = field(page, 'element.opacity');
  await opacity.fill('9');
  await opacity.press('Tab');
  const photo = design.document.elements.find(model => model.id === 'card-photo');
  let media;
  const syntheticPhoto = async () => ({
    name: 'synthetic-portrait.png', mimeType: 'image/png',
    buffer: await sharp({ create: { width: 160, height: 220, channels: 3, background: '#348480' } }).png().toBuffer(),
  });
  if (attachPhoto) {
    assert.equal(photo?.type, 'image', 'The card image is a selectable image layer');
    await selectLayer(page, design.document, photo);
    const uploaded = page.waitForResponse(res => res.url().endsWith('/assets') && res.request().method() === 'POST');
    await field(page, 'upload').setInputFiles(await syntheticPhoto());
    const response = await uploaded;
    assert.equal(response.status(), 201);
    media = (await response.json()).asset.id;
    const layer = page.locator(`.editor-artboard [data-element-id="${photo.id}"] img`);
    await layer.waitFor();
    const decorative = field(page, 'accessibility.decorative');
    if (await decorative.isChecked()) await decorative.uncheck();
    await field(page, 'accessibility.alt').fill('Chân dung tổng hợp cho kiểm thử');
    await field(page, 'props.fit').selectOption('contain');
    assert.equal(await layer.evaluate(node => node.style.objectFit), 'contain');
  }
  const album = design.document.elements.find(model => model.id === 'letter-album');
  const slot = album?.props.photos?.[0];
  let albumMedia;
  if (attachAlbum) {
    assert(slot, 'The album has an independently selectable photo slot');
    await selectLayer(page, design.document, album);
    const uploaded = page.waitForResponse(res => res.url().endsWith('/assets') && res.request().method() === 'POST');
    await field(page, 'upload').and(page.locator(`[data-slot="${slot.id}"]`)).setInputFiles(await syntheticPhoto());
    const response = await uploaded;
    assert.equal(response.status(), 201);
    albumMedia = (await response.json()).asset.id;
    await field(page, `slot.${slot.id}.alt`).fill('Ảnh album tổng hợp cho kiểm thử');
  }
  let videoAssetId;
  if (attachPlayback) {
    const audio = design.document.elements.find(model => model.id === 'letter-audio');
    await selectLayer(page, design.document, audio);
    await page.locator('.editor-inspector [data-editor-action="sound-picker"]').click();
    const sound = page.locator('.sfx-dialog');
    await sound.locator('[data-sfx-id="warm-ending"]').getByRole('button', { name: /^Chọn / }).click();
    await sound.getByRole('button', { name: 'Áp dụng', exact: true }).click();
    const video = design.document.elements.find(model => model.id === 'letter-video');
    await selectLayer(page, design.document, video);
    const uploaded = page.waitForResponse(res => res.url().endsWith('/video') && res.request().method() === 'POST');
    await field(page, 'local-video-upload').setInputFiles(videoFixture);
    const response = await uploaded;
    assert.equal(response.status(), 201);
    videoAssetId = (await response.json()).asset.id;
  }
  await save(page);
  const saved = await readDesign(page);
  const editedTitle = saved.document.elements.find(model => model.id === titleId);
  if (cardTitle.props.textBinding) assert.equal(editedTitle.props.textBinding, cardTitle.props.textBinding);
  else assert.equal(editedTitle.props.text, label);
  assert.equal(editedTitle.layout.x, x);
  assert.equal(editedTitle.opacity, .91);
  if (media) {
    const editedPhoto = saved.document.elements.find(model => model.id === photo.id);
    assert.equal(editedPhoto.props.assetId, media);
    assert.equal(editedPhoto.props.fit, 'contain');
    assert.equal(editedPhoto.accessibility.alt, 'Chân dung tổng hợp cho kiểm thử');
  }
  if (albumMedia) {
    const edited = saved.document.elements.find(model => model.id === album.id).props.photos.find(photo => photo.id === slot.id);
    assert.equal(edited.assetId, albumMedia);
    assert.equal(edited.alt, 'Ảnh album tổng hợp cho kiểm thử');
  }
  if (videoAssetId) {
    assert.equal(saved.document.elements.find(model => model.id === 'letter-video').props.videoAssetId, videoAssetId);
    assert.equal(saved.document.elements.find(model => model.id === 'letter-audio').sound?.id, 'warm-ending');
  }
  await page.reload();
  await field(page, 'binding.senderName').waitFor();
  assert.deepEqual((await readDesign(page)).document, saved.document, 'Reload must preserve the exact normalized Canvas document');
  if (!await action(page, 'preview').isVisible() || !await page.locator('.editor-workspace.is-quick').count()) {
    await clickEditorTool(page, 'toggle-mode');
  }
  return { saved, media, albumMedia, videoAssetId };
}

async function startInvitation(page) {
  const enabled = field(page, 'invitation.enabled');
  await enabled.check();
  const date = new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 16);
  await field(page, 'invitation.zone').selectOption('UTC');
  await field(page, 'invitation.date').fill(date);
  await field(page, 'invitation.venue').fill('Nhà văn hóa Hoa Bằng Lăng, 25 An Bình');
  await field(page, 'invitation.venue').press('Tab');
  await page.locator('[name="recipient-mode"][value="self"]').check();
}

async function recipientNameGate(page, name) {
  const input = page.getByLabel('Tên bạn muốn ghi trên thiệp');
  await input.fill(name);
  await page.getByRole('button', { name: 'Mở thiệp', exact: true }).click();
}

async function viewportCheck(page, scene) {
  const metrics = await stage(page).evaluate(node => {
    const rect = node.getBoundingClientRect();
    const doc = node.ownerDocument.documentElement;
    const view = node.ownerDocument.defaultView;
    const scroll = { x: doc.scrollWidth, y: doc.scrollHeight };
    return { viewport: [view.innerWidth, view.innerHeight], stage: [rect.width, rect.height], scroll };
  });
  assert(metrics.scroll.x <= metrics.viewport[0] + 1, `${scene} has horizontal overflow: ${JSON.stringify(metrics)}`);
  return metrics;
}

async function cardTextOverlaps(page) {
  return stage(page).evaluate(stageNode => {
    const doc = stageNode.ownerDocument;
    const copy = [...stageNode.querySelectorAll('.gift-runtime-text[data-runtime-element]')]
      .filter(node => node.checkVisibility() && node.textContent.trim())
      .map(node => {
        const range = doc.createRange();
        range.selectNodeContents(node);
        return { id: node.dataset.runtimeElement, rectangles: [...range.getClientRects()] };
      });
    const overlaps = [];
    for (const [index, first] of copy.entries()) {
      for (const second of copy.slice(index + 1)) {
        let area = 0;
        for (const a of first.rectangles) {
          for (const b of second.rectangles) {
            const width = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
            const height = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
            area = Math.max(area, width * height);
          }
        }
        if (area >= 50) overlaps.push({ elements: [first.id, second.id], area: Math.round(area) });
      }
    }
    return overlaps;
  });
}

async function expectText(host, id, expected) {
  const node = element(host, id);
  await node.waitFor();
  assert.equal((await node.innerText()).trim(), expected);
}

async function verifyHeartCrop(image, name) {
  const frame = image.locator('xpath=..');
  const mask = await frame.evaluate(node => node.ownerDocument.defaultView.getComputedStyle(node).maskImage);
  assert.match(mask, /chrome-heart-mask/i);
  const png = await frame.screenshot({ ...(out ? { path: path.join(out, name + '.png') } : {}) });
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const runs = [];
  for (let y = 0; y < info.height; y++) {
    let width = 0;
    for (let x = 0; x < info.width; x++) {
      const pixel = (y * info.width + x) * info.channels;
      if (Math.abs(data[pixel] - 52) < 6 && Math.abs(data[pixel + 1] - 132) < 6 &&
          Math.abs(data[pixel + 2] - 128) < 6) width++;
    }
    if (width) runs.push(width);
  }
  assert(runs.length > info.height * .35, 'Published replacement color is visible inside the photo mask');
  const wide = Math.max(...runs);
  const tip = runs[Math.floor(runs.length * .88)];
  assert(wide > info.width * .35 && tip < wide * .75, 'The rendered heart has a tapered tip rather than a rectangular photo');
  return { width: info.width, height: info.height, widestColoredRow: wide, nearTipColoredRow: tip };
}

async function checkInvitationChapters(page, id, key, mobile) {
  const viewport = stage(page);
  const list = viewport.locator('[data-invitation-chapter]');
  const isBirthday = id === 'birthday-dinner';
  assert.deepEqual(await list.evaluateAll(nodes=>nodes.map(n=>n.dataset.invitationChapter)),
    ['music',isBirthday?'birthday-card':'card','event','album','video','response']);
  assert(await viewport.evaluate(node=>node.scrollHeight > node.clientHeight * 2 && node.scrollWidth <= node.clientWidth + 1));
  const before = await viewport.evaluate(n=>n.scrollTop);
  const box = await viewport.boundingBox();
  if (mobile) {
    const session = await page.context().newCDPSession(page);
    try {
      const x = box.x + box.width / 2, start = box.y + box.height * .72;
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:start}]});
      for (let i=1; i<=7; i++)
        await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:start-i*box.height*.07}]});
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    } finally {await session.detach();}
  } else {
    await page.mouse.move(box.x+box.width/2,box.y+box.height*.65);
    await page.mouse.wheel(0,Math.round(box.height*.56));
  }
  await page.waitForFunction(y=>globalThis.document.querySelector('.gift-runtime-stage').scrollTop > y+60,before);
  const paper = element(viewport,'card-paper');
  const type = viewport.locator('[data-invitation-card-layout]');
  if (isBirthday) {
    assert.equal(await type.getAttribute('data-invitation-card-layout'),mobile?'portrait':'landscape');
    const {width,height}=await paper.boundingBox();
    if (mobile) assert(height > width*1.2);
    else {
      assert(Math.abs(width/height-1.65)<.05);
      assert((await element(viewport,'card-title').boundingBox()).x < (await element(viewport,'dinner-illustration').boundingBox()).x);
    }
  }
  const chapter = list.nth(1);
  await chapter.evaluate(node=>node.scrollIntoView({behavior:'instant',block:'start'}));
  await screenshot(page,key+(mobile?'-chapters-mobile':'-chapters-desktop'));
  await viewport.locator('.gift-invitation-return').click();
  await page.waitForFunction(()=>globalThis.document.querySelector('.gift-runtime-stage').scrollTop < 3);
  return {chapters:await list.count(), layout:isBirthday?(mobile?'portrait':'landscape'):'portrait'};
}

async function deliverRsvp(page, message) {
  const recipient = stage(page);
  await expectText(recipient, 'event-location', 'Nhà văn hóa Hoa Bằng Lăng, 25 An Bình');
  await clickElement(recipient, 'to-event');
  await expectText(recipient, 'event-message', message);
  const attendance = element(recipient, 'event-response');
  await attendance.waitFor({ state: 'attached' });
  if (await attendance.isVisible()) await clickElement(recipient, 'event-response');
  else {
    const name = (await attendance.getAttribute('aria-label')) ?? (await attendance.textContent()).trim();
    await page.locator('.recipient-event-actions').getByRole('button', { name, exact: true }).click();
  }
  await element(recipient, 'reply-card').waitFor({ state: 'attached' });
  const showRsvp = page.locator('[data-show-rsvp]');
  let card = element(recipient, 'reply-card');
  if (await showRsvp.isVisible()) {
    await showRsvp.click();
    card = page.locator('dialog.recipient-event-step[open]');
  }
  await card.locator('button[data-party-step="1"]').click();
  const next = card.getByRole('button', { name: 'Phần tiếp theo' });
  if (await next.isVisible()) await next.click();
  await card.locator('textarea[name="note"]').fill('Hẹn gặp ở buổi tiệc.');
  const posted = page.waitForResponse(res => res.url().includes('/rsvp') && res.request().method() === 'POST');
  await card.locator('button[name="status"][value="attending"]').click();
  const response = await posted;
  assert.equal(response.status(), 200);
  const { rsvp } = await response.json();
  assert.equal(rsvp.status, 'attending');
  assert.equal(rsvp.partySize, 2);
  assert.equal(rsvp.note, 'Hẹn gặp ở buổi tiệc.');
}

async function runTemplate(page, id, title, greeting, suffix = '') {
  const invitation = suffix ? suffix === '-invitation' : !greeting;
  const key = id + suffix;
  const label = `Mừng ngày của bạn · ${title}`;
  const titleId = id === 'christmas-bow' && !invitation ? 'card-greeting-title' : 'card-title';
  const milestones = [];
  const observations = {};
  try {
    await catalog(page, id, title, !suffix);
    milestones.push('catalog');
    await page.getByRole('button', { name: 'Xem thử' }).click();
    const catalogPreview = page.locator('dialog.template-preview-dialog[open]');
    await openCover(catalogPreview, true);
    await screenshot(page, key + '-catalog-open');
    await page.keyboard.press('Escape');
    await catalogPreview.waitFor({ state: 'hidden' });
    milestones.push('catalog keyboard open');
    await page.getByRole('link', { name: 'Dùng mẫu' }).click();
    await field(page, 'binding.senderName').waitFor();
    if (invitation) await startInvitation(page);
    else if (suffix === '-greeting') await field(page, 'invitation.enabled').uncheck();
    const bindings = await fillBindings(page, title, id === 'liquid-chrome' ? label : undefined);
    await save(page);
    const initial = await readDesign(page);
    assert.equal(initial.source.templateId, id, 'The draft is tied to its catalog source');
    assert.equal(Boolean(initial.document.invitation), invitation, 'Catalog default and mode toggle');
    const hasPhoto = ['liquid-chrome', 'graduation-pink', 'disco-birthday'].includes(id);
    const { saved, media, albumMedia, videoAssetId } = await modifyLayout(page, initial, label, {
      titleId, attachPhoto: hasPhoto, attachAlbum: id === 'birthday-dinner' && !invitation,
      attachPlayback: Boolean(videoFixture) && id === 'birthday-dinner',
    });
    assert.equal(saved.document.bindings.message.value, bindings.message);
    milestones.push('editor changed visible text, position, opacity and eligible photo; reload round-trip');
    await screenshot(page, key + '-editor');
    await action(page, 'preview').click();
    const preview = page.locator('dialog.editor-preview-dialog[open]');
    await openCover(preview);
    await clickElement(stage(preview), 'open-card');
    if (id === 'liquid-chrome' && invitation) await element(stage(preview), titleId).waitFor();
    else await expectText(stage(preview), titleId, label);
    if (media) await element(stage(preview), 'card-photo').getByAltText('Chân dung tổng hợp cho kiểm thử').waitFor();
    await screenshot(page, key + '-preview-card');
    milestones.push('sender Preview shows saved personalized scene');
    const slug = await publish(page, true);
    milestones.push('published through UI');
    const receiver = await context({ width: 390, height: 844 }, 'no-preference');
    try {
      assert.deepEqual(await receiver.cookies(), [], 'Recipient starts without the sender session');
      const target = await receiver.newPage();
      if (videoAssetId) await target.addInitScript(() => {
        const prototype = globalThis.AudioBufferSourceNode.prototype;
        const start = prototype.start, stop = prototype.stop;
        globalThis.originalSevenAudioStarts = 0;
        globalThis.originalSevenAudioStops = 0;
        prototype.start = function (...args) {
          const result = start.apply(this, args);
          globalThis.originalSevenAudioStarts++;
          return result;
        };
        prototype.stop = function (...args) {
          const result = stop.apply(this, args);
          globalThis.originalSevenAudioStops++;
          return result;
        };
      });
      target.setDefaultTimeout(10_000);
      const errors = [];
      target.on('pageerror', error => errors.push(error.message));
      await target.goto(base + '/g/' + slug, {waitUntil:'domcontentloaded',timeout:25000});
      if (saved.document.personalization?.mode === 'self') await recipientNameGate(target, bindings.recipientName);
      await stage(target).waitFor();
      await target.setViewportSize({ width: 1440, height: 960 });
      await screenshot(target, key + '-recipient-cover-desktop');
      const desktop = await viewportCheck(target, key + ' desktop cover');
      desktop.envelope = await studioEnvelopeGeometry(target, 685, 729);
      assert.equal(await stage(target).locator('[data-invitation-chapter]').count(),0);
      await startMotionProbe(target);
      await openAndCaptureBurst(target, key + '-recipient-burst-desktop');
      desktop.motion = await target.evaluate(() => globalThis.stopOriginalMotionProbe());
      checkStudioOpening(desktop.motion);
      desktop.motion = { firstVisible:desktop.motion.firstVisible, firstBurst:desktop.motion.firstBurst, sampledFrames:desktop.motion.samples.length };
      desktop.atmosphere = await checkEnvelopeAtmosphere(target,id,false);
      desktop.openEnvelope = await studioEnvelopeGeometry(target, 685, 729);
      assert(Math.abs(desktop.envelope.y - desktop.openEnvelope.y) < 4, 'The envelope hinge must stay in position when open');
      await screenshot(target, key + '-recipient-open-envelope-desktop');
      if (invitation) desktop.chapters = await checkInvitationChapters(target,id,key,false);
      else assert.equal(await stage(target).locator('[data-invitation-chapter]').count(),0);
      await clickElement(stage(target), 'envelope-replay');
      await element(stage(target), 'open-gift').waitFor();
      await target.setViewportSize({ width: 390, height: 844 });
      await screenshot(target, key + '-recipient-cover');
      const cover = await viewportCheck(target, key + ' cover');
      cover.envelope = await studioEnvelopeGeometry(target, 315, 352);
      await startMotionProbe(target);
      await openAndCaptureBurst(target, key + '-recipient-burst');
      const openingMotion = await target.evaluate(() => globalThis.stopOriginalMotionProbe());
      checkStudioOpening(openingMotion);
      const motion = openingMotion.samples;
      cover.firstVisible = openingMotion.firstVisible;
      cover.firstBurst = openingMotion.firstBurst;
      cover.atmosphere = await checkEnvelopeAtmosphere(target,id,true);
      cover.openEnvelope = await studioEnvelopeGeometry(target, 315, 352);
      await screenshot(target, key + '-recipient-open-envelope');
      const envelope = await viewportCheck(target, key + ' envelope');
      if (invitation) cover.chapters = await checkInvitationChapters(target,id,key,true);
      else assert.equal(await stage(target).locator('[data-invitation-chapter]').count(),0);
      if (id === 'birthday-dinner' && suffix === '') {
        await target.emulateMedia({ reducedMotion:'reduce' });
        await target.locator('[data-studio-particles]').first().waitFor({ state:'detached' });
        await target.emulateMedia({ reducedMotion:'no-preference' });
        await target.locator('[data-studio-particles="fall"]').waitFor();
      }
      for (const [scene, control] of [['video', 'video'], ['music', '[data-runtime-element="letter-audio"]']]) {
        const item = element(stage(target), 'open-' + scene);
        if (videoAssetId) await item.waitFor();
        else if (!await item.isVisible()) continue;
        await clickElement(stage(target), 'open-' + scene);
        await element(stage(target), scene + '-back').waitFor();
        if (invitation) assert.equal(await target.locator('[data-studio-particles="fall"]').count(),1,'The scrollable invitation shares the atmosphere');
        else assert.equal(await target.locator('[data-studio-particles]').count(),0,'Leaving the envelope clears the particle layers');
        if (!videoAssetId) {
          assert.equal(await stage(target).locator(control).count(), 0, `Empty ${scene} must not offer playback`);
        } else if (scene === 'music') {
          const before = await target.evaluate(() => globalThis.originalSevenAudioStarts);
          const track = element(stage(target), 'letter-audio');
          assert.equal(await track.getAttribute('aria-pressed'), 'false');
          await clickElement(stage(target), 'letter-audio');
          await target.waitForFunction(count => globalThis.originalSevenAudioStarts > count, before);
          assert.equal(await track.getAttribute('aria-pressed'), 'true');
          const stopped = await target.evaluate(() => globalThis.originalSevenAudioStops);
          await clickElement(stage(target), 'letter-audio');
          assert.equal(await track.getAttribute('aria-pressed'), 'false');
          assert(await target.evaluate(count => globalThis.originalSevenAudioStops > count, stopped));
          milestones.push('sound clip assigned in Canvas plays and stops on recipient activation');
        } else {
          await stage(target).locator('video').waitFor();
          await target.waitForFunction(() => globalThis.document.querySelector('video')?.readyState >= 2);
          assert(await stage(target).locator('video').evaluate(video => video.paused), 'Optional clip must wait for its playback gesture');
          await stage(target).locator('video').press('Space');
          await target.waitForFunction(() => globalThis.document.querySelector('video')?.currentTime > .2);
          milestones.push('uploaded local WebM plays after recipient activation');
        }
        if (videoAssetId) await screenshot(target, key + '-recipient-' + scene);
        await clickElement(stage(target), scene + '-back');
        await element(stage(target), 'open-card').waitFor();
      }
      if (albumMedia) {
        await clickElement(stage(target), 'open-album');
        const albumImage = element(stage(target), 'letter-album').getByAltText('Ảnh album tổng hợp cho kiểm thử');
        await albumImage.waitFor();
        await screenshot(target, key + '-recipient-album');
        const back = saved.document.elements.find(model => saved.document.scenes.find(scene => scene.id === 'scene-album')?.elementIds.includes(model.id) &&
          model.actions?.some(action => action.targetSceneId === 'scene-envelope'));
        assert(back, 'The album has a visible route back to its envelope');
        await clickElement(stage(target), back.id);
        milestones.push('uploaded album photo appears when opened by the recipient');
      }
      await clickElement(stage(target), 'open-card');
      await expectText(stage(target), titleId, id === 'liquid-chrome' && invitation ? 'Gửi ' + label : label);
      if (!invitation) await expectText(stage(target), 'card-message', bindings.message);
      if (media) {
        const image = element(stage(target), 'card-photo').getByAltText('Chân dung tổng hợp cho kiểm thử');
        await image.waitFor();
        assert(await image.evaluate(img => img.complete && img.naturalWidth > 0), 'Published image is accessible anonymously');
        assert.equal(await image.evaluate(img => img.style.objectFit), 'contain');
        if (id === 'liquid-chrome') {
          observations.heartCrop390 = await verifyHeartCrop(image, key + '-heart-crop-390');
          await target.setViewportSize({ width: 1440, height: 960 });
          await screenshot(target, key + '-recipient-card-desktop');
          observations.heartCrop1440 = await verifyHeartCrop(image, key + '-heart-crop-1440');
          await target.setViewportSize({ width: 390, height: 844 });
        }
      }
      await screenshot(target, key + '-recipient-card');
      const card = await viewportCheck(target, key + ' card');
      observations.cardTextOverlap390 = await cardTextOverlaps(target);
      await target.setViewportSize({ width: 320, height: 720 });
      await screenshot(target, key + '-recipient-card-320');
      const compact = await viewportCheck(target, key + ' narrow card');
      observations.cardTextOverlap320 = await cardTextOverlaps(target);
      await target.setViewportSize({ width: 390, height: 844 });
      milestones.push('fresh anonymous mobile browser opens envelope and sees personalized card');
      if (invitation) {
        await deliverRsvp(target, bindings.message);
        const { recipients } = await json(page.request, `/api/gifts/gifts/mine/${slug}/recipients`);
        assert.equal(recipients.find(row => row.name === bindings.recipientName)?.rsvp.status, 'attending');
        await screenshot(target, key + '-recipient-rsvp');
        milestones.push('real fixture RSVP submitted and visible in sender results');
      } else {
        await clickElement(stage(target), 'to-response');
        await element(stage(target), 'reply-message').waitFor();
        const launch = target.getByRole('button', { name: 'Viết lời hồi đáp' });
        let reply = element(stage(target), 'reply-message').locator('form:visible');
        if (await launch.isVisible()) {
          await launch.click();
          reply = target.locator('dialog[open]').locator('form:visible');
        }
        await reply.locator('textarea').fill('Cảm ơn vì lời chúc!');
        const posted = target.waitForResponse(res => new URL(res.url()).pathname.endsWith('/replies') && res.request().method() === 'POST');
        await reply.locator('button[type="submit"]').click();
        assert.equal((await posted).status(), 201);
        milestones.push('greeting recipient submits a reply without an RSVP form');
      }
      assert.deepEqual(errors, [], 'Unexpected recipient browser errors');
      report.push({ template: key, milestones, observations, motion: { sampledFrames: motion.length, moving: [...new Set(motion.flatMap(frame => frame.moving))] }, viewport: { desktop, cover, envelope, card, compact } });
      console.log('PASS', key, milestones.at(-1));
    } catch (error) {
      const target = receiver.pages()[0];
      if (target) await screenshot(target, key + '-recipient-failure');
      throw error;
    } finally {
      await receiver.close();
    }
  } catch (error) {
    report.push({ template: key, milestones, observations, failure: error.message });
    console.log('FAIL', key, milestones.at(-1) || 'catalog', error.message);
    await screenshot(page, key + '-failure');
    throw error;
  }
}

async function run() {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  report.push({ chrome: browser.version(), storage: 'isolated JSON profile', browserViewport: 'emulated' });
  const sender = await context({ width: 1440, height: 960 });
  const page = await sender.newPage();
  page.setDefaultTimeout(10_000);
  if (!fixture) {
    await json(sender.request, '/api/auth/register', {
      method: 'POST',
      data: { ...qaIdentity, confirmPassword: qaIdentity.password, consent: registrationConsent(true, true) },
    }, 201);
  } else {
    const { email, password } = qaIdentity;
    await json(sender.request, '/api/auth/login', { method: 'POST', data: { email, password } });
  }
  const { templates: rows } = await json(sender.request, '/api/catalog/templates');
  report.push({ catalog: rows.filter(row => Object.hasOwn(templates, row.id)).map(({ id, title, price }) => ({ id, title, price })) });
  if (baseline) {
    const present = rows.map(row => row.id).filter(id => Object.hasOwn(templates, id));
    assert.deepEqual(present, [], 'The new catalog IDs should be absent from the old checkout');
    report.push({ baseline: true, catalogIdsPresent: present });
  }
  report.push({ legacy: await checkLegacy(page) });
  if (baseline || process.argv.includes('--legacy-only')) return;
  const only = process.env.ORIGINAL_SEVEN_QA_ONLY;
  const alternateOnly = process.argv.includes('--alternate-only');
  const failures = [];
  for (const [id, [title, greeting]] of Object.entries(templates)) {
    if (only && !only.split(',').includes(id)) continue;
    if (!alternateOnly) {
      try { await runTemplate(page, id, title, greeting); }
      catch (error) { failures.push(error); }
    }
    try { await runTemplate(page, id, title, greeting, greeting ? '-invitation' : '-greeting'); }
    catch (error) { failures.push(error); }
  }
  if (failures.length) throw new AggregateError(failures, 'One or more original templates failed in Chrome');
}

try {
  await run();
} catch (error) {
  report.push({ error: error.stack });
  throw error;
} finally {
  if (out) await fs.writeFile(path.join(out, baseline ? 'baseline.json' : 'chrome-journeys.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  await browser?.close();
  await new Promise(resolve => app.server.close(resolve));
  await app.close();
  if (!fixtureName) await fs.rm(storage, { recursive: true, force: true });
}
