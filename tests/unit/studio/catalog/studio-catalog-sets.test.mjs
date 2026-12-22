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
import { DesignsService } from '../../../../src/modules/designs/designs.service.mjs';
import { JsonDesignRepository } from '../../../../src/modules/designs/json.repository.mjs';
import { publicGiftView } from '../../../../src/modules/designs/design-views.mjs';
import { createCardDesign, createDetailBlock } from '../../../../web/js/shared/card-studio/index.js';

const admin = { sub: 'qa-admin', role: 'admin' };
const sender = { sub: 'qa-sender', role: 'sender' };
const mode = 'invitation';
const sourceInput = (id, title = 'Thiệp QA') => ({
  title, editor: 'card', cardMode: mode, presetId: 'envelope-basic', source: { kind: 'blank' },
  mutationId: randomUUID(), ...(id ? { cardTemplate: id, fromDesignSet: true } : {}),
});
const action = expectedRevision => ({ expectedRevision, reason: 'operational_correction' });

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'momevia-studio-sets-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const store = new JsonDesignRepository(path.join(dir, 'drafts.json'));
  const designs = new DesignsService({ repository: store, publication: store,
    config: { jwtSecret: 'qa-secret-' + 'f'.repeat(40), giftTtlDays: 2, baseUrl: 'http://127.0.0.1:4212' },
    flags: { edit: true, publish: true }, profile: { supported: true, mode: 'json' }, mediaRoot: path.join(dir, 'assets'),
  });
  const adminAudit = createAdminAudit({ filepath: path.join(dir, 'audit.json') });
  const catalog = createStudioCatalog({ filepath: path.join(dir, 'catalog.json'), adminAudit, mediaRoot: path.join(dir, 'media') });
  designs.studioCatalog = catalog;
  return { catalog, designs };
}

function privateDesign() {
  const layout = createCardDesign({ templateId: 'ivory-romance', mode, copy: () => 'Bí mật cá nhân' });
  layout.seal.text = 'XYZ';
  layout.event = { title: 'Sự kiện riêng', date: '2099-12-04', place: 'Địa chỉ riêng' };
  layout.details.blocks.push({ ...createDetailBlock('story'), title: 'Chuyện kín', text: 'Nội dung kín', assetId: 'private-id' });
  layout.card.elements.find(item => item.type === 'image').props.assetId = 'private-cover';
  layout.pages = [{ id: 'main', title: 'PRIVATE_TITLE' }];
  return { cardStudio: layout, assets: [{ assetId: 'private-id' }] };
}

test('Draft promotion removes private contents, pins published layouts and survives hide', async t => {
  const { catalog, designs } = await fixture(t);
  const row = await catalog.save(admin, 'set', 'qa-wedding', {
    expectedRevision: 0, name: { vi: 'Thiệp mời QA', en: 'QA invitation' }, mode, topics: ['wedding'],
  });
  const imported = await catalog.importSet(admin, row.id, row.revision, privateDesign());
  const scrubbed = imported.draft.definition.document;
  assert.equal(scrubbed.seal.text, '');
  assert.deepEqual(scrubbed.event, {});
  assert.equal(scrubbed.card.elements.find(item => item.type === 'image').props.assetId, null);
  assert.equal(scrubbed.card.elements.find(item => item.type === 'text').props.text, '');
  assert(!/private|xyz|bí mật|nội dung kín|địa chỉ riêng/i.test(JSON.stringify(scrubbed)));
  const copy = await catalog.duplicateSet(admin, 'copy-of-qa', { sourceId: row.id });
  assert.deepEqual(copy.draft.definition, imported.draft.definition);
  assert.equal(copy.publishedRevision, null);

  await catalog.command(admin, 'set', row.id, 'publish', action(imported.revision));
  const input = sourceInput(row.id);
  const made = (await designs.create(sender, input, { locale: 'en' })).design;
  assert.equal(made.selectedCardTemplate, 'qa-wedding');
  assert.equal(made.document.cardStudio.templateId, 'catalog-set:qa-wedding:3');
  assert.equal(made.document.cardStudio.mode, mode);
  assert(made.document.cardStudio.card.elements.some(item => item.type === 'text' && /hope|lovely|wish|sweet/i.test(item.props.text)));
  Object.assign(made.document.bindings.senderName, { value: 'QA Sender' });
  Object.assign(made.document.bindings.recipientName, { value: 'QA Recipient' });
  Object.assign(made.document.bindings.message, { value: 'A happy day for everyone' });
  const saved = await designs.save(sender, made.id, {
    title: made.title, expectedRevision: made.revision, mutationId: randomUUID(), document: made.document,
  });
  assert.equal(saved.savedRevision, 2);
  const read = await designs.get(sender, made.id);
  const preflight = await designs.preflight(sender, made.id, { expectedRevision: read.revision });
  assert.equal(preflight.canPublish, true, JSON.stringify(preflight.blockers));
  const published = await designs.publish(sender, {
    designId: read.id, expectedRevision: read.revision, expectedDocumentHash: preflight.documentHash,
    idempotencyKey: randomUUID(), access: { open: 'link', send: 'link', read: 'link' },
  });
  assert.equal(publicGiftView(published.gift).documentSnapshot.cardStudio.templateId, made.document.cardStudio.templateId);
  await catalog.command(admin, 'set', row.id, 'hide', action(3));
  assert.equal(await catalog.getPublished('set', row.id), null);
  assert.equal((await designs.create(sender, input)).replayed, true);
  await assert.rejects(designs.create(sender, sourceInput(row.id)), { status: 422, code: 'INVALID_CARD_TEMPLATE' });
  assert.equal(publicGiftView(published.gift).documentSnapshot.bindings.message.value, 'A happy day for everyone');
});

