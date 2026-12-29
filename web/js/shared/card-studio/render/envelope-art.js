import { ENVELOPE_SIZE } from '../index.js';
import { darken, html, lighten, mix, isAnimalPrint, paperLayers, svg, uid } from './paint.js';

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
  layer.setAttribute('data-recipient-grain', '');
  layer.setAttribute('fill', '#000000');
  layer.setAttribute('filter', `url(#${id})`);
  return layer;
}

function surface(defs, shape, paper, shade, baseClass, bounds = ENVELOPE_SIZE, assetUrl) {
  const { color, pattern, patternColor, material, texture } = paper;
  // Mực in lấy màu giấy bên dưới và chỉ nhận một phần ánh sáng của nếp gấp.
  const printed = isAnimalPrint(pattern);
  const [base, ...layers] = paperLayers(defs, shape, { color, pattern, patternColor, paper, assetUrl,
    gradient: paper.gradient, bounds, patternOpacity: (paper.patternOpacity ?? 100) / 100, material: printed && material === 'pearl' ? 'cotton' : material, patternSize: 32 });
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

// Keep the pattern, grain and lighting in one coordinate system across the hinge,
// including while the moving flap and the body are rendered on separate planes.
function insidePaper(defs, { envelope, liner }, { body, flap, assetUrl }) {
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
    return svg('g', { 'clip-path': `url(#${id})` }, ...surface(defs, sheet, paper, shade, null, { y: -H, width: W, height: 2 * H }, assetUrl));
  }

  return [
    layer(envelope, BODY, 0, 1, [[0, lighten(envelope.color, .23), .17], [1, darken(envelope.color, .33), .66]]),
    layer({ ...liner, texture: 'fiber' }, LINER_BODY, LINER_MARGIN, .9,
      [[0, lighten(liner.color, .28), .20], [1, darken(liner.color, .40), .30]]),
  ];
}

export function pocketSvg(envelope, closeOnEdge = false, assetUrl) {
  const { root, defs } = canvas();
  const { color } = envelope;
  const light = lighten(color, .26);
  const dark = darken(color, .31);
  const shadow = darken(color, .69);
  const inkShade = isAnimalPrint(envelope.pattern) ? .48 : 1;
  const bottomShadow = envelope.shape === 'square' || envelope.shape === 'wallet' ? 0 : .78;
  const paper = (d, axis, stops) =>
    surface(defs, svg('path', { d }), envelope, gradient(defs, axis, stops), 'cs-env__pocket-paper', ENVELOPE_SIZE, assetUrl);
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

export function flapSvg(envelope, assetUrl) {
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
    ...surface(outer.defs, svg('path', { d: flap.d }), envelope, edgeShade, null, ENVELOPE_SIZE, assetUrl));

  return outer.root;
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

export { canvas, surface, BODY, gradient, insidePaper, W, H, POCKET_MOUTH };
