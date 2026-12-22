import test from 'node:test';
import assert from 'node:assert/strict';
import { wallSamples } from '../../../../web/js/features/marketing/card-wall.js';

test('The wall only recommends published entries, once per design, up to 24', () => {
  const authored = { id: 'birthday-cherry-cake', definition: { authored: true } };
  const others = Array.from({ length: 30 }, (_, i) => ({ id: 'new-' + i }));
  const samples = wallSamples([...others, authored, { ...authored }]);
  assert.equal(samples.length, 24);
  assert.deepEqual(samples, [authored, ...others.slice(0, 23)]);
  assert.deepEqual(wallSamples([]), []);
});
