import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createAdminAudit } from '../../src/modules/admin-audit/index.mjs';
import { createStudioCatalog, registerStudioCatalogRoutes } from '../../src/modules/studio-catalog/index.mjs';
import { Router } from '../../src/shared/http.mjs';

const admin = { sub: 'qa-catalog-admin', role: 'admin' };
const creator = { sub: 'qa-catalog-creator', role: 'creator' };
const reason = 'operational_correction';
const command = expectedRevision => ({ expectedRevision, reason });
const eligible = [
  ['set', 'cherry-post', 'sets'],
  ['sticker', 'daisy', 'stickers'],
  ['resource', 'background-solid', 'resources'],
];

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'momevia-catalog-pricing-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const adminAudit = createAdminAudit({ filepath: path.join(dir, 'audit.json') });
  const catalog = createStudioCatalog({
    filepath: path.join(dir, 'catalog.json'), mediaRoot: path.join(dir, 'media'), adminAudit,
  });
  return { catalog, adminAudit };
}

test('Admin price metadata treats legacy rows as unset, keeps 0 and preserves separate draft and published versions', async t => {
  const { catalog } = await fixture(t);
  assert((await catalog.seed()) > 0);
  for (const [kind, id, group] of eligible) {
    const initial = (await catalog.detail(admin, kind, id)).item;
    assert.equal(initial.draft.priceVnd, null);
    assert.equal(initial.published.priceVnd, null);
    assert.equal((await catalog.history(admin, kind, id)).items[0].content.priceVnd, null);
    assert.equal((await catalog.adminList(admin, { kind, q: id })).items.find(entry => entry.id === id).draft.priceVnd, null);

    const free = await catalog.save(admin, kind, id, { expectedRevision: 1, priceVnd: 0 });
    assert.equal(free.draft.priceVnd, 0);
    assert.equal(free.published.priceVnd, null);
    const published = await catalog.command(admin, kind, id, 'publish', command(2));
    assert.equal(published.published.priceVnd, 0);
    assert.equal(published.publishedRevision, 3);

    const priced = await catalog.save(admin, kind, id, { expectedRevision: 3, priceVnd: 999_999_999 });
    assert.equal(priced.draft.priceVnd, 999_999_999);
    assert.equal(priced.published.priceVnd, 0);
    const edited = await catalog.save(admin, kind, id, { expectedRevision: 4, order: 777 });
    assert.equal(edited.draft.priceVnd, 999_999_999);
    const hidden = await catalog.command(admin, kind, id, 'hide', command(5));
    assert.equal(hidden.draft.priceVnd, 999_999_999);
    assert.equal(hidden.published.priceVnd, 0);
    assert.equal(await catalog.getPublished(kind, id), null);
    const restored = await catalog.command(admin, kind, id, 'restore', command(6));
    assert.equal(restored.publishedRevision, 3);
    assert.equal(restored.published.priceVnd, 0);
    assert.equal(restored.draft.priceVnd, 999_999_999);
    const cleared = await catalog.save(admin, kind, id, { expectedRevision: 7, priceVnd: null });
    assert.equal(cleared.draft.priceVnd, null);
    assert.equal(cleared.published.priceVnd, 0);

    const trail = (await catalog.history(admin, kind, id)).items;
    assert.equal(trail.find(entry => entry.revision === 3).content.priceVnd, 0);
    assert.equal(trail.find(entry => entry.revision === 4).content.priceVnd, 999_999_999);
    assert.equal(trail.find(entry => entry.revision === 8).content.priceVnd, null);
    assert.equal(Object.hasOwn(await catalog.getPublished(kind, id), 'priceVnd'), false);
    assert.equal(Object.hasOwn(await catalog.getPublishedVersion(kind, id, 3), 'priceVnd'), false);
    assert.equal(Object.hasOwn((await catalog.publicList({ kind }))[group].find(entry => entry.id === id), 'priceVnd'), false);
  }
  assert.equal(await catalog.seed(), 0);
  assert.equal((await catalog.detail(admin, 'set', 'cherry-post')).item.published.priceVnd, 0);
});

