import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { attachArtwork, copyArtwork, eligibleImageIds } from '../../../../src/modules/creator/media/attachments.mjs';
import { setLayoutFromDraft } from '../../../../src/modules/studio-catalog/set-layout.mjs';
import { cardStudioAssetIds, createCardDesign, STICKER_IDS, UPLOADED_STICKER } from '../../../../web/js/shared/card-studio/index.js';
import { assetIds, createDocument, validateDocument } from '../../../../web/js/shared/canvas/index.js';
import { cleanGiftLayout } from '../../../../web/js/shared/canvas/documents/clean-layout.js';

const invalid = { status: 422, code: 'CREATOR_ARTWORK_INVALID' };
const hashOf = bytes => createHash('sha256').update(bytes).digest('hex');
const art = assetId => ({ assetId, id: randomUUID(), hash: 'a'.repeat(64), width: 1200, height: 600 });
const element = (type, props) => ({ id: randomUUID(), x: 65, y: 45, rotation: -24, width: 110, height: 88, type, props });
const sticker = assetId => element('sticker', { assetId, sticker: UPLOADED_STICKER, tint: '#c4304c', flipX: true });
const frame = assetId => element('image', { assetId, frame: 'arch', caption: 'PRIVATE', focusX: .25, focusY: .75, zoom: 1.5 });
const text = () => element('text', { text: 'PRIVATE', suffix: 'PRIVATE', emphasis: 'PRIVATE',
  size: 24, font: 'sans', align: 'center', color: '#220000' });
const ink = [{ tool: 'pen', width: 2, color: '#334455', opacity: 100, points: [5, 5, 85, 80] }];

function fixture() {
  const doc = createDocument({ presetId: 'envelope-basic' });
  const studio = doc.cardStudio = createCardDesign();
  doc.schemaVersion = doc.registryVersion = 3;
  const ids = Array.from({ length: 17 }, () => randomUUID());
  doc.assets = ids.map((assetId, i) => ({ assetId, kind: i === 16 ? 'video' : i === 15 ? 'music' : 'image' }));
  Object.assign(studio.envelope, { assetId: ids[0], imageZoom: 2, focusX: .3, letter: { title: 'PRIVATE' } });
  Object.assign(studio.liner, { assetId: ids[1], imageOpacity: 42 });
  Object.assign(studio.background, { assetId: ids[2], focusY: 0 });
  studio.backgroundEffect = { kinds: ['snow'], intensity: 1, assetId: ids[3], motion: 'spin', imageSize: 38, frameDelays: [120,160,130], frameSpeed: 1.5 };
  studio.envelope.stickers = [sticker(ids[4]), element('sticker', { sticker: 'daisy' })];
  studio.envelope.stickers[0].surface = 'inside';
  studio.envelope.stickers[0].props.opacity = 25;
  studio.card.assetId = ids[5];
  studio.card.ink = structuredClone(ink);
  studio.card.elements = [text(), sticker(ids[6]), frame(ids[7]), element('sticker', { sticker: 'cherry' }),
    element('sticker', { sticker: 'instant-print', photoAssetIds: [ids[7], ids[12]] }),
    { ...sticker(ids[13]), hidden: true }, element('utility', { kind: 'album', photoAssetIds: [ids[14]] })];
  studio.pages = [{ id: 'main', title: 'PRIVATE' }, { id: 'extra', title: 'PRIVATE', card: {
    ...structuredClone(studio.card), assetId: ids[8], elements: [text(), frame(ids[12]), sticker(ids[8])],
  } }];
  studio.items.paper = { kind: 'paper', x: 35, rotation: 22, card: {
    ...structuredClone(studio.card), assetId: ids[9], elements: [text(), sticker(ids[9]), frame(ids[9])],
  } };
  studio.items.sticker = { kind: 'sticker', stickerId: UPLOADED_STICKER, assetId: ids[10], note: 'PRIVATE', rotation: 55,
    packagePosition: { x: 13, y: 25 } };
  studio.items.decor = { kind: 'decor', stickers: [
    { id: 'PRIVATE', stickerId: UPLOADED_STICKER, assetId: ids[11], effect: 'glow', x: 3, y: 5 },
  ] };
  studio.items.photo = { kind: 'photo', assetId: ids[12], photoAssetIds: [ids[12], ids[7]], caption: 'PRIVATE', frame: 'circle' };
  studio.music = { assetId: ids[15], title: 'PRIVATE' };
  studio.items.video = { kind: 'video', assetId: ids[16], posterId: ids[14] };
  validateDocument(doc);
  const layout = setLayoutFromDraft(doc, new Set(STICKER_IDS));
  return { doc, studio, ids, layout, links: ids.slice(0, 12).map(art) };
}

