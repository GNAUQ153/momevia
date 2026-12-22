// Công cụ vẽ SVG dùng chung cho Card Studio: phần tử SVG, hoa văn và chất liệu giấy.
// Mọi texture được tạo bằng bộ lọc SVG (feTurbulence) ngay trong trang: không phụ thuộc ảnh ngoài,
// nên Studio, Xem trước và bản gửi người nhận không bao giờ mất texture.

import { ANIMAL_SKINS, skinAsset } from '../media/paper-prints.js';

export const SVG_NS = 'http://www.w3.org/2000/svg';
let sequence = 0;

export const uid = prefix => `cs-${prefix}-${++sequence}`;

// The same SVG drawing functions also run without a browser for public JPEGs.
// Keep the tree as data until the server has resolved its local image references.
class SvgElement {
  constructor(tag, attrs = {}) {
    this.tag = tag;
    this.attrs = { ...attrs };
    this.children = [];
  }
  setAttribute(key, value) { this.attrs[key] = String(value); }
  removeAttribute(key) { delete this.attrs[key]; }
  append(...children) { this.children.push(...children); }
  cloneNode() { return new SvgElement(this.tag, this.attrs); }
}

export function svg(tag, attrs = {}, ...children) {
  const item = typeof document === 'undefined' ? new SvgElement(tag) : document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) if (value != null) item.setAttribute(key, String(value));
  for (const child of children) if (child) item.append(child);
  return item;
}

export function html(tag, className, ...children) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  for (const child of children) if (child != null) item.append(child);
  return item;
}

// Pha màu theo tỉ lệ (0..1) về phía target; dùng cho nếp gấp sáng/tối của giấy.
export function mix(hex, target, amount) {
  const parse = value => [1, 3, 5].map(index => Number.parseInt(value.slice(index, index + 2), 16));
  const [a, b] = [parse(hex), parse(target)];
  return '#' + a.map((channel, index) => Math.round(channel + (b[index] - channel) * amount).toString(16).padStart(2, '0')).join('');
}
export const lighten = (hex, amount) => mix(hex, '#ffffff', amount);
export const darken = (hex, amount) => mix(hex, '#000000', amount);

// Độ sáng cảm nhận (0..1) để chọn màu chữ/nét tương phản trên nền.
export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(index => Number.parseInt(hex.slice(index, index + 2), 16) / 255);
  return .2126 * r + .7152 * g + .0722 * b;
}

const leopardPrints = {
  leopard: ['leopard', 4],
  'leopard-bold': ['leopard-bold', 9],
  'leopard-wine': ['leopard-wine', 4],
};

const isLeopardPrint = kind => Object.hasOwn(leopardPrints, kind);
export const isAnimalPrint = kind => isLeopardPrint(kind) || Object.hasOwn(ANIMAL_SKINS, kind);
const inkPercent = 55;

