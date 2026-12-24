import { playEffectFrames } from './effect-frames.js';
import { html, luminance, svg } from './paint.js';
import { spawnParticles, stepParticles } from '../../../engines/particles/particle-system.js';
import { petalTextures } from './effects/flower-bloom.js';
import { paperSurpriseArt } from './effects/paper-surprises.js';
import { butterflyIcon, isButterflyFlight } from './effects/butterfly-flight.js';
import { JACK_IN_THE_BOX, jackClownImage } from './effects/jack-in-the-box.js';
import { boxingGloveImage } from './effects/boxing-glove.js';
import { weddingRingsImage } from './effects/wedding-rings.js';
import { startPerchingButterflies } from './effects/perching-butterflies.js';

const EFFECTS = {
  snow: { palette: ['#f5fbff', '#d3e7ff', '#ffffff', '#becce8'], amount: 30, size: [4, 16], time: [12, 23], drift: 11, spin: 85, light: '#e8f5ff' },
  petals: { palette: ['#eea4b1'], amount: 7, layers: 4, size: [13, 27], time: [15, 26], drift: 14, spin: 185 },
  stars: { palette: ['#ffe5a6', '#f5cb77', '#fff1c7', '#e4c8ff'], amount: 23, size: [5, 16], time: [10, 19], drift: 12, spin: 140, light: '#ffe1a0' },
  sparkles: { palette: ['#fff2c5', '#fff9ec', '#e5d8ff', '#ffcde8'], amount: 25, size: [6, 21], time: [9, 16], drift: 14, spin: 40, light: '#fff0ce' },
  hearts: { palette: ['#e9769f', '#ff9eb9', '#ffc8d9', '#ffe4ef'], amount: 20, size: [6, 16], time: [11, 20], drift: 13, spin: 22, rising: true },
  fireflies: { palette: ['#e4ee91', '#f8e694', '#fffcbd', '#c9e898'], amount: 26, size: [8, 21], time: [12, 23], drift: 21, spin: 20, rising: true, light: '#e4ea8f' },
  'gold-dust': { palette: ['#b97832', '#f3c471', '#ffe5a0', '#fff3ce'], amount: 34, size: [3, 10], time: [10, 19], drift: 23, spin: 95, light: '#ebc273' },
  bubbles: { palette: ['#b9e9f2', '#ffe3ff', '#dedaff', '#fff7e5'], amount: 20, size: [8, 24], time: [13, 23], drift: 16, spin: 40, rising: true },
  leaves: { palette: ['#b86342', '#e4a24f', '#f0bb65', '#a46058'], amount: 24, size: [8, 19], time: [10, 19], drift: 23, spin: 240 },
  confetti: { palette: ['#ed9eaf', '#eac871', '#9fcabc', '#baa6e5', '#9ac9ef'], amount: 26, size: [5, 12], time: [8, 15], drift: 18, spin: 310 },
};

// Keep the luminous pastels on dark cards. Light paper needs more pigment,
// especially for thin strokes and particles with a translucent centre.
const lightPaperColors = {
  hearts: ['#e83769', '#f0517a', '#cf3061', '#ef6590'],
  sparkles: ['#d78308', '#e7a325', '#9067d8', '#eb648d'],
  snow: ['#357ebd', '#5f7fbe', '#2983ad', '#579ec1'],
  fireflies: ['#a8b819', '#e5990d', '#e1ae08', '#86a72d'],
  bubbles: ['#2486b2', '#b65d9e', '#7269c7', '#24899e'],
  'gold-dust': ['#a65910', '#cb7706', '#da9616', '#bf7409'],
  stars: ['#de920f', '#dc7843', '#efae26', '#9764d0'],
  confetti: ['#ec6383', '#d89413', '#359c8e', '#9460cc', '#4c9ce1'],
};

export function effectPalette(kind, background, fallback = EFFECTS[kind]?.palette) {
  const light = background?.color && (luminance(background.color) + luminance(background.gradient?.end ?? background.color)) / 2 > .62;
  return (light && lightPaperColors[kind]) || fallback;
}

