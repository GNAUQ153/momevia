import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createConnection } from 'mysql2/promise';
import { request } from 'playwright';
import { registrationConsent } from '../../web/js/shared/registration-consent.js';
import { captureAdminBaseline } from './admin-qa/baseline.mjs';

const stage = process.argv[2];
const database = process.env.ADMIN_UPGRADE_DB;
const port = Number(process.env.ADMIN_UPGRADE_DB_PORT);
const password = process.env.ADMIN_UPGRADE_PASSWORD;
const appPort = Number(process.env.ADMIN_UPGRADE_APP_PORT || 4210);
const base = `http://127.0.0.1:${appPort}`;
const fixture = path.resolve(process.env.ADMIN_UPGRADE_FIXTURE || 'local/admin-mysql-upgrade');
const manifest = path.join(fixture, 'baseline.json');
assert(['seed', 'verify', 'restore'].includes(stage), 'Use seed, verify or restore.');
assert.equal(process.env.ADMIN_UPGRADE_ISOLATED, 'true');
assert.match(database || '', /^momevia_admin_[a-z0-9_]+_qa$/);
assert(Number.isInteger(port) && port > 3306 && port < 65536);
assert(Number.isInteger(appPort) && appPort > 1024 && appPort < 65536 && ![4100, 4110].includes(appPort));
assert(password?.length >= 16);
assert(process.env.ADMIN_UPGRADE_DB_PASSWORD);

const credentials = {
  host: '127.0.0.1', port, database, user: process.env.ADMIN_UPGRADE_DB_USER || 'momevia_qa',
  password: process.env.ADMIN_UPGRADE_DB_PASSWORD,
};
const db = await createConnection(credentials);
const members = ['sender', 'creator', 'admin'];
const email = role => `admin-upgrade-${role}@example.test`;
const stamp = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const clients = [];
let app;

async function client() {
  const item = await request.newContext({ baseURL: base });
  clients.push(item);
  return item;
}

async function apiJson(response, code) {
  assert.equal(response.status(), code, `${new URL(response.url()).pathname} ${response.status()}`);
  return response.json();
}

async function login(actor, role, expected = role) {
  const { user } = await apiJson(await actor.post('/api/auth/login', { data: { email: email(role), password } }), 200);
  assert.equal(user.role, expected);
  return user;
}