const patternTiles = svg => Object.freeze({
  'ruled-paper': (color, size) => [svg('path', { d: `M0 ${size - 1} H${size}`, stroke: color, opacity: .54, 'stroke-width': 1 })],
  'birthday-liner': (_color, size) => [svg('image', { href: '/assets/envelope-studio/original-seven/birthday-dinner/dinner-liner.svg', width: size, height: size })],
  gingham: (color, size) => [
    svg('rect', { width: size, height: size / 2, fill: color, opacity: .32 }),
    svg('rect', { width: size / 2, height: size, fill: color, opacity: .32 }),
  ],
  'christmas-tartan': (pine, size) => {
    const bands = [
      [0, .30, pine, .88],
      [.30, .12, '#747852', .74],
      [.45, .11, '#faf0d4', .94],
      [.59, .045, pine, .85],
      [.71, .14, '#777d56', .72],
      [.90, .04, '#f6ebcb', .92],
    ];
    const fields = bands.map(([start, breadth, fill, opacity]) => ({
      x: start * size, width: breadth * size, height: size, fill, opacity,
    }));
    return fields.flatMap(band => [
      svg('rect', band),
      svg('rect', { ...band, x: 0, y: band.x, width: band.height, height: band.width }),
    ]);
  },
  'vertical-stripes': (color, size) => [svg('rect', { width: size * .5, height: size, fill: color })],
  'circus-checker': (color, size) => [
    svg('rect', { width: size / 2, height: size / 2, fill: color }),
    svg('rect', { x: size / 2, y: size / 2, width: size / 2, height: size / 2, fill: color }),
  ],
  'circus-diamonds': (color, size) => [svg('path', { fill: color, d:
    `M0 0 H${size / 4} L0 ${size / 2} Z M${size} 0 H${size * .75} L${size} ${size / 2} Z
      M0 ${size} H${size / 4} L0 ${size / 2} Z M${size} ${size} H${size * .75} L${size} ${size / 2} Z
      M${size / 2} 0 L${size * .75} ${size / 2} L${size / 2} ${size} L${size / 4} ${size / 2} Z` })],
  stripe: (color, size) => [svg('rect', { width: size * .22, height: size, fill: color, opacity: .55 })],
  dots: (color, size) => [svg('circle', { cx: size / 4, cy: size / 4, r: size * .11, fill: color }),
    svg('circle', { cx: size * .75, cy: size * .75, r: size * .11, fill: color })],
  floral: (color, size) => {
    const flower = (cx, cy, r) => svg('g', { fill: color },
      ...[0, 72, 144, 216, 288].map(angle => svg('ellipse', { cx, cy: cy - r, rx: r * .55, ry: r, transform: `rotate(${angle} ${cx} ${cy})`, opacity: .8 })),
      svg('circle', { cx, cy, r: r * .45, fill: '#ffffff', opacity: .85 }));
    return [flower(size * .28, size * .3, size * .1), flower(size * .76, size * .74, size * .08)];
  },
  stars: (color, size) => {
    const star = (cx, cy, r) => svg('path', { fill: color,
      d: `M${cx} ${cy - r}C${cx + r * .15} ${cy - r * .15} ${cx + r * .15} ${cy - r * .15} ${cx + r} ${cy}C${cx + r * .15} ${cy + r * .15} ${cx + r * .15} ${cy + r * .15} ${cx} ${cy + r}C${cx - r * .15} ${cy + r * .15} ${cx - r * .15} ${cy + r * .15} ${cx - r} ${cy}C${cx - r * .15} ${cy - r * .15} ${cx - r * .15} ${cy - r * .15} ${cx} ${cy - r}Z` });
    return [star(size * .26, size * .28, size * .13), star(size * .74, size * .7, size * .08), svg('circle', { cx: size * .78, cy: size * .2, r: size * .025, fill: color })];
  },
  trellis: (color, size) => [svg('path', { d: `M0 0L${size} ${size}M${size} 0L0 ${size}`, stroke: color, 'stroke-width': size * .045, fill: 'none', opacity: .7 })],
  confetti: (color, size) => [
    svg('rect', { x: size * .12, y: size * .2, width: size * .14, height: size * .06, fill: color, transform: `rotate(28 ${size * .19} ${size * .23})` }),
    svg('circle', { cx: size * .7, cy: size * .3, r: size * .045, fill: color, opacity: .75 }),
    svg('rect', { x: size * .55, y: size * .72, width: size * .12, height: size * .05, fill: color, opacity: .85, transform: `rotate(-36 ${size * .61} ${size * .74})` }),
    svg('path', { d: `M${size * .2} ${size * .78}q${size * .06} -${size * .08} ${size * .12} 0`, stroke: color, 'stroke-width': size * .03, fill: 'none' }),
  ],
});

