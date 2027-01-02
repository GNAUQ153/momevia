import test from 'node:test';
import assert from 'node:assert/strict';
import { isFreeText } from '../../../../web/js/features/card-studio/card-text.js';
import { textRoom } from '../../../../web/js/features/card-studio/render/paper/card-layout.js';
import { expandedTextFrame } from '../../../../web/js/features/card-studio/studio/editing/paper-bounds.js';

const text = { id: 'first', type: 'text', x: 100, y: 380, width: 400, height: 40, rotation: 0, props: { size: 30, text: 'QA' } };

test('Only straight text with no dynamic source uses proportional text resizing', () => {
  assert(isFreeText(text));
  assert(isFreeText({ ...text, props: { binding: 'none' } }));
  for (const binding of ['recipientName', 'senderName', 'message', 'eventDate']) {
    assert(!isFreeText({ ...text, props: { binding } }));
  }
  assert(!isFreeText({ ...text, props: { curve: -50 } }));
  assert(!isFreeText({ ...text, followEvent: true }));
  assert(!isFreeText({ ...text, type: 'image' }));
});

test('Neighbouring legacy text cannot claim the same space or cross the page edge', () => {
  const next = { ...text, id: 'next', y: 500 };
  const card = { elements: [text, next] };
  assert.equal(textRoom(card, text), 120);
  assert.equal(textRoom(card, next), 120);
  assert.equal(textRoom({ elements: [text] }, text), 800);
  assert.equal(textRoom({ ...card, paperShape: 'heart' }, text), text.height);
  assert.equal(textRoom({ ...card, detailTheme: 'main' }, text), text.height);
  assert.equal(textRoom(card, { ...text, rotation: 30 }), text.height);
});

test('Automatic growth keeps the centre when possible and respects existing overlap', () => {
  const card = { elements: [text] };
  const grow = () => expandedTextFrame(card, text, 160, { automatic: true });
  const result = grow();
  assert.equal(result.y + result.height / 2, text.y + text.height / 2);
  assert.equal(result.height, 160);
  const photo = { id: 'photo', type: 'image', locked: true, x: 120, y: 416, width: 200, height: 120 };
  card.elements.push(photo);
  const saved = structuredClone(card);
  assert.equal(grow(), null);
  assert.equal(textRoom(card, text), text.height);
  assert.deepEqual(card, saved);
  photo.hidden = true;
  assert.deepEqual(grow(), result);
});