function particleArt(kind, index = 0) {
  const path = (d, attrs) => svg('path', { d, ...attrs });
  const stroke = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.25, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const glint = 'M12 1Q13 10 23 12Q13 13 12 23Q11 14 1 12Q11 11 12 1Z';
  const art = {
    'rise-spin': () => [path('M7 9h12v10H7zm0 0 6 5 6-5M4 16V5m-3 3 3-3 3 3m10-5c4 1 5 3 4 5m-2-1 2 1 2-2', stroke)],
    'ink-reveal': () => [path('m6 15 8-9 4 4-8 9-5 1zm7-8 4 4M4 22h15', stroke)],
    'paper-popup': () => [path('M3 12v9h18v-9l-3-2m-12 0-3 2 9 6 9-6M6 14V3h12v11M9 7h6m-6 3h6', stroke)],
    'gilt-petal-burst': () => [
      path('M9 2L11 8L17 10L11 12L9 18L7 12L1 10L7 8Z', { fill: '#c9a251' }),
      path('M13 21Q12 13 22 12Q22 21 13 21Z', { fill: '#9b4f58' }),
    ],
    none: () => [svg('circle', { cx: 12, cy: 12, r: 8, ...stroke }), path('M6 18 18 6', stroke)],
    snow: () => [0, 60, 120].map(angle => path('M12 2v20M9 4.5 12 7l3-2.5M9 19.5l3-2.5 3 2.5', { ...stroke, transform: `rotate(${angle} 12 12)` })),
    petals: () => [path('M20 2C11 2 4 4 4 12c0 5 3 8 7 9C17 19 23 12 20 2Z'),
      path('M10 20q6-6 7-13', { ...stroke, stroke: '#ffffff', opacity: .50 })],
    'petals-spiral': () => [path('M12 12c-1-2 2-4 4-2 3 3 0 8-4 8-6 0-9-7-5-12 4-5 12-4 15 2', { ...stroke, 'stroke-width': 2 })],
    stars: () => [path('m12 1 3.3 6.7 7.4 1.1-5.3 5.2 1.3 7.4-6.7-3.5-6.7 3.5 1.3-7.4-5.3-5.2 7.4-1.1Z'),
      path('m7 10 3.7-.6 1.4-3.7', { ...stroke, stroke: '#ffffff', opacity: .60 })],
    sparkles: () => [path(glint), svg('circle', { cx: 12, cy: 12, r: 1.75, fill: '#fffdfa' })],
    hearts: () => [path('M12 21 4 13C-3 6 7 1 12 7c5-6 15-1 8 6Z')],
    fireflies: () => [svg('circle', { cx: 12, cy: 12, r: 11, opacity: .12 }), svg('circle', { cx: 12, cy: 12, r: 8, opacity: .17 }),
      svg('circle', { cx: 12, cy: 12, r: 5, opacity: .32 }), svg('circle', { cx: 12, cy: 12, r: 2.4, fill: '#fffbd5' })],
    'gold-dust': () => index % 4 === 0 ? [path(glint)] : [
      svg('circle', { cx: 12, cy: 12, r: 9, opacity: .23 }),
      svg('circle', { cx: 12, cy: 12, r: 6 }),
    ],
    bubbles: () => [svg('circle', { cx: 12, cy: 12, r: 9, fill: 'currentColor', opacity: .17 }),
      svg('circle', { cx: 12, cy: 12, r: 9, ...stroke }), path('M5.8 11q.8-3.9 4.1-5', { ...stroke, stroke: '#fffafa' })],
    leaves: () => [path('M21 2C12 4 4 3 3 12c-.2 3 2 6 5 7 8 1 13-7 13-17Z'),
      path('M4 22c3-7 7-11 12-15M9 14l-2-4m5 2 5-1', { ...stroke, stroke: '#fff0cf', opacity: .48 })],
    'leaf-shadows': () => [path('M4 3c4 5 8 9 15 17', stroke),
      path('M9 9C4 10 2 8 1 6c4-1 7 0 8 3Zm3 4c-2-4 0-7 3-9 2 4 0 7-3 9Zm4 4c-4 2-8 1-10-2 5-2 8-1 10 2Zm1 1c0-5 3-7 6-7 0 5-2 7-6 7Z')],
    confetti: () => [path('m3 6 16-3 2 13-15 5Z'), path('m5 7 12-2', { ...stroke, stroke: '#ffffff', opacity: .55 })],
  };
  return svg('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true', focusable: 'false' }, ...(art[kind]?.() ?? paperSurpriseArt(kind, '#98734c') ?? art.none()));
}