/** Hoa văn lặp: trả về fill url(#…) và tự thêm <pattern> vào defs; 'none' trả về null. */
function leopardInk(defs, kind, asset, color, size, svg, nextId) {
  const id = nextId('leopard-ink');
  const highlight = mix(color, kind === 'leopard-wine' ? '#e4a8af' : '#edc395', .62);
  const channel = (value, index) => Number.parseInt(value.slice(1 + index * 2, 3 + index * 2), 16) / 255;
  defs.append(svg('filter', { id, 'color-interpolation-filters': 'sRGB' },
    svg('feColorMatrix', { type: 'saturate', values: 0 }),
    svg('feComponentTransfer', {}, ...['R', 'G', 'B'].map((name, index) => {
      const dark = channel(color, index);
      const light = channel(highlight, index);
      return svg('feFunc' + name, { type: 'table', tableValues: [dark, dark, light, light, light].join(' ') });
    }))));
  return svg('image', { href: '/assets/card-studio/patterns/' + asset + '.webp',
    width: size, height: size, filter: 'url(#' + id + ')' });
}

const backgroundPhotos = new WeakMap();

function applyBackgroundPhoto(node, surface, assetUrl) {
  const source = surface.assetId && assetUrl?.(surface.assetId);
  let layer = backgroundPhotos.get(node);
  if (!source) {
    if (layer) {
      layer.frame.remove();
      node.style.isolation = layer.isolation;
      backgroundPhotos.delete(node);
    }
    return;
  }
  if (!layer) {
    const image = html('img', 'cs-background-photo');
    image.alt = '';
    image.draggable = false;
    const frame = html('div', 'cs-background-photo-frame', image);
    frame.setAttribute('aria-hidden', 'true');
    Object.assign(frame.style, { position: 'absolute', inset: '0', overflow: 'hidden', zIndex: '-1', pointerEvents: 'none' });
    layer = { frame, image, isolation: node.style.isolation };
    backgroundPhotos.set(node, layer);
    node.style.isolation = 'isolate';
  }
  const { frame, image } = layer;
  // The Studio switches views with replaceChildren. Keep its first child and reattach behind the active view.
  if (frame.parentNode !== node) node.append(frame);
  if (image.getAttribute('src') !== source) image.src = source;
  const { imageZoom = 1, imageOpacity = 100, focusX = .5, focusY = .5 } = surface;
  Object.assign(image.style, { position: 'absolute', maxWidth: 'none', maxHeight: 'none', objectFit: 'cover',
    width: imageZoom * 100 + '%', height: imageZoom * 100 + '%', opacity: String(imageOpacity / 100),
    left: (1 - imageZoom) * focusX * 100 + '%', top: (1 - imageZoom) * focusY * 100 + '%',
    objectPosition: focusX * 100 + '% ' + focusY * 100 + '%' });
}

// Preserve the CSS layers under the optional, design-owned image.
export function applyBackground(node, surface, assetUrl) {
  const { kind, color, accent, gradient } = surface;
  const soft = `color-mix(in srgb, ${accent} 46%, transparent)`;
  const layers = {
    solid: 'none',
    'circus-sunburst': `repeating-conic-gradient(from -5deg, ${accent} 0deg 10deg, transparent 10deg 20deg)`,
    argyle: [
      'radial-gradient(circle, #b99a48 0 4px, transparent 4.5px)',
      'repeating-linear-gradient(63deg, transparent 0 47px, rgb(211 179 86 / 34%) 47px 48px, transparent 48px 96px)',
      'repeating-linear-gradient(117deg, transparent 0 47px, rgb(211 179 86 / 24%) 47px 48px, transparent 48px 96px)',
      `repeating-linear-gradient(63deg, transparent 0 48px, ${soft} 48px 96px)`,
      `repeating-linear-gradient(117deg, transparent 0 48px, ${soft} 48px 96px)`,
    ].join(', '),
    gingham: `linear-gradient(90deg, ${soft} 50%, transparent 50%), linear-gradient(${soft} 50%, transparent 50%)`,
    stripe: `repeating-linear-gradient(90deg, ${accent} 0 16px, transparent 16px 44px)`,
    dots: `radial-gradient(${accent} 18%, transparent 19%)`,
    confetti: `radial-gradient(${accent} 12%, transparent 13%), linear-gradient(60deg, transparent 46%, ${soft} 47% 53%, transparent 54%)`,
    paper: `radial-gradient(ellipse at 30% 20%, rgb(255 255 255 / 55%), transparent 60%), radial-gradient(ellipse at 80% 90%, ${soft}, transparent 55%)`,
  };
  const sizes = { gingham: '56px 56px', dots: '28px 28px', confetti: '46px 46px, 92px 92px', stripe: 'auto', paper: 'auto', solid: 'auto', argyle: '108px 212px, auto, auto, auto, auto' };
  node.style.backgroundColor = color;
  const tile = Object.hasOwn(layers, kind) ? null : backgroundPattern(kind, accent);
  const pattern = layers[kind] ?? tile?.image ?? 'none';
  const size = sizes[kind] ?? tile?.size ?? 'auto';
  const base = gradient ? cssGradient(color, gradient) : null;
  node.style.backgroundImage = base ? (pattern === 'none' ? base : pattern + ', ' + base) : pattern;
  node.style.backgroundSize = base && pattern !== 'none' ? size + ', auto' : size;
  node.style.backgroundPosition = tile?.position ?? '';
  applyBackgroundPhoto(node, surface, assetUrl);
}

