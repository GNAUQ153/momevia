import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DesignsService, hash, designView, designSummary, giftSummary, publicGiftView } from '../../../../src/modules/designs/designs.service.mjs';
import { hash as documentHash } from '../../../../src/modules/designs/document-hash.mjs';
import * as views from '../../../../src/modules/designs/design-views.mjs';
import { createDocument, createElement } from '../../../../web/js/shared/canvas/index.js';

const user = { sub: randomUUID(), role: 'sender' };
function design() {
  const document = createDocument({ presetId: 'envelope-basic' });
  for (const binding of Object.values(document.bindings)) binding.value = 'QA';
  return { id: randomUUID(), ownerId: user.sub, title: 'QA', source: { kind: 'blank' },
    provenance: { adapter: 'blank' }, policy: { kind: 'sender-basic', lockedElements: {} }, revision: 1,
    document, documentHash: hash(document) };
}
function service(record, extra = {}) {
  return new DesignsService({ repository: { get: async () => record },
    config: { giftTtlDays: 365 },
    profile: { supported: true, mode: 'mysql' }, flags: { edit: true, publish: true }, ...extra });
}

test('giữ nguyên các export cũ và fingerprint canonical', () => {
  assert.equal(hash, documentHash);
  assert.equal(hash({ b: 2, a: 1 }), hash({ a: 1, b: 2 }));
  for (const [name, fn] of Object.entries({ designView, designSummary, giftSummary, publicGiftView })) assert.equal(fn, views[name]);
});

test('projection không sửa bản ghi và không xuất metadata riêng tư của thiệp', () => {
  const record = design();
  const snapshot = structuredClone(record);
  const view = designView(record);
  view.document.bindings.senderName.value = 'changed';
  view.policy.kind = 'changed';
  assert.deepEqual(record, snapshot);
  const gift = { id: randomUUID(), slug: 'qa', title: 'QA', expiresAt: '2100-01-01', documentSnapshot: record.document,
    inviteToken: 'secret', senderArchivedAt: '2026-01-01', userId: user.sub, runtimeVersion: 1 };
  const before = structuredClone(gift);
  const publicView = publicGiftView(gift);
  for (const key of ['inviteToken', 'senderArchivedAt', 'userId']) assert.equal(Object.hasOwn(publicView, key), false);
  assert.deepEqual(gift, before);
});

test('khóa chỉnh sửa được kiểm tra trên revision trong callback repository.save', async () => {
  const record = design();
  const element = record.document.elements[0];
  const locked = structuredClone(record);
  locked.policy.lockedElements[element.id] = { editableProps: [] };
  const next = structuredClone(record.document);
  next.elements[0].opacity = 0;
  let checked = false;
  const repository = { get: async () => record, save: async (owner, id, input, verify) => {
    assert.equal(owner, user.sub); assert.equal(id, record.id);
    assert.equal(input.documentHash, hash(input.document));
    checked = true; verify(locked);
    assert.fail('Không được lưu khi chính sách khóa thay đổi trong transaction');
  } };
  await assert.rejects(service(record, { repository }).save(user, record.id, { expectedRevision: 1, mutationId: randomUUID(), title: record.title, document: next }), { code: 'LOCKED_ELEMENT', status: 403 });
  assert.equal(checked, true);
});

test('preflight kiểm tra tài sản từ callback được truyền và chặn tài sản khác chủ', async () => {
  const record = design();
  const assetId = randomUUID();
  const photo = createElement('image', { id: 'qa-photo', props: { assetId } });
  record.document.assets.push({ kind: 'image', assetId });
  record.document.elements.push(photo);
  record.document.scenes[0].elementIds.push(photo.id);
  let count = 0;
  const s = service(record);
  s.assetExists = () => { assert.fail('Không đọc file khi tài sản không thuộc chủ'); };
  const result = await s.check(record, { getAsset: async id => { count++; assert.equal(id, assetId); return { ownerId: randomUUID(), status: 'ready' }; } });
  assert.equal(count, 1);
  assert.equal(result.canPublish, false);
  assert(result.blockers.some(item => item.code === 'ASSET_NOT_READY' && item.path === `assets.${assetId}`));
});
