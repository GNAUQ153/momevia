import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from '../../src/shared/http.mjs';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';
import { MySqlUsersRepository } from '../../src/modules/identity/mysql.repositories.mjs';
import { createAdminAudit } from '../../src/modules/admin-audit/index.mjs';
import { createStudioCatalog, registerStudioCatalogRoutes } from '../../src/modules/studio-catalog/index.mjs';
import { registerStudioResourceRoutes } from '../../src/modules/studio-resources/index.mjs';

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
  drafts.creator = { id: 'creator', provenance: { purpose: 'creator' }, updatedAt: date, document: sampleDocument };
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
});

test('Unavailable usage storage suppresses counts without obscuring catalog set references', async t => {
  const { call } = await setup(t, { profile: { mode: 'json', supported: false } });
  const result = await call(usagePath('font-display'), 200);
  assert.equal(result.status, 'storage_unavailable');
  assert.equal(result.drafts, null);
  assert.equal(result.publications, null);
  assert(result.sets.length > 0);
});