export function backgroundPattern(kind, color) {
  if (Object.hasOwn(ANIMAL_SKINS, kind)) {
    const ink = `color-mix(in srgb, ${color} ${inkPercent}%, transparent)`;
    const scale = ANIMAL_SKINS[kind];
    const size = scale ? scale * 38 + 'px' : 'cover';
    return { image: `url(${skinAsset(kind)}), linear-gradient(${ink}, ${ink})`, size: size + ', auto', position: scale ? null : 'center' };
  }
  if (isLeopardPrint(kind)) {
    const [asset, scale] = leopardPrints[kind];
    return { image: 'url(/assets/card-studio/patterns/' + asset + '.webp)', size: scale * 38 + 'px' };
  }
  if (kind === 'birthday-liner') {
    return { image: 'url(/assets/envelope-studio/original-seven/birthday-dinner/dinner-liner.svg)', size: '100px' };
  }
  const size = 56;
  const defs = svg('defs');
  const fill = patternPaint(defs, kind, color, { size });
  if (!fill) return null;
  const tile = svg('svg', { xmlns: SVG_NS, width: size, height: size }, defs,
    svg('rect', { width: size, height: size, fill }));
  return { image: 'url("data:image/svg+xml,' + encodeURIComponent(tile.outerHTML) + '")', size: size + 'px' };
}

export function createPatternPaint(svg, nextId) {
  const tiles = patternTiles(svg);
  return (defs, kind, color, { size = 28, rotate = 0, bounds } = {}) => {
    const print = isLeopardPrint(kind) ? leopardPrints[kind] : null;
    const tile = Object.hasOwn(tiles, kind) ? tiles[kind] : null;
    const skin = Object.hasOwn(ANIMAL_SKINS, kind);
    if (!tile && !print && !skin) return null;
    if (kind === 'birthday-liner') size = 100;
    if (print) size *= print[1];
    if (skin && ANIMAL_SKINS[kind]) size *= ANIMAL_SKINS[kind];
    const sheet = skin && !ANIMAL_SKINS[kind] ? bounds : null;
    const { width, height, y } = sheet ?? { width: size, height: size };
    const art = skin ? [
      svg('rect', { width, height, fill: color, opacity: inkPercent / 100 }),
      svg('image', { href: skinAsset(kind), width, height, preserveAspectRatio: 'xMidYMid slice' }),
    ] : print ? [leopardInk(defs, kind, print[0], color, size, svg, nextId)] : tile(color, size);
    const id = nextId(`pattern-${kind}`);
    defs.append(svg('pattern', { id, width, height, y, patternUnits: 'userSpaceOnUse',
      patternTransform: rotate || kind === 'stripe' ? `rotate(${rotate || 45})` : null }, ...art));
    return `url(#${id})`;
  };
}