test('Cover needs rights and bytes, stays private until a published version and reads from that version after hide', async t => {
  const { catalog } = await fixture(t);
  const buffer = await sharp({ create: { width: 42, height: 18, channels: 4, background: '#ee1188aa' } }).png().toBuffer();
  const data = 'data:image/png;base64,' + buffer.toString('base64');
  await assert.rejects(catalog.uploadSetCover(admin, 'ivory-romance', { expectedRevision: 1, data }), { status: 422 });
  const draft = await catalog.uploadSetCover(admin, 'ivory-romance', {
    expectedRevision: 1, data, rights: { author: 'Catalog QA', license: 'CC0', sourceUrl: 'https://example.test/cover' },
  });
  assert.equal((await catalog.getPublished('set', 'ivory-romance')).cover, null);
  await assert.rejects(catalog.publicSetCover('ivory-romance', draft.revision), { status: 404 });
  await assert.rejects(catalog.setCover(sender, 'ivory-romance', draft.revision), { status: 403 });
  const draftMedia = await catalog.setCover(admin, 'ivory-romance', draft.revision);
  assert.equal((await sharp(draftMedia).metadata()).format, 'webp');
  await catalog.command(admin, 'set', 'ivory-romance', 'publish', action(draft.revision));
  const published = await catalog.getPublished('set', 'ivory-romance');
  assert.equal(published.cover.width, 42);
  assert(!Object.hasOwn(published.cover, 'rights'));
  assert.equal(published.cover.src, '/api/designs/studio-catalog/set-covers/ivory-romance/3');
  await catalog.command(admin, 'set', 'ivory-romance', 'hide', action(3));
  assert.deepEqual(await catalog.publicSetCover('ivory-romance', 3), draftMedia);
});

test('Admin starters can be saved, reopened and published with the pictured photo and editable text', async t => {
  const { catalog } = await fixture(t);
  for (const [mode, photo] of [['greeting', 'meetupPicnic'], ['invitation', 'meetupDinner']]) {
    const id = randomUUID();
    const { design } = await catalog.openSetEditor(admin, id, 'vi', true, mode);
    const layout = design.document.cardStudio;
    assert.equal(layout.templateId, null);
    assert.equal(layout.mode, mode);
    assert(layout.card.elements.some(el => el.props.occasionPhoto === photo));
    assert(layout.card.elements.some(el => el.props.binding === 'message'));
    assert.notEqual(layout.openEffect.kind, 'none');
    design.document.bindings.message.value = 'Hẹn gặp bạn!';
    await catalog.saveSetDesign(admin, id, { title: 'QA', document: design.document, mutationId: randomUUID(), expectedRevision: 0 });
    const reopened = await catalog.openSetEditor(admin, id, 'vi', false);
    assert.equal(reopened.design.document.bindings.message.value, 'Hẹn gặp bạn!');
    assert.deepEqual(reopened.design.document.cardStudio.card.elements, layout.card.elements);
    await catalog.command(admin, 'set', id, 'publish', action(1));
    assert.equal((await catalog.getPublished('set', id)).definition.document.mode, mode);
  }
});

