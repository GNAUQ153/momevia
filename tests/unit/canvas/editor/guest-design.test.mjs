import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { createAdminAudit } from '../../../../src/modules/admin-audit/index.mjs';
import { AssetsService } from '../../../../src/modules/designs/assets.service.mjs';
import { AudioAssetsService } from '../../../../src/modules/designs/audio.service.mjs';
import { MusicAssetsService } from '../../../../src/modules/designs/music.service.mjs';
import { DesignsService, designView } from '../../../../src/modules/designs/designs.service.mjs';
import { JsonDesignRepository } from '../../../../src/modules/designs/json.repository.mjs';
import { createStudioCatalog } from '../../../../src/modules/studio-catalog/index.mjs';
import { claimGuestDesign, createGuestDesign, guestCatalogAssetUrl } from '../../../../web/js/features/card-studio/guest-design.js';
import { encodeWav } from '../../../../web/js/shared/canvas/resources/audio-pcm.js';

const sender = { sub: 'guest-owner', role: 'sender' };
const admin = { sub: 'test-admin', role: 'admin' };
const guest = (input = {}) => createGuestDesign({ id: randomUUID(), title: 'Bản đầu', cardMode: 'greeting', ...input });

test('Guests can start blank or selected designs, preserving the chosen mode and catalog visibility', () => {
  assert.equal(guest().document.cardStudio.templateId, null);
  assert.equal(guest({ cardSet: 'cherry-post', cardMode: 'invitation' }).document.cardStudio.mode, 'invitation');
  assert.throws(() => guest({ cardSet: 'cherry-post', catalogSets: [] }));
  assert.throws(() => guest({ cardSet: 'unknown' }));
  assert.throws(() => guest({ cardMode: 'invalid' }));
});

test('Reject account switches, missing blobs and invalid upload routes before creating any server draft', async () => {
  const draft = guest();
  let requests = 0;
  const claim = () => claimGuestDesign({ draft, ownerId: sender.sub, request: async () => { requests++; } });
  draft.ownerId = 'other';
  await assert.rejects(claim);
  draft.ownerId = sender.sub;
  const assetId = randomUUID();
  draft.document.assets.push({ kind: 'image', assetId });
  draft.document.cardStudio.items.photo = { kind: 'photo', assetId };
  await assert.rejects(claim);
  draft.assets.push({ id: assetId, body: new Blob(['x']), type: 'image/png', endpoint: '../archive' });
  await assert.rejects(claim);
  assert.equal(requests, 0);
});

