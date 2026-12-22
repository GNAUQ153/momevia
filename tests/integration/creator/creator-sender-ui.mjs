import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const viewport = { width: 1440, height: 900 };
const sizes = [[1440,900], [1024,768], [768,1024], [390,844], [360,800], [320,680], [844,390]];
const labels = { vi: ['Xem trước', 'Công khai mẫu', 'Gửi thiệp'], en: ['Preview', 'Publish template', 'Send card'] };
const actions = ['preview', 'publish-template', 'publish'];
const creatorPath = '/designs/creator';
const assetPath = creatorPath + '/assets';
const title = 'Thiệp kiểm thử giao diện với tiêu đề dài và nội dung riêng được giữ qua từng thao tác';
const dir = resolve(tmpdir());
const port = Number(process.env.QA_PORT || 45466);
const shots = process.env.QA_SHOTS;
assert(!existsSync('.env') && !existsSync('.env.local'), 'Use a QA copy without environment files');
assert(Number.isInteger(port) && port > 1024 && port <= 65535 && port !== 4100);
const baseURL = 'http://127.0.0.1:' + port;

for (const name of Object.keys(process.env)) {
  if (!/^(?:Path|SystemRoot|WinDir|ComSpec|PATHEXT|TMP|TEMP|LOCALAPPDATA|APPDATA|USERPROFILE|HOMEDRIVE|HOMEPATH|ProgramFiles.*|ProgramData|PUBLIC|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|OS|SystemDrive|USERNAME|USERDOMAIN|CommonProgramFiles.*|ALLUSERSPROFILE)$/i.test(name)) delete process.env[name];
}
const root = mkdtempSync(join(dir, 'momevia-sender-ui-'));
Object.assign(process.env, {
  NODE_ENV: 'test', PUBLIC_BASE_URL: baseURL, MOMEVIA_DATA_DIR: root,
  IDENTITY_STORAGE: 'json', DESIGNS_STORAGE: 'json', SUPPORT_STORAGE: 'json', GIFTS_STORAGE: 'json',
  JWT_SECRET: randomUUID(), INTERNAL_SERVICE_KEY: randomUUID(), DEMO_AUTH_ENABLED: 'true', DEMO_ADMIN_CODE: randomUUID(),
  PAYMENT_ENABLED: 'false', PAYMENT_LIVE_ENABLED: 'false', PASSWORD_BREACH_LOOKUP: 'false',
  CREATOR_PROFILES: 'true', CREATOR_ASSETS: 'true', COMMUNITY_PUBLISH: 'true',
});

async function call(context, path, data, status = 200) {
  const url = '/api' + path;
  const response = data === undefined ? await context.request.get(url)
    : await context.request.post(url, { data, headers: { origin: baseURL } });
  assert.equal(response.status(), status, path + ' ' + await response.text());
  return response.json();
}

function mutation(page, path) {
  return page.waitForResponse(response => new URL(response.url()).pathname === '/api' + path &&
    response.request().method() === 'POST');
}

function headerAction(page, action) {
  return page.locator(`.cs-topbar [data-editor-action="${action}"]`);
}

async function editorReady(page) {
  await page.locator('.cs-studio').waitFor();
  await page.locator('.editor-save-status[data-tone=saved]').waitFor();
}

async function settled(page) {
  await page.evaluate(async () => {
    await globalThis.document.fonts.ready;
    await new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)));
  });
}

const screenshot = (page, name) => shots && page.screenshot({ path: join(shots, 'sender-' + name + '.png') });