function effectArt(kind) {
  if (kind === 'wedding-rings') return weddingRingsImage();
  if (kind === JACK_IN_THE_BOX || kind === 'boxing-glove') {
    const image = kind === JACK_IN_THE_BOX ? jackClownImage() : boxingGloveImage();
    image.width = 23;
    return image;
  }
  return isButterflyFlight(kind) ? butterflyIcon(kind) : particleArt(kind);
}

export function effectIcon(kind) {
  const icon = html('span', 'cs-choice__effect', effectArt(kind));
  icon.style.color = kind === 'leaf-shadows' ? '#63765b' : EFFECTS[kind === 'petals-spiral' ? 'petals' : kind]?.palette[0] ?? '#786e7e';
  return icon;
}

// Static samples use the same shapes and palette as the effect. Each particle
// is placed by its centre, size and rotation on a 40 × 32 thumbnail.
const effectSamples = {
  confetti: ['#55436f', '#322d51', [[10, 10, 10, -20], [28, 22, 9, 38], [18, 24, 6], [31, 7, 7, 25], [21, 13, 8, 48], [6, 23, 5]]],
  petals: ['#fff1ec', '#efc0d3', [[12, 18, 18, -16], [28, 9, 12, 58], [29, 25, 8, 105], [7, 5, 6, 65]]],
  sparkles: ['#9575bc', '#463169', [[17, 17, 25], [30, 8, 12], [31, 24, 7], [6, 6, 5]]],
  snow: ['#82bee1', '#385890', [[15, 15, 23], [31, 23, 12], [32, 6, 7], [5, 27, 5]]],
  hearts: ['#fff2f6', '#fad5e0', [[15, 18, 21, -12], [30, 9, 13, 14], [30, 24, 8]]],
  fireflies: ['#395b52', '#192a42', [[15, 18, 23], [30, 8, 14], [32, 25, 10], [6, 5, 7]]],
  stars: ['#524c86', '#202241', [[15, 17, 22, -12], [30, 9, 12, 18], [31, 24, 7], [6, 5, 4]]],
  'gold-dust': ['#956438', '#412537', [[8, 21, 8], [17, 13, 14], [28, 19, 8], [32, 6, 7], [21, 26, 6], [6, 6, 4], [35, 26, 4]]],
  bubbles: ['#7fb7c8', '#705c9d', [[15, 18, 25], [30, 9, 15], [31, 24, 9]]],
  leaves: ['#fff2ca', '#f5c9a3', [[14, 17, 23, -12], [29, 10, 15, 55], [30, 25, 10, 115]]],
  'butterfly-glide': ['#ffefd3', '#e8c8e5'],
  'butterfly-flock': ['#dff4ff', '#cdc7f5'],
  'petals-spiral': ['#ffeae8', '#efc0d3'],
  'wedding-rings': ['#674354', '#291c2b'],
  'soap-bubbles': ['#dcf4ff', '#c2c9f1'],
  'leaf-shadows': ['#f1f0db', '#becfba', [[20, 16, 31], [33, 7, 13, 12]]],
};

