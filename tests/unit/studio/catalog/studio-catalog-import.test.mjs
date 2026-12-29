import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { Router } from '../../../../src/shared/http.mjs';
import { createAdminAudit } from '../../../../src/modules/admin-audit/index.mjs';
import { createStudioCatalog, registerStudioCatalogRoutes } from '../../../../src/modules/studio-catalog/index.mjs';
import { createCardDesign } from '../../../../web/js/shared/card-studio/index.js';

const admin = { sub: 'qa-admin', role: 'admin' };
const sender = { sub: 'qa-sender', role: 'sender' };
const action = expectedRevision => ({ expectedRevision, reason: 'operational_correction' });

// Mỗi máy chủ một kho riêng: mẫu soạn ở máy này rồi nhập sang máy khác bằng file JSON.
async function server(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'momevia-studio-import-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const adminAudit = createAdminAudit({ filepath: path.join(dir, 'audit.json') });
  return createStudioCatalog({ filepath: path.join(dir, 'catalog.json'), adminAudit, mediaRoot: path.join(dir, 'media') });
}

// Soạn và xuất bản một mẫu ở máy gốc; trả về đúng mục mà danh mục mẫu công khai trả cho trình duyệt.
async function publishedTemplate(catalog, { image = false } = {}) {
  const id = randomUUID();
  const { design } = await catalog.openSetEditor(admin, id, 'vi', true);
  const doc = design.document;
  doc.cardStudio = createCardDesign({ templateId: 'ivory-romance', mode: 'greeting', copy: () => 'Dòng chúc mẫu' });
  if (image) {
    const bytes = await sharp({ create: { width: 12, height: 8, channels: 3, background: '#824846' } }).png().toBuffer();
    const asset = await catalog.setAssets.upload('image', { mime: 'image/png', bytes });
    doc.cardStudio.card.elements.find(element => element.type === 'image').props.assetId = asset.id;
    doc.assets.push({ kind: 'image', assetId: asset.id });
  }
  doc.bindings.message.value = 'Chúc mừng năm mới';
  const ack = await catalog.saveSetDesign(admin, id, { title: 'Tết QA', document: doc, mutationId: randomUUID(), expectedRevision: 0 });
  await catalog.command(admin, 'set', id, 'publish', action(ack.savedRevision));
  const { sets } = await catalog.publicList({ kind: 'set' });
  return { id, doc, entry: sets.find(set => set.id === id), sets };
}

test('Admin nhập mẫu từ file danh mục mẫu: giữ mã gốc khi máy chủ chưa có, vào dạng bản nháp đang ẩn', async t => {
  const origin = await server(t);
  const { id, entry } = await publishedTemplate(origin);
  const target = await server(t);
  await assert.rejects(target.importSetFile(sender, { source: entry }), { status: 403 });

  const result = await target.importSetFile(admin, { source: JSON.parse(JSON.stringify(entry)) });
  assert.deepEqual(result, { id, keptId: true, revision: 1 });
  const { item } = await target.detail(admin, 'set', id);
  assert.equal(item.visible, false);
  assert.equal(item.publishedRevision, null);
  assert.equal(await target.getPublished('set', id), null);
  assert.deepEqual(item.draft.name, entry.name);
  assert.equal(item.draft.mode, 'greeting');
  assert.equal(item.draft.definition.authored, true);
  assert.equal(item.draft.definition.bindings.message.value, 'Chúc mừng năm mới');
  assert.deepEqual(item.draft.definition.document.card.elements.map(element => element.type),
    entry.definition.document.card.elements.map(element => element.type));
  // Xuất bản như mẫu soạn tại chỗ.
  await target.command(admin, 'set', id, 'publish', action(item.revision));
  assert.equal((await target.getPublished('set', id)).definition.bindings.message.value, 'Chúc mừng năm mới');

  // Nhập lại cùng file: máy chủ đã có mã đó nên mẫu mới được cấp mã khác, mẫu cũ giữ nguyên.
  const again = await target.importSetFile(admin, { source: entry });
  assert.equal(again.keptId, false);
  assert.notEqual(again.id, id);
  assert.equal((await target.detail(admin, 'set', again.id)).item.visible, false);
  assert.equal((await target.getPublished('set', id)).revision, 2);
});

