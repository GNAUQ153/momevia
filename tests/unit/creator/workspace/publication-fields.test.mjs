import assert from 'node:assert/strict';
import test from 'node:test';
import { createCardDesign } from '../../../../web/js/shared/card-studio/index.js';
import { missingWorkFields } from '../../../../web/js/features/creator/works.js';

test('Publication checks image frames and bound text across the same pages as review', () => {
  const fields = ['photo', 'message'];
  const blank = createCardDesign({ mode: 'greeting' });
  assert.deepEqual(missingWorkFields(blank, fields), fields);
  const letter = createCardDesign({ templateId: 'long-love-letter' });
  assert.deepEqual(missingWorkFields(letter, fields), ['photo']);
  const invitation = createCardDesign({ templateId: 'editorial-noir' });
  assert.deepEqual(missingWorkFields(invitation, fields), []);
  blank.pages = [{ id: 'main' }, { id: 'details', card: invitation.card }];
  assert.deepEqual(missingWorkFields(blank, fields), []);
});
