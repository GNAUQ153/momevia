import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { startSfxFixture } from './runtime/sfx-fixture.mjs';
import { loadEnvironment } from '../../src/shared/runtime/config.mjs';
import { createHttpApp } from '../../src/server/app.mjs';
import { registrationConsent } from '../../web/js/shared/registration-consent.js';
import { createElement } from '../../web/js/shared/canvas/index.js';
import { createGiftViews } from '../../web/js/pages/gifts.js';
import { readIntegrityCounts } from '../../database/scripts/integrity-audit.mjs';
import { readIndexMetadata } from '../../database/scripts/index-audit.mjs';

const externalSql = process.argv.includes('--mysql-local');
if (externalSql) loadEnvironment();
const adminCode = randomUUID();
const fixture = externalSql || process.argv.includes('--mysql')
  ? await startSfxFixture({ label: 'published-card-edits', sql: true, externalSql, identityConfig: { demoEnabled: true, adminCode } })
  : await startJsonFixture();
const { request, register } = fixture;

async function startJsonFixture() {
  const root = await mkdtemp(join(tmpdir(), 'momevia-published-edits-'));
  const env = { MOMEVIA_DATA_DIR: root, IDENTITY_STORAGE: 'json', GIFTS_STORAGE: 'json', DESIGNS_STORAGE: 'json',
    SUPPORT_STORAGE: 'json', CANVAS_READ_ENABLED: 'true', CANVAS_EDIT_ENABLED: 'true', CANVAS_PUBLISH_ENABLED: 'true' };
  Object.assign(process.env, env);
  const config = { baseUrl: 'http://127.0.0.1', jwtSecret: randomUUID(), internalKey: randomUUID(), giftTtlDays: 365, demoEnabled: true, adminCode };
  let app;
  try {
    app = await createHttpApp(config);
    app.server.listen(0, '127.0.0.1');
    await once(app.server, 'listening');
    config.baseUrl += `:${app.server.address().port}`;
  } catch (error) {
    await app?.close();
    throw error;
  }
  async function request(route, { body, cookie, bytes, headers = {} } = {}) {
    const response = await fetch(config.baseUrl + '/api' + route, {
      method: body || bytes ? 'POST' : 'GET',
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: bytes ?? (body && JSON.stringify(body)),
    });
    const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.arrayBuffer();
    return { status: response.status, data, headers: response.headers };
  }
  async function register(name) {
    const password = 'PublishedEditFixture123';
    const { status, headers } = await request('/auth/register', { body: { name, email: `${randomUUID()}@example.test`, password,
      confirmPassword: password, consent: registrationConsent(true, true) } });
    assert.equal(status, 201);
    return { cookie: headers.get('set-cookie').split(';')[0] };
  }
  return { request, register, async close() {
    await new Promise(resolve => app.server.close(resolve));
    await app.close();
    await rm(root, { recursive: true, force: true });
  } };
}

function addPhoto(document, assetId) {
  if (document.assets.some(asset => asset.assetId === assetId)) return;
  const element = createElement('image', { id: 'edit-photo', props: { assetId }, accessibility: { alt: 'Ảnh kiểm thử' } });
  document.elements.push(element);
  document.scenes[0].elementIds.push(element.id);
  document.assets.push({ assetId, kind: 'image' });
}

