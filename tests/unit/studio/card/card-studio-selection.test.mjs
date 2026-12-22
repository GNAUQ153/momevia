import test from 'node:test';
import assert from 'node:assert/strict';
import { createCardDesign, validateCardStudio } from '../../../../web/js/shared/card-studio/index.js';
import { elementBounds, overlaps, unionBounds } from '../../../../web/js/features/card-studio/studio/editing/selection-geometry.js';
import { containUtility, placeNewUtility } from '../../../../web/js/shared/card-studio/layout/utility-layout.js';

let sequence = 0;
const newId = () => 's' + String(++sequence).padStart(4, '0');
const text = (extra = {}) => ({ id: newId(), type: 'text', x: 40, y: 40, width: 200, height: 80, rotation: 0,
  props: { text: 'Chào', font: 'serif', size: 32, color: '#2b2230', align: 'center' }, ...extra });

test('Utility placement keeps rotated and legacy layers reachable without moving unrelated artwork', () => {
  for (const rotation of [0, 7, 45, 90, -134]) {
    for (const [width, height] of [[556, 680], [4, 2000], [1600, 500]]) {
      const saved = { type: 'utility', x: -647, y: 1800, rotation, width, height };
      const fitted = containUtility(saved);
      const box = elementBounds(fitted);
      assert(fitted.width >= 4 && fitted.height >= 4);
      assert(box.x >= -1e-8 && box.y >= -1e-8);
      assert(box.x + box.width <= 600 + 1e-8 && box.y + box.height <= 840 + 1e-8);
      assert.equal(saved.x, -647);
    }
  }
  const art = text({ x: -120 });
  assert.equal(containUtility(art), art);
});

test('Adding a second keepsake chooses a separate usable rectangle or reports a full page', () => {
  const first = { type: 'utility', x: 22, y: 80, width: 556, height: 360, rotation: 0 };
  const next = placeNewUtility(first, [first]);
  assert.equal(next.width, first.width);
  assert.equal(next.height, first.height);
  assert(!overlaps(first, next));
  const full = { ...first, x: 0, y: 0, width: 600, height: 840 };
  assert.equal(placeNewUtility(first, [full]), undefined);
  assert.deepEqual(placeNewUtility(first, [{ ...full, hidden: true }]), placeNewUtility(first, []));
});

test('Phần tử trên thiệp có thể mang mã nhóm; mã nhóm sai định dạng bị từ chối', () => {
  const design = createCardDesign({ templateId: 'cherry-post', newId });
  const withElements = (...elements) => ({ ...design, card: { ...design.card, elements } });
  validateCardStudio(withElements(text({ group: 'g-1' }), text({ group: 'g-1' }), text()));
  assert.throws(() => validateCardStudio(withElements(text({ group: '' }))), /group/);
  assert.throws(() => validateCardStudio(withElements(text({ group: 'nhóm 1' }))), /group/);
  assert.throws(() => validateCardStudio(withElements(text({ group: 7 }))), /group/);
});

test('Hộp bao của phần tử xoay và của cả vùng chọn', () => {
  assert.deepEqual(elementBounds({ x: 10, y: 20, width: 100, height: 40, rotation: 0 }), { x: 10, y: 20, width: 100, height: 40 });
  // Xoay 90°: hộp bao đổi chiều rộng/cao quanh cùng một tâm.
  const turned = elementBounds({ x: 10, y: 20, width: 100, height: 40, rotation: 90 });
  for (const [key, value] of Object.entries({ x: 40, y: -10, width: 40, height: 100 })) assert.ok(Math.abs(turned[key] - value) < 1e-9, key);
  assert.deepEqual(unionBounds([{ x: 0, y: 0, width: 10, height: 10 }, { x: 50, y: 30, width: 20, height: 5 }]), { x: 0, y: 0, width: 70, height: 35 });
  assert.equal(overlaps({ x: 0, y: 0, width: 10, height: 10 }, { x: 9, y: 9, width: 5, height: 5 }), true);
  assert.equal(overlaps({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 5, height: 5 }), false);
});