export function effectThumbnail(kind, ambient = false) {
  const [start, end, particles] = effectSamples[kind] ?? [];
  const tile = html('span', 'cs-effect-thumbnail');
  tile.setAttribute('aria-hidden', 'true');
  if (start) tile.style.background = `linear-gradient(145deg, ${start}, ${end})`;
  if (!ambient && (kind === 'petals' || kind === 'petals-spiral')) {
    const bloom = (x, y, radius, fill) => svg('g', { transform: `translate(${x} ${y})` },
      ...Array.from({ length: 8 }, (_, i) => svg('ellipse', { cy: -radius * .55, rx: radius * .24, ry: radius * .5,
        fill, transform: `rotate(${45 * i})` })),
      svg('circle', { r: radius * .34, fill: '#ffce47', stroke: '#b86b17', 'stroke-width': .6 }));
    const spiral = kind === 'petals-spiral';
    tile.append(svg('svg', { viewBox: '0 0 40 32', width: 40, height: 32 },
      spiral ? svg('path', { d: 'M6 27C38 26 43 3 22 4S4 24 20 18', stroke: '#a34e91', 'stroke-width': 2, fill: 'none' }) : null,
      bloom(spiral ? 21 : 13, 15, 10, '#d23c68'), bloom(30, 22, 7, '#8562bc'), bloom(spiral ? 8 : 27, 7, 5, '#ee9228')));
    return tile;
  }
  if (!ambient && kind === 'fireflies') {
    tile.append(svg('svg', { viewBox: '0 0 24 24', width: 30, height: 30 }, ...paperSurpriseArt(kind)));
    return tile;
  }
  if (!particles) {
    tile.append(effectArt(kind));
    return tile;
  }
  const palette = EFFECTS[kind]?.palette ?? ['#506843'];
  const art = svg('svg', { viewBox: '0 0 40 32', width: 40, height: 32 });
  particles.forEach(([x, y, size, angle = 0], index) => {
    const shape = particleArt(kind, index);
    shape.setAttribute('width', size);
    shape.setAttribute('height', size);
    shape.style.color = palette[index % palette.length];
    art.append(svg('g', { transform: `translate(${x} ${y}) rotate(${angle}) translate(${-size / 2} ${-size / 2})` }, shape));
  });
  tile.append(art);
  return tile;
}

// WebGL can be unavailable on low-power devices. Sample the same simulation
// into keyframes so the browser can interpolate the SVGs without a JS frame loop.
export function playParticleFallback(host, kind, plan, signal, sampleInterval = 50) {
  const layer = html('div', 'cs-paper-surprise cs-particle-burst');
  layer.dataset.effect = kind;
  layer.setAttribute('aria-hidden', 'true');
  const states = spawnParticles(plan, { width: host.clientWidth, height: host.clientHeight });
  const animations = states.map(particle => {
    const node = particleArt(kind);
    node.style.color = '#' + particle.color.toString(16).padStart(6, '0');
    node.setAttribute('width', particle.size);
    node.setAttribute('height', particle.size);
    layer.append(node);
    const delay = -particle.age;
    particle.age = 0;
    const steps = Math.ceil(particle.life / sampleInterval);
    const single = [particle];
    const frames = [];
    for (let i = 0; i <= steps; i++) {
      if (i) stepParticles(single, particle.life / steps);
      frames.push({ opacity: particle.alpha,
        transform: `translate(${particle.x}px,${particle.y}px) translate(-50%,-50%) rotate(${particle.rotation}rad)` });
    }
    return node.animate(frames, { duration: particle.life, delay, fill: 'both' });
  });
  host.append(layer);
  const stop = () => {
    signal.removeEventListener('abort', stop);
    animations.forEach(animation => animation.cancel());
    layer.remove();
  };
  signal.addEventListener('abort', stop, { once: true });
  void Promise.allSettled(animations.map(animation => animation.finished)).then(stop);
}

const sample = ([low, high]) => low + Math.random() * (high - low);
const minimumSize = { 'gold-dust': 9, fireflies: 16, snow: 14, bubbles: 14, sparkles: 12 };

