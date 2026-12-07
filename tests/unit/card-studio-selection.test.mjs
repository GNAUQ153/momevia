import test from 'node:test';
import assert from 'node:assert/strict';
import { createCardDesign, validateCardStudio } from '../../web/js/shared/card-studio/index.js';
import { elementBounds, overlaps, unionBounds } from '../../web/js/features/card-studio/studio/selection-geometry.js';

let sequence = 0;
const newId = () => 's' + String(++sequence).padStart(4, '0');
const text = (extra = {}) => ({ id: newId(), type: 'text', x: 40, y: 40, width: 200, height: 80, rotation: 0,
  props: { text: 'Chào', font: 'serif', size: 32, color: '#2b2230', align: 'center' }, ...extra });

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
