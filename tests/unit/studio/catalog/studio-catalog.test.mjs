import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Router } from '../../../../src/shared/http.mjs';
import { createAdminAudit } from '../../../../src/modules/admin-audit/index.mjs';
import { createStudioCatalog, registerStudioCatalogRoutes } from '../../../../src/modules/studio-catalog/index.mjs';
import { studioOccasionSets } from '../../../../src/modules/studio-catalog/occasion-sets.mjs';
import { resourceChoices } from '../../../../web/js/shared/card-studio/managed-resources.js';
import { CARD_TEMPLATE_IDS, STICKERS, STICKER_THEMES, stickerById } from '../../../../web/js/shared/card-studio/index.js';

const admin = { sub: 'qa-admin', role: 'admin' };
const anotherAdmin = { sub: 'qa-second-admin', role: 'admin' };
const sender = { sub: 'qa-sender', role: 'sender' };
const creator = { sub: 'qa-creator', role: 'sender' };
const requested = 'operational_correction';
const defaultSetIds = [...CARD_TEMPLATE_IDS, ...studioOccasionSets().map(set => set.id)];

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'momevia-studio-catalog-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const adminAudit = createAdminAudit({ filepath: path.join(dir, 'audit.json') });
  const config = { filepath: path.join(dir, 'catalog.json'), adminAudit };
  return { config, catalog: createStudioCatalog(config) };
}

const draft = expectedRevision => ({
  expectedRevision, name: { vi: 'Ngày đặc biệt', en: 'Special day' },
  description: { vi: 'Nhãn dùng cho danh mục', en: 'Catalog label' }, order: 999,
});
const change = expectedRevision => ({ expectedRevision, reason: requested });

test('Built-in catalog preserves stable IDs and order, including retired aliases as read-only compatibility', async t => {
  const { catalog } = await fixture(t);
  const before = await catalog.publicList();
  assert.deepEqual(before.sets.map(set => set.id), defaultSetIds);
  assert.deepEqual(before.stickers.map(item => item.id), STICKERS.map(item => item.id));
  assert.equal(before.stickers.filter(item => item.definition.animated).length, 60);
  assert(STICKER_THEMES.every(id => before.topics.some(item => item.id === id)));
  assert(before.topics.some(item => item.id === 'wedding'));
  assert(before.resources.filter(item => item.resourceType === 'music').every(item => !Object.hasOwn(item, 'rights')));
  assert(before.resources.some(item => item.resourceType === 'font'));
  assert.equal(stickerById('cutout-15-sky-blue-blossom'), stickerById('cutout-14-sky-blue-blossom'));
  assert.equal(await catalog.getPublished('sticker', 'cutout-15-sky-blue-blossom'), null);
  assert.deepEqual(await catalog.publicList({ kind: 'sticker' }), { sets: [], stickers: before.stickers, topics: [], resources: [] });
  assert((await catalog.seed()) > 720);
  assert.equal(await catalog.seed(), 0);
  assert.deepEqual(await catalog.publicList(), before);
});

test('repairs untranslated sticker names in saved catalog without overwriting custom names', async t => {
  const { catalog, config } = await fixture(t);
  await catalog.seed();
  const state = JSON.parse(await readFile(config.filepath, 'utf8'));
  const item = state.items.find(row => row.kind === 'sticker' && row.id === 'little-jellyfish');
  const version = state.versions.find(row => row.kind === item.kind && row.id === item.id);
  const key = 'cardStudio.sticker.' + item.id;
  item.draft.name = { vi: key, en: 'Custom jellyfish' };
  item.published.name = { vi: key, en: key };
  version.content.name = { vi: key, en: key };
  await writeFile(config.filepath, JSON.stringify(state));

  const detail = (await catalog.detail(admin, 'sticker', item.id)).item;
  assert.deepEqual(detail.draft.name, { vi: 'Sứa nhỏ bơi', en: 'Custom jellyfish' });
  assert.deepEqual(detail.published.name, { vi: 'Sứa nhỏ bơi', en: 'Swimming jellyfish' });
  assert.equal((await catalog.publicList({ kind: 'sticker' })).stickers.find(row => row.id === item.id).name.vi, 'Sứa nhỏ bơi');
  assert.equal((await catalog.adminList(admin, { kind: 'sticker', q: 'Sứa nhỏ bơi' })).items[0].id, item.id);
  assert.equal((await catalog.getPublishedVersion('sticker', item.id, 1)).name.vi, 'Sứa nhỏ bơi');
  assert.equal((await catalog.history(admin, 'sticker', item.id, {})).items[0].content.name.vi, 'Sứa nhỏ bơi');
  await catalog.command(admin, 'sticker', item.id, 'hide', change(1));
  assert.deepEqual((await catalog.detail(admin, 'sticker', item.id)).item.draft.name, detail.draft.name);
});