function fallingParticle(kind, profile, index) {
  const depth = index % 4;
  const duration = sample(profile.time) * (depth === 0 ? 1.2 : 1);
  const shift = sample([-profile.drift, profile.drift]);
  const node = html('span', 'cs-ambient__particle');
  node.dataset.effect = kind;
  if (profile.src) {
    const image = html('img');
    image.alt = '';
    image.decoding = 'async';
    image.src = profile.src;
    image.addEventListener('error', () => { image.hidden = true; }, { once: true });
    node.append(image);
  } else if (kind === 'petals') {
    const petal = html('img');
    petal.src = petalTextures[index % petalTextures.length];
    petal.alt = '';
    petal.decoding = 'async';
    node.append(petal);
  } else node.append(particleArt(kind, index));
  const travel = profile.rising ? ['108cqh', '-9cqh'] : ['-9cqh', '108cqh'];
  const width = sample(profile.size) * (depth === 0 ? .75 : depth === 3 ? 1.15 : .95);
  const minimum = minimumSize[kind] ?? 10;
  // A low-discrepancy sequence keeps the remaining particles spread out when density falls.
  node.style.left = `${((index * .618034 + .31 + Math.random() * .08) % 1) * 100}%`;
  if (kind === 'sparkles' || kind === 'fireflies') node.style.top = `${sample([5, 94])}%`;
  node.style.width = `${Math.max(minimum, width)}px`;
  node.style.animationDuration = `${duration}s`;
  node.style.animationDelay = `-${sample([0, duration])}s`;
  for (const [key, value] of Object.entries({
    '--particle-start': travel[0],
    '--particle-end': travel[1],
    '--particle-slide': `${shift}cqw`,
    '--particle-sway': `${sample([-3.5, 3.5])}cqw`,
    '--particle-turn': `${sample([-profile.spin, profile.spin])}deg`,
    '--particle-alpha': String(sample(depth === 3 ? [.78, .96] : [.62, .84])),
  })) node.style.setProperty(key, value);
  return node;
}

// Each silhouette is anchored to the diagonal stem at [x, y, length, width, angle].
const leafShadowShapes = [
  [16, 19, 32, 20, -38], [25, 27, 32, 22, 115], [34, 34, 35, 19, -52],
  [44, 42, 36, 22, 82], [54, 53, 34, 24, -32], [64, 63, 35, 20, 94],
  [73, 70, 29, 17, -21], [82, 78, 24, 16, 68], [89, 84, 24, 15, 26],
];

function leafShadows() {
  const branch = html('span', 'cs-ambient__leaf-branch', ...leafShadowShapes.map(([x, y, length, width, angle]) => {
    const leaf = html('span', 'cs-ambient__leaf');
    Object.assign(leaf.style, { left: `${x}%`, top: `${y}%`, width: `${length}%`, height: `${width}%`,
      transform: `translateY(-50%) rotate(${angle}deg)` });
    return leaf;
  }));
  return html('div', 'cs-ambient__leaf-shadows', branch, branch.cloneNode(true));
}

