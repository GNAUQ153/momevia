import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { JSDOM } from 'jsdom';
import { createAdminAudit } from '../../../../src/modules/admin-audit/index.mjs';
import { createStudioCatalog } from '../../../../src/modules/studio-catalog/index.mjs';
import { DesignsService } from '../../../../src/modules/designs/designs.service.mjs';
import { JsonDesignRepository } from '../../../../src/modules/designs/json.repository.mjs';
import { publicGiftView } from '../../../../src/modules/designs/design-views.mjs';
import { STICKER_IDS, stickerById, studioStickerReference } from '../../../../web/js/shared/card-studio/index.js';
import { renderSticker } from '../../../../web/js/features/card-studio/render/sticker.js';

const admin = { sub: 'qa-admin', role: 'admin' };
const sender = { sub: 'qa-sender', role: 'sender' };
const action = expectedRevision => ({ expectedRevision, reason: 'operational_correction' });
const makeInput = () => ({ title: 'Sticker QA', editor: 'card', cardMode: 'greeting',
  presetId: 'envelope-basic', source: { kind: 'blank' }, mutationId: randomUUID() });
const stickerElement = ref => ({
  id: 'qa-' + randomUUID(), type: 'sticker',
  x: 160, y: 220, width: 70, height: 80, rotation: 0,
  props: { sticker: ref, animate: true, loopCount: 3 },
});

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'momevia-studio-stickers-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = new JsonDesignRepository(path.join(dir, 'drafts.json'));
  const designs = new DesignsService({ repository: store, publication: store,
    config: { jwtSecret: 'qa-secret-' + 'g'.repeat(40), giftTtlDays: 2, baseUrl: 'http://127.0.0.1:4212' },
    flags: { edit: true, publish: true }, profile: { supported: true, mode: 'json' }, mediaRoot: path.join(dir, 'assets'),
  });
  const adminAudit = createAdminAudit({ filepath: path.join(dir, 'audit.json') });
  const catalog = createStudioCatalog({ filepath: path.join(dir, 'catalog.json'), adminAudit, mediaRoot: path.join(dir, 'media') });
  designs.studioCatalog = catalog;
  return { designs, catalog };
}

async function image(background) {
  const bytes = await sharp({ create: { width: 45, height: 80, channels: 4, background } }).png().toBuffer();
  return 'data:image/png;base64,' + bytes.toString('base64');
}
const rights = { author: 'Catalog QA', license: 'CC0', sourceUrl: 'https://example.test/sticker' };