test('Catalog pricing validates JSON types, excludes topics and carries draft price into copies and the audit event', async t => {
  const { catalog, adminAudit } = await fixture(t);
  for (const priceVnd of ['0', -1, 0.5, 1_000_000_000, undefined, NaN, Infinity, false, {}]) {
    await assert.rejects(catalog.save(admin, 'set', 'cherry-post', { expectedRevision: 1, priceVnd }),
      { status: 422, code: 'STUDIO_CATALOG_INVALID_PRICE' });
  }
  await assert.rejects(catalog.save(admin, 'topic', 'wedding', { expectedRevision: 1, priceVnd: null }),
    { status: 422, code: 'STUDIO_CATALOG_PRICE_UNSUPPORTED' });
  assert(!Object.hasOwn((await catalog.detail(admin, 'topic', 'wedding')).item.draft, 'priceVnd'));
  const initial = (await catalog.detail(admin, 'set', 'cherry-post')).item;
  assert.equal(initial.revision, 1);
  await catalog.save(admin, 'set', 'cherry-post', { expectedRevision: 1, priceVnd: 1, reason });
  await catalog.command(admin, 'set', 'cherry-post', 'publish', command(2));
  await catalog.save(admin, 'set', 'cherry-post', { expectedRevision: 3, priceVnd: 27_000, reason });
  const duplicate = await catalog.duplicateSet(admin, 'qa-priced-copy', { sourceId: 'cherry-post' });
  assert.equal(duplicate.draft.priceVnd, 27_000);
  assert.equal(duplicate.published, null);
  assert.equal((await catalog.detail(admin, 'set', 'cherry-post')).item.published.priceVnd, 1);
  const events = (await adminAudit.query({ targetId: 'cherry-post' })).items;
  const lastEdit = events.find(entry => entry.after.revision === 4);
  assert.equal(lastEdit.before.priceVnd, 1);
  assert.equal(lastEdit.after.priceVnd, 27_000);
  assert.equal(lastEdit.after.publishedPriceVnd, 1);
  assert.equal(lastEdit.reason, reason);
});

test('Catalog pricing remains Admin-only and follows the same HTTP validation and concurrency boundary', async t => {
  const { catalog } = await fixture(t);
  const router = new Router();
  let actor = null;
  registerStudioCatalogRoutes(router, { catalog, resolveUser: () => actor });
  const server = router.listen(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const url = base + '/admin/studio-catalog/set/cherry-post';
  const put = priceVnd => fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expectedRevision: 1, priceVnd }),
  });
  assert.equal((await put(0)).status, 401);
  actor = creator;
  assert.equal((await put(0)).status, 403);
  assert.equal((await fetch(url)).status, 403);
  assert.equal((await fetch(url + '/history')).status, 403);
  actor = admin;
  assert.equal((await put('0')).status, 422);
  const raced = await Promise.all([put(0), put(19_000)]);
  assert.deepEqual(raced.map(response => response.status).sort(), [200, 409]);
  const editor = await (await fetch(url)).json();
  assert([0, 19_000].includes(editor.item.draft.priceVnd));
  assert.equal(editor.item.published.priceVnd, null);
  actor = null;
  const publicRows = await (await fetch(base + '/studio-catalog?kind=set')).json();
  assert(publicRows.sets.every(row => !Object.hasOwn(row, 'priceVnd')));
});

test('Admin pricing filter uses draft prices across all matching rows before paging and excludes topics', async t => {
  const { catalog } = await fixture(t);
  const names = { vi: 'Giá kiểm thử', en: 'Pricing QA' };
  for (let i = 0; i < 13; i++) {
    await catalog.save(admin, 'set', 'pricing-set-' + i, { expectedRevision: 0, name: names, priceVnd: i + 1 });
  }
  await catalog.save(admin, 'set', 'pricing-free', { expectedRevision: 0, name: names, priceVnd: 0 });
  await catalog.save(admin, 'set', 'pricing-unset', { expectedRevision: 0, name: names });
  await catalog.save(admin, 'topic', 'pricing-topic', { expectedRevision: 0, name: names });
  const second = await catalog.adminList(admin, { q: 'Pricing QA', pricing: 'priced', page: 2 });
  assert.deepEqual(second.pagination, { page: 2, pageSize: 10, total: 13, totalPages: 2 });
  assert(second.items.every(item => item.draft.priceVnd > 0));
  assert.deepEqual((await catalog.adminList(admin, { q: 'Pricing QA', pricing: 'free' })).items.map(item => item.id), ['pricing-free']);
  assert.deepEqual((await catalog.adminList(admin, { q: 'Pricing QA', pricing: 'unset' })).items.map(item => item.id), ['pricing-unset']);
  assert.equal((await catalog.adminList(admin, { q: 'Pricing QA', pricing: '' })).pagination.total, 16);
  assert.equal((await catalog.adminList(admin, { kind: 'topic', pricing: 'unset' })).pagination.total, 0);
  await assert.rejects(catalog.adminList(admin, { pricing: 'discount' }),
    { status: 400, code: 'STUDIO_CATALOG_INVALID_FILTER' });
});
