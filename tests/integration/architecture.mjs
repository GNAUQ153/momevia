import { registrationConsent } from '../../web/js/shared/registration-consent.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import sharp from 'sharp';
import { builtClientMatchesSource } from '../../src/gateway/client-source.mjs';
import { runHttpSmoke } from '../smoke/http.mjs';
import { runAuthBoundary } from './auth/auth-boundary.mjs';
import { checkGiftPasswords } from './runtime/gift-password.mjs';

// Cả hai topology chạy từ bản sao nguồn với dữ liệu và cổng loopback riêng.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tempRoot = fs.realpathSync(os.tmpdir());
const fixture = fs.mkdtempSync(path.join(tempRoot, 'momevia-architecture-'));
const legacy = process.argv.includes('--legacy');
const reservations = [];
const children = [];
let logs = '';

async function reservePort() {
  const server = net.createServer();
  reservations.push(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

function remapLegacyPorts(directory, ports) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) remapLegacyPorts(filename, ports);
    else if (entry.isFile() && entry.name.endsWith('.mjs')) {
      const source = fs.readFileSync(filename, 'utf8');
      fs.writeFileSync(filename, source.replace(/\b410[0-5]\b/g, port => ports[Number(port) - 4100]));
    }
  }
}

async function releasePorts() {
  await Promise.all(reservations.filter(server => server.listening).map(server => new Promise(resolve => server.close(resolve))));
}
function launch(file, env) {
  const child = spawn(process.execPath, [file], { cwd: fixture, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  children.push(child);
  child.stdout.on('data', chunk => { logs = (logs + chunk).slice(-20_000); });
  child.stderr.on('data', chunk => { logs = (logs + chunk).slice(-20_000); });
  child.on('error', error => { logs += error.message; });
  return child;
}
function request(base, pathname, { method = 'GET', body, raw, cookie, headers = {}, localAddress } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(new URL(pathname, base), {
      method, localAddress,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const bytes = Buffer.concat(chunks);
        let data;
        try { data = JSON.parse(bytes.toString()); } catch { data = null; }
        resolve({ status: res.statusCode, headers: res.headers, bytes, data });
      });
      res.on('error', reject);
    });
    req.on('error', reject);
    req.setTimeout(10_000, () => req.destroy(new Error('API timeout')));
    req.end(raw ?? (body ? JSON.stringify(body) : undefined));
  });
}

// Quà mới chỉ tạo qua Card Studio: bản nháp → (ảnh) → lưu → kiểm tra → xuất bản.
async function createCardGift(base, cookie, { access = { open: 'link', send: 'link', read: 'link' }, copy = {}, photo, password, personalization, anonymous } = {}) {
  const created = await request(base, '/api/designs/designs', {
    method: 'POST', cookie, body: {
      source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardTemplate: 'cherry-post',
      title: 'Thiệp kiểm thử', mutationId: randomUUID(),
    }
  });
  assert.equal(created.status, 201);
  const design = created.data.design;
  if (personalization) design.document.personalization = personalization;
  let assetId;
  if (photo) {
    const uploaded = await request(base, `/api/designs/designs/${design.id}/assets`, {
      method: 'POST', cookie, raw: photo, headers: { 'content-type': 'image/png', 'x-mutation-id': randomUUID() },
    });
    assert.equal(uploaded.status, 201);
    assetId = uploaded.data.asset.id;
    design.document.assets.push({ assetId, kind: 'image' });
    design.document.cardStudio.card.elements.find(element => element.type === 'image').props.assetId = assetId;
    design.document.cardStudio.envelope.stickers.push({
      id: 'qa-front', type: 'sticker', x: 160, y: 260, width: 80, height: 80, rotation: 0,
      props: { sticker: 'uploaded-image', assetId },
    });
    const studio = design.document.cardStudio;
    const loosePhoto = structuredClone(studio.card.elements.find(element => element.type === 'image'));
    loosePhoto.id = 'loose-photo';
    studio.items.paper = { kind: 'paper', card: { ...studio.card, paperShape: 'heart', paperLayout: 'contour', paperSize: 70, elements: [loosePhoto] } };
    studio.pages = [{ id: 'main', title: '', transition: 'fade' },
      { id: 'second', title: 'Next', transition: 'stack', card: { ...studio.card, paperShape: 'square', paperSize: 120, elements: [] } }];
  }
  for (const [key, value] of Object.entries({ recipientName: 'Mai', senderName: 'An', message: 'Quà kiểm thử cô lập', ...copy }))
    design.document.bindings[key].value = value;
  const saved = await request(base, `/api/designs/designs/${design.id}/save`, {
    method: 'POST', cookie, body: {
      expectedRevision: design.revision, mutationId: randomUUID(), title: design.title, document: design.document,
    }
  });
  assert.equal(saved.status, 200);
  const current = (await request(base, `/api/designs/designs/${design.id}`, { cookie })).data.design;
  if (photo) {
    assert.deepEqual(current.document.cardStudio.items.paper, design.document.cardStudio.items.paper);
    assert.deepEqual(current.document.cardStudio.pages, design.document.cardStudio.pages);
  }
  const preflight = await request(base, `/api/designs/designs/${design.id}/preflight`, { method: 'POST', cookie, body: { expectedRevision: current.revision } });
  assert.equal(preflight.data.canPublish, true);
  const published = await request(base, '/api/gifts/gifts/from-design', {
    method: 'POST', cookie, body: {
      designId: design.id, expectedRevision: current.revision, expectedDocumentHash: preflight.data.documentHash,
      idempotencyKey: randomUUID(), access, password, anonymous,
    }
  });
  assert.equal(published.status, 201);
  return { gift: published.data.gift, assetId };
}