try {
  const sender = await register('Card sender');
  const other = await register('Another sender');
  const adminResult = await request('/auth/demo-admin', { body: { code: adminCode } });
  assert.equal(adminResult.status, 200);
  const admin = { cookie: adminResult.headers.get('set-cookie').split(';')[0] };
  async function api(route, body, actor = sender, expected = 200) {
    const result = await request(route, { body, cookie: actor?.cookie });
    assert.equal(result.status, expected, `${route} ${JSON.stringify(result.data)}`);
    return result.data;
  }
  const designRoute = id => `/designs/designs/${id}`;
  const inputFor = design => ({ designId: design.id, expectedRevision: design.revision, expectedDocumentHash: design.documentHash });
  async function save(design) {
    const path = designRoute(design.id);
    await api(path + '/save', { title: design.title, document: design.document, expectedRevision: design.revision, mutationId: randomUUID() });
    return (await api(path)).design;
  }
  let { design } = await api('/designs/designs', { source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', cardMode: 'invitation',
    title: 'Thiệp kiểm thử', mutationId: randomUUID() }, sender, 201);
  design.document.bindings.senderName.value = 'Người gửi';
  design.document.bindings.message.value = 'Nội dung lúc gửi';
  design.document.cardStudio.event = { date: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10), time: '18:00', rsvp: true };
  design = await save(design);
  const publish = { ...inputFor(design), idempotencyKey: randomUUID(), password: 'shared-123',
    access: { open: 'invite', send: 'invite', read: 'sender' },
    delivery: { mode: 'roster', rows: [{ name: 'Mai Anh', displayName: '', password: '' }] } };
  const { gift } = await api('/gifts/gifts/from-design', publish, sender, 201);
  const ownerPath = `/gifts/gifts/mine/${gift.slug}`;
  const editPath = `${ownerPath}/content-edit`;
  const limitPath = `/designs/admin/gifts/${gift.id}/content-edit-limit`;
  const systemLimitPath = '/designs/admin/gifts/content-edit-settings';
  const linkPath = `/gifts/gifts/${gift.slug}`;
  const invite = new URL(gift.inviteUrl).search;
  const token = (await api(linkPath + '/roster/open' + invite, { name: 'Mai Anh', password: 'shared-123' }, null)).token;
  const query = `${invite}&r=${encodeURIComponent(token)}`;
  const guest = () => api(linkPath + query, undefined, null).then(data => data.gift);
  await api(linkPath + query, undefined, null);
  await api(linkPath, undefined, null, 403);
  const { reply } = await api(linkPath + '/replies' + query, { intentId: randomUUID(), name: 'Mai Anh', message: 'Đã nhận thiệp' }, null, 201);
  await api(linkPath + '/rsvp' + query, { status: 'attending', partySize: 2 }, null);
  const recipientsBefore = await api(ownerPath + '/recipients');

  const { successPage } = createGiftViews({ state: {}, buttonLink: () => '' });
  const initial = (await api(ownerPath)).gift;
  assert.equal(initial.hasCardStudio, true);
  assert.deepEqual(initial.contentEdit, { edited: 0, available_edit: 1 });
  assert.match(successPage(initial), /Chỉnh sửa thiệp \(0\/1\)/);
  await api(limitPath, { available_edit: 2 }, sender, 403);
  await api(editPath, { mutationId: randomUUID() }, other, 404);
  await api(editPath, { mutationId: randomUUID() }, admin, 404);

  const start = async () => (await api(editPath, { mutationId: randomUUID() })).design;
  const first = await start();
  const second = await start();
  const unchanged = await api(editPath + '/apply', inputFor(first), sender, 422);
  assert.equal(unchanged.messageKey, 'gift.contentEdit.noChanges');
  const photo = await sharp({ create: { width: 20, height: 15, channels: 3, background: '#d5bfd6' } }).png().toBuffer();
  const upload = await request(designRoute(first.id) + '/assets', { cookie: sender.cookie, bytes: photo,
    headers: { 'content-type': 'image/png', 'x-mutation-id': randomUUID() } });
  assert.equal(upload.status, 201);
  const assetId = upload.data.asset.id;
  addPhoto(first.document, assetId);
  for (const [draft, message] of [[first, 'Nội dung mới A'], [second, 'Nội dung mới B']]) draft.document.bindings.message.value = message;
  const saves = [await save(first), await save(second)];
  assert.equal((await guest()).documentSnapshot.bindings.message.value, 'Nội dung lúc gửi');
  const results = await Promise.all(saves.map(draft => request(editPath + '/apply', { body: inputFor(draft), cookie: sender.cookie })));
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  const winner = results.findIndex(result => result.status === 200);
  assert.equal(results[1 - winner].data.messageKey, 'gift.contentEdit.limitReached');
  const updated = await guest();
  assert.equal(updated.id, gift.id);
  assert.equal(updated.url, gift.url);
  assert.equal(updated.expiresAt, gift.expiresAt);
  assert.equal(updated.rsvp.status, 'attending');
  assert.equal(updated.rsvp.partySize, 2);
  assert.equal(updated.documentSnapshot.bindings.message.value, saves[winner].document.bindings.message.value);
  assert.deepEqual(await api(ownerPath + '/recipients'), recipientsBefore);
  assert.equal((await api(ownerPath + '/replies')).replies[0].id, reply.id);
  assert.deepEqual((await api(editPath + '/apply', inputFor(saves[winner]))).usage, { edited: 1, available_edit: 1 });

  await api(limitPath, { available_edit: 2 }, admin);
  const adminList = await api('/designs/admin/gifts?q=' + gift.id, undefined, admin);
  assert.deepEqual(adminList.items[0].contentEdit, { edited: 1, available_edit: 2 });
  const next = await start();
  next.document.bindings.message.value = 'Cập nhật lần hai';
  addPhoto(next.document, assetId);
  await api(editPath + '/apply', inputFor(await save(next)));
  assert.equal((await request(linkPath + `/assets/${assetId}` + query)).status, 200);
  assert.equal((await guest()).documentSnapshot.bindings.message.value, 'Cập nhật lần hai');
  const exhausted = (await api(ownerPath)).gift;
  assert.deepEqual(exhausted.contentEdit, { edited: 2, available_edit: 2 });
  assert.match(successPage(exhausted), /Đã cập nhật 2\/2 lần/);
  assert.match(successPage(exhausted), /Đã quá giới hạn cập nhật thiệp đã xuất bản/);
  assert.equal((await api(editPath, { mutationId: randomUUID() }, sender, 409)).messageKey, 'gift.contentEdit.limitReached');
  assert.equal((await api('/gifts/gifts/from-design', publish)).gift.id, gift.id);

  const search = (query = '') => api('/designs/admin/gifts?' + query, undefined, admin);
  assert.deepEqual((await search()).editSettings, { available_edit: 1, revision: 0, writable: true });
  assert.deepEqual((await search('q=thiep+kiem+thu&edits=exhausted&mode=list')).items.map(item => item.id), [gift.id]);
  assert.equal((await search('q=card+sender&edits=remaining')).items.length, 0);
  assert.deepEqual((await search('q=' + encodeURIComponent(gift.inviteUrl))).items.map(item => item.id), [gift.id]);
  assert.deepEqual((await search('q=' + design.id)).items.map(item => item.id), [gift.id]);
  await api(systemLimitPath, { available_edit: 3, expectedRevision: 0 }, sender, 403);
  await api(systemLimitPath, { available_edit: 3, expectedRevision: 0 }, admin);
  await api(systemLimitPath, { available_edit: 4, expectedRevision: 0 }, admin, 409);
  assert.deepEqual((await search('q=card+sender&edits=remaining')).items.map(item => item.id), [gift.id]);
  assert.deepEqual((await api(ownerPath)).gift.contentEdit, { edited: 2, available_edit: 3 });
  const third = await start();
  third.document.bindings.message.value = 'Cập nhật theo mức chung';
  await api(editPath + '/apply', inputFor(await save(third)));
  assert.equal((await guest()).documentSnapshot.bindings.message.value, 'Cập nhật theo mức chung');
  const newGift = (await api('/gifts/gifts/from-design', { ...publish, idempotencyKey: randomUUID() }, sender, 201)).gift;
  assert.deepEqual((await api(`/gifts/gifts/mine/${newGift.slug}`)).gift.contentEdit, { edited: 0, available_edit: 3 });
  await api(limitPath, { available_edit: 5 }, admin);
  await api(systemLimitPath, { available_edit: 4, expectedRevision: 1 }, admin);
  assert.deepEqual((await api(ownerPath)).gift.contentEdit, { edited: 3, available_edit: 5 });
  assert.deepEqual((await api(`/gifts/gifts/mine/${newGift.slug}`)).gift.contentEdit, { edited: 0, available_edit: 4 });
  // Bảng quản trị: cỡ trang, sắp xếp hai chiều và số đếm theo trạng thái không phụ thuộc thẻ trạng thái đang chọn.
  const newest = await search('size=50');
  assert.equal(newest.pagination.pageSize, 50);
  assert.equal(newest.counts.all, newest.pagination.total);
  assert.deepEqual((await search('size=50&dir=asc')).items.map(item => item.id), newest.items.map(item => item.id).reverse());
  assert.deepEqual((await search('q=card+sender&sort=replies&dir=desc&size=100')).items.map(item => item.id).sort(),
    [gift.id, newGift.id].sort());
  assert.equal((await search('q=card+sender&sort=expires&dir=asc')).items.length, 2);
  const blockedOnly = await search('q=card+sender&status=blocked');
  assert.equal(blockedOnly.pagination.total, 0);
  assert.deepEqual(blockedOnly.counts, { all: 2, active: 2, expired: 0, revoked: 0, blocked: 0 });
  assert.equal((await search('status=active')).pagination.total, newest.counts.active);
  for (const query of ['size=30', 'sort=title', 'dir=up']) await api('/designs/admin/gifts?' + query, undefined, admin, 400);
  if (fixture.connection) {
    const { checks } = await readIntegrityCounts(fixture.connection);
    assert.equal(checks.find(item => item.id === 'publication_owner')?.violations, '0');
    // Migration 055: cột sinh khớp payload và đủ bốn chỉ mục cho bảng quản trị.
    const [generated] = await fixture.connection.query(
      `SELECT id, admin_revoked, admin_recipient_mode, JSON_UNQUOTE(JSON_EXTRACT(payload, '$.recipientMode')) AS mode FROM gifts WHERE id IN (?, ?)`,
      [gift.id, newGift.id]);
    assert.equal(generated.length, 2);
    for (const row of generated) {
      assert.equal(Number(row.admin_revoked), 0);
      assert.equal(row.admin_recipient_mode, row.mode && row.mode !== 'null' ? row.mode : 'manual');
    }
    const indexes = await readIndexMetadata(fixture.connection);
    for (const query of ['gift-admin-recent', 'gift-admin-replies', 'gift-admin-status', 'gift-admin-mode']) {
      assert.equal(indexes.checks.find(check => check.query === query)?.status, 'prefix_found', query);
    }
  }
  console.log('PASS published edits preserve the shared link, invite, roster, replies, RSVP, expiry and media; only admin increases available_edit');
  console.log('PASS admin search and filters, stale settings conflict, existing and future cards inherit the system limit; higher individual limits persist');
  console.log('PASS admin gift table page sizes, two-way sorting and per-status counts');
} finally {
  await fixture.close();
}
