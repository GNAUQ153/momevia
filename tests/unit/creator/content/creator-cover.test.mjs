import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { renderCover } from '../../../../src/modules/creator/media/cover.mjs';
import { createCardDesign } from '../../../../web/js/shared/card-studio/index.js';

function example() {
  return { cardStudio: createCardDesign({ templateId: 'cherry-post' }) };
}

test('Cover renders first-page geometry, colors, image placeholder, sample greeting and envelope in a bounded PNG', async () => {
  const doc = example();
  const design = doc.cardStudio;
  design.background = { kind: 'solid', color: '#102030' };
  design.card.elements = [
    { type: 'shape', x: 30, y: 30, width: 100, height: 100, props: { shape: 'ellipse', fill: '#ee1122' } },
    { type: 'image', x: 150, y: 150, width: 300, height: 300, props: { frame: 'circle' } },
    { type: 'text', x: 50, y: 580, width: 500, height: 100, props: { binding: 'message', color: '#112233' } },
  ];
  const before = structuredClone(doc);
  const bytes = await renderCover(doc);
  assert.deepEqual(doc, before);
  const meta = await sharp(bytes).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ['png', 720, 900]);
  assert.equal(meta.exif, undefined);
  const rgb = await sharp(bytes).removeAlpha().raw().toBuffer();
  const pixel = (x, y) => [...rgb.subarray((720 * y + x) * 3, (720 * y + x) * 3 + 3)];
  assert.deepEqual(pixel(2, 2), [16, 32, 48]);
  assert.deepEqual(pixel(180, 96), [238, 17, 34]);
  assert.deepEqual(pixel(360, 198), [210, 230, 236]);
  assert.deepEqual(pixel(360, 445), [251, 245, 234]);
  assert.notDeepEqual(pixel(360, 800), [16, 32, 48]);
  assert.ok(rgb.subarray(510 * 720 * 3, 585 * 720 * 3).includes(Buffer.from([17, 34, 51])));
});

test('Private names, event details, captions, ink and untrusted markup never affect preview pixels', async () => {
  const doc = example();
  const before = await renderCover(doc);
  const secret = 'Private name </text><image href="https://example.invalid/never.png"/>';
  const design = doc.cardStudio;
  doc.bindings = { message: secret, recipientName: secret };
  design.event = { title: secret };
  design.envelope.letter = { title: secret, note: secret };
  design.seal.text = secret;
  design.card.ink = [{ points: [0, 0, 300, 400] }];
  for (const { props } of design.card.elements) Object.assign(props,
    { text: secret, caption: secret, assetId: secret, emphasis: secret, suffix: secret, photoAssetIds: [secret], src: secret });
  assert.deepEqual(await renderCover(doc), before);
  design.card.elements.find(item => item.props.binding === 'message').props.binding = 'senderName';
  assert.equal((await renderCover(doc)).equals(before), false);
});

test('Only the first page is rendered, ignoring hidden layers and invalid URL-based paint or dimensions', async () => {
  const doc = example();
  const card = { paper: '#cceeff', elements: [{ type: 'sticker', x: 0, y: 0, props: { sticker: 'unknown' } }] };
  doc.cardStudio.pages = [{ id: 'front', card }, { id: 'main' }];
  const before = await renderCover(doc);
  doc.cardStudio.card.paper = '#000000';
  card.elements.push({ type: 'image', hidden: true, props: { frame: 'circle' } });
  Object.assign(card.elements[0], { width: '1"/><image href="file:///never"', height: Infinity });
  Object.assign(card.elements[0].props, { tint: 'url(https://example.invalid)', sticker: 'data:image/svg+xml,untrusted' });
  assert.deepEqual(await renderCover(doc), before);
  card.gradient = { end: '#9900cc', angle: 70 };
  assert.equal((await renderCover(doc)).equals(before), false);
});