async function checkHeader(page, locale, mode, failures) {
  const theme = page.locator('.cs-topbar [data-action=toggle-color-mode]');
  if (await theme.getAttribute('aria-pressed') !== String(mode === 'dark')) await theme.click();
  await page.locator(`html[data-color-mode="${mode}"]`).waitFor({ state: 'attached' });
  assert.equal(await page.locator('html').getAttribute('lang'), locale);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await settled(page);
    const names = await page.locator('.cs-topbar__actions [data-editor-action]').evaluateAll(nodes =>
      nodes.map(node => [node.dataset.editorAction, node.getAttribute('aria-label') || node.textContent.trim()]));
    assert.deepEqual(names, actions.map((action, index) => [action, labels[locale][index]]));
    assert(await headerAction(page, 'publish').evaluate(button => button.classList.contains('is-primary')));
    const geometry = await page.locator('.cs-topbar').evaluate(bar => {
      const box = node => node?.getBoundingClientRect().toJSON();
      const actionBoxes = [...bar.querySelectorAll('.cs-topbar__actions button')].map(node => {
        const rect = box(node);
        const hit = globalThis.document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return { id: node.dataset.editorAction, rect, hit: node.contains(hit) };
      });
      return {
        bar: box(bar), body: globalThis.document.documentElement.scrollWidth, canvas: box(globalThis.document.querySelector('.cs-canvas')),
        inside: ['.brand', '.color-mode-toggle', '[data-editor-action="studio"]', '.editor-title', '.editor-save-status',
          '[data-editor-action="undo"]', '[data-editor-action="redo"]'].map(selector => [selector, box(bar.querySelector(selector))]),
        actionBoxes,
      };
    });
    const fits = box => box && box.width > 0 && box.height > 0 && box.left >= -1 && box.right <= width + 1 && box.bottom <= height + 1;
    if (geometry.body > width || !fits(geometry.bar) || !geometry.canvas?.width ||
      !geometry.inside.every(([, box]) => fits(box)) || !geometry.actionBoxes.every(({ rect, hit }) => hit && fits(rect))) {
      failures.push({ width, height, locale, mode, geometry });
    }
    if ((locale === 'vi' && mode === 'light') || (locale === 'en' && mode === 'dark') || [320,844].includes(width)) {
      await screenshot(page, `header-${width}x${height}-${locale}-${mode}`);
    }
  }
}

async function checkPrivateAnimation(page, library, guest, original) {
  const { design: source } = await call(page, original);
  const name = 'Hieu ung rieng';
  const delays = [150, 200, 250];
  const colors = [[246, 186, 41, 255], [200, 57, 117, 255], [130, 98, 202, 255]];
  const frames = colors.map(rgba => Buffer.alloc(96 * 96 * 4, Buffer.from(rgba)));
  const webp = await sharp(Buffer.concat(frames), { raw: { width: 96, height: 288, pageHeight: 96, channels: 4 } })
    .webp({ lossless: true, delay: delays, loop: 0 }).toBuffer();
  const form = library.locator('[data-library-form]');
  await form.locator('[name=mode]').selectOption('effect');
  await form.locator('[name=name]').fill(name);
  await form.locator('[name=file]').setInputFiles({ name: 'animation.webp', mimeType: 'image/webp', buffer: webp });
  const [stored] = await Promise.all([mutation(page, assetPath), form.locator('button[type=submit]').click()]);
  assert.equal(stored.status(), 200);
  const { asset } = await stored.json();
  assert.equal(asset.kind, 'effect');
  assert.deepEqual(asset.frameDelays, delays);
  await library.locator('[name=filter]').selectOption('effect');
  const effectCard = library.locator('.creator-sticker').filter({ has: page.getByRole('heading', { name, exact: true }) });
  const [download] = await Promise.all([page.waitForEvent('download'), effectCard.locator('a[download]').click()]);
  assert.equal(download.suggestedFilename(), name + '.webp');
  const animation = sharp(await download.path(), { animated: true });
  const { format, pages, width, pageHeight, delay } = await animation.metadata();
  assert.deepEqual({ format, pages, width, pageHeight, delay }, { format: 'webp', pages: 3, width: 96, pageHeight: 96, delay: delays });
  const rendered = await animation.ensureAlpha().raw().toBuffer();
  assert.deepEqual(colors.map((_, index) => [...rendered.subarray(index * 96 * 96 * 4, index * 96 * 96 * 4 + 4)]), colors);
  assert.equal((await guest.request.get('/api' + assetPath + '/' + asset.id + '/download')).status(), 401);
  await screenshot(page, 'library-animation');
  await library.locator('[data-library=close]').click();
  await library.waitFor({ state: 'detached' });

  const { design } = await call(page, '/designs/designs', {
    source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardMode: 'greeting', mutationId: randomUUID(),
  }, 201);
  const path = '/designs/designs/' + design.id;
  await page.goto('/design/' + design.id);
  await editorReady(page);
  const effects = page.locator('.cs-rail__item[data-tab=effects]');
  const surface = page.locator('[data-creator-surface=backgroundEffect]');
  await effects.click();
  await surface.getByRole('button', { name: 'Ảnh của tôi', exact: true }).click();
  const [attached, saved] = await Promise.all([
    mutation(page, path + '/assets'), mutation(page, path + '/save'), effectCard.locator('[data-library=pick]').click(),
  ]);
  assert.equal(attached.status(), 201);
  assert.equal(saved.status(), 200);
  const { asset: copy } = await attached.json();
  assert.notEqual(copy.id, asset.id);
  await library.waitFor({ state: 'detached' });
  await page.reload();
  await editorReady(page);
  if (await effects.getAttribute('aria-expanded') !== 'true') await effects.click();
  await surface.locator('.cs-creator-sample.cs-effect-frames').waitFor();
  const { design: savedDesign } = await call(page, path);
  assert.deepEqual(savedDesign.document.cardStudio.backgroundEffect.frameDelays, delays);
  assert.equal(savedDesign.document.cardStudio.backgroundEffect.assetId, copy.id);
  assert.deepEqual((await call(page, original)).design, source);
  await screenshot(page, 'second-draft-animation');
  await page.goto('/studio');
  console.log('PASS private animation studio upload, three frame/timing download, pick in another draft and reload');
}