// Hộp thư thiệp ẩn danh: chủ hộp thư không thấy danh tính người gửi; chặn, đóng hộp thư và giới hạn quyền có hiệu lực.
async function checkCardInbox(base, ownerCookie, senderCookie) {
  assert.deepEqual((await request(base, '/api/gifts/inbox', { cookie: ownerCookie })).data, { available: true, inbox: null, items: [], unread: 0 });
  const created = await request(base, '/api/gifts/inbox', { method: 'POST', cookie: ownerCookie, body: { displayName: '  Mai   Anh ' } });
  assert.equal(created.status, 200);
  const { code, url } = created.data.inbox;
  assert.match(code, /^[a-z0-9]{10}$/);
  assert.equal(new URL(url).pathname, '/to/' + code);
  assert.equal((await request(base, '/api/gifts/inbox', { method: 'POST', cookie: ownerCookie, body: { displayName: 'Khác' } })).data.inbox.code, code,
    'Mỗi tài khoản chỉ có một hộp thư');
  assert.deepEqual((await request(base, `/api/gifts/inboxes/${code}`)).data, { displayName: 'Khác', open: true });
  assert.equal((await request(base, '/api/gifts/inboxes/khongtonta1')).status, 404);

  const secret = 'Tên Thật Bí Mật';
  const { gift } = await createCardGift(base, senderCookie, { anonymous: true, copy: { senderName: secret, recipientName: 'Mai' } });
  const publicGift = await request(base, `/api/gifts/gifts/${gift.slug}`);
  assert.equal(publicGift.data.gift.senderName, 'Một người giấu tên');
  assert.equal(publicGift.data.gift.documentSnapshot.bindings.senderName.value, 'Một người giấu tên');
  assert(!JSON.stringify(publicGift.data).includes(secret), 'Thiệp ẩn danh không được lộ tên người gửi');

  const deliver = (slug, cookie = senderCookie) => request(base, `/api/gifts/inboxes/${code}/cards`, { method: 'POST', cookie: cookie ?? undefined, body: { slug } });
  assert.equal((await deliver(gift.slug, null)).status, 401);
  assert.equal((await deliver(gift.slug)).status, 201);
  assert.equal((await deliver(gift.slug)).status, 409);
  const { gift: ownGift } = await createCardGift(base, ownerCookie);
  assert.equal((await deliver(ownGift.slug, ownerCookie)).status, 422, 'Không gửi vào hộp thư của chính mình');
  assert.equal((await deliver(ownGift.slug)).status, 404, 'Chỉ gửi được thiệp của chính mình');
  const { gift: locked } = await createCardGift(base, senderCookie, { password: 'mat-khau-qa' });
  assert.equal((await deliver(locked.slug)).status, 422, 'Thiệp có mật khẩu không vào hộp thư');

  let inbox = (await request(base, '/api/gifts/inbox', { cookie: ownerCookie })).data;
  assert.equal(inbox.unread, 1);
  assert.deepEqual(Object.keys(inbox.items[0]).sort(), ['anonymous', 'createdAt', 'id', 'senderLabel', 'slug', 'unread', 'url']);
  assert.equal(inbox.items[0].senderLabel, 'Một người giấu tên');
  assert.equal(inbox.items[0].anonymous, true);
  assert(!JSON.stringify(inbox).includes(secret));
  const item = inbox.items[0].id;
  assert.equal((await request(base, `/api/gifts/inbox/items/${item}/read`, { method: 'POST', cookie: senderCookie, body: {} })).status, 404,
    'Chỉ chủ hộp thư thao tác được thiệp');
  assert.equal((await request(base, `/api/gifts/inbox/items/${item}/read`, { method: 'POST', cookie: ownerCookie, body: {} })).status, 200);
  assert.equal((await request(base, '/api/gifts/inbox', { cookie: ownerCookie })).data.unread, 0);

  assert.equal((await request(base, `/api/gifts/inbox/items/${item}/block`, { method: 'POST', cookie: ownerCookie, body: {} })).status, 200);
  inbox = (await request(base, '/api/gifts/inbox', { cookie: ownerCookie })).data;
  assert.equal(inbox.items.length, 0, 'Chặn người gửi ẩn các thiệp của họ');
  const { gift: second } = await createCardGift(base, senderCookie, { anonymous: true });
  assert.equal((await deliver(second.slug)).status, 403);

  assert.equal((await request(base, '/api/gifts/inbox', { method: 'POST', cookie: ownerCookie, body: { enabled: false } })).data.inbox.enabled, false);
  assert.deepEqual((await request(base, `/api/gifts/inboxes/${code}`)).data, { displayName: 'Khác', open: false });
  assert.equal((await deliver(second.slug)).status, 410);
  console.log('PASS  Hộp thư ẩn danh: bí danh thay tên người gửi, gửi một lần, chặn và đóng hộp thư có hiệu lực');
}