test('D06 Only selected artwork enters the sanitized layout, preserving placement and crop without draft data', () => {
  const { doc, studio, ids, layout, links } = fixture();
  const before = structuredClone(doc);
  const approved = links.map(row => row.id);
  assert.deepEqual(new Set(eligibleImageIds(studio)), new Set(ids.slice(0, 13)));
  const assets = attachArtwork(layout, studio, links);
  assert.deepEqual(doc, before);
  assert.deepEqual(assets, approved.map(assetId => ({ assetId, kind: 'image' })));
  assert.deepEqual(new Set(cardStudioAssetIds(layout)), new Set(approved));
  assert.deepEqual([layout.envelope.assetId, layout.liner.assetId, layout.background.assetId, layout.backgroundEffect.assetId],
    approved.slice(0, 4));
  assert.deepEqual([layout.envelope.imageZoom, layout.envelope.focusX, layout.liner.imageOpacity, layout.background.focusY,
    layout.backgroundEffect.imageSize, layout.backgroundEffect.motion], [2, .3, 42, 0, 38, 'spin']);
  assert.deepEqual(layout.backgroundEffect.frameDelays, [120,160,130]);
  assert.equal(layout.backgroundEffect.frameSpeed, 1.5);
  assert.equal(layout.envelope.stickers[0].props.assetId, approved[4]);
  assert.equal(layout.envelope.stickers[0].surface, 'inside');
  assert.equal(layout.envelope.stickers[0].props.opacity, 25);
  assert.equal(layout.envelope.stickers[1].props.sticker, 'daisy');
  const [copy, upload, photo, stock, print] = layout.card.elements;
  assert.equal(layout.card.assetId, approved[5]);
  assert.equal(copy.props.text, '');
  assert.deepEqual([upload.x, upload.y, upload.rotation, upload.width, upload.height], [65, 45, -24, 110, 88]);
  assert.deepEqual(upload.props, { sticker: UPLOADED_STICKER, assetId: approved[6], tint: '#c4304c', flipX: true });
  assert.deepEqual(photo.props, { assetId: approved[7], frame: 'arch', focusX: .25, focusY: .75, zoom: 1.5 });
  assert.equal(stock.props.sticker, 'cherry');
  assert.deepEqual(print.props.photoAssetIds, [approved[7]]);
  assert.equal(layout.pages[1].card.elements[1].props.assetId, null);
  assert.equal(layout.pages[1].card.elements[2].props.assetId, approved[8]);
  assert.equal(layout.items.paper.card.assetId, approved[9]);
  assert.equal(layout.items.paper.rotation, 22);
  assert.deepEqual(layout.items.paper.card.elements.map(row => row.type), ['sticker', 'image']);
  assert.equal(layout.items.sticker.assetId, approved[10]);
  assert.equal(layout.items.sticker.rotation, 55);
  assert.deepEqual(layout.items.sticker.packagePosition, { x: 13, y: 25 });
  assert.equal(layout.items.decor.stickers[0].assetId, approved[11]);
  assert.equal(layout.items.photo.assetId, approved[7]);
  const body = JSON.stringify(layout);
  for (const id of ids) assert(!body.includes(id));
  assert.doesNotMatch(body, /PRIVATE|"ink"|"caption"|"note"|"music"|"video"/);
  const submitted = validateDocument({ ...createDocument({ presetId: 'envelope-basic' }), cardStudio: layout, assets });
  assert.deepEqual(assetIds(cleanGiftLayout(submitted)), []);
});

test('Preserving a full set of approved enclosures does not enable a 33rd layer', () => {
  const doc = createDocument({ presetId: 'envelope-basic' });
  const studio = doc.cardStudio = createCardDesign();
  const assetId = randomUUID();
  doc.assets = [{ assetId, kind: 'image' }];
  studio.items.card.enabled = false;
  for (let i = 0; i < 32; i++) {
    studio.items['sticker:' + i] = { kind: 'sticker', stickerId: UPLOADED_STICKER, assetId, packagePosition: { x: i * 3, y: 40 } };
  }
  const layout = setLayoutFromDraft(validateDocument(doc), new Set(STICKER_IDS));
  attachArtwork(layout, studio, [art(assetId)]);
  assert.equal(layout.items.card.enabled, false);
  assert.deepEqual(layout.items['sticker:31'].packagePosition, { x: 93, y: 40 });
});

test('D06 No automatic sharing; invalid, hidden, non-image, duplicate or dangling selections cannot change the layout', () => {
  const { studio, ids, layout, links } = fixture();
  const before = structuredClone(layout);
  assert.deepEqual(attachArtwork(layout, studio, []), []);
  assert.deepEqual(cardStudioAssetIds(layout), []);
  assert.deepEqual(eligibleImageIds(null), []);
  for (const selection of [[art(randomUUID())], ...ids.slice(13).map(id => [art(id)]), [links[0], links[0]],
    [links[0], art(ids[0])], [{ ...links[0], id: ids[12] }], [{ ...links[0], hash: '../bad' }],
    Array.from({ length: 21 }, () => art(randomUUID()))]) {
    assert.throws(() => attachArtwork(layout, studio, selection), invalid);
    assert.deepEqual(layout, before);
  }
  attachArtwork(layout, studio, [links[10]]);
  assert.deepEqual(Object.keys(layout.items), ['card', 'sticker']);
  assert.deepEqual(cardStudioAssetIds(layout), [links[10].id]);
});

