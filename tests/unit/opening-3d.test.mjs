import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultOpening3d, opening3dControl } from '../../web/js/shared/canvas/opening-3d.js';
import { duplicateDocument, publicDocument, templatePreviewDocument, validateDocument } from '../../web/js/shared/canvas/index.js';

test('opening settings survive validation, publication and duplication with the correct open button', () => {
  const templateId = 'snowglobe-countdown';
  const draft = templatePreviewDocument({ id: templateId });
  const control = opening3dControl(draft);
  assert.equal(control.id, 'open-gift');
  assert.equal(Object.hasOwn(publicDocument(draft), 'opening3d'), false);
  const config = { ...defaultOpening3d(templateId), model: 'graduation', angle: 25, controlId: control.id };
  const authored = validateDocument({ ...draft, opening3d: config });
  assert.deepEqual(publicDocument(authored).opening3d, config);
  const duplicate = duplicateDocument(authored);
  const duplicateControl = opening3dControl(duplicate);
  assert.notEqual(duplicateControl.id, control.id);
  assert.equal(duplicateControl.id, duplicate.opening3d.controlId);
  assert(duplicate.scenes.some(scene => scene.id === duplicateControl.targetSceneId));
});

test('opening settings reject unsupported models, unsafe values, and arbitrary fields', () => {
  const draft = templatePreviewDocument({ id: 'snowglobe-countdown' });
  const config = { ...defaultOpening3d('snowglobe-countdown'), controlId: 'open-gift' };
  for (const opening3d of [null, [], { ...config, model: 'custom' }, { ...config, angle: 56 },
    { ...config, angle: -3.5 }, { ...config, palette: 'https://example.test/scene' },
    { ...config, controlId: 'bad id' }, { ...config, sparkles: 0 }, { ...config, mediaUrl: 'x' }]) {
    assert.throws(() => validateDocument({ ...draft, opening3d }), error => error.details?.[0]?.path === 'opening3d');
  }
});