test('Stored rows of the removed Pixel art stickers and topic stay out of the catalog', async t => {
  const { catalog, config } = await fixture(t);
  await catalog.seed();
  const state = JSON.parse(await readFile(config.filepath, 'utf8'));
  const sticker = state.items.find(row => row.kind === 'sticker' && row.id === 'little-jellyfish');
  const topic = state.items.find(row => row.kind === 'topic' && row.id === 'kawaii');
  state.items.push({ ...structuredClone(sticker), id: 'pixel-burger' }, { ...structuredClone(topic), id: 'pixel' });
  await writeFile(config.filepath, JSON.stringify(state));
  const listed = await catalog.publicList();
  assert.equal(listed.stickers.some(item => item.id.startsWith('pixel-')), false);
  assert.equal(listed.topics.some(item => item.id === 'pixel'), false);
  assert.equal(await catalog.getPublished('sticker', 'pixel-burger'), null);
  assert.equal((await catalog.adminList(admin, { kind: 'sticker', q: 'pixel' })).items.length, 0);
  await assert.rejects(catalog.detail(admin, 'sticker', 'pixel-burger'), { status: 404 });
});

test('saved set translation keys resolve in the catalog and editor while custom copy survives', async t => {
  const { catalog, config } = await fixture(t);
  await catalog.seed();
  const state = JSON.parse(await readFile(config.filepath, 'utf8'));
  const id = 'valentine-post';
  const item = state.items.find(row => row.kind === 'set' && row.id === id);
  const version = state.versions.find(row => row.kind === 'set' && row.id === id);
  for (const content of [item.draft, item.published, version.content]) {
    content.name = { vi: 'cardStudio.template.valentine-post.name', en: 'A custom Valentine' };
    content.description = { vi: 'cardStudio.template.valentine-post.note', en: 'Custom note' };
  }
  await writeFile(config.filepath, JSON.stringify(state));
  for (const entry of [(await catalog.publicList({ kind: 'set' })).sets.find(set => set.id === id),
    await catalog.getPublishedVersion('set', id, 1), (await catalog.detail(admin, 'set', id)).item.draft]) {
    assert.deepEqual(entry.name, { vi: 'Thư gửi người thương', en: 'A custom Valentine' });
    assert.equal(entry.description.vi, 'Một xấp thư buộc dây và dấu tim trên nền hồng phấn.');
    assert.equal(entry.description.en, 'Custom note');
  }
});

