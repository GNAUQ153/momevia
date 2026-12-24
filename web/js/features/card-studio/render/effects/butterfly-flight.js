import { html } from '../paint.js';

export const butterflyVarieties = ['17-electric-blue', '18-golden', '19-blue-copper', '21-ivory', '22-sage'];
export const butterflySize = base => Math.round(Math.round(base) * 1.5);
const sample = (low, high) => low + Math.random() * (high - low);
export const isButterflyFlight = kind => kind === 'butterfly-flock' || kind === 'butterfly-glide';

function butterflyImage(folder, variety, size) {
  const image = html('img');
  image.alt = '';
  image.width = image.height = Math.round(size);
  image.src = '/assets/card-studio/' + folder + '/' + variety + '-butterfly.webp';
  return image;
}

export function butterflyIcon(kind) {
  return butterflyImage('reference-stickers', butterflyVarieties[kind === 'butterfly-flock' ? 0 : 1], 23);
}

// Reserve a lane on each edge for every wave, including routes through the corners.
function exitPoints(count) {
  const edges = Array.from({ length: 4 }, (_, edge) => {
    const lanes = Math.floor((count + 3 - edge) / 4);
    const points = Array.from({ length: lanes }, (_, i) => {
      const along = i === 0 || i === lanes - 1 ? i / (lanes - 1) : (i + sample(-.32, .32)) / (lanes - 1);
      return [{ x: along, y: 0 }, { x: 1, y: along }, { x: along, y: 1 }, { x: 0, y: along }][edge];
    });
    for (let i = points.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [points[i], points[j]] = [points[j], points[i]];
    }
    return points;
  });
  return Array.from({ length: count }, (_, i) => edges[i % 4].pop());
}

function flightFrames(x, y, bounds, exit, size) {
  const frames = [];
  const unit = Math.min(bounds.width, bounds.height);
  const endX = exit.x * bounds.width - x, endY = exit.y * bounds.height - y;
  const distance = Math.hypot(endX, endY) || 1;
  const cos = endX / distance, sin = endY / distance;
  const liftX = unit * sample(-.15, .15), liftY = -unit * sample(.15, .29);
  const sway = unit * sample(.035, .09), phase = sample(0, 2 * Math.PI);
  let heading = Math.atan2(liftX, -liftY) * 180 / Math.PI;
  // Continue along the final tangent until the rotated sprite has completely cleared the edge.
  const normal = Math.max(exit.x === 0 || exit.x === 1 ? Math.abs(cos) : 0,
    exit.y === 0 || exit.y === 1 ? Math.abs(sin) : 0);
  const clearance = size / (normal || 1);
  for (let step = 0; step <= 28; step++) {
    const t = Math.min(1, step / 24), arc = 2 * t * (1 - t) ** 2;
    const advance = t * (1 - (1 - t) ** 4);
    const speed = 1 - (1 - t) ** 4 + 4 * t * (1 - t) ** 3;
    const outside = Math.max(0, (step - 24) / 4) * clearance;
    const wave = phase + t * 2 * Math.PI;
    const wobble = sway * arc * Math.sin(wave);
    const dx = arc * liftX + advance * endX - sin * wobble;
    const dy = arc * liftY + advance * endY + cos * wobble;
    const slope = 2 * (1 - t) * (1 - 3 * t);
    const drift = sway * (slope * Math.sin(wave) + arc * 2 * Math.PI * Math.cos(wave));
    const vx = slope * liftX + speed * endX - sin * drift;
    const vy = slope * liftY + speed * endY + cos * drift;
    const tangent = Math.atan2(vx, -vy) * 180 / Math.PI;
    heading = tangent + 360 * Math.round((heading - tangent) / 360);
    const scale = Math.min(1, .48 + 3 * t) * (1 - .22 * t);
    frames.push({
      transform: `translate(${100 * (x + dx) / bounds.width}cqw, ${100 * (y + dy) / bounds.height}cqh) translate(${cos * outside - size / 2}px, ${sin * outside - size / 2}px) rotate(${heading}deg) scale(${scale})`,
      opacity: Math.min(1, t * 16),
    });
  }
  return { frames, duration: (1900 + 1350 * distance / unit) * sample(.91, 1.12) };
}

export async function playButterflies(host, envelope, { kind, intensity, limit = Infinity }, signal) {
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  if (signal.aborted || motion.matches) return;
  const layer = html('div', 'cs-paper-surprise');
  layer.dataset.effect = kind;
  layer.setAttribute('aria-hidden', 'true');
  host.append(layer);
  const bounds = layer.getBoundingClientRect();
  if (!bounds.width || !bounds.height) { layer.remove(); return; }
  const point = envelope.mouthBounds;
  const originX = point.left - bounds.left, originY = point.top - bounds.top;
  const unit = Math.min(bounds.width, bounds.height);
  const count = Math.min(limit, Math.round(70 + 65 * (intensity - 1)));
  const first = Math.floor(Math.random() * butterflyVarieties.length);
  const exits = exitPoints(count);
  const animations = [];
  const cancel = () => animations.forEach(animation => animation.cancel());
  signal.addEventListener('abort', cancel, { once: true });
  motion.addEventListener('change', cancel, { once: true });
  try {
    for (let index = 0; index < count; index++) {
      const size = butterflySize(Math.max(20, Math.min(60, unit * sample(.045, .085))));
      const image = butterflyImage('butterfly-flight', butterflyVarieties[(first + index) % butterflyVarieties.length], size);
      layer.append(image);
      const { frames, duration } = flightFrames(originX + unit * sample(-.105, .105), originY, bounds, exits[index], size);
      animations.push(image.animate(frames, {
        duration,
        delay: 240 + (index / count) * 1050 + sample(0, 70),
        fill: 'both',
      }));
    }
    await Promise.allSettled(animations.map(animation => animation.finished));
  } finally {
    signal.removeEventListener('abort', cancel);
    motion.removeEventListener('change', cancel);
    layer.remove();
  }
}