async function run(page, senderId, admin, adminId, guest) {
  const current = await call(page, creatorPath + '/me');
  assert.equal(current.profile, null);
  assert.equal(current.canUsePersonalAssets, true);
  assert.equal(current.canPublish, false);
  const { design } = await call(page, '/designs/designs', {
    source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardMode: 'invitation', mutationId: randomUUID(),
  }, 201);
  const id = design.id;
  const designApi = '/designs/designs/' + id;
  const designUrl = '/design/' + id;
  const studio = design.document.cardStudio;
  studio.pages = [{ id: 'main', title: '', transition: 'fade' },
    { id: 'second', title: 'Trang thử thứ hai', transition: 'stack', card: { ...studio.card, elements: [] } }];
  await call(page, designApi + '/save', { document: design.document, title, mutationId: randomUUID(), expectedRevision: design.revision });
  const before = (await call(page, designApi)).design;
  await page.goto(designUrl);
  await editorReady(page);
  await page.locator('.cs-rail__item[data-tab=card]').click();
  const pageChip = page.locator('.cs-page-strip [data-page="page:second"]');
  await pageChip.click();
  assert.equal(await pageChip.getAttribute('aria-current'), 'page');
  const publish = headerAction(page, 'publish-template');
  await publish.press('Enter');
  const intent = page.getByRole('dialog', { name: 'Chia sẻ thiết kế của bạn với cộng đồng' });
  const register = intent.getByRole('link', { name: 'Đăng ký Creator miễn phí' });
  await register.waitFor();
  assert.equal(await register.getAttribute('href'), '/studio/creator');
  await screenshot(page, 'intent-vi');
  await page.keyboard.press('Escape');
  await intent.waitFor({ state: 'detached' });
  assert(await publish.evaluate(button => button === globalThis.document.activeElement), 'Escape restores focus');
  assert.equal(new URL(page.url()).pathname, designUrl);
  assert.equal(await pageChip.getAttribute('aria-current'), 'page');
  assert.equal(await page.locator('.editor-title').inputValue(), title);
  const after = (await call(page, designApi)).design;
  assert.equal(after.revision, before.revision);
  assert.deepEqual(after.document, before.document);
  console.log('PASS Sender can open Publish template and Escape keeps the same draft, page and focus');

  const failures = [];
  for (const mode of ['light', 'dark']) await checkHeader(page, 'vi', mode, failures);
  await page.setViewportSize(viewport);
  await page.goto('/studio');
  await page.getByRole('link', { name: 'Trở thành Creator', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Thư viện của tôi', exact: true }).click();
  const library = page.locator('dialog.creator-library');
  const form = library.locator('[data-library-form]');
  const newName = 'Anh thu nghiem';
  const renamed = 'Anh da doi ten';
  const collection = 'QA nhom anh';
  const png = await sharp({ create: { width: 64, height: 48, channels: 4, background: '#7f22cc80' } }).png().toBuffer();
  await form.locator('input[name=name]').fill(newName);
  await form.locator('input[name=file]').setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: png });
  const crop = page.locator('dialog.creator-image-editor');
  await crop.locator('button[type=submit]').click();
  await crop.waitFor({ state: 'detached' });
  const [upload] = await Promise.all([mutation(page, assetPath), form.locator('button[type=submit]').click()]);
  assert.equal(upload.status(), 200);
  const { asset } = await upload.json();
  const assetCard = library.locator('.creator-sticker').filter({ has: page.getByRole('heading', { name: newName, exact: true }) });
  await assetCard.locator('[data-library=rename]').click();
  const rename = library.locator('[data-library-metadata]');
  await rename.locator('[name=rename]').fill(renamed);
  await rename.locator('[name=renameCollection]').fill(collection);
  const [update] = await Promise.all([mutation(page, assetPath + '/' + asset.id + '/metadata'), rename.locator('button[type=submit]').click()]);
  assert.equal(update.status(), 200);
  const renamedCard = library.locator('.creator-sticker').filter({ has: page.getByRole('heading', { name: renamed, exact: true }) });
  await renamedCard.getByText(collection, { exact: false }).waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'), renamedCard.locator('a[download]').click()]);
  assert.equal(download.suggestedFilename(), renamed + '.png');
  const file = await download.path();
  const { format, width, height, hasAlpha } = await sharp(file).metadata();
  assert.deepEqual({ format, width, height, hasAlpha }, { format: 'png', width: 64, height: 48, hasAlpha: true });
  const rgba = await sharp(file).raw().toBuffer();
  assert.equal(rgba[3], 128);
  assert([127, 34, 204].every((channel, index) => Math.abs(rgba[index] - channel) <= 1));
  assert.equal((await guest.request.get('/api' + assetPath + '/' + asset.id + '/download')).status(), 401);
  assert.equal((await call(page, '/designs/community/stickers')).stickers.length, 0);
  await screenshot(page, 'library-renamed');
  await renamedCard.locator('[data-library=share]').click();
  await register.waitFor();
  await page.keyboard.press('Escape');
  await intent.waitFor({ state: 'detached' });
  await renamedCard.locator('[data-library=sell]').click();
  await register.waitFor();
  await page.keyboard.press('Escape');
  await intent.waitFor({ state: 'detached' });
  assert.equal(await renamedCard.count(), 1);
  console.log('PASS Sender private library upload, rename, valid PNG download, and Share/Sell invitations');
  await checkPrivateAnimation(page, library, guest, designApi);

  await page.locator('#site-header .nav-actions [data-locale-select]').selectOption('en');
  await page.locator('html[lang=en]').waitFor({ state: 'attached' });
  await page.goto(designUrl);
  await editorReady(page);
  for (const mode of ['light', 'dark']) await checkHeader(page, 'en', mode, failures);

  await call(page, creatorPath + '/profile', {
    expectedOwnerId: senderId, name: 'Creator QA', handle: 'creator-qa', expectedRevision: 0,
    bio: 'QA fixture', accepted: true, avatar: 'cat',
  });
  await call(admin, '/designs/admin/community/profile', {
    expectedOwnerId: adminId, userId: senderId, decision: 'approve', expectedRevision: 1, reason: 'QA',
  });
  await page.setViewportSize(viewport);
  const save = mutation(page, designApi + '/save');
  const latestTitle = title + ' · phiên bản mới';
  await page.locator('.editor-title').fill(latestTitle);
  await publish.click();
  const [saved] = await Promise.all([save, page.locator('dialog.creator-publication [data-work-form]').waitFor()]);
  assert.equal(saved.status(), 200);
  const prepared = page.locator('dialog.creator-publication');
  const draft = prepared.locator('select[name=designId]');
  assert.equal(await draft.inputValue(), id);
  assert(await draft.isDisabled());
  const latest = (await call(page, designApi)).design;
  assert.equal(latest.title, latestTitle);
  assert.match(await draft.locator('option:checked').textContent(), new RegExp('\\b' + latest.revision + '$'));
  assert.equal(await prepared.locator('[name=title]').inputValue(), '');
  assert.equal(new URL(page.url()).pathname, designUrl);
  assert.equal((await call(page, '/gifts/gifts/mine')).gifts.length, 0);
  assert.equal((await call(page, creatorPath + '/works')).works.length, 0);
  await screenshot(page, 'active-creator-form');
  await page.keyboard.press('Escape');
  await prepared.waitFor({ state: 'detached' });
  console.log('PASS same Sender after Creator approval prepares the latest saved draft inline without creating a gift or a work');

  assert.deepEqual(failures, [], 'Card Studio header geometry failed');
  console.log('PASS Card Studio action labels, order, hit targets and layout at seven viewports in VI/EN light/dark');
}

const { createHttpApp } = await import('../../../src/server/app.mjs');
let app, server, browser;
try {
  app = await createHttpApp();
  server = app.listen(port, '127.0.0.1');
  await once(server, 'listening');
  browser = await chromium.launch();
  const context = await browser.newContext({ baseURL, viewport, reducedMotion: 'reduce', colorScheme: 'light', acceptDownloads: true });
  await context.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
  const admin = await browser.newContext({ baseURL });
  const guest = await browser.newContext({ baseURL });
  const { user } = await call(context, '/auth/demo', { name: 'Sender QA', deviceId: randomUUID() });
  const { user: reviewer } = await call(admin, '/auth/demo-admin', { code: process.env.DEMO_ADMIN_CODE });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  await run(page, user.id, admin, reviewer.id, guest);
} finally {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  await app?.close();
  const child = relative(dir, root);
  assert(child.startsWith('momevia-sender-ui-') && !isAbsolute(child) && !child.includes(sep));
  rmSync(root, { recursive: true, force: true });
}
