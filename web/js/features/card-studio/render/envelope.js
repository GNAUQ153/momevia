import { ENVELOPE_SIZE } from '../../../shared/card-studio/index.js';
import { darken, html, lighten, mix, isAnimalPrint, paperLayers, svg, uid } from './paint.js';
import { ANIMAL_SKINS } from '../../../shared/card-studio/paper-prints.js';
import { renderSticker } from './sticker.js';

// Phong thư 3D: dựng bằng CSS 3D, mỗi mặt là một SVG (giấy, nếp gấp, bóng, chất liệu).
// Thứ tự lớp theo trục z (từ sau ra trước): mặt sau (địa chỉ) → thành trong (lớp lót) → vật phẩm → túi gấp trước → nắp.
// Vật phẩm nằm giữa thành trong và túi trước nên không bao giờ xuyên qua giấy phía trước; lớp lót chỉ lộ khi nắp mở.
const W = ENVELOPE_SIZE.width;
const H = ENVELOPE_SIZE.height;

// Nắp theo kiểu dáng (hệ toạ độ 600 × 400, mép trên y = 0) và vị trí dấu niêm (tỉ lệ chiều cao).
export const FLAPS = Object.freeze({
  classic: { d: 'M0 0H600V12C600 42 588 59 561 77C484 128 389 184 323 222Q300 236 277 222C211 184 116 128 39 77C12 59 0 42 0 12Z', seal: .53, depth: x => 230 * (1 - Math.abs(x - 300) / 300) },
  pointed: { d: 'M0 0H600V14C600 51 585 71 560 89C481 146 396 203 319 261Q300 280 281 261C204 203 119 146 40 89C15 71 0 51 0 14Z', seal: .64, depth: x => 276 * (1 - Math.abs(x - 300) / 300) },
  square: { d: 'M0 0H600V194Q600 210 584 210H16Q0 210 0 194Z', seal: .52, depth: () => 210 },
  wallet: { d: 'M0 0H600Q592 146 382 198Q300 220 218 198Q8 146 0 0Z', seal: .5, depth: x => 214 * (1 - ((x - 300) / 300) ** 2) },
});

// Sticker có tâm nằm trên nắp thì dán lên nắp (lật theo nắp khi mở), còn lại dán lên túi trước.
export function onFlap(shape, { x, y, width, height }) {
  const flap = FLAPS[shape] ?? FLAPS.classic;
  const cx = x + width / 2;
  return y + height / 2 < flap.depth(Math.max(0, Math.min(W, cx)));
}
// The two front panels meet at the mouth in the envelope SVG's local coordinates.
const POCKET_MOUTH = { x: W / 2, y: 214 };
const LEFT_LIP = `M0 14Q0 0 12 7C96 55 207 154 ${POCKET_MOUTH.x - 2} ${POCKET_MOUTH.y}`;
const RIGHT_LIP = `M600 14Q600 0 588 7C504 55 393 154 ${POCKET_MOUTH.x + 2} ${POCKET_MOUTH.y}`;
const FOLD = 'M0 355C87 301 206 233 277 187C291 178 309 178 323 187C394 233 513 301 600 355';
const POCKET = Object.freeze({
  left: `${LEFT_LIP}Q306 220 298 226L8 397Q0 401 0 392Z`,
  right: `${RIGHT_LIP}Q294 220 302 226L592 397Q600 401 600 392Z`,
  bottom: `${FOLD}V395Q600 400 594 400H6Q0 400 0 395Z`,
});

export const ENVELOPE_POCKET_PATHS = Object.freeze(Object.values(POCKET));

const BODY = 'M8 0H592Q600 0 600 8V392Q600 400 592 400H8Q0 400 0 392V8Q0 0 8 0Z';
const LINER_MARGIN = 18;
const LINER_BODY = `M${LINER_MARGIN} 0H${W - LINER_MARGIN}V${H - 18}q0 4 -4 4H${LINER_MARGIN + 4}q-4 0 -4 -4Z`;
const PAPER_GRAIN = Object.freeze({
  none: ['.84', .025],
  fiber: ['.69 .91', .095],
  linen: ['.34 .93', .11],
  speckle: ['.79', .11],
  grain: ['.88 .75', .09],
});

function face(className, ...children) {
  const node = html('div', `cs-env__face ${className}`);
  node.append(...children);
  return node;
}

function canvas() {
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const defs = svg('defs');
  root.append(defs);
  return { root, defs };
}

function gradient(defs, [x1, y1, x2, y2], stops) {
  const id = uid('env-gradient');
  defs.append(svg('linearGradient', { id, x1, y1, x2, y2 },
    ...stops.map(([offset, color, opacity = 1]) => svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }))));
  return `url(#${id})`;
}

function blur(defs, deviation) {
  const id = uid('env-blur');
  defs.append(svg('filter', { id, x: -64, y: -64, width: W + 128, height: H + 128, filterUnits: 'userSpaceOnUse' },
    svg('feGaussianBlur', { stdDeviation: deviation })));
  return `url(#${id})`;
}

