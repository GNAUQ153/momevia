// Run from a fresh QA copy. The server never inherits a configured DB, proxy or provider.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import sharp from 'sharp';
import { chromium, request } from 'playwright';

assert(!existsSync('.env'), 'Use an isolated copy without .env');
const root = mkdtempSync(join(tmpdir(), 'momevia-creator-'));
for (const key of Object.keys(process.env)) {
  if (/^(?:MYSQL|.*_STORAGE|PAY|AUTH_|MVP_|MOMEVIA_|TEST_|GMAIL_|SUPPORT_|RECOVERY_|DEMO_|CANVAS_|CARD_|CREATOR_|COMMUNITY_|HTTPS?_|ALL_PROXY|GOOGLE_|ZALO_|RAILWAY|HOST$|PORT$)/i.test(key)) delete process.env[key];
}
const secret = () => randomBytes(32).toString('hex');
const port = Number(process.env.QA_PORT || 45422);
assert(port > 1024 && port <= 65535 && port !== 4100);
const baseURL = 'http://127.0.0.1:' + port;
Object.assign(process.env, {
  NODE_ENV: 'test', PUBLIC_BASE_URL: baseURL, MOMEVIA_DATA_DIR: root, IDENTITY_STORAGE: 'json',
  DESIGNS_STORAGE: 'json', SUPPORT_STORAGE: 'json', GIFTS_STORAGE: 'json',
  JWT_SECRET: secret(), INTERNAL_SERVICE_KEY: secret(), DEMO_AUTH_ENABLED: 'true', DEMO_ADMIN_CODE: secret(),
  PAYMENT_ENABLED: 'false', PAYMENT_LIVE_ENABLED: 'false', PASSWORD_BREACH_LOOKUP: 'false',
});
const { createHttpApp } = await import('../../../src/server/app.mjs');
const clients = [];
let app, server, browser;
async function stop() {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  await app?.close();
}
async function start(enabled, { assets = enabled } = {}) {
  await stop();
  process.env.CREATOR_PROFILES = String(enabled);
  process.env.CREATOR_ASSETS = String(assets);
  process.env.COMMUNITY_PUBLISH = String(enabled);
  app = await createHttpApp();
  server = app.listen(port, '127.0.0.1');
  await once(server, 'listening');
}
async function client() {
  const ctx = await request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL }, maxRedirects: 0 });
  clients.push(ctx);
  return ctx;
}
async function call(ctx, path, data, status = 200) {
  if (data && (path.startsWith('/designs/community/') || path.startsWith('/designs/creator/') || path.startsWith('/designs/admin/community/'))) {
    data = { expectedOwnerId: (await call(ctx, '/auth/me')).user?.id, ...data };
  }
  const response = data === undefined ? await ctx.get('/api' + path, { maxRetries: 1 }) : await ctx.post('/api' + path, { data });
  assert.equal(response.status(), status, path + ' ' + (await response.json()).code);
  return response.json();
}
async function sendGift(ctx, design) {
  const check = await call(ctx, '/designs/designs/' + design.id + '/preflight', { expectedRevision: design.revision });
  assert.equal(check.canPublish, true, JSON.stringify(check.blockers));
  const { gift } = await call(ctx, '/gifts/gifts/from-design', { designId: design.id, expectedRevision: design.revision,
    expectedDocumentHash: check.documentHash, idempotencyKey: randomUUID(), access: { open: 'link', send: 'link', read: 'link' } }, 201);
  return gift;
}
const mine = '/designs/creator/me', profile = '/designs/creator/profile', adminPath = '/designs/admin/community';
const form = { name: 'Mây Studio', handle: 'may-studio', bio: 'Hoa giấy', avatar: 'cat', accepted: true, expectedRevision: 0 };
const [guest, a, b, admin] = await Promise.all(Array.from({ length: 4 }, client));
try {
  await start(true);
  const { user } = await call(a, '/auth/demo', { name: 'Mây QA', deviceId: randomUUID() });
  const other = (await call(b, '/auth/demo', { name: 'An QA', deviceId: randomUUID() })).user;
  await call(admin, '/auth/demo-admin', { code: process.env.DEMO_ADMIN_CODE });
  await call(guest, mine, undefined, 401);
  await call(a, adminPath + '/reviews', undefined, 403);
  await call(a, profile, { ...form, canSell: true }, 422);
  await call(a, profile, { ...form, userId: other.id }, 422);
  await call(admin, profile, form, 403);
  assert.equal((await call(a, profile, form)).canSell, false);
  await call(b, profile, { ...form, handle: 'MAY-STUDIO' }, 409);
  assert.equal((await b.post('/api' + profile, { data: form })).status(), 403);
  await call(b, profile, { ...form, expectedOwnerId: user.id, handle: 'wrong' }, 403);
  const sender = await call(b, mine);
  assert.equal(sender.viewerId, other.id);
  assert.equal(sender.profile, null);
  assert.equal(sender.canUsePersonalAssets, true);
  assert.equal(sender.canPublish, false);
  const decision = { userId: user.id, decision: 'approve', expectedRevision: 1, reason: '' };
  await call(b, adminPath + '/profile', decision, 403);
  const expectedOwnerId = (await call(admin, '/auth/me')).user.id;
  const results = await Promise.all([1, 2].map(() => admin.post('/api' + adminPath + '/profile', { data: { ...decision, expectedOwnerId } })));
  assert.deepEqual(results.map(r => r.status()).sort(), [200, 409]);
  assert.equal((await call(a, mine)).profile.status, 'active');
  assert.equal((await call(a, '/auth/me')).user.role, 'sender');
  assert.equal((await call(admin, '/auth/me')).user.role, 'admin');
  await call(a, '/designs/designs', { purpose: 'creator' }, 410);
  console.log('PASS G1 guest, ownership, role isolation, duplicate handle, concurrent moderation, retired API');
  const base = '/designs/creator';
  const png = await sharp({ create: { width: 80, height: 40, channels: 4, background: '#7813cc' } }).png().toBuffer();
  const image = 'data:image/png;base64,' + png.toString('base64');
  const { asset } = await call(a, base + '/assets', { name: 'Hoa', source: 'upload', collection: 'Hoa giấy', image });
  const media = '/api' + base + '/assets/' + asset.id;
  assert.equal((await guest.get(media)).status(), 401);
  assert.equal((await b.get(media)).status(), 404);
  assert.equal((await b.get(media + '/download')).status(), 404);
  assert.equal((await a.get(media)).status(), 200);
  const blank = { source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', mutationId: randomUUID() };
  const { design } = await call(a, '/designs/designs', blank, 201);
  const path = '/designs/designs/' + design.id;
  for (const field of Object.values(design.document.bindings)) field.value = 'PRIVATE';
  const studio = design.document.cardStudio;
  studio.envelope.letter = { title: 'PRIVATE' };
  studio.card.ink = [{ tool: 'pen', color: '#114477', width: 8, opacity: 100, points: [0,0,80,100,200,140] }];
  const element = { id: 'text1', type: 'text', x: 44, y: 84, width: 380, height: 100, rotation: 0,
    props: { text: 'PRIVATE', suffix: 'PRIVATE', font: 'sans', size: 32, align: 'center', color: '#433657', binding: 'message' } };
  studio.card.elements.push(element, { id: 'photo1', type: 'image', x: 75, y: 240, width: 240, height: 180,
    rotation: 0, props: { assetId: null, frame: 'rect', caption: 'PRIVATE' } });
  await call(a, path + '/save', { title: 'PRIVATE', document: design.document, expectedRevision: 1, mutationId: randomUUID() });
  const payload = { id: null, expectedRevision: 0, designId: design.id, designRevision: 2, title: 'Bình minh',
    topic: 'Sinh nhật', style: 'Giấy', collection: 'Nắng', fields: ['message', 'photo'], rights: true };
  await call(a, base + '/works', { ...payload, priceVnd: 1 }, 403);
  await call(a, base + '/works', { ...payload, designRevision: 1 }, 409);
  const { work } = await call(a, base + '/works', payload);
  assert.equal(work.priceVnd, 0);
  const manifest = JSON.parse(readFileSync(join(root, 'designs', 'creator-community.json'), 'utf8'));
  assert(!JSON.stringify(manifest.works[0].document).includes('PRIVATE'));
  assert.equal(manifest.works[0].document.cardStudio.card.ink, undefined);
  assert(!JSON.stringify((await call(a, base + '/works')).works).includes('PRIVATE'));
  assert.equal((await call(a, path)).design.document.cardStudio.envelope.letter.title, 'PRIVATE');
  await call(b, base + '/works', payload, 403);
  console.log('PASS G2 owner-only media, private draft, source revision, price denial');
  const community = '/designs/community';
  const { sticker } = await call(a, base + '/assets/' + asset.id + '/submit', { confirmed: true });
  assert.equal((await guest.get('/api' + community + '/stickers/' + sticker.id)).status(), 404);
  await call(b, adminPath + '/stickers/' + sticker.id, { expectedRevision: 1, decision: 'approve', reason: '' }, 403);
  await call(admin, adminPath + '/stickers/' + sticker.id, { expectedRevision: 1, decision: 'approve', reason: '' });
  assert.equal((await guest.get('/api' + community + '/stickers/' + sticker.id)).status(), 404);
  assert(!(await call(guest, community + '/stickers')).stickers.some(item => item.id === sticker.id));
  const publishSticker = base + '/stickers/' + sticker.id + '/publish';
  await call(b, publishSticker, { expectedRevision: 2 }, 403);
  await call(a, publishSticker, { expectedRevision: 1 }, 409);
  await call(a, publishSticker, { expectedRevision: 2 });
  assert.equal((await guest.get('/api' + community + '/stickers/' + sticker.id)).status(), 200);
  assert((await call(guest, community + '/stickers')).stickers.some(item => item.id === sticker.id));
  assert(!JSON.stringify(await call(guest, community + '/stickers')).includes(asset.id));
  const publishPath = base + '/works/' + work.id;
  const list = community + '/works';
  const submit = { expectedRevision: 1, confirmed: true };
  await call(a, publishPath + '/submit', { ...submit, priceVnd: 1 }, 403);
  const v1 = await call(a, publishPath + '/submit', submit);
  assert.equal((await call(guest, list)).total, 0);
  const decisionUrl = adminPath + '/reviews/' + v1.versionId + '/decision';
  const approve = { decision: 'approve', expectedRevision: 1, reason: 'QA' };
  await call(b, decisionUrl, approve, 403);
  await call(admin, decisionUrl, approve);
  await call(admin, decisionUrl, approve, 409);
  assert.equal((await call(guest, list)).total, 0);
  const liveWork = (await call(a, publishPath + '/publish', { expectedRevision: 3, versionId: v1.versionId })).work;
  const catalog = await call(guest, list);
  assert.equal(catalog.total, 1);
  assert.equal(catalog.works[0].title, payload.title);
  assert(!/PRIVATE|userId|ownerId|document|designId|email|acceptedAt/.test(JSON.stringify(catalog)));
  const cover = await guest.get('/api' + list + '/' + work.id + '/cover?versionId=' + v1.versionId);
  assert.equal(cover.status(), 200);
  assert.equal((await sharp(await cover.body()).metadata()).format, 'png');
  for (let i = 0; i < 2; i++) {
    await call(b, community + '/follows', { handle: form.handle, enabled: true });
    await call(b, community + '/saves', { workId: work.id, enabled: true, collection: 'Hoa' });
  }
  const gallery = await call(b, list + '?handle=may-studio&saved=1&following=1');
  assert.equal(gallery.author.followers, 1);
  assert.equal(gallery.works[0].saves, 1);
  const use = list + '/' + work.id + '/use';
  const requestUse = { versionId: v1.versionId, mutationId: randomUUID() };
  const [{ designId }, replay] = await Promise.all([call(b, use, requestUse), call(b, use, requestUse)]);
  assert.equal(designId, replay.designId);
  const personalPath = '/designs/designs/' + designId;
  const personal = (await call(b, personalPath)).design;
  assert(!JSON.stringify(personal.document).includes('PRIVATE'));
  assert.equal((await call(guest, list)).works[0].uses, 1);
  await call(a, personalPath, undefined, 404);
  for (const field of Object.values(personal.document.bindings)) field.value = 'Sender QA';
  const photo = await b.post('/api' + personalPath + '/assets', {
    headers: { 'content-type': 'image/png', 'x-mutation-id': randomUUID() }, data: png,
  });
  assert.equal(photo.status(), 201);
  const photoId = (await photo.json()).asset.id;
  personal.document.assets.push({ assetId: photoId, kind: 'image' });
  personal.document.cardStudio.card.elements.find(el => el.type === 'image').props.assetId = photoId;
  await call(b, personalPath + '/save', { expectedRevision: 1, document: personal.document, title: 'Sender QA', mutationId: randomUUID() });
  const sent = await sendGift(b, (await call(b, personalPath)).design);
  const clean = await call(b, '/gifts/gifts/mine/' + sent.slug + '/regift', { mutationId: randomUUID() }, 201);
  assert.equal(clean.design.document.cardStudio.card.elements.find(el => el.type === 'image').props.assetId, null);
  assert.equal((await call(b, personalPath)).design.document.assets[0].assetId, photoId);
  await call(guest, '/gifts/gifts/' + sent.slug);
  await call(b, community + '/reports', { workId: work.id, versionId: randomUUID(), reason: 'QA' }, 409);
  const report = await call(b, community + '/reports', { workId: work.id, versionId: v1.versionId, reason: 'QA' });
  await call(admin, adminPath + '/reports/' + report.reportId, { expectedRevision: 1, decision: 'dismiss', reason: 'QA' });
  console.log('PASS G3 approve, publish, safe cover, follows/saves, idempotent use, Sender edit, guest read and moderation');
  if (process.argv.includes('--browser')) {
    browser = await chromium.launch();
    const page = await browser.newPage({ baseURL, storageState: await b.storageState(), reducedMotion: 'reduce' });
    page.setDefaultTimeout(30000);
    await page.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
    await page.goto('/studio');
    await page.locator('a[href="/studio/creator"]').press('Enter');
    await page.locator('main input[name=handle]').waitFor();
    for (const [width, height] of [[1440,900],[1024,768],[768,1024],[390,844],[360,800],[320,680],[844,390]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => globalThis.document.fonts.ready);
      await page.waitForFunction(expectedWidth => globalThis.innerWidth === expectedWidth &&
        globalThis.document.documentElement.scrollWidth <= expectedWidth, width);
      if (process.env.QA_SHOTS) await page.screenshot({ path: join(process.env.QA_SHOTS, 'profile-' + width + '.png'), fullPage: true });
    }
    await page.locator('#creator-name').fill('An QA');
    await page.locator('#creator-handle').fill('an-qa');
    const fileChooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Tải ảnh', exact: true }).click();
    await (await fileChooser).setFiles({ name: 'bad.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
    await page.locator('.creator-photo-error').waitFor();
    assert.equal(await page.locator('#creator-handle').inputValue(), 'an-qa');
    await page.setViewportSize({ width: 1440, height: 900 });
    const picture = readFileSync(new URL('../../../web/assets/occasion-photos/mid-autumn.webp', import.meta.url));
    await page.locator('#creator-photo').setInputFiles({ name: 'avatar.webp', mimeType: 'image/webp', buffer: picture });
    await page.locator('[data-preview=avatar][data-avatar=photo] img').waitFor();
    await page.locator('input[name=avatar][value=heart]').check();
    await page.locator('input[name=avatar][value=photo]').check();
    await page.locator('#creator-accepted').check();
    await page.evaluate(() => globalThis.scrollTo(0, 0));
    if (process.env.QA_SHOTS) await page.screenshot({ path: join(process.env.QA_SHOTS, 'avatar-qa.png'), fullPage: true });
    await page.locator('[data-creator-form] button[type=submit]').click();
    await page.locator('[data-status=pending]').waitFor();
    const pendingProfile = (await call(b, mine)).profile;
    assert.match(pendingProfile.avatar, /^photo:/);
    const avatarUrl = '/api/designs/creator/avatars/' + pendingProfile.avatar.slice(6);
    assert.equal((await guest.get(avatarUrl)).status(), 404);
    assert.equal((await a.get(avatarUrl)).status(), 404);
    for (const ctx of [b, admin]) {
      const file = await ctx.get(avatarUrl);
      assert.equal(file.status(), 200);
      assert.match(file.headers()['cache-control'], /no-store/);
      const info = await sharp(await file.body()).metadata();
      assert.deepEqual([info.width, info.height, info.format], [192,192,'webp']);
    }
    const mod = await browser.newPage({ baseURL, storageState: await admin.storageState() });
    mod.setDefaultTimeout(30000);
    const reads = [];
    mod.on('request', req => {
      if (req.method() === 'GET' && new URL(req.url()).pathname === '/api/designs/admin/community/reviews') reads.push(req.url());
    });
    await mod.goto('/admin/community');
    const item = mod.locator('.creator-review-card').filter({ hasText: '@an-qa' });
    await item.locator('button[value=approve]').waitFor();
    assert.equal(await mod.locator('[data-community-refresh]').count(), 1);
    assert.equal(reads.length, 1);
    await item.locator('button[value=changes]').click();
    assert(await item.locator('textarea').evaluate(el => !el.validity.valid));
    await item.locator('textarea').fill('Duyệt ảnh QA');
    await mod.locator('[data-community-refresh]').click();
    await mod.locator('[data-community-refresh]:enabled').waitFor();
    assert.equal(reads.length, 2);
    assert.equal(await item.locator('textarea').inputValue(), 'Duyệt ảnh QA');
    await item.locator('img').evaluate(img => img.decode());
    if (process.env.QA_SHOTS) await mod.screenshot({ path: join(process.env.QA_SHOTS, 'admin-profiles.png') });
    await item.locator('textarea').clear();
    await item.locator('button[value=changes]').click();
    // The Creator keeps editing in a separate window while the moderator approves the saved revision.
    const replacement = await sharp(png).negate({ alpha: false }).webp().toBuffer();
    await page.locator('#creator-photo').setInputFiles({ name: 'other.webp', mimeType: 'image/webp', buffer: replacement });
    const localPhoto = page.locator('[data-preview=avatar] img[src^="data:image/webp"]');
    await localPhoto.waitFor();
    const photoSrc = await localPhoto.getAttribute('src');
    const bio = page.locator('#creator-bio');
    await bio.fill('Lời giới thiệu đang sửa');
    await bio.evaluate(field => field.setSelectionRange(3, 8));
    const editing = await bio.elementHandle();
    await item.locator('button[value=approve]').click();
    await item.locator('[data-status=active]').waitFor();
    await page.locator('.creator-notice [data-status=active]').waitFor({ timeout: 12000 });
    assert.deepEqual(await editing.evaluate(field => [field.isConnected, globalThis.document.activeElement === field,
      field.selectionStart, field.selectionEnd, field.value]), [true, true, 3, 8, 'Lời giới thiệu đang sửa']);
    assert.equal(await localPhoto.getAttribute('src'), photoSrc);
    assert.equal(await page.locator('[data-feedback]').count(), 0);
    assert.equal((await guest.get(avatarUrl)).status(), 200);
    const author = await browser.newPage({ baseURL });
    await author.goto('/authors/an-qa');
    await author.locator('.creator-community-author img[src="' + avatarUrl + '"]').evaluate(img => img.decode());
    await author.close();
    await page.bringToFront();
    assert(await page.locator('input[name=avatar][value=photo]').isChecked());
    await page.locator('[data-creator-form] button[type=submit]').click();
    await page.locator('[data-status=pending]').waitFor();
    assert.equal((await guest.get(avatarUrl)).status(), 404);
    const newProfile = (await call(b, mine)).profile;
    assert.equal(newProfile.bio, 'Lời giới thiệu đang sửa');
    assert.notEqual(newProfile.avatar, pendingProfile.avatar);
    const changes = await call(admin, adminPath + '/profile', { userId: other.id, expectedRevision: newProfile.revision,
      decision: 'changes', reason: 'Kiểm tra lại tên' });
    const checkOnFocus = async () => {
      const response = page.waitForResponse(r => r.url().endsWith('/creator/me') && r.request().method() === 'GET');
      await page.evaluate(() => globalThis.dispatchEvent(new Event('focus')));
      assert.equal((await response).status(), 200);
    };
    await checkOnFocus();
    await page.locator('.creator-notice [data-status=changes]').waitFor();
    assert.match(await page.locator('.creator-notice .creator-reason').textContent(), /Kiểm tra lại tên/);
    await page.locator('input[name=avatar][value=bloom]').check();
    // A real content edit from another session must not be silently merged or overwritten by a status refresh.
    await call(b, profile, { ...form, handle: newProfile.handle, avatar: newProfile.avatar, name: 'An QA remote',
      bio: newProfile.bio, expectedRevision: changes.revision });
    await checkOnFocus();
    assert.equal(await page.locator('#creator-name').inputValue(), 'An QA');
    const collision = page.waitForResponse(r => r.url().endsWith('/creator/profile') && r.request().method() === 'POST');
    await page.locator('[data-creator-form] button[type=submit]').click();
    assert.equal((await collision).status(), 409);
    await page.locator('[data-creator=latest]').click();
    await page.locator('[data-creator=keep]').click();
    assert.equal(await page.locator('#creator-name').inputValue(), 'An QA remote');
    assert(await page.locator('input[name=avatar][value=bloom]').isChecked());
    const saved = page.waitForResponse(r => r.url().endsWith('/creator/profile') && r.request().method() === 'POST');
    await page.locator('[data-creator-form] button[type=submit]').click();
    assert.equal((await (await saved).json()).profile.avatar, 'bloom');
    console.log('PASS live approval without reload, retained focus and image edits, focus refresh, revision conflict and preset');
    const artist = await browser.newPage({ baseURL, storageState: await a.storageState(), viewport: { width: 1440, height: 900 } });
    artist.setDefaultTimeout(12000);
    artist.on('pageerror', error => console.error('Artist error', error.message));
    await artist.goto('/design/' + design.id);
    await artist.locator('.cs-rail__item[data-tab=draw]').click();
    await artist.getByRole('button', { name: 'Lưu nét vẽ thành sticker' }).click();
    await artist.locator('[data-library=ink]').click();
    await artist.locator('#creator-library-name').fill('Nét vẽ QA');
    await artist.locator('[data-library-form] button[type=submit]').click();
    await artist.locator('dialog [data-tone=success]').waitFor();
    await artist.locator('[data-library-list] img').first().waitFor();
    await artist.keyboard.press('Escape');
    const savedInk = (await call(a, base + '/assets')).assets.find(item => item.source === 'ink');
    assert(savedInk && savedInk.width > 200 && savedInk.height > 140);
    await artist.locator('.cs-rail__item[data-tab=stickers]').click();
    const sub = artist.locator('[data-sub-tab=card-stickers]');
    if (await sub.count()) await sub.click();
    await artist.getByRole('button', { name: 'Sticker của tôi' }).click();
    const inkPath = '/api' + base + '/assets/' + savedInk.id;
    const pause = Promise.withResolvers();
    const started = Promise.withResolvers();
    const delayImage = async route => {
      if (route.request().resourceType() !== 'fetch') return route.continue();
      started.resolve();
      await pause.promise;
      return route.continue().catch(() => {});
    };
    await artist.route('**' + inkPath, delayImage);
    const pickInk = artist.locator('[data-library=pick]').last();
    await pickInk.click();
    await started.promise;
    await artist.keyboard.press('Escape');
    assert(await artist.locator('[data-library=close]').isDisabled());
    pause.resolve();
    await artist.unroute('**' + inkPath, delayImage);
    await artist.locator('dialog [data-library=pick]').first().waitFor({ state: 'hidden' });
    const action = name => artist.locator('.cs-studio [data-editor-action="' + name + '"]');
    await action('undo').click();
    await action('redo').click();
    await artist.locator('.editor-save-status[data-tone=saved]').waitFor();
    const after = (await call(a, path)).design;
    assert.equal(after.document.cardStudio.card.ink.length, 1);
    assert.equal(after.document.assets.length, 1);
    const copy = await call(a, path + '/duplicate', { mutationId: randomUUID() }, 201);
    assert.deepEqual(copy.design.document.assets, after.document.assets);
    await call(a, base + '/assets/' + savedInk.id + '/archive', {});
    await artist.reload({ waitUntil: 'domcontentloaded' });
    await action('preview').click();
    await artist.locator('[role=dialog] .cs-player, dialog .cs-player').first().waitFor();
    const gift = await sendGift(a, after);
    const regift = await call(a, '/gifts/gifts/mine/' + gift.slug + '/regift', { mutationId: randomUUID() }, 201);
    assert.equal(regift.design.document.assets.length, 0);
    assert(!JSON.stringify(regift.design.document).includes('PRIVATE'));
    assert.equal(regift.design.document.cardStudio.card.ink, undefined);
    await call(guest, '/gifts/gifts/' + gift.slug);
    assert(!(await call(a, base + '/drafts')).designs.some(d => d.id === regift.design.id));
    await artist.goto('/studio/creator/works');
    await artist.locator('[data-work=edit]').first().click();
    const trigger = artist.locator('[data-work=price]');
    await trigger.press('Enter');
    await artist.locator('dialog.creator-price').waitFor();
    await artist.keyboard.press('Escape');
    await artist.locator('dialog.creator-price').waitFor({ state: 'detached' });
    assert(await trigger.evaluate(el => globalThis.document.activeElement === el));
    await trigger.press('Space');
    await artist.locator('dialog.creator-price button.btn--dark').click();
    assert.equal(await artist.locator('[data-work-form] [name=title]').inputValue(), payload.title);
    assert.equal((await a.get('/api' + base + '/works/' + work.id + '/cover')).status(), 200);
    await artist.close();
    await page.goto('/explore');
    await page.locator('.creator-community-card__link').first().waitFor();
    assert.equal(new URL(page.url()).pathname, '/explore');
    assert.equal(await page.locator('.design-sets .design-set:visible').count(), 9);
    assert(await page.locator('.design-sets .design-set:not([data-work-id]):visible').count() > 0);
    assert.equal(await page.locator('main a[href="/community"]').count(), 0);
    const filters = page.locator('[data-design-filters] [data-community-filters]');
    assert.equal(await filters.locator('[data-source]').count(), 0);
    const search = filters.getByRole('searchbox', { name: 'Tìm tác phẩm' });
    const price = filters.getByRole('combobox', { name: 'Mức giá' });
    const communityCard = page.locator('.design-set[data-work-id]');
    await search.fill(payload.title);
    await page.waitForURL(url => url.searchParams.get('q') === payload.title);
    assert.equal(await page.locator('.design-set:visible').count(), 1);
    await price.selectOption('paid');
    await communityCard.waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.design-set:visible').count(), 0);
    await price.selectOption('free');
    await communityCard.waitFor();
    await search.fill('');
    await price.selectOption('');
    assert(await page.locator('.design-set:not([data-work-id]):visible').count() > 0);
    await filters.locator('[data-toggle=following]').click();
    assert.equal(await page.locator('.design-set:not([data-work-id]):visible').count(), 0);
    await filters.locator('[data-toggle=saved]').click();
    await page.waitForURL(url => url.searchParams.get('following') === '1' && url.searchParams.get('saved') === '1');
    assert.equal(await communityCard.count(), 1);
    assert.equal(await page.locator('.design-set:visible').count(), 1);
    await page.locator('[data-design-filters-reset]').click();
    await page.waitForURL(url => url.pathname === '/explore' && !url.search);
    assert.equal(await page.locator('.design-sets .design-set:visible').count(), 9);
    assert(await page.locator('.design-set:not([data-work-id]):visible').count() > 0);
    for (const [width, height] of [[1440,900],[1024,768],[768,1024],[390,844],[360,800],[320,680],[844,390]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(async () => {
        await globalThis.document.fonts.ready;
        await new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)));
      });
      assert(await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), 'gallery overflow ' + width);
      if (process.env.QA_SHOTS) await page.screenshot({ path: join(process.env.QA_SHOTS, 'community-' + width + '.png'), fullPage: true });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const authorLink = page.locator('.creator-discovery-card a[href^="/authors/"]').first();
    await authorLink.click();
    await page.locator('[data-community=follow]').waitFor();
    await page.locator('[data-community=follow]').click();
    await page.locator('[data-community=follow][aria-pressed=false]').waitFor();
    await page.locator('[data-community=follow]').click();
    await page.locator('[data-community=follow][aria-pressed=true]').waitFor();
    await page.locator('.creator-community-card__link').first().click();
    await page.locator('[data-community=use]').click();
    await page.locator('.cs-studio').waitFor();
    await page.locator('.cs-rail__item[data-tab=stickers]').click();
    await page.getByRole('button', { name: 'Sticker cộng đồng' }).click();
    await page.locator('[data-share-id]').first().click();
    await page.locator('.editor-save-status[data-tone=saved]').waitFor();
    await page.goto('/g/' + sent.slug);
    await page.locator('.cs-player').first().waitFor();
    console.log('PASS G3 Explore, author, work, use, shared picker and mobile recipient');
    const { checkCreatorStudioMedia } = await import('./creator-studio-media.mjs');
    await checkCreatorStudioMedia({ browser, baseURL, a, call, shots: process.env.QA_SHOTS });
    console.log('PASS G2 ink, library, sticker, undo redo, save, reload, duplicate, preview, send, read and regift');
    console.log('PASS Chromium', browser.version(), 'Creator entry, keyboard and seven layout widths');
  }
  const latest = (await call(a, path)).design;
  if (latest.revision !== payload.designRevision)
    await call(a, base + '/works', { ...payload, id: work.id, expectedRevision: liveWork.revision, title: 'V2' }, 409);
  const v2 = await call(a, base + '/works', { ...payload, designRevision: latest.revision, id: work.id, expectedRevision: liveWork.revision, title: 'V2' });
  const sentV2 = await call(a, publishPath + '/submit', { expectedRevision: v2.work.revision, confirmed: true });
  await call(admin, adminPath + '/reviews/' + sentV2.versionId + '/decision', { ...approve, decision: 'changes' });
  assert.equal((await call(guest, list)).works[0].title, payload.title);
  await call(a, publishPath + '/hide', { expectedRevision: sentV2.work.revision + 1 });
  assert.equal((await call(guest, list)).total, 0);
  await call(b, use, { ...requestUse, mutationId: randomUUID() }, 404);
  assert.equal((await call(b, personalPath)).design.title, 'Sender QA');
  await call(guest, '/gifts/gifts/' + sent.slug);
  console.log('PASS V2 changes and withdrawal leave the Sender copy and issued gift intact');
  if (browser) {
    const { checkPublicationUI } = await import('./creator-publication-ui.mjs');
    await checkPublicationUI({ browser, baseURL, admin, a, b, call, designId: design.id, shots: process.env.QA_SHOTS });
    await browser.close();
    browser = null;
  }
  // Pin one image for the paid fixture as well. A rejected or pending approval cannot be reused.
  const upload = await a.post('/api' + path + '/assets', {
    headers: { 'content-type': 'image/png', 'x-mutation-id': randomUUID() }, data: png,
  });
  assert.equal(upload.status(), 201);
  const assetId = (await upload.json()).asset.id;
  latest.document.cardStudio.background.assetId = assetId;
  latest.document.assets.push({ assetId, kind: 'image' });
  await call(a, path + '/save', { title: 'QA', document: latest.document, expectedRevision: latest.revision, mutationId: randomUUID() });
  const reviewPath = base + '/drafts/' + design.id + '/artwork';
  const consent = { assetId, designRevision: latest.revision + 1, confirmed: true };
  const rejected = await call(a, reviewPath, consent);
  await call(admin, adminPath + '/artwork/' + rejected.id, { expectedRevision: 1, decision: 'changes', reason: 'QA' });
  const approval = await call(a, reviewPath, consent);
  assert.notEqual(approval.id, rejected.id);
  await call(admin, adminPath + '/artwork/' + approval.id, { expectedRevision: 1, decision: 'approve', reason: 'QA' });
  const update = { ...payload, title: v2.work.title, designRevision: consent.designRevision, id: work.id,
    expectedRevision: (await call(a, base + '/works')).works.find(w => w.id === work.id).revision };
  await call(a, base + '/works', { ...update, artworkIds: [rejected.id] }, 403);
  await call(a, base + '/works', { ...update, artworkIds: [approval.id] });
  await call(a, base + '/membership', undefined, 404);
  process.env.CREATOR_SIMULATION = 'true';
  process.env.CREATOR_SUBSCRIPTION = 'true';
  process.env.CREATOR_QA_ANNUAL_VND = '123456';
  await start(true);
  const amountVnd = 123456;
  const sellerDecision = { userId: user.id, expectedRevision: 0, decision: 'approve', reason: 'Fixture' };
  const membership = base + '/membership';
  const before = (await call(a, base + '/works')).works.find(w => w.id === work.id);
  const setPrice = { expectedRevision: before.revision, priceVnd: 20000 };
  await call(a, publishPath + '/price', setPrice, 403);
  await call(a, adminPath + '/seller', sellerDecision, 403);
  await call(a, base + '/subscribe', { mutationId: randomUUID(), amountVnd }, 403);
  await call(admin, adminPath + '/seller', sellerDecision);
  const [{ order }, second] = await Promise.all([1,2].map(() => call(a, base + '/subscribe', { mutationId: randomUUID(), amountVnd })));
  assert.equal(order.status, 'pending');
  assert.equal(order.id, second.order.id);
  assert.equal((await call(a, membership)).canSell, false);
  const annual = adminPath + '/annual-event';
  const event = { orderId: order.id, eventId: randomUUID(), reference: order.reference, amountVnd,
    status: 'paid', currency: 'VND', environment: 'simulation' };
  await call(a, annual, event, 403);
  await call(admin, annual, { ...event, amountVnd: 1 }, 409);
  await call(admin, annual, { ...event, reference: randomUUID() }, 409);
  await call(a, publishPath + '/price', setPrice, 403);
  await call(admin, annual, event);
  const current = await call(a, membership);
  assert(current.canSell);
  await call(admin, annual, event);
  assert.equal((await call(a, membership)).expiresAt, current.expiresAt);
  assert.equal((await call(a, base + '/works')).works.find(w => w.id === work.id).priceVnd, 0);
  const priced = (await call(a, publishPath + '/price', setPrice)).work;
  assert.equal(priced.priceVnd, setPrice.priceVnd);
  await call(a, publishPath + '/price', setPrice, 409);
  await call(admin, adminPath + '/seller', { ...sellerDecision, expectedRevision: 1, decision: 'suspend' });
  await call(a, publishPath + '/submit', { expectedRevision: priced.revision, confirmed: true }, 403);
  await call(a, publishPath + '/price', { ...setPrice, expectedRevision: priced.revision }, 403);
  assert.equal((await call(a, base + '/works')).works.find(w => w.id === work.id).priceVnd, 20000);
  await call(admin, adminPath + '/seller', { ...sellerDecision, expectedRevision: 2 });
  if (process.argv.includes('--browser')) {
    browser = await chromium.launch();
    const creator = await browser.newPage({ baseURL, storageState: await a.storageState(), viewport: {width: 390,height: 844} });
    creator.setDefaultTimeout(15000);
    await creator.goto('/studio/creator/works');
    await creator.locator('[data-work=edit][data-id="' + work.id + '"]').click();
    await creator.locator('[data-work=price]').click();
    await creator.locator('[data-membership-price]').waitFor();
    await creator.locator('dialog.creator-price').evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
    if (process.env.QA_SHOTS) await creator.screenshot({ path: join(process.env.QA_SHOTS, 'membership.png') });
    await creator.keyboard.press('Escape');
    assert.equal(await creator.locator('[data-work-form] [name=title]').inputValue(), 'V2');
    const ops = await browser.newPage({ baseURL, storageState: await admin.storageState() });
    await ops.goto('/admin/community');
    const tabs = ops.locator('[data-admin-tab]');
    await ops.locator('.creator-review-profile textarea').first().waitFor();
    assert.deepEqual(await tabs.evaluateAll(nodes => nodes.map(node => node.dataset.adminTab)),
      ['profiles', 'works', 'bundles', 'membership', 'finance']);
    for (const [width,height] of [[1440,900],[1024,768],[768,1024],[390,844],[360,800],[320,680],[844,390]]) {
      await ops.setViewportSize({ width, height });
      await ops.evaluate(async () => {
        await globalThis.document.fonts.ready;
        await new Promise(resolve => globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve)));
      });
      assert(await ops.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth), 'admin overflow ' + width);
      if (process.env.QA_SHOTS) await ops.screenshot({ path: join(process.env.QA_SHOTS, 'admin-' + width + '.png') });
    }
    await ops.setViewportSize({ width: 1280, height: 800 });
    await ops.locator('[data-admin-tab=membership]').click();
    await ops.locator('[data-membership-seller]').first().waitFor();
    for (const name of ['membership', 'finance', 'works', 'bundles', 'profiles']) {
      await ops.locator('[data-admin-tab=' + name + ']').click();
      await ops.locator('[data-community-refresh]:enabled').waitFor();
      assert.equal(await ops.locator('.creator-admin [role=tabpanel]:visible').count(), 1);
      assert(await ops.locator('#creator-panel-' + name).isVisible());
      assert.equal(await ops.locator('.creator-admin details, .creator-admin select').count(), 0);
      if (name === 'works') {
        await ops.locator('[data-queue=stickers] textarea').first().waitFor();
        await ops.locator('.creator-history li').first().waitFor();
        assert.equal(await ops.locator('.creator-history li').count(), 8);
        await ops.locator('[data-log-step="1"]').click();
        assert(await ops.locator('[data-log-step="-1"]').isEnabled());
        await ops.locator('[data-log-step="-1"]').click();
        const history = ops.locator('[data-history]');
        const filter = name => history.locator(`[data-log-filter="${name}"]`);
        const entries = history.locator('.creator-history li');
        await filter('selling').press('Enter');
        assert.equal(await filter('selling').getAttribute('aria-pressed'), 'true');
        assert(await entries.count() > 0);
        assert((await entries.evaluateAll(rows => rows.map(row => row.dataset.logType)))
          .every(type => ['price','seller','subscription'].includes(type)));
        assert.equal(await entries.locator('img').count(), 0);
        await filter('finance').click();
        await history.getByRole('status').filter({ hasText: 'Chưa có hoạt động trong nhóm này' }).waitFor();
        await filter('works').click();
        assert((await entries.evaluateAll(rows => rows.map(row => row.dataset.logType)))
          .every(type => ['version','report'].includes(type)));
        const preview = entries.locator('.creator-history__preview:visible').first();
        await preview.locator('img').evaluate(image => image.decode());
        const response = await ops.request.get(await preview.getAttribute('href'));
        assert.equal(response.status(), 200);
        const denied = await b.get(await preview.getAttribute('href'));
        assert.equal(denied.status(), 403);
        assert.match(response.headers()['content-type'], /image\/png/);
        await filter('media').click();
        // A submitted animation adds its own review events and can move older stickers to page two.
        const mediaSeen = new Set();
        for (let current = 1; current <= 13; current++) {
          for (const kind of await entries.evaluateAll(rows => rows.map(row => row.dataset.logType)))
            assert(['artwork','sticker'].includes(kind));
          for (const [type, selector] of [['animation','[data-effect-frames]'], ['artwork','[href*="/artwork/"]'], ['sticker','[href*="/stickers/"]']]) {
            const thumb = entries.locator(selector + ' img').first();
            if (!await thumb.count()) continue;
            await thumb.evaluate(image => image.decode());
            mediaSeen.add(type);
          }
          const more = history.locator('[data-log-step="1"]:enabled');
          if (!await more.count()) break;
          await more.click();
        }
        assert.deepEqual(mediaSeen, new Set(['animation','artwork','sticker']));
        await filter('profiles').click();
        await entries.locator('img').first().evaluate(image => image.decode());
        await filter('works').click();
        for (const [width, height] of [[1440,900],[1024,768],[768,1024],[390,844],[360,800],[320,680],[844,390]]) {
          await ops.setViewportSize({ width, height });
          assert(await history.evaluate(element => element.scrollWidth <= element.clientWidth + 1), 'history overflow ' + width);
        }
        await ops.setViewportSize({ width: 390, height: 844 });
        await history.scrollIntoViewIfNeeded();
        if (process.env.QA_SHOTS) await history.screenshot({ path: join(process.env.QA_SHOTS, 'history-390.png') });
        await ops.setViewportSize({ width: 1280, height: 800 });
        const reason = ops.locator('[data-queue=stickers] textarea').first();
        await reason.fill('Ghi chú QA');
        for (const width of [390, 320]) {
          await ops.setViewportSize({ width, height: 844 });
          assert(await ops.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth));
          if (process.env.QA_SHOTS) await ops.screenshot({ path: join(process.env.QA_SHOTS, 'queue-' + width + '.png'), fullPage: true });
        }
        await ops.setViewportSize({ width: 1280, height: 800 });
      }
      assert.equal(await ops.locator('.creator-admin [data-community-refresh], .creator-admin [data-queue-reload], .creator-admin [data-membership-refresh], .creator-admin [data-market=reload], .creator-admin [data-creator=refresh]').count(), 1);
      await ops.locator('[data-community-refresh]').click();
      await ops.locator('[data-community-refresh]:enabled').waitFor();
      assert.equal(await ops.locator('.creator-admin [role=tabpanel]:visible [role=alert]').filter({ hasText: /\S/ }).count(), 0);
      if (name === 'works') {
        const reason = ops.locator('[data-queue=stickers] textarea').first();
        assert.equal(await reason.inputValue(), 'Ghi chú QA');
        assert.equal(await ops.locator('[data-log-filter=works]').getAttribute('aria-pressed'), 'true');
        await reason.clear();
      }
      if (process.env.QA_SHOTS) await ops.screenshot({ path: join(process.env.QA_SHOTS, 'admin-' + name + '-full.png'), fullPage: true });
    }
    console.log('PASS five admin sections including bundles, history filters and previews, one refresh control and seven admin viewport widths');
    await browser.close();
    browser = null;
  }
  console.log('PASS G4 simulation only, seller approval, verified annual payment, replay and suspension');
  process.env.CARD_PLAN_DEMO_PAYMENT = 'true';
  process.env.COMMUNITY_SALES = 'true';
  process.env.CREATOR_QA_FEE_BPS = '500';
  process.env.CREATOR_PAYOUTS = 'true';
  await start(true);
  const { checkCommerce } = await import('./creator-commerce.mjs');
  await checkCommerce({ a, b, admin, user, call, work: priced, start, baseURL, client, guest });
  await call(admin, '/auth/admin/accounts/' + other.id + '/status', { locked: true, reason: 'security_review' });
  await call(b, mine, undefined, 401);
  await start(false);
  await call(a, mine, undefined, 404);
  assert.equal((await call(a, '/auth/me')).user.role, 'sender');
  await start(true);
  assert.equal((await call(a, mine)).profile.revision, 2);
  console.log('PASS account lock, flags off and restore from same fixture');

  const settingsPath = adminPath + '/settings';
  await start(false, { assets: true });
  await call(guest, settingsPath, undefined, 401);
  await call(a, settingsPath, undefined, 403);
  await call(a, settingsPath, { enabled: true, expectedRevision: 0 }, 403);
  assert.equal((await call(admin, settingsPath)).settings.enabled, false);
  if (process.argv.includes('--browser')) {
    browser = await chromium.launch();
    const page = await browser.newPage({ baseURL, storageState: await admin.storageState(), viewport: { width: 1440, height: 900 } });
    await page.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
    await page.goto('/admin');
    await page.locator('.admin-workspace__nav').waitFor();
    await page.evaluate(() => {
      globalThis.adminChromeQa = [...globalThis.document.querySelectorAll('#site-header, header[role=banner], .admin-workspace__nav, footer')];
    });
    await page.locator('.admin-workspace__nav [href="/admin/plan-orders"]').click();
    await page.locator('[data-orders-search]').waitFor();
    await page.locator('.admin-workspace__nav [href="/admin/community"]').click();
    const toggle = page.locator('[data-creator-settings]');
    await toggle.filter({ hasText: 'Mở tiếp nhận' }).waitFor();
    await toggle.click();
    await toggle.filter({ hasText: 'Tạm dừng tiếp nhận' }).waitFor();
    assert.equal(await page.locator('.admin-workspace__nav [aria-current=page]').getAttribute('href'), '/admin/community');
    await page.goBack();
    await page.locator('[data-orders-search]').waitFor();
    await page.goForward();
    await toggle.filter({ hasText: 'Tạm dừng tiếp nhận' }).waitFor();
    assert(await page.evaluate(() => globalThis.adminChromeQa?.length >= 2 && globalThis.adminChromeQa.every(node => node.isConnected)));
    if (process.env.QA_SHOTS) await page.screenshot({ path: join(process.env.QA_SHOTS, 'admin-creator-intake.png') });
    await browser.close();
    browser = null;
  } else await call(admin, settingsPath, { enabled: true, expectedRevision: 0 });
  assert.equal((await call(a, mine)).flags.publish, true);
  await call(admin, settingsPath, { enabled: false, expectedRevision: 0 }, 409);
  const pause = { enabled: false, expectedRevision: 1, expectedOwnerId };
  const pauses = await Promise.all([1, 2].map(() => admin.post('/api' + settingsPath, { data: pause })));
  assert.deepEqual(pauses.map(response => response.status()).sort(), [200, 409]);
  await start(false, { assets: true });
  assert.equal((await call(admin, settingsPath)).settings.enabled, false);
  assert.equal((await call(a, mine)).canPublish, false);
  assert.equal((await a.get(media)).status(), 200);
  await call(guest, '/gifts/gifts/' + sent.slug);
  await call(guest, '/designs/community/works');
  await call(a, profile, form, 403);
  await call(a, publishPath + '/submit', {}, 403);
  process.env.COMMUNITY_SALES = 'true';
  await start(true);
  const freshBuyer = await client();
  await call(freshBuyer, '/auth/demo', { name: 'Creator intake QA', deviceId: randomUUID() });
  const paidVersion = (await call(guest, '/designs/community/works?price=paid')).works[0];
  assert.equal(paidVersion.priceVnd, 20000);
  await call(freshBuyer, '/designs/community/quotes', { workId: paidVersion.id, versionId: paidVersion.versionId }, 403);
  await call(freshBuyer, '/designs/community/orders', { quoteId: randomUUID(), mutationId: randomUUID() }, 403);
  await call(admin, settingsPath, { enabled: true, expectedRevision: 2 });
  assert.equal((await call(a, mine)).flags.accepting, true);
  console.log('PASS Creator intake Admin API, stale revisions, persistence, private assets and issued gifts after pause');

  if (process.env.DESIGNS_STORAGE === 'mysql') {
    const secondBuyer = await client();
    await call(secondBuyer, '/auth/demo', { name: 'Creator concurrent QA', deviceId: randomUUID() });
    const buyers = [freshBuyer, secondBuyer];
    const product = { workId: paidVersion.id, versionId: paidVersion.versionId };
    const orders = await Promise.all(buyers.map(async buyer => {
      const { quote } = await call(buyer, '/designs/community/quotes', product);
      return (await call(buyer, '/designs/community/orders', { quoteId: quote.id, mutationId: randomUUID() })).order;
    }));
    assert.notEqual(orders[0].id, orders[1].id);
    const finance = await call(admin, adminPath + '/finance');
    const events = orders.map(order => ({ orderId: order.id, reference: finance.orders.find(row => row.id === order.id).reference,
      amountVnd: order.amountVnd, eventId: randomUUID(), status: 'paid', currency: 'VND', environment: 'simulation' }));
    const settle = () => Promise.all(events.map(event => call(admin, adminPath + '/sale-event', event)));
    assert((await settle()).every(result => result.order.status === 'paid'));
    const statementPath = '/designs/creator/statement';
    const settled = await call(a, statementPath);
    assert.deepEqual([settled.revenueVnd, settled.feeVnd, settled.creditedVnd, settled.balanced], [60000, 2600, 57400, true]);
    await settle();
    assert.deepEqual(await call(a, statementPath), settled);
    const licenses = await Promise.all(buyers.map((buyer, index) => call(buyer, '/designs/community/orders/' + orders[index].id + '/use', {})));
    assert.notEqual(licenses[0].designId, licenses[1].designId);
    console.log('PASS Q22 MySQL two simultaneous new settlements, two replays, separate grants and exact ledger totals');
  }
} finally {
  await browser?.close();
  await Promise.all(clients.map(ctx => ctx.dispose()));
  await stop();
}