test('Direct authoring preserves sample text and owned image copies across revisions and concurrent edits', async t => {
  const { catalog, designs } = await fixture(t);
  const id = randomUUID();
  await assert.rejects(catalog.openSetEditor(sender, id, 'vi', true), { status: 403 });
  const { design } = await catalog.openSetEditor(admin, id, 'vi', true);
  assert.equal(design.revision, 0);
  assert.equal(design.document.cardStudio.mode, 'greeting');
  // Loại thiệp chọn ở popup tạo mẫu: thiệp mời có sẵn phần chi tiết; giá trị lạ quay về thiệp chúc.
  const invitation = (await catalog.openSetEditor(admin, randomUUID(), 'vi', true, 'invitation')).design.document.cardStudio;
  assert.equal(invitation.mode, 'invitation');
  assert(invitation.details);
  assert.equal((await catalog.openSetEditor(admin, randomUUID(), 'vi', true, 'poster')).design.document.cardStudio.mode, 'greeting');
  await assert.rejects(catalog.detail(admin, 'set', id), { status: 404 });
  const bytes = await sharp({ create: { width: 12, height: 8, channels: 3, background: '#824846' } }).png().toBuffer();
  const image = await catalog.setAssets.upload('image', { mime: 'image/png', bytes });
  const doc = design.document;
  doc.cardStudio = createCardDesign({ templateId: 'ivory-romance', mode, copy: () => 'Sample line' });
  doc.cardStudio.card.elements.find(element => element.type === 'image').props.assetId = image.id;
  doc.assets.push({ kind: 'image', assetId: image.id });
  doc.bindings.message.value = 'An editable wish';
  const save = { title: 'Sample invitation', document: doc, mutationId: randomUUID(), expectedRevision: 0 };
  const ack = await catalog.saveSetDesign(admin, id, save);
  assert.deepEqual(await catalog.saveSetDesign(admin, id, save), ack);
  assert.equal(await catalog.getPublished('set', id), null);
  const published = await catalog.command(admin, 'set', id, 'publish', action(ack.savedRevision));
  const [first, second] = await Promise.all([sender, { sub: 'another', role: 'sender' }].map(user => designs.create(user, sourceInput(id))));
  const personal = first.design.document;
  assert.equal(personal.bindings.message.value, save.document.bindings.message.value);
  assert(personal.cardStudio.card.elements.some(el => el.props.text === 'Sample line'));
  const ownImage = personal.assets[0].assetId;
  assert.notEqual(ownImage, image.id);
  assert.notEqual(ownImage, second.design.document.assets[0].assetId);
  assert.equal(personal.cardStudio.card.elements.find(el => el.type === 'image').props.assetId, ownImage);
  assert(designs.assetExists(await designs.repository.getAsset(sender.sub, ownImage)));
  personal.bindings.message.value = 'Changed just for me';
  await designs.save(sender, first.design.id, { title: first.design.title, document: personal, mutationId: randomUUID(), expectedRevision: 1 });
  const edits = await Promise.allSettled(['A', 'B'].map(name => catalog.saveSetDesign(admin, id, {
    ...save, title: name, mutationId: randomUUID(), expectedRevision: published.revision,
  })));
  assert.equal(edits.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(edits.find(result => result.status === 'rejected').reason.status, 409);
  const live = await catalog.getPublished('set', id);
  assert.equal(live.name.vi, save.title);
  assert.equal(live.definition.bindings.message.value, 'An editable wish');
  assert.equal(live.definition.assets[0].assetId, image.id);
});

test('Resource preview is versioned separately from the Studio renderer and requires publication for public reads', async t => {
  const { catalog } = await fixture(t);
  const { items } = await catalog.adminList(admin, { kind: 'resource', page: 1 });
  const { id, revision, draft } = items[0];
  const bytes = await sharp({ create: { width: 6, height: 7, channels: 3, background: '#aabbcc' } }).png().toBuffer();
  const input = { expectedRevision: revision, data: 'data:image/png;base64,' + bytes.toString('base64'),
    rights: { author: 'QA', license: 'CC0', sourceUrl: '' } };
  await assert.rejects(catalog.uploadSetCover(sender, id, input, 'resource'), { status: 403 });
  const updated = await catalog.uploadSetCover(admin, id, input, 'resource');
  assert.deepEqual(updated.draft.definition, draft.definition);
  await assert.rejects(catalog.uploadSetCover(admin, id, input, 'resource'), { status: 409 });
  await assert.rejects(catalog.publicSetCover(id, updated.revision, 'resource'), { status: 404 });
  const image = await catalog.setCover(admin, id, updated.revision, 'resource');
  const live = await catalog.command(admin, 'resource', id, 'publish', action(updated.revision));
  assert.equal((await catalog.getPublished('resource', id)).cover.src, '/api/designs/studio-catalog/resource-previews/' + id + '/' + live.revision);
  assert.deepEqual(await catalog.publicSetCover(id, live.revision, 'resource'), image);
});

test('Audio reference samples require a valid WAV, rights and the current revision, and stay pinned after publication', async t => {
  const { catalog } = await fixture(t);
  const { items } = await catalog.adminList(admin, { kind: 'resource', resourceType: 'sfx' });
  const { id, revision, draft } = items[0];
  const bytes = Buffer.alloc(44 + 8820);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(44100, 24); bytes.writeUInt32LE(88200, 28); bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34); bytes.write('data', 36); bytes.writeUInt32LE(bytes.length - 44, 40);
  const input = { expectedRevision: revision, data: 'data:audio/wav;base64,' + bytes.toString('base64'),
    rights: { author: 'QA', license: 'CC0', sourceUrl: '' } };
  await assert.rejects(catalog.uploadResourceAudio(sender, id, input), { status: 403 });
  await assert.rejects(catalog.uploadResourceAudio(admin, id, { ...input, rights: null }), { status: 422 });
  await assert.rejects(catalog.uploadResourceAudio(admin, id, { ...input, data: 'data:audio/wav;base64,YQ==' }), { status: 422 });
  const updated = await catalog.uploadResourceAudio(admin, id, input);
  assert.equal(updated.draft.audioSample.durationMs, 100);
  assert.deepEqual(updated.draft.definition, draft.definition);
  await assert.rejects(catalog.uploadResourceAudio(admin, id, input), { status: 409 });
  await assert.rejects(catalog.publicResourceAudio(id, updated.revision), { status: 404 });
  assert.deepEqual(await catalog.resourceAudio(admin, id, updated.revision), bytes);
  const live = await catalog.command(admin, 'resource', id, 'publish', action(updated.revision));
  assert.deepEqual((await catalog.getPublished('resource', id)).audioSample, {
    src: '/api/designs/studio-catalog/resource-audio/' + id + '/' + live.revision, durationMs: 100,
  });
  await catalog.command(admin, 'resource', id, 'hide', action(live.revision));
  assert.deepEqual(await catalog.publicResourceAudio(id, live.revision), bytes);
});