async function startFixture() {
  const ports = await Promise.all(Array.from({ length: legacy ? 6 : 1 }, reservePort));
  const [port] = ports;
  for (const directory of ['src', 'services', 'web']) {
    fs.cpSync(path.join(root, directory), path.join(fixture, directory), {
      recursive: true, filter: source => path.basename(source) !== 'data',
    });
  }
  const fixtureWeb = path.join(fixture, 'web');
  // Chỉ dùng bản build khớp với mã nguồn đã sao chép vào fixture.
  if (!builtClientMatchesSource(fixtureWeb)) fs.rmSync(path.join(fixtureWeb, 'assets', 'app', 'index.html'), { force: true });
  const entry = legacy ? 'gateway.mjs' : 'dev.mjs';
  fs.copyFileSync(path.join(root, entry), path.join(fixture, entry));
  if (legacy) remapLegacyPorts(fixture, ports);
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(fixture, 'node_modules'), 'junction');
  const base = `http://127.0.0.1:${port}`;
  fs.writeFileSync(path.join(fixture, '.env'), [
    'TEST_ACCOUNT_ENABLED=true', 'TEST_ACCOUNT_NAME="Tài khoản mẫu QA"',
    'TEST_ACCOUNT_EMAIL=env-qa@example.test', 'TEST_ACCOUNT_PASSWORD=EnvFixturePass123',
    // Giá trị cũ 'creator' còn sót trong .env phải được hiểu là sender sau khi gỡ role Creator.
    'TEST_ACCOUNT_ROLE=creator',
  ].join('\n'));
  const env = {
    ...process.env, NODE_ENV: 'test', PORT: String(port), PUBLIC_BASE_URL: base,
    AUTH_REQUIRE_EMAIL_VERIFICATION: 'false', RECOVERY_MAIL_URL: '', RECOVERY_MAIL_TOKEN: '',
    ALLOWED_ORIGINS: 'https://qa-4110.asse.devtunnels.ms',
    IDENTITY_STORAGE: 'json', GIFTS_STORAGE: 'json', SUPPORT_STORAGE: 'json', DESIGNS_STORAGE: 'json',
    PAYMENT_ENABLED: 'false', PAYMENT_LIVE_ENABLED: 'false', CANVAS_READ_ENABLED: 'true', CANVAS_EDIT_ENABLED: 'true', CANVAS_PUBLISH_ENABLED: 'true',
    JWT_SECRET: randomBytes(32).toString('hex'), INTERNAL_SERVICE_KEY: randomBytes(32).toString('hex'),
    DEMO_AUTH_ENABLED: 'true', DEMO_ADMIN_CODE: randomBytes(24).toString('hex'), GIFT_TTL_DAYS: '365'
  };
  for (const key of Object.keys(env).filter(key => key.startsWith('TEST_ACCOUNT_'))) delete env[key];
  if (legacy) {
    Object.assign(env, {
      TEST_ACCOUNT_ENABLED: 'true', TEST_ACCOUNT_NAME: 'Legacy QA',
      TEST_ACCOUNT_EMAIL: 'legacy-env@example.test', TEST_ACCOUNT_PASSWORD: 'LegacyFixture123', TEST_ACCOUNT_ROLE: 'sender'
    });
  }
  await releasePorts();
  if (legacy) {
    for (const service of ['identity', 'gifts', 'support'])
      launch(`services/${service}/server.mjs`, env);
  }
  let backend = launch(entry, env);
  const health = ['/api/auth/health', '/api/gifts/health', '/api/support/health'];
  await waitForHealth(base, health, children);
  assert.equal(children.length, legacy ? 4 : 1, 'Fixture phải khởi động đúng số process của topology.');
  const moveableModule = await request(base, '/js/vendor/moveable.mjs', { method: 'HEAD' });
  assert.equal(moveableModule.status, 200);
  assert.match(moveableModule.headers['content-type'], /^text\/javascript\b/, 'Moveable ESM must be served as JavaScript.');
  const pixiModule = await request(base, '/js/vendor/pixi.mjs', { method: 'HEAD' });
  assert.equal(pixiModule.status, 200);
  assert.match(pixiModule.headers['content-type'], /^text\/javascript\b/, 'PixiJS ESM must be served as JavaScript.');
  for (const locale of ['vi', 'en']) {
    const translations = await request(base, `/assets/locales/${locale}.json`);
    assert.equal(translations.status, 200);
    assert.match(translations.headers['content-type'], /^application\/json\b/);
    assert(translations.data['shell.meta.homeTitle']);
  }
  const seededLogin = await request(base, '/api/auth/login', {
    method: 'POST', body: {
      email: legacy ? env.TEST_ACCOUNT_EMAIL : 'ENV-QA@example.test',
      password: legacy ? env.TEST_ACCOUNT_PASSWORD : 'EnvFixturePass123',
    }
  });
  assert.equal(seededLogin.status, 200, 'Tài khoản từ .env phải đăng nhập được ngay sau khởi động');
  assert.equal(seededLogin.data.user.role, 'sender');
  assert(!('passwordHash' in seededLogin.data.user));
  assert(!('testAccount' in seededLogin.data.user));
  const loginBody = {
    email: legacy ? env.TEST_ACCOUNT_EMAIL : 'env-qa@example.test',
    password: legacy ? env.TEST_ACCOUNT_PASSWORD : 'EnvFixturePass123'
  };
  for (const origin of [base, `http://localhost:${port}`, 'https://qa-4110.asse.devtunnels.ms']) {
    const login = await request(base, '/api/auth/login', { method: 'POST', body: loginBody, headers: { origin } });
    assert.equal(login.status, 200, `Login through ${origin}`);
    assert.equal((await request(base, '/api/auth/me', { cookie: sessionCookie(login) })).data.user.id, seededLogin.data.user.id);
    assert.equal((await request(base, '/api/auth/logout', { method: 'POST', cookie: sessionCookie(login), headers: { origin } })).status, 200);
  }
  for (const origin of ['https://evil.example', `http://localhost:${port + 1}`, 'https://other-4110.asse.devtunnels.ms', 'null']) {
    const denied = await request(base, '/api/auth/login', {
      method: 'POST', body: loginBody,
      headers: { origin, 'x-forwarded-host': new URL(base).host, 'x-forwarded-proto': 'http' }
    });
    assert.equal(denied.status, 403, `Reject ${origin}`);
    assert.match(denied.headers['content-type'], /application\/json/);
    assert.match(denied.data.error, /ALLOWED_ORIGINS/);
    assert.equal(denied.headers['set-cookie'], undefined);
  }
  console.log('PASS  Login/logout through loopback aliases and configured tunnel; foreign origins rejected');
  await runAuthBoundary(base, request, sessionCookie(seededLogin));
  console.log('PASS  Auth boundary: blocked writes do not change session, private responses are no-store');
  if (process.argv.includes('--live-editor') || process.argv.includes('--browser')) {
    const { checkLiveEditor } = await import('../browser/card-studio/live-editor.mjs');
    await checkLiveEditor(base, loginBody);
  }
  if (process.argv.includes('--red-packet') || process.argv.includes('--browser')) {
    const { runRedPacketBrowser } = await import('../browser/gifts/red-packet.mjs');
    await runRedPacketBrowser(base, loginBody);
  }
  if (process.argv.includes('--browser')) {
    const { runCardInboxBrowser } = await import('../browser/gifts/card-inbox.mjs');
    const inboxSender = await request(base, '/api/auth/register', { method: 'POST', localAddress: '127.0.0.1', body: {
      email: 'inbox-sender-qa@example.test', password: 'InboxSenderPass123', confirmPassword: 'InboxSenderPass123',
      name: 'Tên Thật Người Gửi', consent: registrationConsent(true, true),
    } });
    assert.equal(inboxSender.status, 201);
    const browserSession = cookie => {
      const [name, ...value] = cookie.split('=');
      return { name, value: value.join('='), url: base };
    };
    const mediaAdmin = await request(base, "/api/auth/demo-admin", { method: "POST", body: { code: env.DEMO_ADMIN_CODE } });
    assert.equal(mediaAdmin.status, 200);
    if (!legacy) {
      const { runSeoBrowser } = await import('../browser/marketing/seo.mjs');
      const seoSender = await request(base, '/api/auth/register', { method: 'POST', body: {
        email: 'seo-sender-qa@example.test', password: 'SeoSenderFixture123', confirmPassword: 'SeoSenderFixture123',
        name: 'SEO Sender QA', consent: registrationConsent(true, true),
      } });
      assert.equal(seoSender.status, 201);
      await runSeoBrowser(base, browserSession(sessionCookie(seoSender)), browserSession(sessionCookie(mediaAdmin)));
    }
    await runCardInboxBrowser(base, browserSession(sessionCookie(seededLogin)),
      browserSession(inboxSender.headers['set-cookie'][0].split(';')[0]), { screenshots: process.env.INBOX_SCREENSHOTS });
    const { runAuthEntryBrowser } = await import('../browser/auth/auth-entry.mjs');
    await runAuthEntryBrowser(base);
    const { runParticlesBrowser } = await import('../browser/marketing/particles.mjs');
    await runParticlesBrowser(base);
    const { runCardStudioBrowser } = await import('../browser/card-studio.mjs');
    // Admin chỉ soạn và xuất bản mẫu; luồng gửi thiệp bên dưới chạy bằng tài khoản người gửi riêng.
    const { runAdminStudioBrowser } = await import('../browser/workspace/admin-studio.mjs');
    await runAdminStudioBrowser(base, browserSession(sessionCookie(mediaAdmin)));
    const mediaAccount = { email: "studio-media-qa@example.test", password: "StudioFixturePass123" };
    const mediaRegistration = await request(base, "/api/auth/register", { method: "POST", localAddress: "127.0.0.1", body: {
      ...mediaAccount, name: "Studio Media QA", confirmPassword: mediaAccount.password, consent: registrationConsent(true, true),
    } });
    assert.equal(mediaRegistration.status, 201);
    const { runCardReadingBrowser } = await import('../browser/gifts/card-reading.mjs');
    await runCardReadingBrowser(base, mediaAccount);
    const { runPackagingBrowser } = await import('../browser/gifts/packaging.mjs');
    await runPackagingBrowser(base, mediaAccount);
    await runCardStudioBrowser(base, mediaAccount);
    const { runLocaleBrowser } = await import('../browser/marketing/locale.mjs');
    await runLocaleBrowser(base);
    const { runFestivalBrowser } = await import('../browser/marketing/festival.mjs');
    await runFestivalBrowser(base);
    const { runHomeBrowser } = await import('../browser/home.mjs');
    const [sessionName, ...sessionValue] = sessionCookie(seededLogin).split('=');
    const browserCookie = { name: sessionName, value: sessionValue.join('='), url: base };
    await runHomeBrowser(base);
    const { runWorkspaceBrowser } = await import('../browser/workspace/workspace.mjs');
    await runWorkspaceBrowser(base, browserCookie);
    const { runBrowserSmoke } = await import('../browser/shared/smoke.mjs');
    await runBrowserSmoke(base);
    // Browser và HTTP cùng đăng ký trên loopback. Giữ dữ liệu fixture nhưng tách hạn mức theo tiến trình.
    if (!legacy) backend = await restartMonolith(backend, base, env);
  }
  return { base, env, ports, seededLogin, backend };
}