test('JSON concurrency, immutable published versions and hidden item restore', async t => {
  const { config, catalog } = await fixture(t);
  const sameFileCatalog = createStudioCatalog({ ...config, adminAudit: createAdminAudit({ filepath: config.filepath + '.audit' }) });
  const id = 'cherry-post';
  const first = await catalog.getPublished('set', id);
  const [next, conflict] = await Promise.allSettled([
    catalog.save(admin, 'set', id, draft(1)), sameFileCatalog.save(anotherAdmin, 'set', id, draft(1)),
  ]);
  assert.equal(next.status, 'fulfilled');
  assert.equal(conflict.reason.status, 409);
  assert.deepEqual(await catalog.getPublished('set', id), first);
  const published = await sameFileCatalog.command(admin, 'set', id, 'publish', change(2));
  assert.equal(published.publishedRevision, 3);
  assert.equal((await catalog.getPublished('set', id)).name.vi, 'Ngày đặc biệt');
  await catalog.command(admin, 'set', id, 'hide', change(3));
  assert.equal(await catalog.getPublished('set', id), null);
  const hidden = await catalog.adminList(admin, { status: 'hidden', q: 'ngay DAC' });
  assert.equal(hidden.items[0].id, id);
  assert.deepEqual(await catalog.getPublishedVersion('set', id, 1), first);
  assert.equal((await catalog.getPublishedVersion('set', id, 3)).name.vi, 'Ngày đặc biệt');
  assert.equal(await catalog.getPublishedVersion('set', id, 2), null);
  await catalog.command(admin, 'set', id, 'restore', change(4));
  assert.equal((await catalog.getPublished('set', id)).revision, 3);
  assert.equal((await catalog.history(admin, 'set', id)).items.length, 5);
  assert((await catalog.seed()) > 700);
  assert.equal(await catalog.seed(), 0);
  assert.equal((await catalog.getPublished('set', id)).name.vi, 'Ngày đặc biệt');
  const recorded = await config.adminAudit.query({ targetId: id });
  assert.equal(recorded.items.length, 4);
  assert(recorded.items.every(item => item.targetType === 'studio_set'));
  assert(!JSON.stringify(recorded).includes('Ngày đặc biệt'));
});

test('Only renderer-backed drafts can be published, references require selectable topics, and rights stay private', async t => {
  const { catalog } = await fixture(t);
  assert.equal((await catalog.save(admin, 'sticker', 'new-draft', draft(0))).status, 'draft');
  await assert.rejects(catalog.command(admin, 'sticker', 'new-draft', 'publish', change(1)),
    { status: 422, code: 'STUDIO_CATALOG_RENDERER_REQUIRED' });
  await assert.rejects(catalog.save(admin, 'sticker', 'new-draft', { ...draft(1), definition: { src: 'https://example.test' } }),
    { status: 422, code: 'STUDIO_CATALOG_INVALID_CONTENT' });
  await assert.rejects(catalog.save(admin, 'sticker', 'cutout-15-sky-blue-blossom', draft(0)),
    { status: 409, code: 'STUDIO_CATALOG_ID_RETIRED' });
  await assert.rejects(catalog.save(admin, 'sticker', 'pixel-burger', draft(0)),
    { status: 409, code: 'STUDIO_CATALOG_ID_RETIRED' });
  const updated = await catalog.save(admin, 'sticker', 'new-draft', {
    ...draft(1), topics: ['new-topic', 'birthday', 'other-topic'], rights: { author: 'QA', license: 'CC0', sourceUrl: 'https://example.test/license' },
  }, { definition: { type: 'builtin', stickerId: 'daisy', animated: false, thumbnail: null } });
  // Báo rõ đủ các chủ đề thiếu (bỏ qua chủ đề có sẵn) để Admin sửa một lần.
  await assert.rejects(catalog.command(admin, 'sticker', 'new-draft', 'publish', change(updated.revision)),
    { status: 422, code: 'STUDIO_CATALOG_TOPIC_UNAVAILABLE', messageKey: 'errors.catalog.topicUnavailable',
      messageParams: { items: 'new-topic, other-topic' } });
  const other = await catalog.save(admin, 'topic', 'other-topic', draft(0));
  await catalog.command(admin, 'topic', 'other-topic', 'publish', change(other.revision));
  const topic = await catalog.save(admin, 'topic', 'new-topic', draft(0));
  await catalog.command(admin, 'topic', 'new-topic', 'publish', change(topic.revision));
  const ready = await catalog.command(admin, 'sticker', 'new-draft', 'publish', change(updated.revision));
  const publicRow = await catalog.getPublished('sticker', 'new-draft');
  assert(!Object.hasOwn(publicRow, 'rights'));
  assert.equal(ready.draft.rights.author, 'QA');
  assert.equal(await catalog.getPublishedVersion('sticker', 'new-draft', 1), null);
});

