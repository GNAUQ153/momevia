import { ENVELOPE_SIZE } from '../../../../shared/card-studio/model.js';
import { ENVELOPE_POCKET_PATHS } from '../envelope.js';
import { stickerById } from '../../../../shared/card-studio/stickers.js';

const flowerStickerIds = [
  '08-sunflower', '09-scarlet-rose', '10-yellow-rose', '11-yellow-lily',
  '12-ivory-frangipani', '13-butter-yellow-blossom', '14-sky-blue-blossom', '16-sapphire-blossom',
  '30-ivory-hibiscus', '31-golden-frangipani', '32-pink-lily', '33-burgundy-rose',
  '34-jeweled-bloom', '35-wild-rose', '56-pink-lily-from-sheet', '61-coral-hibiscus',
  '62-blush-hibiscus', 'sheet-blue-blue-anemone', 'sheet-75-peach-hibiscus-upper',
];

const petalUrl = name => '/assets/card-studio/flower-bloom/' + name + '.webp';
const openingPetalTextures = ['cream-curled-petal', 'yellow-watercolor-petal', 'scarlet-rose-petal'].map(petalUrl);
export const petalTextures = [...openingPetalTextures, ...['gold-petal', 'ivory-petal', 'pink-petal'].map(petalUrl)];

function prepareSprite(image) {
  const source = globalThis.document.createElement('canvas');
  source.width = image.naturalWidth;
  source.height = image.naturalHeight;
  const context = source.getContext('2d', { willReadFrequently: true });
  if (!context) return image;
  context.drawImage(image, 0, 0);
  const { width, height } = source;
  const { data } = context.getImageData(0, 0, width, height);
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] <= 15) continue;
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  if (right < left || bottom < top) return null;
  const cropWidth = right - left + 1, cropHeight = bottom - top + 1;
  const scale = Math.min(1, 448 / Math.max(cropWidth, cropHeight));
  const sprite = globalThis.document.createElement('canvas');
  sprite.width = Math.max(1, Math.round(cropWidth * scale));
  sprite.height = Math.max(1, Math.round(cropHeight * scale));
  const output = sprite.getContext('2d');
  if (!output) return image;
  output.imageSmoothingQuality = 'high';
  output.drawImage(image, left, top, cropWidth, cropHeight, 0, 0, sprite.width, sprite.height);
  return sprite;
}

async function loadSprites(urls) {
  const sprites = await Promise.all(urls.map(async url => {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      return prepareSprite(image);
    } catch {
      return null;
    }
  }));
  return sprites.filter(Boolean);
}

export async function preloadFlowerTextures(budget, signal) {
  const urls = flowerStickerIds.map(id => stickerById('cutout-' + id)?.src).filter(Boolean);
  if (budget) {
    const count = budget.name === 'full' ? 6 : 3;
    const bitmaps = new Set();
    const release = () => {
      for (const sprite of bitmaps) sprite.width = sprite.height = 0;
      bitmaps.clear();
    };
    signal.addEventListener('abort', release, { once: true });
    const entries = [...urls.slice(0, count), ...openingPetalTextures.slice(0, 2)];
    const loaded = [];
    for (let i = 0; i < entries.length && !signal.aborted; i += budget.photos) {
      const batch = await Promise.all(entries.slice(i, i + budget.photos).map(async url => {
        const image = new Image();
        const stop = () => image.removeAttribute('src');
        signal.addEventListener('abort', stop, { once: true });
        image.src = url;
        try {
          await image.decode();
          if (signal.aborted || !image.naturalWidth) return null;
          const sprite = document.createElement('canvas');
          const scale = Math.min(1, 160 / Math.max(image.naturalWidth, image.naturalHeight));
          sprite.width = Math.max(1, Math.round(image.naturalWidth * scale));
          sprite.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = sprite.getContext('2d');
          if (!context) return null;
          context.drawImage(image, 0, 0, sprite.width, sprite.height);
          bitmaps.add(sprite);
          return sprite;
        } catch {
          return null;
        } finally {
          signal.removeEventListener('abort', stop);
          stop();
        }
      }));
      loaded.push(...batch);
    }
    return { flowers: loaded.slice(0, count).filter(Boolean), petals: loaded.slice(count).filter(Boolean), release,
      pixels: [...bitmaps].reduce((total, sprite) => total + sprite.width * sprite.height, 0) };
  }
  const [flowers, petals] = await Promise.all([loadSprites(urls), loadSprites(openingPetalTextures)]);
  return { flowers, petals };
}