test('Versioned sticker supports save and recipient snapshots, with rollback of newly selected hidden or wrong placements', async t => {
  const { designs, catalog } = await fixture(t);
  const stickerId = 'qa-managed-sticker';
  await catalog.save(admin, 'sticker', stickerId, {
    expectedRevision: 0, name: { vi: 'Sticker thử', en: 'QA sticker' }, placements: ['card', 'insert'], topics: ['birthday'],
  });
  await assert.rejects(catalog.uploadSticker(admin, stickerId, {
    expectedRevision: 1, data: await image('#ff00aa55'), motion: 'bob',
  }), { status: 422 });
  const uploaded = await catalog.uploadSticker(admin, stickerId, {
    expectedRevision: 1, data: await image('#ff00aa55'), motion: 'bob', rights,
  });
  assert.equal(uploaded.status, 'draft');
  await assert.rejects(catalog.publicStickerMedia(stickerId, uploaded.revision), { status: 404 });
  await catalog.command(admin, 'sticker', stickerId, 'publish', action(uploaded.revision));
  const entry = await catalog.getPublished('sticker', stickerId);
  const { ref } = entry.definition;
  assert.equal(entry.definition.animated, true);
  assert(!JSON.stringify(entry).includes('Catalog QA'));
  assert.deepEqual(studioStickerReference(ref), { id: stickerId, revision: 3, width: 45, height: 80, motion: 'bob' });
  assert(!STICKER_IDS.includes(ref));
  const mediaBefore = await catalog.publicStickerMedia(stickerId, 3);
  const created = (await designs.create(sender, makeInput())).design;
  const next = created.document;
  const firstSticker = stickerElement(ref);
  next.cardStudio.envelope.stickers.push(firstSticker);
  const save = expectedRevision => designs.save(sender, created.id, {
    title: created.title, document: next, expectedRevision, mutationId: randomUUID(),
  });
  await assert.rejects(save(1), { status: 422, code: 'STUDIO_CATALOG_STICKER_UNAVAILABLE' });
  next.cardStudio.envelope.stickers.pop();
  next.cardStudio.card.elements.push({ ...firstSticker, props: { ...firstSticker.props, sticker: ref.replace(':3:', ':2:') } });
  await assert.rejects(save(1), { status: 422, code: 'STUDIO_CATALOG_STICKER_UNAVAILABLE' });
  next.cardStudio.card.elements = [firstSticker];
  next.cardStudio.items.sticker = { kind: 'sticker', stickerId: ref };
  Object.assign(next.bindings.senderName, { value: 'QA Sender' });
  Object.assign(next.bindings.recipientName, { value: 'QA Recipient' });
  Object.assign(next.bindings.message, { value: 'Sticker bản lưu' });
  assert.equal((await save(1)).savedRevision, 2);
  const read = await designs.get(sender, created.id);
  assert.equal(read.document.cardStudio.card.elements[0].props.sticker, ref);
  const checked = await designs.preflight(sender, read.id, { expectedRevision: read.revision });
  assert.equal(checked.canPublish, true);
  const published = await designs.publish(sender, {
    designId: read.id, expectedRevision: read.revision, expectedDocumentHash: checked.documentHash,
    idempotencyKey: randomUUID(), access: { open: 'link', send: 'link', read: 'link' },
  });
  await catalog.command(admin, 'sticker', stickerId, 'hide', action(3));
  assert.equal(await catalog.getPublished('sticker', stickerId), null);
  assert(!(await catalog.publicList({ kind: 'sticker' })).stickers.some(item => item.id === stickerId));
  assert.equal((await save(2)).savedRevision, 3);
  next.cardStudio.card.elements.push(stickerElement(ref));
  await assert.rejects(save(3), { status: 422, code: 'STUDIO_CATALOG_STICKER_UNAVAILABLE' });
  const recipient = publicGiftView(published.gift).documentSnapshot.cardStudio;
  assert.equal(recipient.items.sticker.stickerId, ref);
  assert.equal(stickerById(ref).src, entry.definition.thumbnail);
  assert.deepEqual(await catalog.publicStickerMedia(stickerId, 3), mediaBefore);
  await catalog.uploadSticker(admin, stickerId, {
    expectedRevision: 4, data: await image('#1155ff'), motion: 'none', rights,
  });
  await catalog.command(admin, 'sticker', stickerId, 'publish', action(5));
  const revised = await catalog.getPublished('sticker', stickerId);
  assert.equal(revised.definition.animated, false);
  assert.notEqual(revised.definition.ref, ref);
  assert.deepEqual(await catalog.publicStickerMedia(stickerId, 3), mediaBefore);
  assert.notDeepEqual(await catalog.publicStickerMedia(stickerId, 6), mediaBefore);
});

test('Managed motion uses the existing motion wrapper and static toggle leaves plain artwork', t => {
  const dom = new JSDOM();
  t.after(() => dom.window.close());
  const previous = globalThis.document;
  globalThis.document = dom.window.document;
  t.after(() => { globalThis.document = previous; });
  const ref = 'studio-sticker:qa-managed:3:45x80:bob';
  const art = renderSticker(ref);
  assert.equal(art.dataset.motion, 'bob');
  assert.equal(art.querySelector('.cs-sticker__moving image').getAttribute('href'),
    '/api/designs/studio-catalog/sticker-media/qa-managed/3');
  assert.equal(renderSticker(ref, { animate: false }).querySelector('.cs-sticker__moving'), null);
});
