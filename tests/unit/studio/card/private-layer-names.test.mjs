import assert from 'node:assert/strict';
import test from 'node:test';
import { createCardDesign } from '../../../../web/js/shared/card-studio/index.js';
import { createDocument, publicDocument, validateDocument } from '../../../../web/js/shared/canvas/index.js';
import { cleanGiftLayout } from '../../../../web/js/shared/canvas/documents/clean-layout.js';
import { cleanTemplate } from '../../../../src/modules/creator/works.mjs';

test('Layer names stay in the editable draft only, including extra pages, loose paper and envelope stickers', () => {
  const document = createDocument({ presetId: 'envelope-basic' });
  const studio = createCardDesign({ mode: 'greeting', templateId: 'cherry-post' });
  document.cardStudio = studio;
  const name = 'Private layout note';
  studio.card.elements[0].layerName = name;
  studio.envelope.stickers[0].layerName = name;
  const page = id => ({ ...studio.card, elements: [{ ...studio.card.elements[0], id }] });
  studio.pages = [{ id: 'main', title: '' }, { id: 'second', title: '', card: page('second-title') }];
  studio.items.paper = { kind: 'paper', card: page('paper-title') };
  const draft = validateDocument(document);
  const template = cleanTemplate({ source: { kind: 'blank' }, document: draft }, ['recipientName']);
  for (const copy of [publicDocument(draft), cleanGiftLayout(draft), template]) {
    assert.ok(!JSON.stringify(copy).includes(name));
  }
  assert.deepEqual(draft, document);
  studio.card.elements[0].layerName = 'x'.repeat(81);
  assert.throws(() => validateDocument(document), /layerName/);
});