const clamp = value => Math.max(0, Math.min(1, value));
const mix = (start, end, t) => start + (end - start) * t;
const ease = value => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};
const range = (start, end) => mix(start, end, Math.random());
const turn = 2 * Math.PI;
const camera = 1.45;
const duration = 5;
const firstWaveEnd = .78;
const unfurlDelay = .22;
const maxGrow = 2.35;
// Even the last, slowest flower in the first wave has reached its full spread.
const spiralFilledAt = firstWaveEnd + unfurlDelay + maxGrow;
const spiralSpillDelay = .36;
const spiralSpillDuration = 1.60;

export const isFlowerBloom = kind => kind === 'petals' || kind === 'petals-spiral';

function createFlower(index, image, spiral, petal = false) {
  const aspect = (image.naturalWidth || image.width) / (image.naturalHeight || image.height);
  // The spread is uneven up close but balances across the whole view as it expands.
  const axis = step => ((.5 + (index + 1) * step) % 1 - .5) * 1.10 + range(-.026, .026);
  const x = axis(.75487767), y = axis(.56984029);
  const reach = Math.max(.0001, Math.abs(x), Math.abs(y));
  const depth = range(.55, .98);
  const size = petal ? range(.047, .076) : range(.091, .146);
  const spillStart = 1.76 + .76 * (1 - clamp(reach / .55)) + range(0, .22);
  return {
    image, width: Math.min(1, aspect), height: Math.min(1, 1 / aspect),
    x, y, spillX: x / reach * (.84 - reach), spillY: y / reach * (.84 - reach),
    depth, openSize: Math.min(.29, size * camera / (camera - depth)),
    start: spiral ? mix(.22, firstWaveEnd, (index * .618034) % 1) : range(.10, .64),
    grow: range(1.85, maxGrow),
    spillStart: spiral ? spiralFilledAt + spiralSpillDelay * (1 - clamp(reach / .55)) : spillStart,
    spillDuration: spiral ? spiralSpillDuration : Math.min(range(2.08, 2.48), duration - spillStart),
    angle: range(-Math.PI, Math.PI), spin: range(-1, 1), phase: range(0, turn), flutterSpeed: petal ? range(2.8, 4.0) : 2.2,
  };
}

function project(flower, time, scene) {
  const age = time - flower.start;
  if (age <= 0) return null;
  const bloom = ease(age / flower.grow);
  const exit = (time - flower.spillStart) / flower.spillDuration;
  if (exit >= 1) return null;
  const spill = ease(exit);
  // The slower outward drift bridges the bloom and the staggered exit.
  const spread = .82 * bloom + .30 * ease(age / 3.6);
  const flutter = Math.sin(time * flower.flutterSpeed + flower.phase);
  const x = flower.x * spread + flower.spillX * spill;
  const y = flower.y * spread + flower.spillY * spill;
  const size = scene.textureUnit * flower.openSize * (.76 * bloom + .24 * ease(age / 3.6) + .12 * spill);
  return {
    size,
    x: scene.originX + scene.width * x,
    y: scene.originY + scene.height * y,
    rotation: flower.angle + flower.spin * (bloom * .87 + spill * 1.38) + flutter * .085,
    fold: .94 + .06 * Math.cos(time * 2.1 + flower.phase),
  };
}

