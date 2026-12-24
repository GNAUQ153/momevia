import { effectPalette } from './ambience.js';
import { stickerFootprint } from './sticker.js';

// Hiệu ứng bất ngờ theo chủ đề (plan cho engine hạt PixiJS); cường độ 1..3 nhân số hạt.
export function surprisePlan(design, pocket, limit = Infinity) {
  const { kind, intensity } = design.openEffect;
  const palette = [design.seal.color, design.liner.patternColor, design.background.accent, '#f6d56b', design.liner.color];
  const many = count => Math.round(count * (.6 + intensity * .4));
  const spread = { x: .94, y: .16 };
  const plans = {
    confetti: { emitters: [{ count: many(70), origin: { x: .5, y: .54 }, spread: { x: .2, y: .05 }, shape: 'confetti', colors: palette,
      speed: [260, 520], angle: [200, 340], gravity: 520, drag: 1.4, spin: [180, 600], size: [7, 12], life: [2200, 3200], sway: 8 }] },
    sparkles: { emitters: [{ count: many(36), origin: { x: .5, y: .45 }, spread: { x: .7, y: .6 }, stagger: 30, shape: 'star', colors: ['#f6d56b', '#ffffff', design.background.accent],
      speed: [10, 40], angle: [0, 360], gravity: -6, drag: .4, spin: [30, 90], size: [12, 21], life: [1400, 2600], twinkle: true }] },
    snow: { emitters: [{ count: many(44), origin: { x: .5, y: .06 }, spread, stagger: 32, shape: 'snowflake', colors: ['#ffffff', '#c4dcff', '#f4faff'],
      speed: [64, 112], angle: [80, 100], gravity: 12, drag: .14, spin: [10, 40], size: [12, 24], life: [4200, 5800], sway: 14 }] },
    hearts: { emitters: [{ count: many(26), origin: { x: .5, y: .58 }, spread: { x: .4, y: .05 }, stagger: 48, shape: 'heart', colors: ['#ed5786', '#f29bb0', '#c63865'],
      speed: [80, 148], angle: [246, 294], gravity: -20, drag: .4, spin: [2, 6], size: [14, 25], life: [2400, 3600], sway: 12 }] },
  };
  const plan = plans[kind];
  if (!plan) return null;
  const emitter = plan.emitters[0];
  emitter.colors = effectPalette(kind, design.background, emitter.colors);
  if (pocket) {
    emitter.origin = { x: pocket.x, y: pocket.y };
    emitter.spread = { x: pocket.width * .62, y: pocket.height * .08 };
    emitter.count = Math.ceil(emitter.count * .5);
    emitter.speed = emitter.speed.map(speed => speed * .56);
    emitter.size = emitter.size.map(size => size * .72);
    emitter.gravity *= .65;
  }
  emitter.count = Math.min(emitter.count, limit);
  if (!emitter.count) return null;
  // Let the final staggered particle finish fading, even at maximum intensity.
  plan.duration = Math.max(...plan.emitters.map(e => (e.count - 1) * (e.stagger ?? 0) + e.life[1]));
  return plan;
}

/**
 * Chuyển động lò xo cho Web Animations: lấy mẫu dao động tắt dần thành easing linear() (vượt đích rồi nảy về).
 * Trình duyệt chưa hỗ trợ linear() dùng cubic-bezier vượt đích nhẹ. Thời lượng là lúc lò xo gần như đứng yên.
 */
export function springMotion({ stiffness = 170, damping = 18, mass = 1 } = {}) {
  const omega = Math.sqrt(stiffness / mass);
  const zeta = Math.min(.95, damping / (2 * Math.sqrt(stiffness * mass)));
  const settle = -Math.log(.002) / (zeta * omega);
  const duration = Math.round(settle * 1000);
  if (!globalThis.CSS?.supports?.('animation-timing-function', 'linear(0, 1)'))
    return { duration: Math.min(duration, 780), easing: 'cubic-bezier(.34,1.45,.64,1)' };
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  const at = time => 1 - Math.exp(-zeta * omega * time) * (Math.cos(damped * time) + zeta * omega / damped * Math.sin(damped * time));
  const steps = 48;
  const points = Array.from({ length: steps + 1 }, (_, index) => (index === steps ? 1 : Number(at(settle * index / steps).toFixed(4))));
  return { duration, easing: `linear(${points.join(', ')})` };
}
// Printed edges relative to the insert's layout origin on the envelope plane.
function insertEdges(node, style, angle) {
  const halfWidth = node.offsetWidth / 2, halfHeight = node.offsetHeight / 2;
  const rise = node.offsetHeight * parseFloat(style.getPropertyValue('--item-rise')) / 100;
  let matrix = new DOMMatrix().translate(0, halfHeight - rise).rotate(angle).translate(-halfWidth, -halfHeight);
  let box = { x: 0, y: 0, width: node.offsetWidth, height: node.offsetHeight }, rim = 0;
  const art = node.querySelector('.cs-insert__art');
  const sticker = art?.querySelector('svg');
  if (sticker) {
    const footprint = stickerFootprint(sticker);
    box = footprint.box;
    rim = footprint.rim;
    matrix = matrix.translate(art.offsetLeft, art.offsetTop).multiply(footprint.matrix);
  }
  const center = matrix.transformPoint({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  const radius = (a, b) => (Math.abs(a) * box.width + Math.abs(b) * box.height) / 2 + rim * Math.hypot(a, b);
  const rx = radius(matrix.a, matrix.c);
  const ry = radius(matrix.b, matrix.d);
  return { left: center.x - rx, right: center.x + rx, top: center.y - ry, bottom: center.y + ry,
    gripX: center.x, gripY: center.y - Math.min(rx, ry) * .35 };
}

function riseFromPocket(node, index, mouth, compact = false, pop = false, startDelay = 0) {
  // Layout offsets share the pocket's local coordinates, including when the envelope is rotated.
  const dx = mouth.x - node.offsetLeft;
  const dy = mouth.y - node.offsetTop;
  // Thiệp mời: thiệp chính bật khỏi túi bằng lò xo (vượt lên rồi nảy về) trước khi phóng to.
  if (pop) return node.animate([
    { transform: `translate(calc(-50% + ${dx}px), ${dy}px) rotate(0deg) scale(.94)`, clipPath: 'inset(0 0 100% 0)' },
    { transform: 'translate(-50%, calc(var(--item-rise) * -1)) rotate(var(--item-angle)) scale(1)', clipPath: 'inset(-10%)' },
  ], { ...springMotion({ stiffness: 190, damping: 14 }), delay: index * 90, fill: 'backwards' });
  return node.animate([
    { transform: `translate(calc(-50% + ${dx}px), ${dy}px) rotate(0deg)`, clipPath: 'inset(0 0 100% 0)' },
    { transform: 'translate(-50%, calc(var(--item-rise) * -1.04)) rotate(var(--item-angle))', clipPath: 'inset(0)', offset: .82 },
    { transform: 'translate(-50%, calc(var(--item-rise) * -1)) rotate(var(--item-angle))', clipPath: 'inset(-10%)' },
  ], { duration: compact ? 570 : 730, delay: startDelay + index * (compact ? 65 : 90), easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'backwards' });
}

export { insertEdges, riseFromPocket };
