import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from '../../../../src/shared/http.mjs';
import { MySqlClient } from '../../../../src/infrastructure/mysql/client.mjs';
import { MySqlUsersRepository } from '../../../../src/modules/identity/accounts/mysql.repositories.mjs';
import { createAdminAudit } from '../../../../src/modules/admin-audit/index.mjs';
import { createStudioCatalog, registerStudioCatalogRoutes } from '../../../../src/modules/studio-catalog/index.mjs';
import { registerStudioResourceRoutes } from '../../../../src/modules/studio-resources/index.mjs';

const usagePath = id => '/admin/studio-resources/' + id + '/usage';
const actor = { sub: 'qa-resource-admin', role: 'admin' };
const date = '2026-12-04T09:00:00.000Z';
const sampleDocument = {
  cardStudio: {
    background: { kind: 'solid' },
    card: { elements: [{ props: { font: 'serif', text: 'private recipient text' } }] },
    pages: [{ card: { elements: [{ props: { frame: 'arch', caption: 'private caption' } }] } }],
    items: { record: { trackId: 'music-happy' } },
    details: { blocks: [{ trackId: 'music-wintery' }] },
  },
};

async function setup(t, designs, mysqlClient) {
  const dir = await mkdtemp(join(tmpdir(), 'momevia-admin-resources-qa-'));
  const mode = designs.profile.mode;
  const adminAudit = createAdminAudit({ mode, mysqlClient, filepath: join(dir, 'audit.json') });
  const catalog = createStudioCatalog({ mode, mysqlClient, adminAudit, filepath: join(dir, 'catalog.json') });
  const router = new Router();
  const resolveUser = req => req.headers['qa-role'] ? { ...actor, role: req.headers['qa-role'] } : null;
  registerStudioCatalogRoutes(router, { catalog, resolveUser });
  registerStudioResourceRoutes(router, { catalog, resolveUser, designs, mysqlClient });
  const server = router.listen(0);
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  async function call(path, status, role = 'admin', body) {
    const headers = role ? { 'qa-role': role } : {};
    const response = await fetch(base + path, body ? {
      method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body),
    } : { headers });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  }
  return { call, catalog };
}

test('Admin resources report bounded current drafts, pinned snapshots and matching design sets, without private content', async t => {
  const drafts = Object.fromEntries(Array.from({ length: 520 }, (_, index) => ['draft-' + index, {
    id: 'draft-' + index, updatedAt: new Date(Date.parse(date) - index * 60_000).toISOString(),
    document: index === 0 ? sampleDocument : { cardStudio: { background: { kind: 'paper' } } },
  }]));
  drafts.archived = { id: 'archived', archivedAt: date, updatedAt: date, document: sampleDocument };
  const { call, catalog } = await setup(t, { profile: { mode: 'json' }, repository: { read: () => ({
    designs: drafts,
    versions: { version: { document: sampleDocument } },
    publications: { first: { result: { gift: { id: 'secret-gift-id', designVersionId: 'version', createdAt: date } } } },
  }) } });
  await call(usagePath('font-display'), 401, null);
  await call(usagePath('font-display'), 403, 'creator');
  await call(usagePath('font-display'), 403, 'sender');
  await call(usagePath('unknown'), 404);
  const result = await call(usagePath('font-display'), 200);
  assert.equal(result.capability, 'studio');
  assert.deepEqual(result.drafts, { scanned: 500, matching: 1, limited: true });
  assert.deepEqual(result.publications, { scanned: 1, matching: 1, limited: false });
  assert(result.sets.some(set => set.published));
  assert.doesNotMatch(JSON.stringify(result), /private recipient text|secret-gift-id|draft-0/);
  assert.equal((await call(usagePath('frame-arch'), 200)).drafts.matching, 1);
  assert.equal((await call(usagePath('music-music-wintery'), 200)).publications.matching, 1);
  assert.equal((await call(usagePath('sfx-2-seal-peel'), 200)).capability, 'library');

  const endpoint = '/admin/studio-catalog/resource/font-display';
  await call(endpoint, 200, 'admin', { expectedRevision: 1,
    name: { vi: 'Tên thử nghiệm', en: 'Trial name' }, rights: { author: 'Test author', license: 'OFL', sourceUrl: 'https://example.test/license' } });
  await call(endpoint + '/publish', 409, 'admin', { expectedRevision: 1, reason: 'operational_correction' });
  await call(endpoint + '/publish', 200, 'admin', { expectedRevision: 2, reason: 'operational_correction' });
  await call(endpoint + '/hide', 200, 'admin', { expectedRevision: 3, reason: 'operational_correction' });
  assert.equal(await catalog.getPublished('resource', 'font-display'), null);
  assert.equal((await catalog.getPublishedVersion('resource', 'font-display', 1)).definition.token, 'display');
  assert.equal((await call(usagePath('font-display'), 200)).publications.matching, 1);
  await call(endpoint + '/restore', 200, 'admin', { expectedRevision: 4, reason: 'operational_correction' });
  assert.equal((await catalog.getPublished('resource', 'font-display')).name.en, 'Trial name');
  const history = await call(endpoint + '/history', 200);
  assert.equal(history.items.length, 5);
});