function projectSpiral(flower, time, scene) {
  const age = time - flower.start;
  const exit = (time - flower.spillStart) / flower.spillDuration;
  if (age <= 0 || exit >= 1) return null;
  const lift = 1 - (1 - clamp(age / .95)) ** 2;
  const bloom = ease((age - unfurlDelay) / flower.grow);
  const spill = ease(exit);
  // A narrow, tilted coil clears the lip before its flowers unfold across the view.
  const phase = turn * (.72 * age - .19) + flower.x * 1.8;
  const curl = scene.textureUnit * .105 * lift;
  const plumeX = scene.originX + lift * scene.textureUnit * .18 + curl * Math.cos(phase);
  const plumeY = scene.originY - lift * scene.textureUnit * .20 + curl * .38 * Math.sin(phase);
  const drift = ease(age / 4.4);
  const twist = -2.4 * (1 - bloom) + .32 * (drift - 1);
  const cos = Math.cos(twist), sin = Math.sin(twist);
  const x = flower.x * cos - flower.y * sin;
  const y = flower.x * sin + flower.y * cos;
  return {
    size: scene.textureUnit * flower.openSize * (.026 + .16 * lift + 1.02 * bloom + .13 * drift + .16 * spill),
    x: mix(mix(plumeX, scene.width * (.5 + x), bloom), scene.width * (.5 + flower.x + flower.spillX), spill),
    y: mix(mix(plumeY, scene.height * (.5 + y), bloom), scene.height * (.5 + flower.y + flower.spillY), spill),
    rotation: flower.angle + flower.spin * (.48 * lift + .66 * bloom + .24 * drift + 1.24 * spill),
    fold: .82 + .15 * bloom + .03 * Math.sin(phase),
  };
}

function paint(context, flower, sprite, scene, pixelRatio) {
  const { size, fold, x, y, rotation } = sprite;
  const radius = size * .71;
  if (size * pixelRatio < 1 || x + radius < 0 || x - radius > scene.width ||
      y + radius < 0 || y - radius > scene.height) return;
  const width = size * flower.width * fold;
  const height = size * flower.height;
  const cosine = Math.cos(rotation) * pixelRatio;
  const sine = Math.sin(rotation) * pixelRatio;
  context.setTransform(cosine, sine, -sine, cosine, x * pixelRatio, y * pixelRatio);
  context.drawImage(flower.image, -width / 2, -height / 2, width, height);
}

function createPocketMask(document) {
  const mask = document.createElement('canvas');
  const { width, height } = ENVELOPE_SIZE;
  mask.width = width;
  mask.height = height;
  const context = mask.getContext('2d');
  if (!context) return null;
  for (const path of ENVELOPE_POCKET_PATHS) context.fill(new Path2D(path));
  return mask;
}

