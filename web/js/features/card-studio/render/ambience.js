import { html, svg } from './paint.js';
import { petalTextures } from './flower-bloom.js';
import { paperSurpriseArt } from './paper-surprises.js';
import { butterflyIcon, isButterflyFlight } from './butterfly-flight.js';
import { JACK_IN_THE_BOX, jackClownImage } from './jack-in-the-box.js';
import { boxingGloveImage } from './boxing-glove.js';
import { startPerchingButterflies } from './perching-butterflies.js';

const EFFECTS = {
  snow: { palette: ['#f5fbff', '#d3e7ff', '#ffffff', '#becce8'], amount: 30, size: [4, 16], time: [12, 23], drift: 11, spin: 85, light: '#e8f5ff' },
  petals: { palette: ['#eea4b1'], amount: 7, layers: 4, size: [13, 27], time: [15, 26], drift: 14, spin: 185 },
  stars: { palette: ['#ffe5a6', '#f5cb77', '#fff1c7', '#e4c8ff'], amount: 23, size: [5, 16], time: [10, 19], drift: 12, spin: 140, light: '#ffe1a0' },
  sparkles: { palette: ['#fff2c5', '#fff9ec', '#e5d8ff', '#ffcde8'], amount: 25, size: [6, 21], time: [9, 16], drift: 14, spin: 40, light: '#fff0ce' },
  hearts: { palette: ['#e9769f', '#ff9eb9', '#ffc8d9', '#ffe4ef'], amount: 20, size: [6, 16], time: [11, 20], drift: 13, spin: 85, rising: true },
  fireflies: { palette: ['#e4ee91', '#f8e694', '#fffcbd', '#c9e898'], amount: 26, size: [8, 21], time: [12, 23], drift: 21, spin: 20, rising: true, light: '#e4ea8f' },
  'gold-dust': { palette: ['#b97832', '#f3c471', '#ffe5a0', '#fff3ce'], amount: 34, size: [3, 10], time: [10, 19], drift: 23, spin: 95, light: '#ebc273' },
  bubbles: { palette: ['#b9e9f2', '#ffe3ff', '#dedaff', '#fff7e5'], amount: 20, size: [8, 24], time: [13, 23], drift: 16, spin: 40, rising: true },
  leaves: { palette: ['#b86342', '#e4a24f', '#f0bb65', '#a46058'], amount: 24, size: [8, 19], time: [10, 19], drift: 23, spin: 240 },
  confetti: { palette: ['#ed9eaf', '#eac871', '#9fcabc', '#baa6e5', '#9ac9ef'], amount: 26, size: [5, 12], time: [8, 15], drift: 18, spin: 310 },
};

