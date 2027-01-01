import { CARD_SIZE } from '../../../../shared/card-studio/index.js';
import { paperGeometry } from '../../render/paper/paper-shape.js';
import { elementBounds } from './selection-geometry.js';

// Đổi điểm nhấn về trục riêng của từng lớp. Chỉ nới vùng nhấn của lớp nhỏ,
// và luôn ưu tiên phần nhìn thấy thực sự dưới con trỏ.
export function layersAt(elements, point, minimum) {
  const hits = [], nearby = [];
  for (let i = elements.length - 1; i >= 0; i--) {
    const item = elements[i];
    if (item.hidden) continue;
    const radians = item.rotation * Math.PI / 180;
    const dx = point.x - item.x - item.width / 2;
    const dy = point.y - item.y - item.height / 2;
    const x = Math.abs(dx * Math.cos(radians) + dy * Math.sin(radians));
    const y = Math.abs(dy * Math.cos(radians) - dx * Math.sin(radians));
    if (x <= item.width / 2 && y <= item.height / 2) hits.push(item.id);
    else if (x <= Math.max(minimum, item.width) / 2 && y <= Math.max(minimum, item.height) / 2)
      nearby.push({ id: item.id, distance: Math.hypot(Math.max(0, x - item.width / 2), Math.max(0, y - item.height / 2)) });
  }
  return hits.concat(nearby.sort((a, b) => a.distance - b.distance).map(item => item.id));
}

export function paperBounds(card) {
  const { height } = paperGeometry(card);
  return { x: 0, y: (CARD_SIZE.height - height) / 2, width: CARD_SIZE.width, height };
}

const ends = (box, axis) => [box[axis], box[axis] + (axis === 'x' ? box.width : box.height)];
const anchors = ([a, b]) => [a, (a + b) / 2, b];

function snapAxis(box, others, paper, axis, tolerance) {
  const cross = axis === 'x' ? 'y' : 'x';
  const [start, end] = ends(box, axis);
  const [near, far] = ends(box, cross);
  let best;
  const candidates = [];
  for (const target of [paper, ...others]) {
    const [low, high] = ends(target, cross);
    if (target !== paper && high >= near && low <= far) candidates.push(ends(target, axis));
    for (const line of anchors(ends(target, axis))) {
      for (const value of anchors([start, end])) {
        const delta = line - value;
        if (Math.abs(delta) > tolerance || (best && Math.abs(best.delta) <= Math.abs(delta))) continue;
        best = { axis, delta, line, low: Math.min(low, near), high: Math.max(high, far) };
      }
    }
  }

  // So sánh hai khoảng trống quanh vùng chọn, hoặc tiếp nối nhịp của hai lớp liền kề.
  const before = candidates.filter(([, edge]) => edge <= start).sort((a, b) => b[1] - a[1]);
  const after = candidates.filter(([edge]) => edge >= end).sort((a, b) => a[0] - b[0]);
  const equal = (delta, first, second) => {
    if (Math.abs(delta) > tolerance || (best && Math.abs(best.delta) < Math.abs(delta)) || first[1] <= first[0]) return;
    best = { axis, delta, gaps: [first, second], line: (near + far) / 2 };
  };
  if (before.length >= 2) {
    const gap = before[0][0] - before[1][1];
    equal(before[0][1] + gap - start, [before[1][1], before[0][0]], [before[0][1], before[0][1] + gap]);
  }
  if (after.length >= 2) {
    const gap = after[1][0] - after[0][1];
    equal(after[0][0] - gap - end, [after[0][0] - gap, after[0][0]], [after[0][1], after[1][0]]);
  }
  if (before.length && after.length) {
    const delta = (before[0][1] + after[0][0] - start - end) / 2;
    equal(delta, [before[0][1], start + delta], [end + delta, after[0][0]]);
  }
  return best;
}

export function snapMove(box, targets, tolerance) {
  const bounds = elementBounds(box);
  const guides = ['x', 'y'].map(axis => snapAxis(bounds, targets.others, targets.paper, axis, tolerance)).filter(Boolean);
  const position = { ...box };
  for (const guide of guides) position[guide.axis] += guide.delta;
  return { position, guides };
}

export function paintGuides(layer, { position, guides }, actual) {
  const lines = [];
  function add(horizontal, fixed, start, end, gap) {
    const line = layer.ownerDocument.createElement('span');
    line.className = horizontal ? 'cs-guide-x' : 'cs-guide-y';
    if (gap) line.classList.add('cs-guide-gap');
    Object.assign(line.style, {
      left: (horizontal ? start : fixed) + 'px',
      top: (horizontal ? fixed : start) + 'px',
      [horizontal ? 'width' : 'height']: (end - start) + 'px',
    });
    lines.push(line);
  }
  for (const { axis, line, low, high, gaps } of guides) {
    // Mép giấy có thể chặn phần tử trước khi chạm đường căn.
    if (Math.abs(position[axis] - actual[axis]) > .1) continue;
    if (gaps) {
      for (const [from, to] of gaps) add(axis === 'x', line, from, to, true);
    } else add(axis === 'y', line, low, high, false);
  }
  layer.replaceChildren(...lines);
}