test('Bulk usage counts many resources in one pass, skips unknown ids and keeps private content out', async t => {
  const { call } = await setup(t, { profile: { mode: 'json' }, repository: { read: () => ({
    designs: { one: { id: 'one', updatedAt: date, document: sampleDocument } },
    versions: { version: { document: sampleDocument } },
    publications: { first: { result: { gift: { id: 'secret-gift-id', designVersionId: 'version', createdAt: date } } } },
  }) } });
  const bulk = '/admin/studio-resources/usage';
  await call(bulk, 401, null, { ids: ['font-display'] });
  await call(bulk, 403, 'sender', { ids: ['font-display'] });
  for (const body of [{ ids: [] }, { ids: ['font-display', 'font-display'] }, { ids: ['Bad Id'] }, { ids: Array.from({ length: 101 }, (_, i) => 'font-' + i) }, { ids: ['font-display'], extra: 1 }])
    await call(bulk, 422, 'admin', body);
  const result = await call(bulk, 200, 'admin', { ids: ['font-display', 'frame-arch', 'font-arial', 'sfx-2-seal-peel', 'unknown'] });
  const byId = Object.fromEntries(result.items.map(item => [item.id, item]));
  assert.deepEqual(result.missing, ['unknown']);
  assert.deepEqual(byId['font-display'].drafts, { scanned: 1, matching: 1, limited: false });
  assert.equal(byId['font-display'].publications.matching, 1);
  assert.equal(byId['frame-arch'].publications.matching, 1);
  assert.equal(byId['font-arial'].drafts.matching, 0);
  assert.equal(byId['sfx-2-seal-peel'].capability, 'library');
  assert.equal(byId['sfx-2-seal-peel'].drafts, null);
  // Khớp đúng kết quả của API một mục.
  const single = await call(usagePath('font-display'), 200);
  assert.deepEqual({ ...byId['font-display'], id: undefined, setsLimited: result.setsLimited }, { ...single, id: undefined });
  assert.doesNotMatch(JSON.stringify(result), /private recipient text|secret-gift-id/);
});

test('Bulk commands run each item with its own revision and audit, reporting per-item failures', async t => {
  const { call, catalog } = await setup(t, { profile: { mode: 'json' }, repository: { read: () => ({ designs: {}, versions: {}, publications: {} }) } });
  const bulk = action => '/admin/studio-catalog/bulk/resource/' + action;
  const reason = 'operational_correction';
  const items = [{ id: 'font-arial', expectedRevision: 1 }, { id: 'font-georgia', expectedRevision: 1 }];
  await call(bulk('hide'), 401, null, { items, reason });
  await call(bulk('hide'), 403, 'sender', { items, reason });
  await call(bulk('explode'), 404, 'admin', { items, reason });
  await call('/admin/studio-catalog/bulk/planet/hide', 404, 'admin', { items, reason });
  await call(bulk('hide'), 422, 'admin', { items, reason: 'because' });
  await call(bulk('hide'), 422, 'admin', { items: [...items, items[0]], reason });
  const hidden = await call(bulk('hide'), 200, 'admin', { items: [...items, { id: 'font-georgia-x', expectedRevision: 1 }], reason });
  assert.deepEqual(hidden.results.map(result => [result.id, result.ok]), [['font-arial', true], ['font-georgia', true], ['font-georgia-x', false]]);
  // Mã không tồn tại được báo giống lệnh một mục (xung đột phiên bản), không làm hỏng cả lô.
  assert.equal(hidden.results[2].status, 409);
  assert.equal(hidden.results[0].item.status, 'hidden');
  assert.equal(await catalog.getPublished('resource', 'font-arial'), null);
  // Ẩn hàng loạt chỉ gỡ khỏi danh sách chọn: thiệp và bản nháp đã dùng phông này vẫn lưu, vẫn hiển thị được;
  // chỉ lần chọn mới bị chặn. Bản đã công bố trước đó vẫn đọc được cho thiệp đã gửi.
  const card = {
    envelope: { pattern: 'none' }, liner: { pattern: 'none' }, background: { kind: 'paper' }, openEffect: { kind: 'none' }, items: {},
    card: { pattern: 'none', elements: [{ type: 'text', id: 'one', props: { font: 'arial' } }] },
  };
  await assert.doesNotReject(catalog.requireSelectableResources(card, card));
  const before = structuredClone(card);
  before.card.elements[0].props.font = 'serif';
  await assert.rejects(catalog.requireSelectableResources(before, card), { status: 422, code: 'STUDIO_CATALOG_RESOURCE_UNAVAILABLE' });
  assert.ok(await catalog.getPublishedVersion('resource', 'font-arial', 1));
  // Phiên bản cũ (đã bị người khác đổi) và mục đã ẩn thì báo lỗi riêng, mục hợp lệ vẫn chạy.
  const again = await call(bulk('restore'), 200, 'admin', { items: [{ id: 'font-arial', expectedRevision: 1 }, { id: 'font-georgia', expectedRevision: 2 }], reason });
  assert.deepEqual(again.results.map(result => [result.ok, result.status ?? 200]), [[false, 409], [true, 200]]);
  const history = await call('/admin/studio-catalog/resource/font-georgia/history', 200);
  assert.deepEqual(history.items.slice(0, 2).map(version => version.action), ['restored', 'hidden']);
});