test('Claim preserves authored content, photos and audio and is idempotent across lost responses', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'momevia-guest-design-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const repository = new JsonDesignRepository(path.join(root, 'designs.json'));
  const service = new DesignsService({ repository, flags: { edit: true }, mediaRoot: path.join(root, 'media') });
  const assets = new AssetsService(service);
  const catalog = createStudioCatalog({ filepath: path.join(root, 'sets.json'), mediaRoot: path.join(root, 'sets'),
    adminAudit: createAdminAudit({ filepath: path.join(root, 'audit.json') }) });
  service.studioCatalog = catalog;
  const set = randomUUID();
  const png = await sharp({ create: { width: 12, height: 8, channels: 3, background: '#927548' } }).png().toBuffer();
  const sample = await catalog.setAssets.upload('image', { bytes: png, mime: 'image/png' });
  const source = guest({ cardSet: 'ivory-romance', cardMode: 'invitation' }).document;
  source.bindings.message.value = 'Lời chúc mẫu';
  const frame = doc => doc.cardStudio.card.elements.find(element => element.type === 'image').props;
  frame(source).assetId = sample.id;
  source.assets.push({ kind: 'image', assetId: sample.id });
  await catalog.saveSetDesign(admin, set, { expectedRevision: 0, title: 'Mẫu', mutationId: randomUUID(), document: source });
  await catalog.command(admin, 'set', set, 'publish', { expectedRevision: 1, reason: 'scheduled' });
  const draft = guest({ cardSet: set, cardMode: 'invitation', catalogSets: (await catalog.publicList({ kind: 'set' })).sets });
  assert.equal(draft.document.bindings.message.value, 'Lời chúc mẫu');
  assert.equal(guestCatalogAssetUrl(draft, sample.id), '/api/designs/studio-catalog/set-assets/' + set + '/2/' + sample.id);
  const photoId = randomUUID();
  draft.title = 'Thiệp riêng';
  draft.document.bindings.message.value = photoId;
  draft.document.assets.push({ kind: 'image', assetId: photoId });
  draft.document.cardStudio.items.photo = { kind: 'photo', assetId: photoId, photoAssetIds: [photoId] };
  draft.assets.push({ id: photoId, type: 'image/png', body: new Blob([png]), endpoint: 'assets' }, { id: randomUUID() });
  const recordingId = randomUUID(), musicId = randomUUID();
  for (const [id, kind] of [[recordingId, 'audio'], [musicId, 'music']]) {
    draft.document.assets.push({ kind, assetId: id });
    draft.assets.push({ id, type: 'audio/wav', body: new Blob([encodeWav(new Float32Array(5000))]), endpoint: kind });
  }
  draft.document.cardStudio.items.record = { kind: 'record', assetId: recordingId };
  draft.document.cardStudio.music = { assetId: musicId };
  const original = structuredClone(draft);
  let loseAck = true;
  let returnLatest = false;
  const request = async (url, body, extra) => {
    if (url === '/designs/designs') {
      assert.equal(extra.headers['x-momevia-journey-trial'], draft.id);
      assert.equal(body.mutationId, draft.id);
      const { expectedOwnerId, ...input } = body;
      assert.equal(expectedOwnerId, sender.sub);
      const created = await service.create(sender, input);
      // MySQL returns the current revision on create replay, JSON returns the initial snapshot.
      if (returnLatest) created.design = designView(await service.get(sender, created.design.id));
      return created;
    }
    const [, , , id, endpoint] = url.split('/');
    if (!endpoint) return { design: designView(await service.get(sender, id)) };
    if (endpoint === 'assets') {
      assert.equal(extra.headers['x-mutation-id'], photoId);
      const bytes = Buffer.from(await extra.body.arrayBuffer());
      return { asset: await assets.upload(sender, id, photoId, { bytes, mime: extra.headers['content-type'] }) };
    }
    if (endpoint === 'audio' || endpoint === 'music') {
      const mutationId = extra.headers['x-mutation-id'];
      const bytes = Buffer.from(await extra.body.arrayBuffer());
      const type = extra.headers['content-type'];
      const handler = endpoint === 'audio' ? new AudioAssetsService(service) : new MusicAssetsService(service);
      return { asset: await handler.upload(sender, id, mutationId, endpoint === 'audio' ? bytes : { bytes, type }) };
    }
    assert.equal(endpoint, 'save');
    const ack = await service.save(sender, id, body);
    if (loseAck) throw new Error('lost ACK');
    return ack;
  };
  const claim = () => claimGuestDesign({ draft, request, ownerId: sender.sub });
  await assert.rejects(claim, /lost ACK/);
  loseAck = false;
  const { design } = await claim();
  assert.equal(design.revision, 2);
  assert.equal(design.title, draft.title);
  assert.notEqual(frame(design.document).assetId, sample.id);
  const photo = design.document.cardStudio.items.photo;
  assert.notEqual(photo.assetId, photoId);
  assert.deepEqual(photo.photoAssetIds, [photo.assetId]);
  assert.notEqual(design.document.cardStudio.items.record.assetId, recordingId);
  assert.notEqual(design.document.cardStudio.music.assetId, musicId);
  assert.equal(design.document.bindings.message.value, photoId, 'UUID-like text must not be remapped');
  assert.deepEqual(draft, original, 'a failed or repeated claim must not mutate local references');
  returnLatest = true;
  assert.deepEqual((await claim()).design, design);
  assert.equal((await service.list(sender)).length, 1);
  await service.save(sender, design.id, { expectedRevision: 2, mutationId: randomUUID(), title: 'Newer', document: design.document });
  await assert.rejects(claim);
  returnLatest = false;
  await assert.rejects(claim);
  assert.equal((await service.get(sender, design.id)).title, 'Newer');
});
