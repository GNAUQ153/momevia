import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createCardDesign, studioStickerRef } from '../../../web/js/shared/card-studio/index.js';
import { sendGiftSharePreview } from '../../../src/modules/gifts/share-preview.mjs';
import { GiftService } from '../../../src/modules/gifts/gifts.service.mjs';

function circus() {
  const design = createCardDesign({ mode: 'greeting', templateId: 'cherry-post' });
  design.background = { kind: 'circus-sunburst', color: '#b32626', accent: '#f5e5c8' };
  design.seal.kind = 'none';
  design.envelope.stickers = [{ type: 'sticker', x: 252, y: 180, width: 96, height: 96, rotation: 0,
    props: { sticker: 'cutout-circus-nose' } }];
  return design;
}

async function preview(design, loadSticker) {
  let bytes;
  await sendGiftSharePreview({ method: 'GET' }, {
    writeHead(status) { assert.equal(status, 200); }, end(data) { bytes = data; },
  }, design ? { documentSnapshot: { cardStudio: design } } : null, loadSticker);
  return bytes;
}

async function pixels(bytes) {
  const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [1200, 630]);
  return (x, y) => {
    const offset = (y * info.width + x) * info.channels;
    return Array.from(data.subarray(offset, offset + 3));
  };
}

test('Link preview shows both sunburst colors, the front sticker and the folded paper shadow', async () => {
  const design = circus();
  const visible = await preview(design);
  const pixel = await pixels(visible);
  assert.ok(pixel(600, 40)[1] > 200, 'cream ray');
  assert.ok(pixel(550, 40)[1] < 70, 'red ray');
  assert.ok(pixel(600, 337)[1] < 100, 'red sticker over flap');
  assert.ok(pixel(460, 263)[1] < pixel(460, 235)[1] - 15, 'shadow below flap');
  design.card.elements = [];
  design.envelope.stickers.push({ ...design.envelope.stickers[0], hidden: true, x: 30 });
  assert.deepEqual(await preview(design), visible, 'private card and hidden artwork do not affect the JPEG');
  design.envelope.stickers[0].hidden = true;
  assert.ok((await pixels(await preview(design)))(600, 337)[1] > 150);
});

test('Only visible envelope stickers load published media and missing media does not break the cover', async () => {
  const design = circus();
  const model = design.envelope.stickers[0];
  model.props = { sticker: 'uploaded-image', assetId: 'front' };
  design.envelope.stickers.push(
    { ...model, x: 150, y: 40, props: { sticker: studioStickerRef('rose', 4, { width: 64, height: 64, motion: 'none' }) } },
    { ...model, hidden: true, props: { sticker: 'uploaded-image', assetId: 'hidden' } });
  design.card.elements.push({ ...model, props: { sticker: 'uploaded-image', assetId: 'inside' } });
  const calls = [];
  const pixel = await pixels(await preview(design, async ref => {
    calls.push(ref.assetId ?? [ref.id, ref.revision]);
    if (ref.assetId) throw new Error('unavailable');
    return sharp({ create: { width: 64, height: 64, channels: 3, background: '#0011ff' } }).png().toBuffer();
  }));
  assert.deepEqual(new Set(calls), new Set(['front', ['rose', 4]]));
  assert.ok(pixel(520, 227)[0] < 40 && pixel(520, 227)[2] > 210);
  assert.ok(pixel(600, 337)[1] > 150);
});

test('Password, invite, self, list and roster links never pass artwork to the preview', async t => {
  const now = Date.UTC(2026, 0, 1);
  t.mock.timers.enable({ apis: ['Date'], now });
  const service = new GiftService({});
  for (const settings of [{ passwordHash: 'test' }, { access: { open: 'invite' } },
    { recipientMode: 'self' }, { recipientMode: 'list' }, { deliveryMode: 'roster' }]) {
    service.validatePublicSlug = async () => ({ ...settings, expiresAt: new Date(now + 60000).toISOString(),
      documentSnapshot: { cardStudio: circus() } });
    assert.equal(await service.sharePreview('test'), null);
  }
});