async function restartMonolith(backend, base, env) {
  const exited = once(backend, 'exit');
  assert(backend.kill(), 'Không dừng được backend fixture.');
  await exited;
  const restarted = launch('dev.mjs', env);
  await waitForHealth(base, ['/api/auth/health', '/api/gifts/health', '/api/support/health'], [restarted]);
  return restarted;
}

async function waitForHealth(base, routes, processes) {
  for (let attempt = 0; attempt < 300; attempt++) {
    if (processes.some(child => child.exitCode !== null || child.signalCode !== null)) throw new Error('Backend fixture kết thúc sớm.');
    const results = await Promise.all(routes.map(route => request(base, route).catch(() => null)));
    if (results.every(result => result?.status === 200 && result.data?.ok === true)) return;
    await delay(100);
  }
  assert.fail('Backend fixture không khởi động các module.');
}

const sessionCookie = result => result.headers['set-cookie'][0].split(';')[0];
const protectedRoutes = ['/api/gifts/gifts/mine', '/api/auth/sessions', '/api/support/admin/requests'];

async function checkGiftTransport(base, env, cookie, { cardGifts = true } = {}) {
  // Route nội bộ của các module còn lại phải bị chặn từ mạng công khai.
  for (const route of ['/api/gifts/internal/license/a/b', '/api/support/internal', '/api/auth/%69nternal/license/a/b']) {
    const result = await request(base, route, { headers: { 'x-service-key': env.INTERNAL_SERVICE_KEY } });
    assert.equal(result.status, 403, route);
  }
  console.log('PASS  Public API không lộ endpoint /internal');
  // Topology nhiều service cũ không có module designs nên không tạo được thiệp Card Studio.
  if (!cardGifts) return;
  // Kho mẫu đã gỡ hẳn khỏi API.
  assert.equal((await request(base, '/api/catalog/templates')).status, 404);

  const photo = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'red' } }).png().toBuffer();
  const { gift: created, assetId } = await createCardGift(base, cookie, { photo });
  const slug = created.slug;
  const shared = (await request(base, `/api/gifts/gifts/${slug}`)).data.gift.documentSnapshot.cardStudio;
  assert.equal(shared.items.paper.card.paperShape, 'heart');
  assert.equal(shared.items.paper.card.paperLayout, 'contour');
  assert.equal(shared.items.paper.card.elements[0].props.assetId, assetId);
  assert.equal(shared.pages[1].transition, 'stack');
  assert.equal(shared.pages[1].card.paperSize, 120);
  const mine = await request(base, '/api/gifts/gifts/mine', { cookie });
  assert(mine.data.gifts.some(item => item.slug === slug));
  const loaded = await request(base, `/api/gifts/gifts/${slug}/assets/${assetId}`);
  assert.equal(loaded.status, 200);
  assert.deepEqual(await sharp(loaded.bytes).raw().toBuffer(), await sharp(photo).raw().toBuffer());
  assert.equal((await sharp(loaded.bytes).metadata()).exif, undefined);
  console.log('PASS  Ảnh trong thiệp Card Studio đã gửi trả đúng bytes, không lộ EXIF');
  const previewRoute = `/api/gifts/gifts/${slug}/share-preview.jpg`;
  const crawler = { headers: { 'user-agent': 'facebookexternalhit/1.1' } };
  const sharePage = await request(base, `/g/${slug}`, crawler);
  assert.equal(sharePage.status, 200);
  assert.equal(sharePage.headers['cache-control'], 'private, no-store');
  assert.match(sharePage.headers['x-robots-tag'], /noindex/);
  const previewUrl = sharePage.bytes.toString().match(/<meta property="og:image" content="([^"]+)"/)[1];
  assert.equal(previewUrl, new URL(previewRoute, base).href);
  const publicHome = (await request(base, '/', crawler)).bytes.toString();
  assert.match(publicHome, /<meta property="og:image" content="https:\/\/momevia\.io\.vn\/assets\/tet-hero-goat-800\.webp"/);
  assert.doesNotMatch(publicHome, /\/api\/gifts\/gifts\//);
  assert(!publicHome.includes(slug), 'Home metadata never contains the fixture gift');
  const preview = await request(base, previewRoute, crawler);
  assert.equal(preview.status, 200);
  assert.equal(preview.headers['content-type'], 'image/jpeg');
  const { width, height, format } = await sharp(preview.bytes).metadata();
  assert.deepEqual({ width, height, format }, { width: 1200, height: 630, format: 'jpeg' });
  const [r, g, b] = await sharp(preview.bytes).extract({ left: 522, top: 393, width: 1, height: 1 }).raw().toBuffer();
  assert.ok(r > 220 && g < 40 && b < 40, 'uploaded red sticker on the published envelope');
  const previewHead = await request(base, previewRoute, { ...crawler, method: 'HEAD' });
  assert.equal(previewHead.status, 200);
  assert.equal(previewHead.headers['content-type'], 'image/jpeg');
  assert.equal(previewHead.bytes.length, 0);
  console.log('PASS  Link preview Open Graph và ảnh JPEG 1200×630 qua HTTP, không cần JavaScript.');
  await checkGiftPasswords(base, cookie, { request, createCardGift, photo, publicPreview: preview.bytes });

  const repliesRoute = `/api/gifts/gifts/${slug}/replies`;
  for (let i = 0; i < 3; i++) {
    assert.equal((await request(base, repliesRoute, { method: 'POST', body: { message: 'Lời đáp kiểm thử' } })).status, 201);
  }
  assert.equal((await request(base, repliesRoute, { method: 'POST', body: { message: 'Vượt hạn mức' }, headers: { 'x-forwarded-for': '192.0.2.99' } })).status, 429);
  assert.equal((await request(base, repliesRoute, { method: 'POST', body: { message: 'Một người nhận khác' }, localAddress: '127.0.0.2' })).status, 201);
  console.log('PASS  Hạn mức reply tách IP thực và không bị vượt bằng header giả');
}

