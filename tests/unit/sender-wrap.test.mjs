import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, validateDocument, publicDocument, duplicateDocument } from '../../web/js/shared/canvas/index.js';
import { defaultWrap } from '../../web/js/shared/canvas/sender-wrap.js';
import { enforceEditPolicy } from '../../src/modules/designs/edit-policy.mjs';

test('Sender envelope persists through validation, duplication and publication', () => {
  const draft = createDocument();
  const wrapped = { ...draft, senderWrap: { ...defaultWrap, paper: 'sage' } };
  assert.equal(Object.hasOwn(publicDocument(draft), 'senderWrap'), false);
  assert.deepEqual(publicDocument(validateDocument(wrapped)).senderWrap, wrapped.senderWrap);
  assert.deepEqual(duplicateDocument(wrapped).senderWrap, wrapped.senderWrap);

  for (const senderWrap of [null, [], {}, { ...defaultWrap, paper: 'other' }, { ...defaultWrap, remote: 'image' }]) {
    assert.throws(() => validateDocument({ ...draft, senderWrap }), error => error.details?.[0]?.path === 'senderWrap');
  }
  assert.doesNotThrow(() => enforceEditPolicy({ policy: { kind: 'sender-basic' }, document: draft }, wrapped));
  const locked = { policy: { kind: 'creator-template', editableBindings: [] }, document: draft };
  assert.throws(() => enforceEditPolicy(locked, wrapped), error => error.code === 'LOCKED_ELEMENT');
});