test('Admin nhập được tài liệu thiệp có phần cardStudio và bản mẫu có draft', async t => {
  const origin = await server(t);
  const { doc, entry } = await publishedTemplate(origin);
  const target = await server(t);
  const fromDocument = await target.importSetFile(admin, { source: { ...doc, title: 'Thiệp tự lưu' } });
  assert.equal(fromDocument.keptId, false);
  const saved = (await target.detail(admin, 'set', fromDocument.id)).item;
  assert.deepEqual(saved.draft.name, { vi: 'Thiệp tự lưu', en: 'Thiệp tự lưu' });
  assert.equal(saved.draft.definition.bindings.message.value, 'Chúc mừng năm mới');

  const { id: _id, kind: _kind, revision: _revision, cover: _cover, ...draft } = entry;
  const fromAdmin = await target.importSetFile(admin, { source: { id: entry.id, draft } });
  assert.deepEqual(fromAdmin, { id: entry.id, keptId: true, revision: 1 });
  // File lưu từ trang chi tiết mẫu Admin bọc mẫu trong `item`.
  const fromDetail = await target.importSetFile(admin, { source: { item: { id: randomUUID(), kind: 'set', draft } } });
  assert.equal(fromDetail.keptId, true);
  assert.equal((await target.detail(admin, 'set', fromDetail.id)).item.draft.definition.bindings.message.value, 'Chúc mừng năm mới');
});

test('Nhập mẫu từ chối file thiếu thiết kế thiệp, bộ dựng sẵn và ảnh tự tải lên mà máy chủ chưa có', async t => {
  const origin = await server(t);
  const target = await server(t);
  const unsupported = { status: 422, code: 'STUDIO_CATALOG_IMPORT_UNSUPPORTED' };
  // File chỉ có lời chúc và các cảnh (định dạng tài liệu cũ), không có phần cardStudio.
  const scenesOnly = {
    schemaVersion: 1, registryVersion: 1, templateId: 'new-year-spark-2027', title: 'Chúc mừng năm mới',
    entrySceneId: 'scene-cover', bindings: { message: { type: 'text', value: 'Chúc năm mới' } },
    assets: [], scenes: [{ id: 'scene-cover', name: 'Mở thiệp', elementIds: [] }], elements: [],
  };
  await assert.rejects(target.importSetFile(admin, { source: scenesOnly }), unsupported);
  await assert.rejects(target.importSetFile(admin, { source: [] }), unsupported);
  await assert.rejects(target.importSetFile(admin, { source: null }), unsupported);
  await assert.rejects(target.importSetFile(admin, { source: scenesOnly, extra: true }), unsupported);
  const builtin = (await origin.publicList({ kind: 'set' })).sets.find(set => set.definition?.type === 'builtin');
  await assert.rejects(target.importSetFile(admin, { source: builtin }), unsupported);

  const { entry } = await publishedTemplate(origin, { image: true });
  await assert.rejects(target.importSetFile(admin, { source: entry }), error =>
    error.status === 422 && error.code === 'STUDIO_CATALOG_IMPORT_MEDIA_MISSING' && error.messageParams.items === '1');
  await assert.rejects(target.detail(admin, 'set', entry.id), { status: 404 });
});

test('Nhập mẫu qua HTTP chỉ dành cho Admin và không bị route sửa mục chiếm', async t => {
  const origin = await server(t);
  const { id, entry } = await publishedTemplate(origin);
  const target = await server(t);
  const router = new Router();
  let actor = null;
  registerStudioCatalogRoutes(router, { catalog: target, resolveUser: () => actor });
  const http = router.listen(0);
  t.after(() => new Promise(resolve => http.close(resolve)));
  await once(http, 'listening');
  const post = body => fetch('http://127.0.0.1:' + http.address().port + '/admin/studio-catalog/import-set', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await post({ source: entry })).status, 401);
  actor = sender;
  assert.equal((await post({ source: entry })).status, 403);
  actor = admin;
  const response = await post({ source: entry });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { id, keptId: true, revision: 1 });
  const rejected = await post({ source: { title: 'Chỉ có lời chúc' } });
  assert.equal(rejected.status, 422);
  assert.match((await rejected.json()).error, /không có thiết kế thiệp Studio/);
});