async function runLegacy({ base, env, ports, seededLogin }) {
  const senderCookie = sessionCookie(seededLogin);
  await checkGiftTransport(base, env, senderCookie, { cardGifts: false });
  const identityService = `http://127.0.0.1:${ports[1]}`;
  const privateSession = { method: 'POST', body: { token: 'missing' } };
  assert.equal((await request(identityService, '/internal/session', privateSession)).status, 403);
  const internalHeaders = { 'x-service-key': env.INTERNAL_SERVICE_KEY };
  assert.equal((await request(identityService, '/internal/session', { ...privateSession, headers: internalHeaders })).status, 200);
  console.log('PASS  Gateway chặn truy cập qua mạng công khai, service yêu cầu khóa nội bộ');

  const actor = await request(base, '/api/auth/register', {
    method: 'POST',
    body: {
      consent: registrationConsent(true, true), name: 'Legacy Creator QA', email: `legacy-creator-${randomUUID()}@example.test`,
      password: 'RegressionPass123', confirmPassword: 'RegressionPass123'
    },
  });
  assert.equal(actor.status, 201);
  const creatorCookie = sessionCookie(actor);
  const roleId = actor.data.user.id;
  const rolePath = `/api/auth/admin/users/${roleId}/role`;
  const admin = await request(base, '/api/auth/demo-admin', { method: 'POST', body: { code: env.DEMO_ADMIN_CODE } });
  assert.equal(admin.status, 200);
  const adminCookie = sessionCookie(admin);

  assert.equal((await request(base, '/api/auth/logout', { method: 'POST', cookie: senderCookie })).status, 200);
  assert.equal((await request(base, '/api/auth/me', { cookie: senderCookie })).data.user, null);
  for (const route of protectedRoutes)
    assert.equal((await request(base, route, { cookie: senderCookie })).status, 401, route);
  const identity = children[0];
  const identityExited = once(identity, 'exit');
  identity.kill();
  await identityExited;
  assert.equal((await request(base, '/api/gifts/gifts/mine', { cookie: senderCookie })).status, 503);
  const restarted = launch('services/identity/server.mjs', { ...env, NODE_ENV: 'production', TEST_ACCOUNT_ENABLED: 'false' });
  await waitForHealth(base, ['/api/auth/health'], [restarted]);
  for (const route of protectedRoutes)
    assert.equal((await request(base, route, { cookie: senderCookie })).status, 401, route);
  console.log('PASS  Logout vẫn thu hồi phiên sau khi Identity khởi động lại, lỗi kết nối trả 503');

  assert.equal((await request(base, '/api/auth/providers')).data.demo, false);
  assert.equal((await request(base, '/api/auth/demo-admin', { method: 'POST', body: { code: env.DEMO_ADMIN_CODE } })).status, 403);
  // Role Creator đã gỡ: route nâng quyền cũ trả 404, Admin không gán được role này.
  assert.equal((await request(base, '/api/auth/creator', { method: 'POST', cookie: creatorCookie, body: { userId: roleId } })).status, 404);
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'creator' } })).status, 400);
  assert.equal((await request(base, '/api/catalog/creator/templates', { cookie: creatorCookie })).status, 404);
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: creatorCookie, body: { role: 'admin' } })).status, 403);
  const introspection = await request(`http://127.0.0.1:${ports[1]}`, '/internal/session', {
    method: 'POST', headers: internalHeaders, body: { token: creatorCookie.slice('session='.length) },
  });
  assert.equal(introspection.status, 200);
  assert.equal(introspection.data.user.role, 'sender');
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'admin' } })).status, 200);
  assert.equal((await request(base, `/api/auth/admin/users/${admin.data.user.id}/role`, { method: 'POST', cookie: adminCookie, body: { role: 'sender' } })).status, 200);
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'admin' } })).status, 403);
  assert.equal((await request(base, '/api/support/admin/requests', { cookie: adminCookie })).status, 403);
  console.log('PASS  Role được cập nhật qua Identity sau khi khởi động lại ở chế độ production');
}