export class CardAmbience {
  #selection = '';
  #butterflies;
  #butterflyDensity;
  #particles = new Map();
  #frames = [];
  #reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  #syncFrames() {
    const paused = this.#reduce?.matches || this.element.classList.contains('is-paused');
    for (const animation of this.#frames) {
      if (paused) animation.pause();
      else animation.play();
    }
  }
  #surface;
  element = html('div', 'cs-ambient');
  button;

  get paused() { return this.element.classList.contains('is-paused'); }
  get active() { return this.element.childElementCount > 0; }

  constructor(label, signal, onToggle) {
    this.element.setAttribute('aria-hidden', 'true');
    this.button = html('button', 'cs-ambient-toggle', svg('svg', {
      viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': 'true',
    }, svg('path', { d: 'M9 2q1 5.9 7 7-6 1.1-7 7-1-5.9-7-7 6-1.1 7-7Zm9 10q.55 3.45 4 4-3.45.55-4 4-.55-3.45-4-4 3.45-.55 4-4Z', fill: 'currentColor' })));
    this.button.type = 'button';
    this.button.hidden = true;
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
    this.button.setAttribute('aria-pressed', 'true');
    this.#reduce?.addEventListener('change', () => this.#syncFrames(), { signal });
    signal.addEventListener('abort', () => {
      for (const animation of this.#frames) animation.cancel();
      this.#frames = [];
    }, { once: true });
    this.button.addEventListener('click', () => {
      const paused = this.element.classList.toggle('is-paused');
      this.button.setAttribute('aria-pressed', String(!paused));
      this.#butterflies?.sync();
      this.#syncFrames();
      onToggle?.();
    }, { signal });
  }

  render({ kinds, intensity, assetId, imageSize = 36, motion = 'fall', frameDelays, frameSpeed }, background, assetUrl, limit) {
    const src = assetId && assetUrl?.(assetId);
    const custom = src ? { src, amount: 12, size: [imageSize * .8, imageSize], time: [11, 19],
      drift: 12, spin: motion === 'spin' ? 540 : 30, rising: motion === 'float' } : null;
    if (custom) kinds = [...kinds, 'custom-image'];
    const perching = kinds.includes('butterfly-glide');
    const perKind = limit === undefined ? undefined : Math.max(1, Math.floor(limit / Math.max(1, kinds.length)));
    const selection = kinds.length ? [kinds.join(' '), intensity, background?.color, background?.gradient?.end, src, imageSize, motion, frameDelays, frameSpeed, limit].join(':') : '';
    const surface = perching ? this.element.parentElement : null;
    if (this.#selection === selection && surface === this.#surface) return;
    const density = Math.round(intensity);
    const butterflyCap = perching ? Math.min(limit ?? Infinity, perKind ?? Infinity) : 0;
    if (surface !== this.#surface || density !== this.#butterflyDensity || this.#butterflies?.limit !== butterflyCap) {
      this.#butterflies?.stop();
      this.#butterflies = butterflyCap ? startPerchingButterflies(this.element, density, butterflyCap) : null;
      this.#butterflyDensity = density;
    }
    this.#surface = surface;
    this.#selection = selection;
    for (const animation of this.#frames) animation.cancel();
    this.#frames = [];
    this.element.dataset.effect = kinds.join(' ');
    this.element.style.setProperty('--ambient-light', kinds.map(kind => EFFECTS[kind]?.light).find(Boolean) ?? 'transparent');
    this.button.hidden = !selection;
    this.element.style.setProperty('--leaf-shadow-opacity', String(.10 + intensity * .06));
    this.element.style.setProperty('--ambient-strength', String(.86 + intensity * .07));
    for (const [kind, nodes] of this.#particles) {
      if (kind !== 'custom-image' && kinds.includes(kind)) continue;
      nodes.forEach(node => node.remove());
      this.#particles.delete(kind);
    }
    // Shadows and perching butterflies have their own renderers. Keep full density
    // for three particle types, then share a bounded budget across larger mixes.
    const layers = kinds.filter(kind => EFFECTS[kind]).length + Number(Boolean(custom));
    const share = layers > 3 ? 3 / layers : 1;
    let remaining = (limit ?? Infinity) - (Number.isFinite(butterflyCap) ? butterflyCap : 0);
    for (const kind of kinds) {
      const profile = kind === 'custom-image' ? custom : EFFECTS[kind];
      if (!profile && kind !== 'leaf-shadows') continue;
      const nodes = this.#particles.get(kind) ?? [];
      const wanted = profile ? Math.max(6, Math.round(profile.amount * (.51 + intensity * .20) * (profile.layers ?? 1) * share)) : 1;
      const cost = kind === 'leaf-shadows' ? 2 : 1;
      const count = Math.max(0, Math.min(wanted, perKind ?? Infinity, Math.floor(remaining / cost)));
      remaining -= count * cost;
      while (nodes.length > count) nodes.pop().remove();
      while (nodes.length < count) {
        const node = profile ? fallingParticle(kind, profile, nodes.length) : leafShadows();
        if (kind === 'custom-image' && frameDelays) {
          const animation = playEffectFrames(node.querySelector('img'), frameDelays, frameSpeed);
          if (animation) this.#frames.push(animation);
        }
        this.element.append(node);
        nodes.push(node);
      }
      const palette = effectPalette(kind, background);
      if (palette) nodes.forEach((node, i) => { node.style.color = palette[i % palette.length]; });
      this.#particles.set(kind, nodes);
    }
    this.#syncFrames();
  }

  reset({ keepPreference = false } = {}) {
    this.render({ kinds: [], intensity: 1 });
    if (keepPreference) return;
    this.element.classList.remove('is-paused');
    this.button.setAttribute('aria-pressed', 'true');
  }
}