async function files(t) {
  const base = path.resolve(tmpdir());
  const root = await fs.mkdtemp(path.join(base, 'momevia-artwork-'));
  t.after(async () => {
    assert.equal(path.dirname(root), base);
    assert.match(path.basename(root), /^momevia-artwork-[A-Za-z0-9]+$/);
    await fs.rm(root, { recursive: true, force: true });
  });
  const dir = path.join(root, 'approved');
  const media = path.join(root, 'sender');
  await fs.mkdir(dir);
  const { layout, studio, links } = fixture();
  const chosen = [links[6], links[8]];
  const images = [];
  for (const [i, link] of chosen.entries()) {
    const bytes = await sharp({ create: { width: link.width, height: link.height, channels: 4,
      background: i === 0 ? '#bb1122' : '#229977' } }).png().toBuffer();
    link.hash = hashOf(bytes);
    await fs.writeFile(path.join(dir, link.hash + '.png'), bytes);
    images.push(bytes);
  }
  const doc = createDocument({ presetId: 'envelope-basic' });
  doc.cardStudio = layout;
  doc.assets = attachArtwork(layout, studio, chosen);
  const record = { id: randomUUID(), ownerId: 'qa-sender', createdAt: '2026-12-18T00:00:00.000Z' };
  const selected = chosen.map(({ id, hash, width, height }) => ({ id, hash, width, height }));
  const key = randomUUID();
  const copy = (document, overrides = {}) => copyArtwork(document, overrides.links ?? selected,
    { ...record, ...overrides.record }, media, key, dir, overrides.remaining);
  return { dir, media, doc: validateDocument(doc), copy, record, selected, images };
}

test('D06 storage budget is checked before any final asset is pinned', async t => {
  const { media, doc, copy, images } = await files(t);
  await assert.rejects(copy(doc, { remaining: images[0].length }), { status: 413, code: 'ASSET_QUOTA' });
  assert.deepEqual(await fs.readdir(media), []);
});

test('D06 Sender copies are independent, immutable on retries and retain stable IDs scoped to the recipient', async t => {
  const { dir, media, doc, copy, record, images, selected } = await files(t);
  const draft = structuredClone(doc);
  const assets = await copy(draft);
  assert.deepEqual(new Set(assetIds(validateDocument(draft))), new Set(assets.map(row => row.id)));
  for (const [i, row] of assets.entries()) {
    assert.equal(row.ownerId, record.ownerId);
    assert.equal(row.designId, record.id);
    assert.equal(row.mime, 'image/png');
    assert.equal(row.contentHash, 'sha256:' + selected[i].hash);
    assert.equal(JSON.stringify(draft).includes(selected[i].id), false);
    assert.deepEqual(await fs.readFile(path.join(media, row.storageKey)), images[i]);
  }
  assert.deepEqual(await copy(structuredClone(doc)), assets);
  const another = await copy(structuredClone(doc), { record: { ownerId: 'another-sender' } });
  assert.notEqual(another[0].id, assets[0].id);
  const target = path.join(media, assets[0].storageKey);
  await fs.writeFile(target, 'damaged');
  await assert.rejects(copy(structuredClone(doc)), { status: 409 });
  assert.equal(await fs.readFile(target, 'utf8'), 'damaged');
  assert.deepEqual(await fs.readFile(path.join(dir, selected[0].hash + '.png')), images[0]);
  assert.equal((await fs.readdir(media)).some(name => name.endsWith('.pending')), false);
  await fs.unlink(path.join(dir, selected[1].hash + '.png'));
  assert.deepEqual(await fs.readFile(path.join(media, assets[1].storageKey)), images[1]);
});

test('D06 Mismatched declarations, metadata and corrupted normalized bytes leave no staged files or mutated references', async t => {
  const { dir, media, doc, copy, selected } = await files(t);
  const before = structuredClone(doc);
  await assert.rejects(copy(doc, { links: [selected[0]] }), invalid);
  await assert.rejects(copy(doc, { links: [selected[0], { ...selected[1], width: 150 }] }), invalid);
  await fs.writeFile(path.join(dir, selected[1].hash + '.png'), 'corrupt');
  await assert.rejects(copy(doc), { status: 503 });
  assert.deepEqual(doc, before);
  assert.deepEqual(await fs.readdir(media), []);
});