export const patternPaint = createPatternPaint(svg, uid);

// Bộ lọc chất liệu: nhiễu mịn để giấy có thớ thật mà không nhoè hay bẩn khi phóng lớn.
// Độ đậm thấp và màu nâu ấm: thớ giấy thấy được khi nhìn gần nhưng không làm giấy xám/bẩn.
const TEXTURES = Object.freeze({
  fiber: { frequency: '0.75', octaves: 2, alpha: .07 },
  linen: { frequency: '0.03 0.8', octaves: 2, alpha: .09 },
  speckle: { frequency: '0.42', octaves: 1, alpha: .1, threshold: true },
  grain: { frequency: '1.2', octaves: 1, alpha: .06 },
});

/** Lớp phủ chất liệu cho một vùng; trả về phần tử SVG để đặt trên nền màu, hoặc null. */
export function textureOverlay(defs, kind, shape) {
  const spec = TEXTURES[kind];
  if (!spec) return null;
  const id = uid(`texture-${kind}`);
  const matrix = spec.threshold
    ? '0 0 0 0 0.36  0 0 0 0 0.27  0 0 0 0 0.18  0 0 0 -2.2 1.1'
    : `0 0 0 0 0.42  0 0 0 0 0.32  0 0 0 0 0.22  0 0 0 ${spec.alpha * 3} -${spec.alpha}`;
  defs.append(svg('filter', { id, x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' },
    svg('feTurbulence', { type: 'fractalNoise', baseFrequency: spec.frequency, numOctaves: spec.octaves, seed: sequence % 97, stitchTiles: 'stitch' }),
    svg('feColorMatrix', { type: 'matrix', values: matrix }),
    svg('feComposite', { in2: 'SourceGraphic', operator: 'in' })));
  const overlay = shape.cloneNode();
  overlay.setAttribute('fill', '#000000');
  overlay.setAttribute('filter', `url(#${id})`);
  overlay.setAttribute('class', 'cs-texture');
  overlay.removeAttribute('stroke');
  return overlay;
}

// Ánh chất liệu giấy: ngọc trai có vệt sáng, kraft ngả nâu, vellum trong mờ.
export function materialOverlay(defs, material, shape) {
  if (material === 'pearl') {
    const id = uid('pearl');
    defs.append(svg('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 1 },
      svg('stop', { offset: 0, 'stop-color': '#ffffff', 'stop-opacity': .0 }),
      svg('stop', { offset: .45, 'stop-color': '#ffffff', 'stop-opacity': .38 }),
      svg('stop', { offset: .55, 'stop-color': '#e8e0ff', 'stop-opacity': .22 }),
      svg('stop', { offset: 1, 'stop-color': '#ffffff', 'stop-opacity': 0 })));
    return paint(shape, `url(#${id})`);
  }
  if (material === 'kraft') return paint(shape, '#8a5a2b', .14);
  if (material === 'vellum') return paint(shape, '#ffffff', .22);
  return null;
}

export function cssGradient(color, { end, angle }) {
  return 'linear-gradient(' + angle + 'deg, ' + color + ', ' + end + ')';
}

export function svgGradient(defs, color, { end, angle }, { x = 0, y = 0, width, height }) {
  const radians = angle * Math.PI / 180;
  const dx = Math.sin(radians);
  const dy = -Math.cos(radians);
  const span = (Math.abs(dx) * width + Math.abs(dy) * height) / 2;
  const cx = x + width / 2, cy = y + height / 2;
  const id = uid('paper-gradient');
  defs.append(svg('linearGradient', { id, gradientUnits: 'userSpaceOnUse',
    x1: cx - dx * span, y1: cy - dy * span, x2: cx + dx * span, y2: cy + dy * span },
  svg('stop', { offset: 0, 'stop-color': color }), svg('stop', { offset: 1, 'stop-color': end })));
  return 'url(#' + id + ')';
}

function paint(shape, fill, opacity = 1) {
  const overlay = shape.cloneNode();
  overlay.setAttribute('fill', fill);
  overlay.setAttribute('opacity', String(opacity));
  overlay.removeAttribute('stroke');
  return overlay;
}

// SVG "slice" can align only at 0, 50 or 100%. Use intrinsic dimensions for a continuous focal point.
export function fitSurfaceImage(image, { naturalWidth, naturalHeight }) {
  if (!naturalWidth || !naturalHeight) return;
  const crop = image.getAttribute('data-surface-crop');
  if (!crop) return;
  const [x, y, width, height, zoom, focusX, focusY] = crop.split(' ').map(Number);
  const scale = zoom * Math.max(width / naturalWidth, height / naturalHeight);
  const w = naturalWidth * scale, h = naturalHeight * scale;
  for (const [key, value] of Object.entries({ width: w, height: h,
    x: x + (width - w) * focusX, y: y + (height - h) * focusY })) image.setAttribute(key, value);
}

// A single envelope can display the same photo across several independently clipped folds.
const measurements = new WeakMap();
function measurePhoto(assetUrl, source) {
  if (!measurements.has(assetUrl)) measurements.set(assetUrl, new Map());
  const cache = measurements.get(assetUrl);
  if (!cache.has(source)) {
    if (cache.size >= 32) cache.delete(cache.keys().next().value);
    cache.set(source, new Promise(resolve => {
      const photo = new Image();
      photo.onload = () => resolve({ naturalWidth: photo.naturalWidth, naturalHeight: photo.naturalHeight });
      photo.onerror = () => { cache.delete(source); resolve({}); };
      photo.src = source;
    }));
  }
  return cache.get(source);
}

function surfacePhoto(defs, shape, { x = 0, y = 0, width, height }, paper, assetUrl) {
  const { focusX = .5, focusY = .5, imageZoom = 1, imageOpacity = 100 } = paper;
  const source = assetUrl(paper.assetId);
  if (!source) return null;
  const clip = uid('surface-image');
  defs.append(svg('clipPath', { id: clip }, shape.cloneNode()));
  const image = svg('image', { href: source, x: x + (1 - imageZoom) * width * focusX,
    y: y + (1 - imageZoom) * height * focusY, width: width * imageZoom, height: height * imageZoom,
    'clip-path': 'url(#' + clip + ')', opacity: imageOpacity / 100, 'pointer-events': 'none',
    preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true' });
  if (focusX !== .5 || focusY !== .5) {
    image.setAttribute('data-surface-crop', [x, y, width, height, imageZoom, focusX, focusY].join(' '));
    if (typeof Image !== 'undefined') measurePhoto(assetUrl, source).then(size => fitSurfaceImage(image, size));
  }
  return image;
}

/** Tô một hình: màu nền, hoa văn, ảnh riêng, chất liệu và vân giấy. */
export function paperLayers(defs, shape, { color, gradient, bounds, pattern = 'none', patternColor = '#ffffff',
  material = 'cotton', texture = 'none', patternSize, patternOpacity = 1, paper, assetUrl }) {
  const base = shape.cloneNode();
  base.setAttribute('fill', gradient ? svgGradient(defs, color, gradient, bounds) : color);
  const layers = [base];
  const fill = patternPaint(defs, pattern, patternColor, { size: patternSize, bounds });
  if (fill) layers.push(paint(shape, fill, patternOpacity));
  if (paper?.assetId && assetUrl) {
    const image = surfacePhoto(defs, shape, bounds, paper, assetUrl);
    if (image) layers.push(image);
  }
  const sheen = materialOverlay(defs, material, shape);
  if (sheen) layers.push(sheen);
  const grain = textureOverlay(defs, texture, shape);
  if (grain) layers.push(grain);
  return layers;
}