test('Import API checks current Admin and source-draft owner', async t => {
  const { catalog, designs } = await fixture(t);
  const foreign = (await designs.create(sender, sourceInput('cherry-post'))).design;
  const owned = (await designs.create(admin, sourceInput('cherry-post'))).design;
  const router = new Router();
  let actor = sender;
  registerStudioCatalogRoutes(router, { catalog, designs, resolveUser: () => actor });
  const server = router.listen(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/admin/studio-catalog/set/cherry-post/import';
  const request = draftId => fetch(endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ draftId, expectedRevision: 1 }),
  });
  assert.equal((await request(foreign.id)).status, 403);
  actor = admin;
  assert.equal((await request(foreign.id)).status, 404);
  const good = await request(owned.id);
  assert.equal(good.status, 200);
  assert.equal((await good.json()).item.draft.definition.type, 'layout');
});


test('Template package HTTP round trip preserves the live revision and checks access', async t => {
  const { catalog: source } = await fixture(t);
  const { catalog: target, designs } = await fixture(t);
  const id = 'editorial-noir';
  const { design } = await source.openSetEditor(admin, id, 'vi', false);
  const saved = await source.saveSetDesign(admin, id, {
    title: 'Transfer QA', document: design.document, expectedRevision: design.revision, mutationId: randomUUID(),
  });
  await source.command(admin, 'set', id, 'publish', action(saved.savedRevision));
  const router = new Router();
  let actor = sender;
  registerStudioCatalogRoutes(router, { catalog: target, designs, resolveUser: () => actor });
  const server = router.listen(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/admin/studio-catalog/set/' + id + '/package';
  const bundle = await source.exportPackage(admin, id);
  const send = expectedRevision => fetch(base, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ expectedRevision, bundle }) });
  assert.equal((await send(1)).status, 403);
  actor = admin;
  assert.equal((await send(0)).status, 409);
  const response = await send(1);
  assert.equal(response.status, 200);
  const { item } = await response.json();
  assert.equal(item.draft.name.vi, 'Transfer QA');
  assert.equal(item.publishedRevision, 1);
  assert.equal((await send(2)).status, 409);
  await target.command(admin, 'set', id, 'publish', action(item.revision));
  const exported = await fetch(base);
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get('content-disposition'), /editorial-noir/);
  assert.deepEqual((await exported.json()).content.definition, bundle.content.definition);
});
