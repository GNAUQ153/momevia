import { ENVELOPE_SIZE } from '../../../shared/card-studio/model.js';
import { ENVELOPE_POCKET_PATHS } from './envelope.js';
import { stickerById } from '../../../shared/card-studio/stickers.js';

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
  const scale = Math.min(1, 160 / Math.max(cropWidth, cropHeight));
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

export async function preloadFlowerTextures() {
  const urls = flowerStickerIds.map(id => stickerById('cutout-' + id)?.src).filter(Boolean);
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
const spillStart = 2.85;
const duration = 5;

function createFlower(index, image, petal = false) {
  const aspect = (image.naturalWidth || image.width) / (image.naturalHeight || image.height);
  // The spread is uneven up close but balances across the whole view as it expands.
  const axis = step => ((.5 + (index + 1) * step) % 1 - .5) * 1.10 + range(-.026, .026);
  const x = axis(.75487767), y = axis(.56984029);
  const reach = Math.max(.0001, Math.abs(x), Math.abs(y));
  return {
    image, width: Math.min(1, aspect), height: Math.min(1, 1 / aspect),
    x, y, spillX: x / reach * (.84 - reach), spillY: y / reach * (.84 - reach),
    depth: range(.55, .98),
    size: petal ? range(.043, .070) : range(.076, .127),
    start: range(.14, .57), grow: range(1.84, 2.07), curve: range(-.22, .22),
    spillDelay: .39 * (1 - clamp(reach / .55)) + range(.02, .10), spillDuration: range(1.35, 1.64),
    angle: range(-Math.PI, Math.PI), spin: range(-1, 1), phase: range(0, turn), flutterSpeed: petal ? range(2.8, 4.0) : 2.2,
  };
}

function project(flower, time, scene) {
  const age = time - flower.start;
  if (age <= 0) return null;
  const bloom = ease(age / flower.grow);
  const exit = (time - spillStart - flower.spillDelay) / flower.spillDuration;
  if (exit >= 1) return null;
  const spill = ease(exit);
  // Keep the cluster expanding at low speed while the outer flowers pass the frame first.
  const spread = bloom + .050 * ease((age - 1.1) / 2.5);
  const flutter = Math.sin(time * flower.flutterSpeed + flower.phase);
  const bob = Math.cos(time * 1.7 + flower.phase);

  // Every trajectory starts at the same mouth point and grows along its own ray.
  const curve = Math.sin(bloom * Math.PI) * flower.curve;
  const x = flower.x * Math.cos(curve) - flower.y * Math.sin(curve);
  const y = flower.y * Math.cos(curve) + flower.x * Math.sin(curve);
  const perspective = mix(1, camera / (camera - flower.depth), bloom);
  const baseSize = flower.size * scene.textureUnit;
  const size = Math.min(baseSize * perspective * ease(age / .72), scene.textureUnit * .25)
    * (1 + flutter * bloom * .018 - spill * .08);
  return {
    size,
    x: scene.centerX + scene.width * ((x + flutter * .009) * spread + flower.spillX * spill),
    y: scene.centerY + scene.height * ((y + bob * .010) * spread + flower.spillY * spill),
    rotation: flower.angle + flower.spin * (bloom * .87 + spill * 1.38) + flutter * .085,
    fold: .94 + .06 * Math.cos(time * 2.1 + flower.phase),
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
export async function playFlowerBloom(host, envelope, textures, { intensity, signal }) {
  const loadingStarted = performance.now();
  const artwork = await textures;
  const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
  if (signal.aborted || motion.matches || !artwork?.flowers.length || performance.now() - loadingStarted > 1000) return;
  const canvas = host.ownerDocument.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;
  const pocketMask = createPocketMask(host.ownerDocument);
  canvas.className = 'cs-flower-bloom';
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  const compact = host.clientWidth < 620 || globalThis.matchMedia('(pointer: coarse)').matches;
  const count = compact ? 156 + intensity * 45 : 204 + intensity * 60;
  // Stable depth ordering avoids flickering when overlapping flowers cross paths.
  const actors = Array.from({ length: count }, (_, index) =>
    createFlower(index, artwork.flowers[index % artwork.flowers.length]));
  if (artwork.petals.length) {
    const petalCount = Math.round(count * .15);
    for (let index = 0; index < petalCount; index++) {
      actors.push(createFlower(count + index, artwork.petals[index % artwork.petals.length], true));
    }
  }
  actors.sort((a, b) => a.depth - b.depth);
  const maxPixelRatio = Math.min(globalThis.devicePixelRatio || 1, compact ? 1.10 : 1.35);
  const started = performance.now();
  let frame;
  const stop = () => {
    cancelAnimationFrame(frame);
    signal.removeEventListener('abort', stop);
    motion.removeEventListener('change', stop);
    canvas.width = canvas.height = 0;
    if (pocketMask) pocketMask.width = pocketMask.height = 0;
    canvas.remove();
  };
  const draw = now => {
    const time = (now - started) / 1000;
    if (time >= duration || !host.isConnected) return stop();
    const bounds = host.getBoundingClientRect();
    const body = envelope.getBoundingClientRect();
    const width = bounds.width, height = bounds.height;
    if (!width || !height) return stop();
    const unit = Math.min(width, height);
    const pixelRatio = Math.min(maxPixelRatio, Math.sqrt(460000 / (width * height)));
    const bitmapWidth = Math.ceil(width * pixelRatio), bitmapHeight = Math.ceil(height * pixelRatio);
    if (canvas.width !== bitmapWidth || canvas.height !== bitmapHeight) {
      canvas.width = bitmapWidth;
      canvas.height = bitmapHeight;
    }
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);
    const originX = body.left - bounds.left + body.width * .50;
    const originY = body.top - bounds.top + body.height * .535;
    const lift = ease((time - .18) / 1.55);
    const centerX = mix(originX, width / 2, lift);
    const centerY = mix(originY, height / 2, lift);
    const textureUnit = unit * (1 + .20 * clamp((height / width - 1) / 1.1));
    const scene = { width, height, textureUnit, centerX, centerY };
    for (const flower of actors) {
      const sprite = project(flower, time, scene);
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
    frame = requestAnimationFrame(draw);
  };
  signal.addEventListener('abort', stop, { once: true });
  motion.addEventListener('change', stop, { once: true });
  frame = requestAnimationFrame(draw);
}