function contactClip(defs, paths) {
  const id = uid('env-contact');
  defs.append(svg('clipPath', { id }, ...paths.map(d => svg('path', { d }))));
  return `url(#${id})`;
}

function paperGrain(defs, shape, texture) {
  const [baseFrequency, strength] = PAPER_GRAIN[texture] ?? PAPER_GRAIN.fiber;
  const id = uid('env-fibers');
  const tone = (rgb, slope) => `${rgb.map(value => `0 0 0 0 ${value}`).join(' ')} 0 ${slope} 0 0 ${-slope * .5}`;
  defs.append(svg('filter', { id, x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' },
    svg('feTurbulence', { type: 'fractalNoise', baseFrequency, numOctaves: 2, seed: 17, result: 'fibers' }),
    svg('feColorMatrix', { in: 'fibers', values: tone([.14, .10, .09], strength), result: 'shadows' }),
    svg('feColorMatrix', { in: 'fibers', values: tone([1, .97, .92], -strength * .8), result: 'highlights' }),
    svg('feMerge', { result: 'grain' }, svg('feMergeNode', { in: 'shadows' }), svg('feMergeNode', { in: 'highlights' })),
    svg('feComposite', { in: 'grain', in2: 'SourceGraphic', operator: 'in' })));
  const layer = shape.cloneNode();
  layer.setAttribute('fill', '#000000');
  layer.setAttribute('filter', `url(#${id})`);
  return layer;
}

function surface(defs, shape, paper, shade, baseClass, bounds = ENVELOPE_SIZE) {
  const { color, pattern, patternColor, material, texture } = paper;
  // Mực in lấy màu giấy bên dưới và chỉ nhận một phần ánh sáng của nếp gấp.
  const printed = isAnimalPrint(pattern);
  const [base, ...layers] = paperLayers(defs, shape, { color, pattern, patternColor,
    gradient: paper.gradient, bounds, material: printed && material === 'pearl' ? 'cotton' : material, patternSize: 32 });
  if (baseClass) base.setAttribute('class', baseClass);
  const light = shape.cloneNode();
  light.setAttribute('fill', shade);
  if (printed) light.setAttribute('opacity', '.25');
  return [base, ...layers, light, paperGrain(defs, shape, texture)];
}

// Tonal bands soften into the paper and only show on the face that catches the light.
function edgeLight(defs, d, color, { width, softness, opacity, offset }) {
  return svg('path', { d, fill: 'none', stroke: color, 'stroke-width': width,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', filter: blur(defs, softness), opacity, transform: `translate(0 ${offset})` });
}

function backFace(design, recipient) {
  const { root, defs } = canvas();
  const envelope = design.envelope;
  const { color } = envelope;
  root.append(
    ...surface(defs, svg('path', { d: BODY }), envelope,
      gradient(defs, [0, 0, .68, 1], [[0, lighten(color, .24), .28], [.53, color, 0], [1, darken(color, .30), .48]])));
  const ink = mix(envelope.color, '#1d1720', .78);
  if (Object.hasOwn(ANIMAL_SKINS, envelope.pattern)) {
    // Keep the address legible over the darkest scales and spots.
    root.append(
      svg('rect', { x: 66, y: 110, width: 468, height: 180, rx: 8, fill: mix(color, '#fff9ed', .90) }),
      svg('rect', { x: 73, y: 117, width: 454, height: 166, rx: 4, fill: 'none', stroke: ink, 'stroke-opacity': .33 }));
  }
  root.append(
    svg('text', { x: 300, y: 196, 'text-anchor': 'middle', class: 'cs-env__address', fill: ink }, recipient),
    svg('path', { d: 'M170 230H430M200 262H400', stroke: ink, 'stroke-opacity': .3, 'stroke-width': 1.2, fill: 'none' }));
  return face('cs-env__back', root);
}

function insideFace(design) {
  const { root, defs } = canvas();
  root.setAttribute('class', 'cs-env__inside-folded');
  root.append(...insidePaper(defs, design, { body: true }));
  const flat = canvas();
  flat.root.setAttribute('class', 'cs-env__inside-flat');
  flat.root.append(...insidePaper(flat.defs, design, { body: true, flap: true }));
  return face('cs-env__inside', root, flat.root);
}

// Keep the pattern, grain and lighting in one coordinate system across the hinge,
// including while the moving flap and the body are rendered on separate planes.
function insidePaper(defs, { envelope, liner }, { body, flap }) {
  const outline = (FLAPS[envelope.shape] ?? FLAPS.classic).d;
  function layer(paper, bodyPath, margin, flapScale, stops) {
    const width = W - 2 * margin;
    const id = uid('env-paper');
    const clip = svg('clipPath', { id });
    if (body) clip.append(svg('path', { d: bodyPath }));
    if (flap) {
      clip.append(svg('path', { d: outline, transform: `translate(${margin} 0) scale(${width / W} ${-flapScale})` }));
      // Overlap at the hinge so the two antialiased edges never meet on the same row.
      clip.append(svg('rect', { x: margin, y: -2, width, height: 10 }));
    }
    defs.append(clip);
    const sheet = svg('rect', { x: margin, y: -H, width, height: 2 * H });
    const shade = gradient(defs, [0, 0, 0, 1], stops);
    return svg('g', { 'clip-path': `url(#${id})` }, ...surface(defs, sheet, paper, shade, null, { y: -H, width: W, height: 2 * H }));
  }

  return [
    layer(envelope, BODY, 0, 1, [[0, lighten(envelope.color, .23), .17], [1, darken(envelope.color, .33), .66]]),
    layer({ ...liner, texture: 'fiber' }, LINER_BODY, LINER_MARGIN, .9,
      [[0, lighten(liner.color, .28), .20], [1, darken(liner.color, .40), .30]]),
  ];
}

export function pocketSvg(envelope, closeOnEdge = false) {
  const { root, defs } = canvas();
  const { color } = envelope;
  const light = lighten(color, .26);
  const dark = darken(color, .31);
  const shadow = darken(color, .69);
  const inkShade = isAnimalPrint(envelope.pattern) ? .48 : 1;
  const bottomShadow = envelope.shape === 'square' || envelope.shape === 'wallet' ? 0 : .78;
  const paper = (d, axis, stops) =>
    surface(defs, svg('path', { d }), envelope, gradient(defs, axis, stops), 'cs-env__pocket-paper');
  root.append(
    ...paper(POCKET.left, [0, 0, .85, .73], [[0, light, .28], [.28, color, 0], [1, dark, .42]]),
    ...paper(POCKET.right, [.1, 0, .9, 1], [[0, light, .13], [.50, color, 0], [1, dark, .48]]),
    svg('g', { 'clip-path': contactClip(defs, [POCKET.left, POCKET.right]) },
      edgeLight(defs, LEFT_LIP + RIGHT_LIP, light, { width: 9, softness: 4.7, opacity: .22 * inkShade, offset: 4 }),
      edgeLight(defs, FOLD, shadow, { width: 17, softness: 7, opacity: .31 * inkShade, offset: -5 })),
    ...paper(POCKET.bottom, [0, 0, 0, 1], [[0, light, .10], [.31, color, 0], [.82, color, 0], [1, dark, bottomShadow]]),
    svg('g', { 'clip-path': contactClip(defs, [POCKET.bottom]) },
      edgeLight(defs, FOLD, light, { width: 12, softness: 5.3, opacity: .14 * inkShade, offset: 4 })));
  if (closeOnEdge) {
    const rim = 32;
    root.append(svg('path', {
      d: `M0 0H${rim}V${H - rim}H${W - rim}V0H${W}V${H}H0Z`,
      fill: 'transparent', class: 'cs-env__close-edge',
      'clip-path': contactClip(defs, ENVELOPE_POCKET_PATHS),
    }));
  }
  return root;
}

function stickerLayer(models, assetUrl) {
  const layer = html('div', 'cs-env__stickers');
  for (const model of models) {
    const node = html('div', 'cs-env__sticker');
    node.dataset.elementId = model.id;
    Object.assign(node.style, { left: `${model.x / W * 100}%`, top: `${model.y / H * 100}%`, width: `${model.width / W * 100}%`,
      height: `${model.height / H * 100}%`, transform: model.rotation ? `rotate(${model.rotation}deg)` : '' });
    const art = renderSticker(model.props.sticker, model.props, assetUrl);
    if (art) node.append(art);
    layer.append(node);
  }
  return layer;
}

export function flapSvg(envelope) {
  const flap = FLAPS[envelope.shape] ?? FLAPS.classic;
  const outer = canvas();
  const { color } = envelope;
  const shadow = darken(color, .75);
  const light = lighten(color, .25);
  const dark = darken(color, .37);
  const edgeShade = gradient(outer.defs, [0, 0, 0, 1], [[0, dark, .60], [.09, light, .35], [.22, color, .06], [.53, color, 0], [1, dark, .41]]);
  outer.root.append(
    svg('g', { 'clip-path': contactClip(outer.defs, [BODY]) },
      svg('path', { d: flap.d, fill: shadow, opacity: .52, filter: blur(outer.defs, 9), transform: 'translate(0 9)' }),
      svg('path', { d: flap.d, fill: shadow, opacity: .32, filter: blur(outer.defs, 3.8), transform: 'translate(0 5)' })),
    ...surface(outer.defs, svg('path', { d: flap.d }), envelope, edgeShade));

  return outer.root;
}

function flapFaces(design, stickers, assetUrl) {
  const flap = FLAPS[design.envelope.shape] ?? FLAPS.classic;
  const outer = flapSvg(design.envelope);
  const inner = canvas();
  inner.root.append(
    // The home demo uses the flap outline as its click target after the paper settles.
    svg('path', { d: flap.d, fill: 'transparent', class: 'cs-env__close-edge' }),
    svg('g', { transform: `translate(${W} 0) scale(-1 -1)` },
      ...insidePaper(inner.defs, design, { flap: true })));
  const node = html('div', 'cs-env__flap');
  node.append(face('cs-env__flap-out', outer, stickerLayer(stickers, assetUrl)), face('cs-env__flap-in', inner.root));
  return { node, seal: flap.seal };
}

export const SEAL_MARKS = Object.freeze({
  heart: 'M50 64C38 56 31 49 33 42C35 35 45 34 50 41C55 34 65 35 67 42C69 49 62 56 50 64Z',
  star: 'M50 30L56 44L71 45L59 54L63 69L50 61L37 69L41 54L29 45L44 44Z',
  flower: 'M50 40a8 8 0 1 1 0 .1ZM50 60a8 8 0 1 1 0 .1ZM40 50a8 8 0 1 1 0 .1ZM60 50a8 8 0 1 1 0 .1Z',
  bow: 'M50 50C40 38 28 40 30 48C32 56 42 54 50 50ZM50 50C60 38 72 40 70 48C68 56 58 54 50 50ZM46 50L40 66M54 50L60 66',
});

export const MOMEVIA_MARK = '/assets/momevia-mark.webp';

function waxSeal(color) {
  const mark = html('span', 'cs-seal__wax');
  mark.setAttribute('aria-hidden', 'true');
  mark.style.setProperty('--seal-mask', `url("${MOMEVIA_MARK}")`);
  const contact = html('span', 'cs-seal__wax-contact', html('span', 'cs-seal__wax-mask'));
  mark.append(contact);
  // Each depth layer uses the official alpha silhouette, so the curved edge follows the mark during rotation.
  const edge = mix('#ad719e', color, .18);
  for (const [depth, tone] of [[-1.9, darken(edge, .30)], [-1.3, darken(edge, .12)], [-.65, lighten(edge, .18)]]) {
    const layer = html('span', 'cs-seal__wax-mask');
    layer.style.backgroundColor = tone;
    layer.style.transform = `translateZ(${depth}px)`;
    mark.append(layer);
  }
  const art = html('img', 'cs-seal__brand');
  art.src = MOMEVIA_MARK;
  art.alt = '';
  art.draggable = false;
  mark.append(art);
  return mark;
}

/** Dấu niêm sáp mang biểu tượng MOMEVIA. */
export function renderSeal(seal, initials) {
  if (seal.kind === 'rose-relief') {
    return svg('svg', { viewBox: '0 0 237 296', 'aria-hidden': 'true' },
      svg('image', { width: 237, height: 296, href: '/assets/card-studio/seals/rose-relief.webp' }));
  }
  if (seal.kind === 'none') return null;
  if (seal.kind === 'wax') return waxSeal(seal.color);
  const root = svg('svg', { viewBox: '0 0 100 100', class: 'cs-seal__art', 'aria-hidden': 'true' });
  const defs = svg('defs');
  root.append(defs);
  if (seal.kind === 'ribbon') {
    root.setAttribute('viewBox', '0 0 140 100');
    root.append(svg('path', { d: 'M70 50C52 26 22 26 24 44C26 60 52 58 70 50ZM70 50C88 26 118 26 116 44C114 60 88 58 70 50Z', fill: seal.color, stroke: darken(seal.color, .3), 'stroke-width': 1.6 }),
      svg('path', { d: 'M66 54L54 90L62 85L67 94L72 56ZM74 54L86 90L78 85L73 94L68 56Z', fill: darken(seal.color, .12), stroke: darken(seal.color, .3), 'stroke-width': 1.4 }),
      svg('rect', { x: 62, y: 42, width: 16, height: 16, rx: 4, fill: darken(seal.color, .08), stroke: darken(seal.color, .3), 'stroke-width': 1.4 }));
    return root;
  }
  const shine = gradient(defs, [.2, .1, .8, .9], [[0, lighten(seal.color, .35)], [.45, seal.color], [1, darken(seal.color, .32)]]);
  root.append(
    svg('circle', { cx: 50, cy: 50, r: 45, fill: '#fffdf8' }),
    svg('circle', { cx: 50, cy: 50, r: 38, fill: shine }));
  root.append(svg('circle', { cx: 50, cy: 50, r: 30, fill: 'none', stroke: darken(seal.color, .28), 'stroke-width': 2.2, opacity: .7 }));
  const emboss = darken(seal.color, .35);
  if (seal.mark === 'initials') {
    root.append(svg('text', { x: 50, y: 58, 'text-anchor': 'middle', class: 'cs-seal__initials', fill: emboss }, (seal.text || initials || 'M').slice(0, 3)));
  } else {
    root.append(svg('path', { d: SEAL_MARKS[seal.mark] ?? SEAL_MARKS.heart, fill: seal.mark === 'bow' ? 'none' : emboss, stroke: emboss, 'stroke-width': seal.mark === 'bow' ? 3 : 1, 'stroke-linecap': 'round' }));
  }
  root.append(svg('path', { d: 'M28 30C34 20 44 16 54 16', stroke: '#ffffff', 'stroke-opacity': .45, 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none' }));
  return root;
}

function edges(color) {
  const edge = `${darken(color, .36)}, ${lighten(color, .12)} 27%, ${color} 58%, ${darken(color, .31)}`;
  return ['top', 'bottom', 'left', 'right'].map(side => {
    const node = html('div', `cs-env__edge cs-env__edge--${side}`);
    const angle = side === 'left' || side === 'right' ? 90 : 0;
    node.style.background = `linear-gradient(${angle}deg, ${edge})`;
    return node;
  });
}

function landingImpact(width, intensity, timing) {
  const layer = html('div', 'cs-env__impact');
  layer.setAttribute('aria-hidden', 'true');
  const ripples = [
    { className: 'cs-env__impact-wave', lag: 0, opacity: .86, size: 1.33 },
    { className: 'cs-env__impact-wave cs-env__impact-wave--echo', lag: 54, opacity: .52, size: 1.43 },
  ].map(({ className, lag, opacity, size }) => {
    const wave = html('span', className);
    layer.append(wave);
    return wave.animate([
      { transform: 'scale(.99)', opacity: 0, easing: 'cubic-bezier(.22,.8,.3,1)' },
      { transform: 'scale(1.09)', opacity, offset: .20 },
      { transform: 'scale(1.22)', opacity: opacity * .65, offset: .58 },
      { transform: `scale(${size})`, opacity: 0 },
    ], { ...timing, delay: timing.delay + lag, duration: timing.duration - lag });
  });
  const dust = [
    [23, 3, -6, -13], [5, 26, -15, -7], [2, 60, -17, 2], [10, 87, -14, 12], [30, 98, -4, 15],
    [70, 98, 7, 14], [88, 86, 15, 8], [97, 61, 18, 2], [95, 25, 14, -6], [73, 2, 6, -12],
  ].map(([x, y, dx, dy], index) => {
    const mote = html('span', 'cs-env__impact-dust');
    const size = 4 + index % 4;
    Object.assign(mote.style, { left: `${x}%`, top: `${y}%`, width: `${size}px`, height: `${size}px` });
    layer.append(mote);
    const spread = width * (.65 + intensity * .15) / 100;
    return mote.animate([
      { transform: 'translate(0, 0) scale(.75)', opacity: 0, easing: 'cubic-bezier(.22,.8,.3,1)' },
      { transform: `translate(${dx * spread * .46}px, ${dy * spread * .46}px) scale(1)`, opacity: .76, offset: .24 },
      { opacity: .48, offset: .58 },
      { transform: `translate(${dx * spread}px, ${dy * spread}px) scale(.88)`, opacity: 0 },
    ], timing);
  });
  return { layer, animations: [...ripples, ...dust] };
}

/**
 * Phong thư tương tác. Đứng yên khi không có thao tác; kéo để xoay 360°, nhấn (không kéo) để kích hoạt.
 */
export class EnvelopeView {
  #rotation = { x: 0, y: 0 };
  #drag = null;
  #options;
  element;
  body;
  items;
  #shadow;
  #flap = null;
  #topEdge = null;
  #seal = null;
  #sealHolder;
  #closeFlap;
  #opened = false;
  #openingMotion = null;
  #sealReturn = null;
  #foldMotion = null;
  #presentation = null;
  #lipHeights = new Map();

  /**
   * @param {{ onActivate?: (event: Event) => void, onClose?: () => void, closeLabel?: string, closeOnEdge?: boolean, rotatable?: boolean, signal?: AbortSignal, label?: string, staticOpen?: boolean }} options
   */
  constructor(options = {}) {
    this.#options = options;
    this.#opened = options.staticOpen ?? false;
    this.element = html('div', 'cs-env-stage');
    this.body = html('div', 'cs-env');
    // Bóng đổ trên mặt bàn: không xoay theo phong thư và không dùng filter trên phần tử 3D (filter ép phẳng các lớp giấy).
    this.#shadow = html('div', 'cs-env__shadow');
    this.element.append(this.#shadow);
    this.items = html('div', 'cs-env__items');
    this.#sealHolder = html('button', 'cs-env__seal');
    this.#sealHolder.type = 'button';
    if (options.label) this.#sealHolder.setAttribute('aria-label', options.label);
    if (options.closeLabel && options.onClose) {
      this.#closeFlap = html('button', 'cs-env__close-flap');
      this.#closeFlap.type = 'button';
      this.#closeFlap.hidden = true;
      this.#closeFlap.setAttribute('aria-label', options.closeLabel);
      this.#closeFlap.addEventListener('click', options.onClose, { signal: options.signal });
    }
    this.element.append(this.body);
    if (!options.staticOpen) this.#bind();
  }

  get opened() {
    return this.#opened;
  }

  // Convert the SVG mouth to the inserts' coordinate system before CSS perspective is applied.
  get insertOrigin() {
    return {
      x: this.body.clientWidth * POCKET_MOUTH.x / W - this.items.offsetLeft,
      y: this.body.clientHeight * POCKET_MOUTH.y / H - this.items.offsetTop,
    };
  }

  get rotation() {
    return { ...this.#rotation };
  }

  get mouthBounds() {
    const anchor = html('span');
    anchor.style.position = 'absolute';
    anchor.style.left = (100 * POCKET_MOUTH.x / W) + '%';
    anchor.style.top = (100 * POCKET_MOUTH.y / H) + '%';
    this.body.append(anchor);
    const bounds = anchor.getBoundingClientRect();
    anchor.remove();
    return bounds;
  }

  // Sample the same opaque pocket paths that cover and hit-test the inserts.
  pocketLipAt(localX) {
    const x = Math.max(1, Math.min(W - 1, Math.round(localX * W / this.body.clientWidth)));
    if (!this.#lipHeights.has(x)) {
      const paper = this.body.querySelectorAll('.cs-env__pocket-paper');
      let low = 0, high = H - 12;
      while (high - low > 1) {
        const y = (low + high) / 2;
        const point = new DOMPoint(x, y);
        if (Array.from(paper).some(path => path.isPointInFill(point))) high = y;
        else low = y;
      }
      this.#lipHeights.set(x, high);
    }
    return this.#lipHeights.get(x) * this.body.clientHeight / H;
  }

  get openFlapHeight() {
    return FLAPS[this.body.dataset.shape].depth(W / 2) * this.body.clientHeight / H;
  }

  render(design, { recipient = '', initials = '', assetUrl } = {}) {
    const visible = design.envelope.stickers.filter(model => !model.hidden);
    const flapStickers = visible.filter(model => onFlap(design.envelope.shape, model));
    const flap = flapFaces(design, flapStickers, assetUrl);
    this.#flap = flap.node;
    if (this.#closeFlap) {
      const lining = this.#flap.querySelector('.cs-env__flap-in');
      lining.addEventListener('click', () => {
        if (!this.#closeFlap.hidden) this.#options.onClose();
      }, { signal: this.#options.signal });
    }
    this.#seal = renderSeal(design.seal, initials);
    this.#sealHolder.replaceChildren(...(this.#seal ? [this.#seal] : []));
    this.#sealHolder.className = this.#seal ? 'cs-env__seal' : 'cs-env__open-surface';
    this.#sealHolder.tabIndex = this.#opened ? -1 : 0;
    this.#sealHolder.dataset.kind = design.seal.kind;
    this.#sealHolder.style.top = this.#seal ? `${flap.seal * 100}%` : '';
    const stickers = stickerLayer(visible.filter(model => !flapStickers.includes(model)), assetUrl);
    const pocket = face('cs-env__pocket', pocketSvg(design.envelope, this.#options.closeOnEdge));
    const [topEdge, ...edgesAroundBody] = edges(design.envelope.color);
    this.#topEdge = topEdge;
    this.body.replaceChildren(backFace(design, recipient), insideFace(design), this.items, pocket, stickers, this.#flap,
      this.#sealHolder, ...(this.#closeFlap ? [this.#closeFlap] : []),
      ...(this.#opened ? [] : [topEdge]), ...edgesAroundBody);
    this.body.dataset.shape = design.envelope.shape;
    this.body.classList.toggle('is-open', this.#opened && !this.body.classList.contains('is-opening'));
    this.#apply();
    return this.element;
  }

  // Mở: niêm bung, nắp lật lên (kéo theo lớp lót), rồi Experience đưa vật phẩm lên.
  async open({ reducedMotion = false, compact = false, onFlapOpening } = {}) {
    if (this.#opened) return;
    const seal = this.#sealHolder;
    const returning = this.#sealReturn?.playState === 'running' ? getComputedStyle(seal) : null;
    const closedTransform = 'translate(-50%, -50%) translateZ(6px) scale(1)';
    const startPose = { opacity: returning?.opacity ?? 1, transform: returning?.transform ?? closedTransform };
    this.#sealReturn?.cancel();
    this.#sealReturn = null;
    this.#clearPresentation();
    this.#opened = true;
    // The closed rim crosses the liner when seen in perspective. Remove its plane while the flap is open.
    this.#topEdge?.remove();
    this.#sealHolder.tabIndex = -1;
    this.body.classList.add('is-opening');
    const timing = (normal, short) => reducedMotion ? 1 : compact ? short : normal;
    const opening = [];
    this.#openingMotion = opening;
    try {
      // Giữ translateZ để dấu niêm luôn nằm trên nắp trong lúc bung.
      if (this.#seal) opening.push(seal.animate([startPose,
        { transform: 'translate(-50%, -50%) translateZ(6px) scale(1.12) rotate(-8deg)', opacity: startPose.opacity, offset: .35 },
        { transform: 'translate(-50%, -58%) translateZ(6px) scale(.6) rotate(14deg)', opacity: 0 }],
      { duration: timing(420, 150), easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' }));
      await Promise.all(opening.map(motion => motion.finished));
      if (this.#openingMotion !== opening) return;
      onFlapOpening?.();
      if (this.#openingMotion !== opening) return;
      const flap = this.#flap.animate([{ transform: 'translateZ(3.5px) rotateX(0deg)' }, { transform: 'translateZ(-3.5px) rotateX(180deg)' }],
        { duration: timing(950, 570), easing: 'cubic-bezier(.45,.05,.2,1)', fill: 'forwards' });
      opening.push(flap);
      await flap.finished;
      if (this.#openingMotion !== opening) return;
      this.body.classList.add('is-open');
      this.body.classList.remove('is-opening');
      // CSS now owns the open state. Finished fill effects cannot be found by
      // getAnimations() when Studio detaches the envelope to show the card.
      for (const motion of opening) motion.cancel();
    } catch (error) {
      if (error.name !== 'AbortError' || this.#openingMotion === opening) throw error;
    } finally {
      if (this.#openingMotion === opening) this.#openingMotion = null;
    }
  }

  async present({ travel, intensity, reducedMotion }) {
    this.rotateTo(0, 0);
    if (reducedMotion) {
      this.element.dataset.envelopePose = 'resting';
      return;
    }

    const rise = 520;
    const turn = 1250 + intensity * 130;
    const drop = 340;
    const contact = rise + turn + drop;
    const duration = contact + 470;
    const depth = this.body.offsetWidth * .44;
    const atTop = rise / duration;
    const atTurn = (rise + turn) / duration;
    const atContact = contact / duration;
    const fall = 'cubic-bezier(.55,0,1,.45)';
    const landed = 'translate3d(0, 0, 0) rotateY(360deg) scale(1)';
    const raisedShadow = 'translate(8%, 11%) scale(1.06)';
    const contactShadow = 'translate(2px, 3px)';
    await this.#animatePresentation([
      { transform: `translate3d(0, ${travel}px, ${depth}px) rotateY(0deg) scale(.82)`, easing: 'cubic-bezier(.22,.8,.3,1)' },
      { transform: `translate3d(0, 0, ${depth}px) rotateY(0deg) scale(1)`, offset: atTop, easing: 'cubic-bezier(.45,.05,.25,1)' },
      { transform: `translate3d(0, 0, ${depth}px) rotateY(360deg) scale(1)`, offset: atTurn, easing: fall },
      { transform: landed, offset: atContact },
      { transform: landed },
    ], [
      { transform: raisedShadow, opacity: 0 },
      { transform: raisedShadow, opacity: .45, offset: atTop },
      { transform: raisedShadow, opacity: .45, offset: atTurn, easing: fall },
      { transform: contactShadow, opacity: .74, offset: atContact },
      { transform: contactShadow, opacity: .74 },
    ], { duration, contact, intensity });
  }

  async #animatePresentation(frames, shadowFrames, { duration, contact, intensity }) {
    this.element.dataset.envelopePose = 'moving';
    const timing = { duration, fill: 'both' };
    const impact = landingImpact(this.body.offsetWidth, intensity, { duration: duration - contact, delay: contact, fill: 'both' });
    this.body.before(impact.layer);
    const animations = [this.body.animate(frames, timing), this.#shadow.animate(shadowFrames, timing), ...impact.animations];
    this.#presentation = animations;
    const preference = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
    const reduce = event => {
      if (event.matches && animations === this.#presentation) animations.forEach(animation => animation.finish());
    };
    preference.addEventListener('change', reduce);
    try {
      await Promise.all(animations.map(animation => animation.finished));
    } finally {
      preference.removeEventListener('change', reduce);
      impact.layer.remove();
    }
    if (animations !== this.#presentation) return;
    this.element.dataset.envelopePose = 'resting';
    animations.forEach(animation => animation.cancel());
    this.#presentation = null;
  }

  #clearPresentation() {
    if (!this.element.hasAttribute('data-envelope-pose')) return;
    this.#presentation?.forEach(animation => animation.cancel());
    this.#presentation = null;
    delete this.element.dataset.envelopePose;
  }

  enableClose() {
    if (this.#closeFlap) this.#closeFlap.hidden = false;
    this.element.toggleAttribute('data-close-on-edge', Boolean(this.#options.closeOnEdge));
  }

  disableClose() {
    if (this.#closeFlap) this.#closeFlap.hidden = true;
    this.element.removeAttribute('data-close-on-edge');
  }

  // Nắp chỉ gập lại sau khi các vật phẩm đã thu vào trong.
  async foldClosed(reducedMotion) {
    this.disableClose();
    if (!reducedMotion) {
      this.body.classList.add('is-folding');
      const flap = this.#flap.animate([
        { transform: 'translateZ(-3.5px) rotateX(180deg)' },
        { transform: 'translateZ(3.5px) rotateX(0deg)' },
      ], { duration: 480, easing: 'cubic-bezier(.4,.15,.25,1)', fill: 'forwards' });
      this.#foldMotion = flap;
      try {
        await flap.finished;
        if (this.#foldMotion !== flap) return;
      } finally {
        if (this.#foldMotion === flap) {
          this.#foldMotion = null;
          this.body.classList.remove('is-folding');
        }
      }
      flap.cancel();
    }
    this.close({ animateSeal: !reducedMotion });
    this.#sealHolder.focus({ preventScroll: true });
  }

  // Đóng lại ngay (Studio dùng để quay về trạng thái ban đầu).
  close({ animateSeal = false } = {}) {
    const reseal = animateSeal && this.#seal && this.#opened && !globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let startPose = { opacity: 0, transform: 'translate(-50%, -50%) translateZ(6px) scale(.97)' };
    if (reseal && this.#openingMotion && this.#sealHolder.isConnected) {
      const visible = getComputedStyle(this.#sealHolder);
      if (Number(visible.opacity) > 0) startPose = { opacity: visible.opacity, transform: visible.transform };
    }
    this.#opened = false;
    const opening = this.#openingMotion;
    this.#openingMotion = null;
    opening?.forEach(motion => motion.cancel());
    const folding = this.#foldMotion;
    this.#foldMotion = null;
    folding?.cancel();
    this.#clearPresentation();
    if (this.#topEdge && !this.#topEdge.parentNode) this.body.append(this.#topEdge);
    this.disableClose();
    this.#sealHolder.tabIndex = 0;
    this.body.classList.remove('is-open', 'is-opening', 'is-folding');
    if (reseal) {
      // Keep the mark centered on the seam as it settles. The closed CSS pose owns the final frame.
      this.#sealReturn = this.#sealHolder.animate([startPose,
        { opacity: 1, transform: 'translate(-50%, -50%) translateZ(6px)' }],
        { duration: 220, easing: 'ease-out' });
    }
  }

  rotateTo(x, y) {
    this.#clearPresentation();
    this.#rotation = { x: Math.max(-28, Math.min(28, x)), y: ((y % 360) + 360) % 360 };
    this.#apply();
  }

  #apply() {
    this.body.style.transform = `rotateX(${this.#rotation.x}deg) rotateY(${this.#rotation.y}deg)`;
    this.element.dataset.side = this.#rotation.y > 90 && this.#rotation.y < 270 ? 'back' : 'front';
  }

  // Kéo ngang xoay quanh trục đứng (360°), kéo dọc nghiêng nhẹ; nhấn không kéo là "mở".
  #bind() {
    const signal = this.#options.signal;
    this.element.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || event.target.closest?.('[data-item], .cs-env__close-flap, video')) return;
      const close = this.element.hasAttribute('data-close-on-edge') && Boolean(event.target.closest?.('.cs-env__close-edge'));
      this.#drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: { ...this.#rotation }, moved: false, close };
      this.element.setPointerCapture(event.pointerId);
    }, { signal });
    this.element.addEventListener('pointermove', event => {
      const drag = this.#drag;
      if (!drag || drag.id !== event.pointerId || this.#options.rotatable === false || this.#presentation) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      drag.moved = true;
      this.element.classList.add('is-dragging');
      this.rotateTo(drag.start.x - dy * .25, drag.start.y + dx * .5);
    }, { signal });
    const end = event => {
      const drag = this.#drag;
      if (!drag || drag.id !== event.pointerId) return;
      this.#drag = null;
      this.element.classList.remove('is-dragging');
      if (drag.moved || event.type !== 'pointerup') return;
      if (drag.close) {
        const hit = this.element.ownerDocument.elementFromPoint(event.clientX, event.clientY);
        if (this.element.hasAttribute('data-close-on-edge') && this.element.contains(hit) && hit?.closest('.cs-env__close-edge')) {
          this.#options.onClose?.();
        }
      } else this.#options.onActivate?.(event);
    };
    this.element.addEventListener('pointerup', end, { signal });
    this.element.addEventListener('pointercancel', end, { signal });
    this.element.addEventListener('lostpointercapture', end, { signal });
    // Bàn phím: Enter/Space trên dấu niêm mở thư; mũi tên xoay.
    this.#sealHolder.addEventListener('click', event => { if (event.detail === 0) this.#options.onActivate?.(event); }, { signal });
    this.element.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.target.closest?.('video')) return;
      const step = { ArrowLeft: [0, -15], ArrowRight: [0, 15], ArrowUp: [8, 0], ArrowDown: [-8, 0] }[event.key];
      if (!step || this.#options.rotatable === false || this.#presentation) return;
      event.preventDefault();
      this.rotateTo(this.#rotation.x + step[0], this.#rotation.y + step[1]);
    }, { signal });
  }
}