try {
  const [[current]] = await db.query('SELECT DATABASE() AS name, VERSION() AS engine');
  assert.equal(current.name, database);
  assert.match(current.engine, /^8\.4\./);
  const [[schema]] = await db.query('SELECT MAX(version) AS version FROM schema_migrations');
  assert(stage === 'verify' ? schema.version >= '025_admin_audit' : schema.version.startsWith('023_'));
  if (stage !== 'verify') assert(process.env.ADMIN_UPGRADE_BASE_PATH, 'Set the path to the 189788be baseline checkout.');
  if (stage === 'seed') {
    const [[users]] = await db.query('SELECT COUNT(*) AS total FROM users');
    assert.equal(users.total, 0, 'Use an isolated empty QA schema migrated to 023.');
  }
  await mkdir(fixture, { recursive: true });
  Object.assign(process.env, {
    NODE_ENV: 'test', MOMEVIA_DATA_DIR: path.join(fixture, 'files'), PUBLIC_BASE_URL: base, ALLOWED_ORIGINS: '',
    HTTPS_CERT_FILE: '', HTTPS_KEY_FILE: '', IDENTITY_STORAGE: 'mysql', SUPPORT_STORAGE: 'mysql', CHECKOUT_STORAGE: 'mysql',
    DESIGNS_STORAGE: 'mysql', GIFTS_STORAGE: 'mysql', MVP_JOURNEY_STORAGE: '', MOMEVIA_PERF_INTERVAL_MS: '0',
    CANVAS_READ_ENABLED: 'true', CANVAS_EDIT_ENABLED: 'true', CANVAS_PUBLISH_ENABLED: 'true',
    CANVAS_LIBRARY_READ_MYSQL: 'false', PUBLICATION_QUOTA_QA_ENABLED: 'false', RECIPIENT_NAMING_ENABLED: 'true', RECIPIENT_NAMING_OWNER_IDS: '',
    AUTH_REQUIRE_EMAIL_VERIFICATION: 'false', PASSWORD_BREACH_LOOKUP: 'false', DEMO_AUTH_ENABLED: 'false',
    RECOVERY_MAIL_URL: '', RECOVERY_MAIL_TOKEN: '', PAYMENT_ENABLED: 'false', PAYMENT_LIVE_ENABLED: 'false',
    GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '', ZALO_APP_ID: '', ZALO_APP_SECRET: '',
    JWT_SECRET: randomBytes(32).toString('hex'), INTERNAL_SERVICE_KEY: randomBytes(32).toString('hex'),
    MYSQL_HOST: credentials.host, MYSQL_PORT: String(port), MYSQL_DATABASE: database, MYSQL_USER: credentials.user,
    MYSQL_PASSWORD: credentials.password, TEST_ACCOUNT_ENABLED: stage === 'seed' ? 'true' : 'false',
    TEST_ACCOUNT_NAME: 'QA Admin Upgrade', TEST_ACCOUNT_EMAIL: email('admin'), TEST_ACCOUNT_PASSWORD: password, TEST_ACCOUNT_ROLE: 'admin',
  });
  const source = stage === 'verify' ? new URL('../../src/server/app.mjs', import.meta.url)
    : pathToFileURL(path.join(process.env.ADMIN_UPGRADE_BASE_PATH, 'src/server/app.mjs'));
  const { createHttpApp } = await import(source.href);
  app = await createHttpApp();
  await once(app.listen(appPort), 'listening');
  const [sender, creator, admin, guest] = await Promise.all(Array.from({ length: 4 }, client));
  if (stage === 'seed') {
    const adminUser = await login(admin, 'admin');
    for (const role of members.slice(0, 2)) {
      const { user } = await apiJson(await sender.post('/api/auth/register', { data: {
        email: email(role), password, confirmPassword: password, name: `QA ${role}`, consent: registrationConsent(true, true),
      } }), 201);
      // Giả lập tài khoản Creator có sẵn trước migration 032 (API không còn gán được role này).
      if (role === 'creator') await db.execute("UPDATE users SET role='creator' WHERE id=?", [user.id]);
    }
    const senderUser = await login(sender, 'sender');
    const creatorUser = await login(creator, 'creator');
    await db.execute(`INSERT INTO templates(id,title,style,theme,price_vnd,status,created_at,payload)
      VALUES ('qa-retired-template','QA legacy template','classic','lavender',10000,'published',UTC_TIMESTAMP(3),'{}')`);
    const seedOrder = order => app.modules.checkout.service.repository.purchaseDemo(order);
    const seeded = await captureAdminBaseline({ app, apiJson, guest, sender, senderId: senderUser.id, seedOrder });
    const publicGreeting = (await apiJson(await guest.get(`/api/gifts/gifts/${seeded.greetingGift.slug}`), 200)).gift;
    await writeFile(manifest, JSON.stringify({ sender: senderUser.id, creator: creatorUser.id, admin: adminUser.id,
      greeting: seeded.greetingGift.slug, greetingSnapshot: stamp(publicGreeting.documentSnapshot),
      invite: seeded.invitationGift.slug, draft: seeded.legacyDraft.id, draftSnapshot: stamp(seeded.legacyDraft.document),
      order: seeded.historicalOrder.id }, null, 2) + '\n', { flag: 'wx' });
    console.log('PASS MySQL 8.4 baseline at migration 023 with durable gift, RSVP, draft, account and order fixtures');
  } else {
    const saved = JSON.parse(await readFile(manifest, 'utf8'));
    // Migration 032 chuyển tài khoản Creator cũ về sender, giữ nguyên id và dữ liệu.
    for (const [actor, role, expected] of [[sender, 'sender', 'sender'], [creator, 'creator', 'sender'], [admin, 'admin', 'admin']])
      assert.equal((await login(actor, role, expected)).id, saved[role]);
    const gift = (await apiJson(await guest.get(`/api/gifts/gifts/${saved.greeting}`), 200)).gift;
    assert.equal(stamp(gift.documentSnapshot), saved.greetingSnapshot);
    const draft = (await apiJson(await sender.get(`/api/designs/designs/${saved.draft}`), 200)).design;
    assert.equal(stamp(draft.document), saved.draftSnapshot);
    const { recipients } = await apiJson(await sender.get(`/api/gifts/gifts/mine/${saved.invite}/recipients`), 200);
    const invitation = (await apiJson(await guest.get(`/api/gifts/gifts/${saved.invite}${new URL(recipients[0].url).search}`), 200)).gift;
    assert.equal(invitation.rsvp.status, 'attending');
    const { orders } = await apiJson(await sender.get('/api/checkout/orders'), 200);
    assert(orders.some(order => order.id === saved.order && order.status === 'demo_paid'));
    assert.equal(await app.modules.checkout.service.hasLicense(saved.sender, 'qa-retired-template'), true);
    console.log(`PASS persisted MySQL fixture on ${schema.version}: exact snapshots, role logins, RSVP, order and entitlement`);
  }
} finally {
  await Promise.allSettled(clients.map(item => item.dispose()));
  if (app) {
    await new Promise(resolve => app.server.close(resolve));
    await app.close();
  }
  await db.end();
}