test('Resource references are bounded and projected in MySQL before leaving the database', {
  skip: process.env.TEST_ADMIN_RESOURCES_MYSQL !== '1',
}, async t => {
  assert.equal(process.env.MYSQL_HOST, '127.0.0.1');
  assert.match(process.env.MYSQL_DATABASE || '', /^momevia_accounts_qa(?:_[a-z0-9]+)?$/);
  assert.ok(Number(process.env.MYSQL_PORT) >= 3307);
  const db = new MySqlClient();
  const ownerId = randomUUID(), designId = randomUUID(), versionId = randomUUID(), giftId = randomUUID();
  t.after(async () => {
    try {
      await db.execute('DELETE FROM gifts WHERE id=?', [giftId]);
      await db.execute('DELETE FROM design_versions WHERE id=?', [versionId]);
      await db.execute('DELETE FROM designs WHERE id=?', [designId]);
      await db.execute('DELETE FROM users WHERE id=?', [ownerId]);
    } finally { await db.close(); }
  });
  await new MySqlUsersRepository(db).insert({ id: ownerId, provider: 'demo', providerId: ownerId,
    role: 'sender', name: 'Resources QA owner', createdAt: date });
  const payload = JSON.stringify(sampleDocument);
  await db.execute(`INSERT INTO designs (id,owner_id,title,source_kind,provenance,policy,revision,schema_version,
    document,document_hash,created_at,updated_at) VALUES (?,?,'Private QA design','blank','{}','{}',1,1,?,'hash',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))`,
  [designId, ownerId, payload]);
  await db.execute(`INSERT INTO design_versions (id,design_id,revision,schema_version,runtime_version,
    document_hash,document,created_at) VALUES (?,?,1,1,1,'hash',?,UTC_TIMESTAMP(3))`, [versionId, designId, payload]);
  await db.execute(`INSERT INTO gifts (id,slug,user_id,recipient_name,sender_name,message,created_at,expires_at,payload,source_kind,design_version_id)
    VALUES (?,?,?,'Private QA recipient','Private QA sender','Private QA message',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3)+INTERVAL 1 DAY,'{}','blank',?)`,
  [giftId, giftId, ownerId, versionId]);
  const { call } = await setup(t, { profile: { mode: 'mysql' } }, db);
  const result = await call(usagePath('font-display'), 200);
  assert.equal(result.drafts.matching, 1);
  assert.equal(result.publications.matching, 1);
  assert.doesNotMatch(JSON.stringify(result), /Private QA|private recipient text/);
  assert.equal((await call(usagePath('frame-arch'), 200)).publications.matching, 1);
  // Kiểm tra nhiều mục trong một truy vấn cho ra cùng số đếm với từng mục.
  const bulk = await call('/admin/studio-resources/usage', 200, 'admin', { ids: ['font-display', 'frame-arch', 'font-arial', 'music-music-wintery'] });
  const byId = Object.fromEntries(bulk.items.map(item => [item.id, item]));
  assert.equal(byId['font-display'].drafts.matching, 1);
  assert.equal(byId['frame-arch'].publications.matching, 1);
  assert.equal(byId['font-arial'].publications.matching, 0);
  assert.equal(byId['music-music-wintery'].drafts.matching, 1);
  assert.doesNotMatch(JSON.stringify(bulk), /Private QA|private recipient text/);
});

test('Unavailable usage storage suppresses counts without obscuring catalog set references', async t => {
  const { call } = await setup(t, { profile: { mode: 'json', supported: false } });
  const result = await call(usagePath('font-display'), 200);
  assert.equal(result.status, 'storage_unavailable');
  assert.equal(result.drafts, null);
  assert.equal(result.publications, null);
  assert(result.sets.length > 0);
});