function particleArt(kind) {
  const path = (d, attrs) => svg('path', { d, ...attrs });
  const stroke = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.25, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const glint = 'M12 1Q13 10 23 12Q13 13 12 23Q11 14 1 12Q11 11 12 1Z';
  const art = {
    gatefold: () => [path('M3 5l5 2v12l-5 2zm18 0-5 2v12l5 2zM8 7h8m-8 12h8', stroke)],
    'rise-spin': () => [path('M7 9h12v10H7zm0 0 6 5 6-5M4 16V5m-3 3 3-3 3 3m10-5c4 1 5 3 4 5m-2-1 2 1 2-2', stroke)],
    'tear-strip': () => [path('M6 4h12v5l2 2-2 2v7H6v-7l-2-2 2-2Z', stroke), path('M7 11h10', { ...stroke, 'stroke-dasharray': '1 2' })],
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
    'gold-dust': () => [path(glint), svg('circle', { cx: 12, cy: 12, r: 4, fill: '#fff4ce' })],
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

export function effectIcon(kind) {
  if (kind === JACK_IN_THE_BOX || kind === 'boxing-glove') {
    const image = kind === JACK_IN_THE_BOX ? jackClownImage() : boxingGloveImage();
    image.width = 23;
    return html('span', 'cs-choice__effect', image);
  }
  const icon = html('span', 'cs-choice__effect', isButterflyFlight(kind) ? butterflyIcon(kind) : particleArt(kind));
  icon.style.color = kind === 'leaf-shadows' ? '#63765b' : EFFECTS[kind === 'petals-spiral' ? 'petals' : kind]?.palette[0] ?? '#786e7e';
  return icon;
}

const sample = ([low, high]) => low + Math.random() * (high - low);

function fallingParticle(kind, profile, index, count, intensity) {
  const depth = index % 4;
  const duration = sample(profile.time) * (depth === 0 ? 1.2 : 1);
  const shift = sample([-profile.drift, profile.drift]);
  const node = html('span', 'cs-ambient__particle');
  node.dataset.effect = kind;
  if (kind === 'petals') {
    const petal = html('img');
    petal.src = petalTextures[index % petalTextures.length];
    petal.alt = '';
    petal.decoding = 'async';
    node.append(petal);
  } else node.append(particleArt(kind));
  const travel = profile.rising ? ['108cqh', '-9cqh'] : ['-9cqh', '108cqh'];
  const width = sample(profile.size) * (depth === 0 ? .65 : depth === 3 ? 1.15 : .88);
  node.style.color = profile.palette[index % profile.palette.length];
  node.style.left = `${(index + Math.random()) / count * 100}%`;
  node.style.width = `${width}px`;
  node.style.animationDuration = `${duration}s`;
  node.style.animationDelay = `-${sample([0, duration])}s`;
  for (const [key, value] of Object.entries({
    '--particle-start': travel[0],
    '--particle-end': travel[1],
    '--particle-slide': `${shift}cqw`,
    '--particle-sway': `${sample([-3.5, 3.5])}cqw`,
    '--particle-turn': `${sample([-profile.spin, profile.spin])}deg`,
    '--particle-alpha': String(sample(depth === 3 ? [.56, .86] : [.30, .65]) * (.86 + intensity * .07)),
  })) node.style.setProperty(key, value);
  return node;
}

// Each silhouette is anchored to the diagonal stem at [x, y, length, width, angle].
const leafShadowShapes = [
  [16, 19, 32, 20, -38], [25, 27, 32, 22, 115], [34, 34, 35, 19, -52],
  [44, 42, 36, 22, 82], [54, 53, 34, 24, -32], [64, 63, 35, 20, 94],
  [73, 70, 29, 17, -21], [82, 78, 24, 16, 68], [89, 84, 24, 15, 26],
];

function leafShadows(intensity) {
  const branch = html('span', 'cs-ambient__leaf-branch', ...leafShadowShapes.map(([x, y, length, width, angle]) => {
    const leaf = html('span', 'cs-ambient__leaf');
    Object.assign(leaf.style, { left: `${x}%`, top: `${y}%`, width: `${length}%`, height: `${width}%`,
      transform: `translateY(-50%) rotate(${angle}deg)` });
    return leaf;
  }));
  const layer = html('div', 'cs-ambient__leaf-shadows', branch, branch.cloneNode(true));
  layer.style.setProperty('--leaf-shadow-opacity', String(.10 + intensity * .06));
  return layer;
}

export class CardAmbience {
  #selection = '';
  #butterflies;
  #surface;
  element = html('div', 'cs-ambient');
  button;

  constructor(label, signal) {
    this.element.setAttribute('aria-hidden', 'true');
    this.button = html('button', 'cs-ambient-toggle', svg('svg', {
      viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': 'true',
    }, svg('path', { d: 'M9 2q1 5.9 7 7-6 1.1-7 7-1-5.9-7-7 6-1.1 7-7Zm9 10q.55 3.45 4 4-3.45.55-4 4-.55-3.45-4-4 3.45-.55 4-4Z', fill: 'currentColor' })));
    this.button.type = 'button';
    this.button.hidden = true;
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
    this.button.setAttribute('aria-pressed', 'true');
    this.button.addEventListener('click', () => {
      const paused = this.element.classList.toggle('is-paused');
      this.button.setAttribute('aria-pressed', String(!paused));
      this.#butterflies?.sync();
    }, { signal });
  }

  render({ kinds, intensity }) {
    const perching = kinds.includes('butterfly-glide');
    const selection = kinds.length ? `${kinds.join(' ')}:${intensity}` : '';
    const surface = perching ? this.element.parentElement : null;
    if (this.#selection === selection && surface === this.#surface) return;
    this.#butterflies?.stop();
    this.#butterflies = null;
    this.#surface = surface;
    this.#selection = selection;
    this.element.dataset.effect = kinds.join(' ');
    this.element.style.setProperty('--ambient-light', kinds.map(kind => EFFECTS[kind]?.light).find(Boolean) ?? 'transparent');
    this.button.hidden = !selection;
    this.element.replaceChildren(...kinds.flatMap(kind => {
      if (kind === 'leaf-shadows') return [leafShadows(intensity)];
      const profile = EFFECTS[kind];
      if (!profile) return [];
      const count = Math.max(1, Math.round(profile.amount * (.51 + intensity * .20) * (profile.layers ?? 1) / kinds.length));
      return Array.from({ length: count }, (_, index) => fallingParticle(kind, profile, index, count, intensity));
    }));
    if (perching) this.#butterflies = startPerchingButterflies(this.element, intensity);
  }

  reset() {
    this.render({ kinds: [], intensity: 1 });
    this.element.classList.remove('is-paused');
    this.button.setAttribute('aria-pressed', 'true');
  }
}