test('Admin catalog list sorts by update time with undated seeds last and rejects unknown sorts', async t => {
  const { catalog } = await fixture(t);
  await catalog.save(admin, 'set', 'cherry-post', draft(1));
  await new Promise(resolve => setTimeout(resolve, 5));
  await catalog.save(admin, 'set', 'y2k-starlight', draft(1));
  const order = async sort => (await catalog.adminList(admin, { kind: 'set', sort })).items.map(item => item.id);
  const newest = await order('updated-desc');
  assert.deepEqual(newest.slice(0, 2), ['y2k-starlight', 'cherry-post']);
  assert.deepEqual((await order('updated-asc')).slice(0, 2), ['cherry-post', 'y2k-starlight']);
  // Mẫu gốc chưa từng sửa (không có thời điểm cập nhật) luôn nằm cuối, ở cả hai chiều.
  assert.equal((await order('updated-asc')).at(-1), newest.at(-1));
  assert.notEqual((await order('')).slice(0, 2).join(), 'y2k-starlight,cherry-post');
  await assert.rejects(catalog.adminList(admin, { kind: 'set', sort: 'name' }), error => error.status === 400);
});

test('Admin resource list: page size, name order by admin locale and per-type counts under the other filters', async t => {
  const { catalog } = await fixture(t);
  const all = await catalog.adminList(admin, { kind: 'resource', size: '25' });
  assert.equal(all.items.length, 25);
  assert.equal(all.pagination.pageSize, 25);
  const counts = all.typeCounts;
  assert.equal(counts.all, all.pagination.total);
  assert.equal(Object.entries(counts).filter(([key]) => key !== 'all').reduce((sum, [, value]) => sum + value, 0), counts.all);
  // Số đếm theo loại không phụ thuộc tab loại đang chọn, nhưng theo từ khóa và trạng thái.
  const fonts = await catalog.adminList(admin, { kind: 'resource', resourceType: 'font', size: '100' });
  assert.deepEqual(fonts.typeCounts, counts);
  assert.equal(fonts.pagination.total, counts.font);
  const caro = await catalog.adminList(admin, { kind: 'resource', q: 'gingham' });
  assert.equal(caro.typeCounts.all, caro.items.length);
  assert.equal(caro.typeCounts.font, 0);
  const names = list => list.items.map(item => item.draft.name.vi);
  const collator = new Intl.Collator('vi', { sensitivity: 'base', numeric: true });
  const ascending = names(await catalog.adminList(admin, { kind: 'resource', resourceType: 'font', sort: 'name-asc', size: '100' }));
  assert.deepEqual(ascending, [...ascending].sort(collator.compare));
  const descending = names(await catalog.adminList(admin, { kind: 'resource', resourceType: 'font', sort: 'name-desc', size: '100' }));
  assert.equal(descending[0], ascending.at(-1));
  // Không gửi cỡ trang thì giữ 10 dòng như các trang quản trị khác; trang khác không có số đếm theo loại.
  const stickers = await catalog.adminList(admin, { kind: 'sticker' });
  assert.equal(stickers.pagination.pageSize, 10);
  assert.equal('typeCounts' in stickers, false);
  for (const size of ['30', '0', 'abc']) {
    await assert.rejects(catalog.adminList(admin, { kind: 'resource', size }), error => error.status === 400);
  }
});

