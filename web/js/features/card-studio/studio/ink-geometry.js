// Xấp xỉ các đường Bézier bậc hai mà traceInk vẽ. Chỉ tuyến tính hoá
// một lần cho cả lượt gôm, không làm mượt lại theo từng pointermove.
function flatten(points) {
  const line = points.slice(0, 2);
  for (let i = 2; i < points.length - 2; i += 2) {
    const x = line.at(-2), y = line.at(-1);
    const cx = points[i], cy = points[i + 1];
    const ex = (cx + points[i + 2]) / 2, ey = (cy + points[i + 3]) / 2;
    // Sai số tối đa giữa cung và dây cung giảm theo bình phương số đoạn.
    const count = Math.max(1, Math.ceil(Math.sqrt(Math.hypot(x - 2 * cx + ex, y - 2 * cy + ey) / 1.4)));
    for (let j = 1; j < count; j++) {
      const t = j / count, s = 1 - t;
      line.push(s * s * x + 2 * s * t * cx + t * t * ex, s * s * y + 2 * s * t * cy + t * t * ey);
    }
    line.push(ex, ey);
  }
  if (points.length > 2) line.push(...points.slice(-2));
  // Bỏ điểm thẳng hàng cùng hướng để nét dài không tốn thêm hạn mức sau khi cắt.
  const compact = line.slice(0, 2);
  for (let i = 2; i < line.length; i += 2) {
    const x = line[i], y = line[i + 1];
    const dx = x - compact.at(-2), dy = y - compact.at(-1);
    if (!dx && !dy) continue;
    if (compact.length >= 4) {
      const vx = compact.at(-2) - compact.at(-4), vy = compact.at(-1) - compact.at(-3);
      if (Math.abs(dx * vy - dy * vx) < 1e-8 && dx * vx + dy * vy > 0) compact.length -= 2;
    }
    compact.push(x, y);
  }
  return compact;
}

// Cắt đoạn thẳng theo hộp chữ nhật. Trả khoảng tham số nằm trong hộp, kể cả khi
// cả hai đầu ở ngoài (rê nhanh qua giấy hoặc qua một nét mảnh).
function interval(x, y, dx, dy, left, right, top, bottom) {
  let lo = 0, hi = 1;
  if (dx) {
    const a = (left - x) / dx, b = (right - x) / dx;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  } else if (x < left || x > right) return null;
  if (dy) {
    const a = (top - y) / dy, b = (bottom - y) / dy;
    lo = Math.max(lo, Math.min(a, b));
    hi = Math.min(hi, Math.max(a, b));
  } else if (y < top || y > bottom) return null;
  return lo <= hi ? [lo, hi] : null;
}

export function clipToPaper([x, y], [endX, endY], { width, height }) {
  const dx = endX - x, dy = endY - y;
  const range = interval(x, y, dx, dy, 0, width, 0, height);
  return range?.map(t => [Math.max(0, Math.min(width, Math.round(x + t * dx))),
    Math.max(0, Math.min(height, Math.round(y + t * dy)))]);
}

// Vùng gôm quét qua gồm một dải theo hướng di chuyển và hai đầu tròn.
function sweep([ax, ay], [bx, by], radius) {
  const length = Math.hypot(bx - ax, by - ay);
  const u = length ? (bx - ax) / length : 0, v = length ? (by - ay) / length : 0;
  const left = Math.min(ax, bx) - radius, right = Math.max(ax, bx) + radius;
  const top = Math.min(ay, by) - radius, bottom = Math.max(ay, by) + radius;
  return (x, y, ex, ey) => {
    if (Math.max(x, ex) < left || Math.min(x, ex) > right || Math.max(y, ey) < top || Math.min(y, ey) > bottom) return null;
    const dx = ex - x, dy = ey - y;
    const square = dx * dx + dy * dy;
    const strip = length && interval((x - ax) * u + (y - ay) * v, (y - ay) * u - (x - ax) * v,
      dx * u + dy * v, dy * u - dx * v, 0, length, -radius, radius);
    let lo = strip ? strip[0] : Infinity, hi = strip ? strip[1] : -Infinity;
    function cap(px, py) {
      const rx = px - x, ry = py - y;
      const t = square ? (rx * dx + ry * dy) / square : 0;
      const remaining = radius * radius - (rx - t * dx) ** 2 - (ry - t * dy) ** 2;
      if (remaining <= 0) return;
      const half = square ? Math.sqrt(remaining / square) : 1;
      lo = Math.min(lo, t - half);
      hi = Math.max(hi, t + half);
    }
    cap(ax, ay);
    if (length) cap(bx, by);
    lo = Math.max(0, lo);
    hi = Math.min(1, hi);
    return lo < hi ? [lo, hi] : null;
  };
}

function cut(line, hit, whole) {
  if (line.length === 2) return hit(...line, ...line) ? [] : null;
  let start = 0, first = [];
  const parts = [];
  for (let i = 2; i < line.length; i += 2) {
    const x = line[i - 2], y = line[i - 1], dx = line[i] - x, dy = line[i + 1] - y;
    const range = hit(x, y, line[i], line[i + 1]);
    if (!range) continue;
    if (whole) return [];
    const [lo, hi] = range;
    const before = first.concat(line.slice(start, i));
    if (lo > 0) before.push(x + dx * lo, y + dy * lo);
    if (before.length >= 4) parts.push(before);
    first = hi < 1 ? [x + dx * hi, y + dy * hi] : [];
    start = hi < 1 ? i : i + 2;
  }
  if (!start) return null;
  const tail = first.concat(line.slice(start));
  if (tail.length >= 4) parts.push(tail);
  return parts;
}

export function createEraser(strokes, radius, whole) {
  const lines = strokes.map(stroke => [flatten(stroke.points)]);
  const changed = new Set();
  return {
    move(from, to) {
      const dirty = [];
      for (let i = 0; i < strokes.length; i++) {
        if (!lines[i].length) continue;
        const hit = sweep(from, to, radius + strokes[i].width / 2);
        let next;
        for (const [index, line] of lines[i].entries()) {
          const parts = cut(line, hit, whole);
          if (parts) {
            next ??= lines[i].slice(0, index);
            next.push(...parts);
          } else next?.push(line);
        }
        if (!next) continue;
        changed.add(i);
        lines[i] = next;
        dirty.push(i);
      }
      return dirty;
    },
    parts: index => lines[index],
    result() {
      if (!changed.size) return null;
      return strokes.flatMap((stroke, index) => changed.has(index)
        ? lines[index].map(points => ({ ...stroke, points: points.map(n => Math.round(n * 100) / 100) }))
        : [stroke]);
    },
  };
}