async function checkStudioPages(base, cookie, otherCookie, ownerId) {
  const titles = Array.from({ length: 12 }, (_, index) => index === 0 ? 'Đám cưới của Bảo Trâm' : 'Nháp Studio ' + (index + 1));
  for (const title of titles) {
    const created = await request(base, '/api/designs/designs', {
      method: 'POST', cookie, body: { title, source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', mutationId: randomUUID() },
    });
    assert.equal(created.status, 201);
  }
  const rows = Array.from({ length: 13 }, (_, index) => ({
    id: randomUUID(), userId: ownerId,
    createdAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
  }));
  // Chỉ ghi dữ liệu vào bản sao fixture JSON. Dùng đủ dòng để chạm biên phân trang.
  for (const [directory, filename, items] of [
    ['gifts', 'gifts.json', rows.slice(0, 12).map((row, index) => ({
      ...row, slug: row.id, recipientName: index === 0 ? 'Bảo Trâm' : 'Minh Anh',
      senderName: 'QA', title: 'Thiệp Studio', replyCount: 0,
      // Không gian của tôi chỉ liệt kê thiệp Card Studio.
      documentSnapshot: { cardStudio: { mode: 'greeting' } },
      expiresAt: '2030-01-01T00:00:00.000Z', access: { open: 'invite' }, inviteToken: 'test-token',
      ...(index === 0 ? { senderArchivedAt: row.createdAt } : {}),
    }))],
  ]) {
    const store = path.join(fixture, 'services', directory, 'data', filename);
    const prior = JSON.parse(fs.readFileSync(store, 'utf8'));
    fs.writeFileSync(store, JSON.stringify([...prior, ...items]));
  }

  for (const section of ['drafts', 'gifts']) {
    const endpoint = '/api/studio/' + section;
    assert.equal((await request(base, endpoint)).status, 401);
    assert.equal((await request(base, endpoint + '?page=0', { cookie })).status, 400);
    const own = await request(base, endpoint, { cookie });
    assert.equal(own.status, 200);
    assert.equal(own.headers['cache-control'], 'private, no-store');
    assert.equal(own.data.items.length, 10);
    assert.deepEqual(own.data.pagination, { page: 1, pageSize: 10, total: 12, totalPages: 2 });
    const next = await request(base, endpoint + '?page=2', { cookie });
    assert.deepEqual(next.data.pagination, { page: 2, pageSize: 10, total: 12, totalPages: 2 });
    assert.equal(next.data.items.length, 2);
    assert.equal(new Set([...own.data.items, ...next.data.items].map(item => item.id)).size, 12);
    const last = await request(base, endpoint + '?page=50', { cookie });
    assert.equal(last.data.pagination.page, 2);
    const other = await request(base, endpoint + '?ownerId=' + ownerId, { cookie: otherCookie });
    assert.equal(other.status, 200);
    assert.equal(other.data.items.length, 0);
    if (section === 'drafts') assert.equal(next.data.latestDraft.id, own.data.items[0].id);
    if (section === 'gifts') {
      assert(own.data.items.every(item => !Object.hasOwn(item, 'inviteToken')));
      assert.equal(next.data.items.at(-1).recipientName, 'Bảo Trâm');
      assert.match(next.data.items.at(-1).inviteUrl, /\?invite=test-token$/);
    }
  }
  const found = await request(base, '/api/studio/gifts?q=bao+tram', { cookie });
  assert.equal(found.data.pagination.total, 1);
  assert.equal(found.data.items[0].recipientName, 'Bảo Trâm');
  const draft = await request(base, '/api/studio/drafts?q=dam+cuoi', { cookie });
  assert.equal(draft.data.pagination.total, 1);
  assert.equal(draft.data.items[0].title, 'Đám cưới của Bảo Trâm');
  console.log('PASS Studio API: 10 items, exact totals, all-page search, owner isolation and private cache.');
}

async function runMonolith({ base, env, backend }) {
  const email = `architecture-${randomUUID()}@example.test`;
  const account = { consent: registrationConsent(true, true), name: 'Kiểm thử kiến trúc', email, password: 'RegressionPass123', confirmPassword: 'RegressionPass123' };
  const registrations = await Promise.all([
    request(base, '/api/auth/register', { method: 'POST', body: account }),
    request(base, '/api/auth/register', { method: 'POST', body: { ...account, email: email.toUpperCase() } }),
  ]);
  assert.deepEqual(registrations.map(result => result.status).sort(), [201, 409]);
  const users = JSON.parse(fs.readFileSync(path.join(fixture, 'services/identity/data/users.json'), 'utf8'));
  assert.equal(users.filter(user => user.email === email).length, 1);
  const cookie = registrations.find(result => result.status === 201).headers['set-cookie'][0].split(';')[0];
  console.log('PASS  Đăng ký đồng thời: một tài khoản, một phản hồi 409');

  // Route nâng quyền Creator đã gỡ cùng role Creator.
  assert.equal((await request(base, '/api/auth/creator', { method: 'POST', body: {} })).status, 404);
  assert.equal((await request(base, '/api/auth/creator', { method: 'POST', cookie, body: { role: 'admin' } })).status, 404,
    'Retired Creator route must not exist');
  assert.equal((await request(base, '/api/auth/me', { cookie })).data.user.role, 'sender');

  const roleAccount = { ...account, email: `roles-${randomUUID()}@example.test`, role: 'admin' };
  const roleSignup = await request(base, '/api/auth/register', { method: 'POST', body: roleAccount });
  assert.equal(roleSignup.status, 201);
  assert.equal(roleSignup.data.user.role, 'sender', 'Register must ignore a client-supplied role');
  const roleId = roleSignup.data.user.id;
  const roleCookie = roleSignup.headers['set-cookie'][0].split(';')[0];
  await checkStudioPages(base, cookie, roleCookie, registrations.find(result => result.status === 201).data.user.id);
  const rolePath = `/api/auth/admin/users/${roleId}/role`;
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: roleCookie, body: { role: 'admin' } })).status, 403);
  assert.equal((await request(base, '/api/auth/admin/users', { cookie: roleCookie })).status, 403);
  const adminLogin = await request(base, '/api/auth/demo-admin', { method: 'POST', body: { code: env.DEMO_ADMIN_CODE } });
  assert.equal(adminLogin.status, 200);
  const adminCookie = adminLogin.headers['set-cookie'][0].split(';')[0];
  const adminId = adminLogin.data.user.id;
  const adminUsers = await request(base, '/api/auth/admin/users', { cookie: adminCookie });
  assert.equal(adminUsers.status, 200);
  assert(adminUsers.data.users.every(user => !('passwordHash' in user)));
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'creator' } })).status, 400,
    'Retired Creator role must be rejected');
  const promoted = await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'admin' } });
  assert.equal(promoted.status, 200);
  assert.equal(promoted.data.user.id, roleId);
  assert.equal(promoted.headers['set-cookie'], undefined, 'Admin must not receive the target user session');
  assert.equal((await request(base, '/api/auth/me', { cookie: adminCookie })).data.user.id, adminId);
  const elevatedLogin = await request(base, '/api/auth/login', { method: 'POST', body: { email: roleAccount.email, password: roleAccount.password } });
  assert.equal(elevatedLogin.status, 200);
  const elevatedCookie = elevatedLogin.headers['set-cookie'][0].split(';')[0];
  assert.equal((await request(base, '/api/auth/admin/users', { cookie: elevatedCookie })).status, 200);
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'sender' } })).status, 200);
  // Phiên cấp lúc còn quyền Admin phải mất quyền ngay khi bị hạ role.
  assert.equal((await request(base, '/api/auth/admin/users', { cookie: elevatedCookie })).status, 403);
  const memberLogin = await request(base, '/api/auth/login', { method: 'POST', body: { email: roleAccount.email, password: roleAccount.password } });
  assert.equal(memberLogin.status, 200);
  const memberCookie = memberLogin.headers['set-cookie'][0].split(';')[0];
  // BR06: kiểm tra cùng một session qua Identity và Support.
  const actors = [undefined, cookie, memberCookie, adminCookie];
  const roleMatrix = [
    ['/api/support/admin/requests', [401, 403, 403, 200]],
  ];
  for (const [route, expected] of roleMatrix) {
    for (const [index, session] of actors.entries()) {
      const result = await request(base, route, { cookie: session });
      assert.equal(result.status, expected[index], `BR06 ${route}: actor ${index}`);
    }
  }
  console.log('PASS  BR06 cross-module role matrix: Guest / Sender / Sender thứ hai / Admin');
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: memberCookie, body: { role: 'admin' } })).status, 403);
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'owner' } })).status, 400);
  assert.equal((await request(base, '/api/auth/admin/users/missing/role', { method: 'POST', cookie: adminCookie, body: { role: 'sender' } })).status, 404);
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'sender' } })).status, 200);
  // Route Creator, kho mẫu và mua mẫu đã gỡ hẳn: trả 404 cho mọi phiên.
  for (const route of ['/api/catalog/creator/templates', '/api/catalog/favorites', '/api/catalog/admin/pending', '/api/checkout/payments/creator/statement',
    '/api/checkout/orders', '/api/checkout/payments/admin/finance', '/api/checkout/payments/webhooks/payos', '/api/studio/receipts'])
    assert.equal((await request(base, route, { cookie: memberCookie })).status, 404, route);
  assert.equal((await request(base, '/api/checkout/orders/demo-purchase', { method: 'POST', cookie: memberCookie, body: { templateId: 'sunny-wishes' } })).status, 404);
  assert.equal((await request(base, '/api/designs/designs', { method: 'POST', cookie: memberCookie, body: { source: { kind: 'template', templateId: 'sunny-wishes' }, mutationId: randomUUID() } })).status, 410);
  assert.equal((await request(base, '/api/auth/creator', { method: 'POST', cookie: adminCookie, body: { userId: roleId } })).status, 404);
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'sender' } })).status, 200);
  console.log('PASS  Only Admin changes roles; Sender cannot self-promote; Creator role retired; demotion overrides old JWT claims');

  await checkGiftTransport(base, env, cookie);

  await runHttpSmoke(base, { adminCode: env.DEMO_ADMIN_CODE });

  const { gift: extraGift } = await createCardGift(base, cookie, { copy: { recipientName: 'QA', senderName: 'QA', message: 'Concurrent reply regression' } });
  const extraRoute = `/api/gifts/gifts/${extraGift.slug}`;
  const replyResults = await Promise.all(Array.from({ length: 3 }, (_, i) => request(base, `${extraRoute}/replies`, { method: 'POST', body: { message: `Concurrent reply ${i}` } })));
  assert(replyResults.every(result => result.status === 201));
  assert.equal((await request(base, `${extraRoute}/replies`)).data.replies.length, 3);
  assert.equal((await request(base, extraRoute)).data.gift.replyCount, 3);
  console.log('PASS  Concurrent replies persist on a Card Studio gift');
  await checkCardInbox(base, cookie, roleCookie);

  assert.equal((await request(base, '/api/auth/logout', { method: 'POST', cookie })).status, 200);
  assert.equal((await request(base, '/api/auth/me', { cookie })).data.user, null);
  for (const route of protectedRoutes) assert.equal((await request(base, route, { cookie })).status, 401, route);
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'admin' } })).status, 200);
  assert.equal((await request(base, `/api/auth/admin/users/${adminId}/role`, { method: 'POST', cookie: adminCookie, body: { role: 'sender' } })).status, 200);
  assert.equal((await request(base, rolePath, { method: 'POST', cookie: adminCookie, body: { role: 'admin' } })).status, 403);
  assert.equal((await request(base, '/api/support/admin/requests', { cookie: adminCookie })).status, 403);
  console.log('PASS  Mất quyền Admin làm vô hiệu hóa quyền truy cập trên mọi module');

  // Dùng tiến trình mới để các ca kiểm tra hạn mức có bộ đếm riêng.
  await restartMonolith(backend, base, env);
  for (let i = 0; i < 6; i++) {
    const result = await request(base, '/api/support/requests', {
      method: 'POST',
      localAddress: '127.0.0.3',
      headers: { 'x-forwarded-for': `192.0.2.${i + 1}` },
      body: { name: 'Khách kiểm thử', email, topic: 'Hỗ trợ', message: 'Nội dung hỗ trợ trong môi trường kiểm thử cô lập.' }
    });
    assert.equal(result.status, i < 5 ? 201 : 429);
  }
  console.log('PASS  Đổi X-Forwarded-For không vượt được hạn mức Support');

  const protectedIp = '127.0.0.4';
  for (let i = 0; i < 11; i++) {
    const attempt = await request(base, '/api/auth/login', {
      method: 'POST', localAddress: protectedIp,
      headers: { 'x-forwarded-for': `192.0.2.${i + 1}` }, body: { email, password: 'WrongPass123' }
    });
    assert.equal(attempt.status, i < 10 ? 401 : 429);
    if (i === 10) assert(attempt.headers['retry-after']);
  }
  for (let i = 0; i < 11; i++) {
    const attempt = await request(base, '/api/auth/register', {
      method: 'POST', localAddress: '127.0.0.5',
      body: { ...account, confirmPassword: 'mismatch' }
    });
    assert.equal(attempt.status, i < 10 ? 400 : 429);
  }
  for (let i = 0; i < 4; i++) {
    const attempt = await request(base, '/api/auth/demo-admin', { method: 'POST', localAddress: '127.0.0.6', body: { code: 'wrong' } });
    assert.equal(attempt.status, i < 3 ? 403 : 429);
  }
  console.log('PASS  Login/register/admin are throttled; spoofed headers do not reset quota');

  console.log('PASS  Tất cả module chia một HTTP process, bảo toàn public API và truy cập dữ liệu tách biệt');
}

try {
  const topology = await startFixture();
  if (legacy) await runLegacy(topology);
  else if (!process.argv.includes('--live-editor')) await runMonolith(topology);
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  await releasePorts();
  await Promise.all(children.filter(child => child.exitCode === null && child.signalCode === null).map(async child => {
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  }));
  if (path.dirname(path.resolve(fixture)) !== tempRoot) throw new Error('Từ chối xóa ngoài thư mục fixture.');
  fs.rmSync(fixture, { recursive: true, force: true });
}
