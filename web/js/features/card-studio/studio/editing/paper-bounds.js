import { paperGeometry, placePaperLayers } from '../../render/paper/paper-shape.js';
import { elementBounds, overlaps } from './selection-geometry.js';

// Dùng chính đường SVG vẽ tờ giấy, trong hệ tọa độ 600 × 840, độc lập mức zoom.
const boundaries = new Map();
function boundary(card) {
  const { path } = paperGeometry(card);
  if (!path) return null;
  if (!boundaries.has(path)) {
    const context = document.createElement('canvas').getContext('2d');
    const outline = new Path2D(path);
    boundaries.set(path, (x, y) => context.isPointInPath(outline, x, y));
  }
  return boundaries.get(path);
}

// Kiểm cả cạnh hộp ở chỗ lõm giữa hai cánh tim và giữa các đỉnh sao.
function framePoints(box) {
  const angle = (box.rotation ?? 0) * Math.PI / 180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const points = [];
  const edge = (x, y, width, height) => {
    const steps = Math.ceil(Math.hypot(width, height) / 8);
    for (let i = 0; i < steps; i++) {
      const u = x + width * i / steps, v = y + height * i / steps;
      points.push([box.x + box.width / 2 + u * cos - v * sin, box.y + box.height / 2 + u * sin + v * cos]);
    }
  };
  const w = box.width / 2, h = box.height / 2;
  edge(-w, -h, box.width, 0);
  edge(w, -h, 0, box.height);
  edge(w, h, -box.width, 0);
  edge(-w, h, 0, -box.height);
  return points;
}

function allowedFraction(fits) {
  if (fits(1)) return 1;
  let low = 0, high = 1;
  for (let i = 0; i < 15; i++) {
    const mid = (low + high) / 2;
    if (fits(mid)) low = mid;
    else high = mid;
  }
  return low;
}

// Grow along the local vertical axis. Try the free space below the text,
// above it, and on both sides. Never move another layer to make room.
export function expandedTextFrame(card, item, height, { automatic = false } = {}) {
  const inside = boundary(card) ?? ((x, y) => x >= 0 && y >= 0 && x <= 600 && y <= 840);
  const original = elementBounds(item);
  const others = card.elements.filter(other => !other.hidden && other.id !== item.id)
    .map(elementBounds).filter(box => automatic || !overlaps(box, original));
  const angle = (item.rotation ?? 0) * Math.PI / 180;
  const extra = Math.min(1050, height) - item.height;
  if (extra <= 0) return null;
  const grow = (amount, direction) => ({
    x: item.x - direction * amount / 2 * Math.sin(angle),
    y: item.y + (direction * Math.cos(angle) - 1) * amount / 2,
    width: item.width, height: item.height + amount, rotation: item.rotation,
  });
  const fits = box => {
    const bounds = elementBounds(box);
    return !others.some(other => overlaps(bounds, other)) && framePoints(box).every(([x, y]) => inside(x, y));
  };
  let best = 0, frame = null;
  // Keep the original centre when typing. Only shift towards a neighbour
  // automatically if doing so lets the full text fit at the requested size.
  for (const direction of automatic ? [0, 1, -1] : [1, 0, -1]) {
    if (fits(grow(extra, direction))) return grow(extra, direction);
    if (automatic && direction !== 0) continue;
    const amount = Math.floor(extra * allowedFraction(t => fits(grow(t * extra, direction))));
    if (amount > best) {
      best = amount;
      frame = grow(amount, direction);
    }
    if (best >= extra) break;
  }
  return frame;
}

// Chỉ căn bố cục khi đổi dáng. Nếu các lớp đã vừa giấy, giữ nguyên cả vị trí lẫn kích thước.
export function changePaperShape(card, paperShape) {
  const next = { ...card, paperShape };
  const inside = boundary(next);
  if (!inside) {
    delete next.paperLayout;
    return next;
  }
  next.paperLayout = 'contour';
  const points = card.elements.filter(item => !item.hidden).flatMap(framePoints);
  for (const stroke of card.ink ?? []) {
    for (let i = 0; i < stroke.points.length; i += 2) points.push([stroke.points[i], stroke.points[i + 1]]);
  }
  if (points.every(([x, y]) => inside(x, y))) return next;
  const { center } = paperGeometry(next);
  const ratio = allowedFraction(scale => points.every(([x, y]) =>
    inside(300 + (x - 300) * scale, center + (y - 420) * scale)));
  // Chừa chỗ cho viền khi căn mẫu lần đầu. Khi kéo tay vẫn dùng được tới sát mép.
  return placePaperLayers(next, { ratio: ratio * .9, x: 0, y: center - 420 });
}

// Một lớp mới có thể được gợi ý ở khoảng trống ngoài đường cắt. Ưu tiên dịch
// vào trong trước khi giảm cỡ, chỉ áp dụng với những lớp vừa thêm.
export function placeNewLayers(card, elements) {
  const inside = boundary(card);
  if (!inside || !elements.length) return elements;
  if (elements.length === 1) {
    const [item] = elements;
    const frame = framePoints(item);
    const fits = (dx, dy) => frame.every(([x, y]) => inside(x + dx, y + dy));
    if (fits(0, 0)) return elements;
    const dx = 300 - item.x - item.width / 2;
    const dy = paperGeometry(card).center - item.y - item.height / 2;
    const centered = { ...item, x: item.x + dx, y: item.y + dy };
    if (fits(dx, dy)) {
      const back = allowedFraction(t => fits(dx * (1 - t), dy * (1 - t)));
      return [{ ...centered, x: centered.x - back * dx, y: centered.y - back * dy }];
    }
    elements = [centered];
  }
  return changePaperShape({ elements }, card.paperShape).elements;
}

// Cả nhóm dịch cùng một đoạn. Với lớp trang trí đã tràn mép, giữ tâm trên giấy
// để vẫn kéo được lớp đó, phần tràn được cắt theo đường bao.
export function paperMoveLimit(card, models) {
  const inside = boundary(card);
  if (!inside) return null;
  const points = models.flatMap(model => {
    const frame = framePoints(model);
    if (frame.every(([x, y]) => inside(x, y))) return frame;
    return [[model.x + model.width / 2, model.y + model.height / 2]];
  });
  return (dx, dy) => {
    // Kiểm ngay tọa độ sẽ lưu để lần kéo tiếp theo không bắt đầu ngoài mép do làm tròn.
    const delta = (distance, t) => Math.round(distance * t * 10) / 10;
    const fraction = allowedFraction(t => {
      const xShift = delta(dx, t), yShift = delta(dy, t);
      return points.every(([x, y]) => inside(x + xShift, y + yShift));
    });
    return [delta(dx, fraction), delta(dy, fraction)];
  };
}