// Perspective-project photographic billboards over the existing envelope scene.
export async function playFlowerBloom(host, envelope, textures, { kind, intensity, signal, budget, limit = Infinity, onFailure }) {
  const loadingStarted = performance.now();
  const artwork = await textures;
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  if (signal.aborted || motion.matches || !artwork?.flowers.length || performance.now() - loadingStarted > 1000) {
    artwork?.release?.();
    return;
  }
  const spiral = kind === 'petals-spiral';
  const reserved = (artwork.pixels ?? 0) + (spiral ? 0 : ENVELOPE_SIZE.width * ENVELOPE_SIZE.height);
  const pixelBudget = budget ? budget.pixels - reserved : 2200000;
  if (pixelBudget <= 0) {
    artwork.release?.();
    return;
  }
  const canvas = host.ownerDocument.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    artwork.release?.();
    onFailure?.();
    return;
  }
  // Track the actual opening under perspective. Once a flower clears the lip
  // it passes in front of the paper, including when it crosses a side edge.
  const mouth = spiral ? host.ownerDocument.createElement('span') : null;
  if (mouth) {
    mouth.className = 'cs-flower-mouth';
    mouth.setAttribute('aria-hidden', 'true');
    envelope.append(mouth);
  }
  const pocketMask = spiral ? null : createPocketMask(host.ownerDocument);
  canvas.className = 'cs-flower-bloom';
  canvas.dataset.effect = kind;
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const compact = host.clientWidth < 620 || globalThis.matchMedia('(pointer: coarse)').matches;
  const count = Math.min(compact ? 85 + intensity * 30 : 120 + intensity * 37, Math.floor(limit * .60));
  const projectFlower = spiral ? projectSpiral : project;
  // Stable depth ordering avoids flickering when overlapping flowers cross paths.
  const actors = Array.from({ length: count }, (_, index) =>
    createFlower(index, artwork.flowers[index % artwork.flowers.length], spiral));
  if (artwork.petals.length) {
    const petalCount = Math.min(limit - actors.length, Math.round(count * .15));
    for (let index = 0; index < petalCount; index++) {
      actors.push(createFlower(count + index, artwork.petals[index % artwork.petals.length], spiral, true));
    }
  }
  actors.sort((a, b) => a.depth - b.depth);
  if (spiral) {
    // Feed the visible stem from behind the first wave until the canopy covers it.
    const trailCount = Math.min(limit - actors.length, Math.ceil(count * .32));
    const trail = Array.from({ length: trailCount }, (_, index) => {
      const flower = createFlower(actors.length + index, artwork.flowers[index % artwork.flowers.length], true);
      flower.start = mix(firstWaveEnd, spiralFilledAt, (index + 1) / trailCount);
      return flower;
    });
    actors.unshift(...trail);
  }
  const playbackDuration = spiral ? spiralFilledAt + spiralSpillDelay + spiralSpillDuration : duration;
  const maxPixelRatio = Math.min(globalThis.devicePixelRatio || 1, budget?.dpr ?? Infinity, spiral ? 2 : compact ? 1.10 : 1.35);
  const started = performance.now();
  let frame;
  let bounds, body;
  let measured = -Infinity;
  const stop = () => {
    cancelAnimationFrame(frame);
    signal.removeEventListener('abort', stop);
    motion.removeEventListener('change', stop);
    mouth?.remove();
    canvas.width = canvas.height = 0;
    if (pocketMask) pocketMask.width = pocketMask.height = 0;
    canvas.remove();
    artwork.release?.();
  };
  const draw = now => {
    const time = (now - started) / 1000;
    if (time >= playbackDuration || !host.isConnected) return stop();
    if (!budget || now - measured > 95) {
      measured = now;
      bounds = host.getBoundingClientRect();
      if (mouth && mouth.parentNode !== envelope) envelope.append(mouth);
      body = (mouth ?? envelope).getBoundingClientRect();
    }
    const width = bounds.width, height = bounds.height;
    if (!width || !height) return stop();
    const unit = Math.min(width, height);
    const pixelRatio = Math.min(maxPixelRatio, Math.sqrt(pixelBudget / (width * height)));
    const bitmapWidth = Math.max(1, Math.floor(width * pixelRatio)), bitmapHeight = Math.max(1, Math.floor(height * pixelRatio));
    if (canvas.width !== bitmapWidth || canvas.height !== bitmapHeight) {
      canvas.width = bitmapWidth;
      canvas.height = bitmapHeight;
    }
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    const originX = body.left - bounds.left + body.width * .50;
    const originY = body.top - bounds.top + body.height * .535;
    const textureUnit = unit * (1 + .20 * clamp((height / width - 1) / 1.1));
    const scene = { width, height, textureUnit, originX, originY };
    for (const flower of actors) {
      const sprite = projectFlower(flower, time, scene);
      if (sprite) paint(context, flower, sprite, scene, pixelRatio);
    }
    const behindPocket = 1 - ease((time - .56) / .60);
    if (pocketMask && behindPocket > 0) {
      // Use the same front panels as the envelope so flowers emerge from its curved mouth.
      context.save();
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.globalCompositeOperation = 'destination-out';
      context.globalAlpha = behindPocket;
      context.drawImage(pocketMask, body.left - bounds.left, body.top - bounds.top, body.width, body.height);
      context.restore();
    }
    frame = requestAnimationFrame(tick);
  };
  const tick = now => {
    if (!budget) return draw(now);
    try { draw(now); }
    catch {
      stop();
      onFailure?.();
    }
  };
  signal.addEventListener('abort', stop, { once: true });
  motion.addEventListener('change', stop, { once: true });
  frame = requestAnimationFrame(tick);
}
