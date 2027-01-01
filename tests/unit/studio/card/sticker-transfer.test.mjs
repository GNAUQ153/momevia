import assert from 'node:assert/strict';
import test from 'node:test';
import { createCardDesign, validateCardDesign, UPLOADED_STICKER } from '../../../../web/js/shared/card-studio/index.js';
import { attachDecoration, detachDecoration } from '../../../../web/js/features/card-studio/studio/editing/sticker-transfer.js';
import { newSticker } from '../../../../web/js/features/card-studio/studio/panels/panels.js';

test('Sticker transfer keeps uploaded media, rotation, tint and package coordinates', () => {
  const design = createCardDesign({ mode: 'greeting' });
  design.envelope.packaging = 'drawer-ink';
  const model = newSticker(UPLOADED_STICKER, 'envelope');
  Object.assign(model, { surface: 'inside', x: 100, y: 120, rotation: 32 });
  Object.assign(model.props, { assetId: 'test-photo', flipX: true, tint: '#dfba43', opacity: 63 });
  design.envelope.stickers.push(model);
  const key = detachDecoration(design, model.id, newSticker, []);
  assert.equal(design.envelope.stickers.length, 0);
  assert.equal(design.items[key].assetId, 'test-photo');
  const id = attachDecoration(design, key, true, newSticker, []);
  assert.equal(design.items[key], undefined);
  const restored = design.envelope.stickers.find(item => item.id === id);
  assert.deepEqual(restored.props, model.props);
  assert.equal(restored.rotation, 32);
  assert.ok(Math.abs(restored.x - model.x) < .01 && Math.abs(restored.y - model.y) < .01);
  validateCardDesign(design, { stickerIds: new Set(), templateIds: new Set(), assetIds: new Set(['test-photo']) });
});

test('Invalid placement, private layer name or unavailable catalog reference never consumes the source', () => {
  for (const [ref, name, catalog] of [['pattern-peach-plaid'], ['daisy', 'Private'], ['daisy', '', []]]) {
    const design = createCardDesign({ mode: 'greeting' });
    const model = newSticker(ref, 'envelope');
    if (name) model.layerName = name;
    design.envelope.stickers.push(model);
    const before = structuredClone(design);
    assert.equal(detachDecoration(design, model.id, newSticker, catalog), null);
    assert.deepEqual(design, before);
  }
});
