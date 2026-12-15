// Build once with node scripts/assets/animal-prints.mjs. Periodic coordinates keep the paper seamless.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';

const size = 512;
const { abs, cos, exp, floor, hypot, max, min, sin, PI } = Math;
const fract = x => x - floor(x);
const clamp = x => max(0, min(1, x));
const blend = (a, b, t) => a + (b - a) * t;
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const hash = (x, y) => fract(sin(x * 127.1 + y * 311.7) * 43758.5453);
const wrap = (i, count) => (i % count + count) % count;

function noise(u, v, n) {
  const x = u * n, y = v * n;
  const sample = (i, j) => hash(wrap(floor(x) + i, n), wrap(floor(y) + j, n));
  const row = j => blend(sample(0, j), sample(1, j), smooth(fract(x)));
  return blend(row(0), row(1), smooth(fract(y))) - .5;
}

// Offset, broken rings with a warm centre, interspersed with small solid spots.
function leopard(u, v) {
  const x = u * 6, y = v * 6;
  const warp = noise(u, v, 49) * .18 + noise(v, u, 112) * .08;
  let ink = 0, centre = 0;
  for (let j = floor(y) - 1; j <= floor(y) + 1; j++) {
    for (let i = floor(x) - 1; i <= floor(x) + 1; i++) {
      const seed = hash(wrap(i, 6), wrap(j, 6) + 3);
      const dx = x - i - .5 - .20 * sin(seed * 47) - .21 * cos(j * PI);
      const dy = y - j - .5 - .16 * cos(seed * 34);
      const angle = Math.atan2(dy, dx) + seed * 18;
      const r = hypot(dx, dy) * (1 + .13 * sin(2 * angle) + .09 * cos(3 * angle)) + warp;
      const radius = .24 + .12 * seed;
      const breaks = sin(angle * 3 + seed * 5) + .45 * cos(angle * 5 + seed * 37);
      const line = .078 + breaks * .074;
      centre = max(centre, smooth((radius - r) * 12));
      ink = max(ink, smooth((line - abs(r - radius)) * 26), smooth((.105 - hypot(dx + .48, dy - .36) - warp) * 27));
    }
  }
  const shade = .08 * noise(u, v, 15);
  return { pigment: blend(.81 - centre * .36 + shade, .02, ink), height: 0 };
}

// Broad belly scutes taper into much smaller side scales. Rounded shoulders catch the light.
function crocodile(u, v) {
  const y = v * 8, row = wrap(floor(y), 8);
  const band = .36 + .03 * sin(row * 7);
  const dx = u - .5 - .018 * sin(row * 4);
  const edge = abs(dx) > band;
  const x = edge ? (dx + (dx < 0 ? 1 : 0) - band) / (1 - 2 * band) * 4
    : (dx + band) / (2 * band) * 4;
  const sy = edge ? y * 2 : y;
  const seed = hash(floor(x) + (edge ? 9 : 0), wrap(floor(sy), edge ? 16 : 8));
  const a = fract(x) * 2 - 1, b = fract(sy) * 2 - 1;
  const d = 1 - (a ** 6 + b ** 6) ** (1 / 6);
  const ridge = smooth(d * 9);
  const pore = exp(-((a - seed + .4) ** 2 + (b + .52) ** 2) * 230);
  const grain = noise(u, v, 64) * .05 + noise(v, u, 130) * .035;
  const gloss = exp(-((b + .72 + .12 * a) ** 2) * 53) * .17;
  return {
    pigment: .09 + ridge * (.40 + seed * .14 + grain + gloss) - pore * .2,
    height: ridge * (.72 + .26 * d + grain - .15 * pore) * (edge ? .80 : 1.65)
  };
}

// Staggered, overlapping scales with a lighter rim and a repeating diamond stripe.
function snake(u, v) {
  const y = v * 24;
  const x = u * 14;
  const offset = fract(x + floor(y) / 2) * 2 - 1;
  const row = floor(y) + (fract(y) > 1 - abs(offset) ** 1.55 ? 1 : 0);
  const a = fract(x + row / 2) * 2 - 1;
  const b = y - row + abs(a) ** 1.55;
  const seed = hash(wrap(floor(x + row / 2) - floor(row / 2), 14), wrap(row, 24));
  const dx = abs(fract((floor(x + row / 2) - row / 2 + .5) / 7) - .5);
  const dy = abs(fract(row / 12) - .5);
  const stripe = abs(dx + dy - .48 + .12 * (seed - .5));
  const pigment = (stripe < .105 ? .06 : stripe < .18 ? .97 : .62) + (seed - .5) * .24;
  return {
    pigment: pigment * (.83 + .17 * b) + .25 * smooth((b - .8) * 6),
    height: (.65 + .35 * b - .25 * abs(a)) * smooth((1 - b) * 10)
  };
}

async function build(name, sample, low, mid, high) {
  const field = [];
  for (let i = 0; i < size * size; i++) {
    const u = i % size / size, v = floor(i / size) / size;
    const shift = (x, y) => .034 * noise(x, y, 6) + .008 * noise(x, y, 24) + .002 * noise(x, y, 90);
    field.push(sample(fract(u + shift(u, v)), fract(v + shift(v, u))));
  }
  const pixels = Buffer.alloc(size * size * 4);
  const h = (x, y) => field[wrap(y, size) * size + wrap(x, size)].height;
  field.forEach(({ pigment }, i) => {
    const x = i % size, y = floor(i / size);
    const slope = h(x + 1, y) - h(x - 1, y) + h(x, y + 1) - h(x, y - 1);
    const light = .35 * slope + .07 * (hash(x, y) - .5);
    const t = clamp(pigment + light);
    for (let k = 0; k < 3; k++) {
      pixels[4 * i + k] = t < .55 ? blend(low[k], mid[k], t / .55) : blend(mid[k], high[k], (t - .55) / .45);
    }
    pixels[4 * i + 3] = 145 + 100 * smooth((abs(2 * pigment - 1) - .50) * 2);
  });
  const file = new URL('../../web/assets/card-studio/patterns/' + name + '.webp', import.meta.url);
  await sharp(pixels, { raw: { width: size, height: size, channels: 4 } })
    .webp({ quality: 83, alphaQuality: 40 }).toFile(fileURLToPath(file));
}

await build('leopard-gold', leopard, [28, 15, 15], [177, 93, 34], [255, 211, 140]);
await build('crocodile', crocodile, [27, 13, 14], [125, 64, 41], [255, 224, 162]);
await build('snakeskin', snake, [25, 19, 22], [139, 110, 87], [255, 241, 208]);