test('Public catalog works without a session and Admin routes guard before input processing', async t => {
  const { catalog } = await fixture(t);
  const router = new Router();
  let user = null;
  registerStudioCatalogRoutes(router, { catalog, resolveUser: () => user });
  const server = router.listen(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const publicCatalog = await fetch(base + '/studio-catalog?kind=set');
  assert.equal(publicCatalog.status, 200);
  assert.deepEqual((await publicCatalog.json()).sets.map(set => set.id), defaultSetIds);
  const privateCatalog = base + '/admin/studio-catalog';
  assert.equal((await fetch(privateCatalog)).status, 401);
  for (const role of [sender, creator]) {
    user = role;
    assert.equal((await fetch(privateCatalog)).status, 403);
    assert.equal((await fetch(privateCatalog + '/set/cherry-post', { method: 'POST' })).status, 403);
  }
  user = admin;
  assert.equal((await fetch(privateCatalog + '/set/cherry-post')).status, 200);
});

test('Resource curation removes new choices while preserving the saved use of a hidden renderer token', async t => {
  const { catalog } = await fixture(t);
  const editor = {
    envelope: { pattern: 'gingham' }, liner: { pattern: 'none' },
    background: { kind: 'paper' }, openEffect: { kind: 'none' }, items: {},
    card: { pattern: 'none', elements: [{ type: 'text', id: 'one', props: { font: 'serif' } }] },
  };
  const updated = await catalog.save(admin, 'resource', 'pattern-gingham', {
    expectedRevision: 1, name: { vi: 'Carô QA', en: 'QA gingham' }, order: 77,
  });
  await catalog.command(admin, 'resource', updated.id, 'publish', change(updated.revision));
  let choices = (await catalog.publicList({ kind: 'resource' })).resources;
  assert.deepEqual(resourceChoices(choices, 'pattern', [['none', 'None'], ['gingham', 'Gingham']], 'en'),
    [['none', 'None'], ['gingham', 'QA gingham']]);
  await catalog.command(admin, 'resource', updated.id, 'hide', change(3));
  choices = (await catalog.publicList({ kind: 'resource' })).resources;
  assert.deepEqual(resourceChoices(choices, 'pattern', [['none', 'None'], ['gingham', 'Gingham']], 'en'), [['none', 'None']]);
  assert((await catalog.adminList(admin, { kind: 'resource', resourceType: 'font' })).items.every(row => row.draft.resourceType === 'font'));
  await assert.doesNotReject(catalog.requireSelectableResources(editor, editor));
  const previous = structuredClone(editor);
  previous.envelope.pattern = 'dots';
  await assert.rejects(catalog.requireSelectableResources(previous, editor), { status: 422, code: 'STUDIO_CATALOG_RESOURCE_UNAVAILABLE' });
  assert((await catalog.getPublishedVersion('resource', updated.id, 3)).name.en === 'QA gingham');
});

test('Retired leather prints vanish from the catalog even when an older seed stored them', async t => {
  const { catalog, config } = await fixture(t);
  await catalog.seed();
  const state = JSON.parse(await readFile(config.filepath, 'utf8'));
  const source = state.items.find(row => row.kind === 'resource' && row.id === 'pattern-leopard');
  // Bản ghi cũ trong kho dữ liệu (production đã seed trước khi gỡ).
  for (const [type, token] of [['pattern', 'snakeskin'], ['background', 'python-pearl']]) {
    const definition = { type: 'builtin', token };
    state.items.push({ ...source, id: type + '-' + token,
      draft: { ...source.draft, resourceType: type, definition }, published: { ...source.published, resourceType: type, definition } });
  }
  await writeFile(config.filepath, JSON.stringify(state));
  const ids = list => list.map(row => row.id);
  const resources = (await catalog.publicList({ kind: 'resource' })).resources;
  assert(ids(resources).includes('pattern-leopard'));
  assert(!ids(resources).some(id => /crocodile|snakeskin|python-pearl/.test(id)));
  assert(!ids((await catalog.adminList(admin, { kind: 'resource' })).items).includes('pattern-snakeskin'));
  assert.equal(await catalog.getPublished('resource', 'pattern-snakeskin'), null);
  await assert.rejects(catalog.command(admin, 'resource', 'background-python-pearl', 'hide', change(1)), { status: 404 });
  // Bộ chọn bỏ qua mục đã gỡ dù danh mục đã chỉnh sửa.
  const options = [['none', 'Không'], ['leopard', 'Da beo'], ['snakeskin', 'Da rắn']];
  assert.deepEqual(resourceChoices([...resources, { ...resources[0], revision: 2 }], 'pattern', options, 'vi').map(([token]) => token).includes('snakeskin'), false);
});
