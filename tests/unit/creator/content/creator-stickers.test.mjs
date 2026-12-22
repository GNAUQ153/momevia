import { reviewArtwork } from '../../../../src/modules/creator/media/artwork.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { archiveAsset, prepareAsset, saveAsset } from '../../../../src/modules/creator/media/assets.mjs';
import { decideSticker, hideSticker, publicStickers, publishSticker, stickerBytes, submitSticker } from '../../../../src/modules/creator/media/stickers.mjs';

const owner = { sub: 'owner', role: 'sender' };
const other = { sub: 'other', role: 'sender' };
const admin = { sub: 'admin', role: 'admin' };
const author = { handle: 'may', name: 'Mây', avatar: 'cat', bio: 'Xin chào' };
const approval = { expectedRevision: 1, decision: 'approve', reason: '' };
const agreed = { confirmed: true };

function fixture() {
  return { profiles: [owner, other].map(actor => ({ ...author, userId: actor.sub, status: 'active' })),
    assets: [], stickers: [], audit: [] };
}

test('D06 cross-queue claims are checked again at approval, including normalized sticker copies', async () => {
  const state = fixture();
  const hash = 'b'.repeat(64);
  state.assets.push({ id: 'image', ownerId: owner.sub, name: 'Hoa', collection: '', source: 'upload', hash });
  const { sticker } = submitSticker(state, owner, 'image', agreed);
  state.artworks = [{ id: 'photo', ownerId: other.sub, status: 'approved', stickerHash: hash, hash: 'a'.repeat(64), revision: 1 }];
  assert.throws(() => decideSticker(state, admin, sticker.id, approval), { status: 403 });
  state.artworks[0].status = 'pending';
  decideSticker(state, admin, sticker.id, approval);
  await assert.rejects(reviewArtwork(state, admin, 'photo', approval), { status: 403 });
});

test('Private media cannot be published without consent, ownership, active profile and independent review', () => {
  const state = fixture();
  const assetId = 'private-asset';
  state.assets.push({ id: assetId, ownerId: owner.sub, name: 'Hoa', collection: '', source: 'upload', hash: 'a'.repeat(64) });
  const submit = (actor, input) => submitSticker(state, actor, assetId, input);
  assert.throws(() => submit(null, agreed), { status: 401 });
  assert.throws(() => submit(other, agreed), { status: 404 });
  assert.throws(() => submit(owner, { confirmed: 1 }), { status: 422 });
  assert.throws(() => submit(owner, { ...agreed, priceVnd: 10 }), { status: 403 });
  state.profiles[0].status = 'pending';
  assert.throws(() => submit(owner, agreed), { status: 403 });
  assert.deepEqual(state.stickers, []);
  state.profiles[0].status = 'active';
  const { sticker } = submit(owner, agreed);
  assert.throws(() => submit(owner, agreed), { status: 409 });
  assert.deepEqual(publicStickers(state).stickers, []);
  for (const actor of [owner, { ...admin, sub: owner.sub }])
    assert.throws(() => decideSticker(state, actor, sticker.id, approval), { status: 403 });
  assert.throws(() => decideSticker(state, admin, sticker.id, { ...approval, decision: 'reject' }), { status: 422 });
  assert.equal(state.audit.length, 0);
  decideSticker(state, admin, sticker.id, { ...approval, decision: 'changes', reason: 'Sửa tên' });
  assert.equal(state.stickers[0].reason, 'Sửa tên');
  assert.throws(() => decideSticker(state, admin, sticker.id, approval), { status: 409 });
  const next = submit(owner, agreed).sticker;
  assert.notEqual(next.id, sticker.id);
  decideSticker(state, admin, next.id, approval);
  assert.throws(() => submit(owner, agreed), { status: 409 });
  assert.throws(() => hideSticker(state, other, next.id, { expectedRevision: 2 }), { status: 404 });
  decideSticker(state, admin, next.id, { expectedRevision: 2, decision: 'hide', reason: 'Kiểm tra' });
  assert.deepEqual(publicStickers(state).stickers, []);
  assert.deepEqual(state.audit.map(row => row.to), ['changes', 'approved', 'hidden']);
});

test('Only the reviewed PNG is served after archiving, and suspension or hiding revokes public reads', async t => {
  const root = path.resolve(tmpdir());
  const dir = await fs.mkdtemp(path.join(root, 'momevia-creator-stickers-'));
  t.after(async () => {
    assert.equal(path.dirname(dir), root);
    assert.match(path.basename(dir), /^momevia-creator-stickers-[a-zA-Z0-9]+$/);
    await fs.rm(dir, { recursive: true, force: true });
  });
  const state = fixture();
  const image = await sharp({ create: { width: 20, height: 20, channels: 4, background: '#5166aa' } }).png().toBuffer();
  const prepared = await prepareAsset({ name: 'Hoa', collection: 'Mùa hè', source: 'ink',
    image: 'data:image/png;base64,' + image.toString('base64') });
  const { asset } = await saveAsset(state, owner, prepared, dir);
  const { sticker } = submitSticker(state, owner, asset.id, agreed);
  const read = actor => stickerBytes(state, sticker.id, dir, actor);
  await assert.rejects(read(), { status: 404 });
  await assert.rejects(read(other), { status: 404 });
  assert.deepEqual(await read(admin), prepared.bytes);
  decideSticker(state, admin, sticker.id, approval);
  await assert.rejects(read(), { status: 404 });
  assert.deepEqual(publicStickers(state).stickers, []);
  assert.throws(() => publishSticker(state, other, sticker.id, { expectedRevision: 2 }), { status: 404 });
  publishSticker(state, owner, sticker.id, { expectedRevision: 2 });
  archiveAsset(state, owner, asset.id);
  state.assets[0].name = 'Private renamed asset';
  assert.deepEqual(publicStickers(state), { stickers: [{ id: sticker.id, name: 'Hoa', collection: 'Mùa hè', author }] });
  assert.deepEqual(await read(), prepared.bytes);
  state.profiles[0].status = 'suspended';
  assert.deepEqual(publicStickers(state).stickers, []);
  await assert.rejects(read(), { status: 404 });
  state.profiles[0].status = 'active';
  await fs.writeFile(path.join(dir, prepared.hash + '.png'), 'corrupt');
  await assert.rejects(read(), { status: 503 });
  assert.throws(() => hideSticker(state, owner, sticker.id, { expectedRevision: 1 }), { status: 409 });
  hideSticker(state, owner, sticker.id, { expectedRevision: 3 });
  await assert.rejects(read(), { status: 404 });
  assert.throws(() => submitSticker(state, owner, asset.id, agreed), { status: 404 });
});
