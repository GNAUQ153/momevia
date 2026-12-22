import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from '../../../../web/js/shared/canvas/registry.js';
import { createDocument } from '../../../../web/js/shared/canvas/documents/presets.js';
import { validateDocument, duplicateDocument, publicDocument } from '../../../../web/js/shared/canvas/schema.js';
import { vectorParts } from '../../../../web/js/shared/canvas/resources/artwork.js';

test('sticker detail color survives save, duplicate and public projection while omitted values preserve old artwork', () => {
  const document = createDocument({ presetId: 'blank' });
  const element = createElement('sticker', { props: { stickerId: 'flower-bicycle', color: '#AA5275', strokeColor: '#FFF7EE' } });
  document.elements = [element];
  document.scenes[0].elementIds = [element.id];
  document.schemaVersion = document.registryVersion = 2;
  validateDocument(document);
  assert(vectorParts(element).some(part => part.stroke === '#FFF7EE'));
  assert.equal(duplicateDocument(document).elements[0].props.strokeColor, '#FFF7EE');
  assert.equal(publicDocument(document).elements[0].props.strokeColor, '#FFF7EE');
  delete element.props.strokeColor;
  assert(vectorParts(element).some(part => part.stroke === '#514463'));
});

