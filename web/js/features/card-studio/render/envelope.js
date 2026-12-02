import { ENVELOPE_SIZE } from '../../../shared/card-studio/index.js';
import { darken, html, lighten, mix, paperLayers, svg, uid } from './paint.js';
import { renderSticker } from './sticker.js';

// Phong thư 3D: dựng bằng CSS 3D, mỗi mặt là một SVG (giấy, nếp gấp, bóng, chất liệu).
// Thứ tự lớp theo trục z (từ sau ra trước): mặt sau (địa chỉ) → thành trong (lớp lót) → vật phẩm → túi gấp trước → nắp.
// Vật phẩm nằm giữa thành trong và túi trước nên không bao giờ xuyên qua giấy phía trước; lớp lót chỉ lộ khi nắp mở.
const W = ENVELOPE_SIZE.width;
const H = ENVELOPE_SIZE.height;

// Nắp theo kiểu dáng (hệ toạ độ 600 × 400, mép trên y = 0) và vị trí dấu niêm (tỉ lệ chiều cao).
export const FLAPS = Object.freeze({
  classic: { d: 'M0 0H600L318 222Q300 236 282 222Z', seal: .53, depth: x => 230 * (1 - Math.abs(x - 300) / 300) },
  pointed: { d: 'M0 0H600L307 272Q300 280 293 272Z', seal: .64, depth: x => 276 * (1 - Math.abs(x - 300) / 300) },
  square: { d: 'M0 0H600V138Q600 154 584 154H16Q0 154 0 138Z', seal: .38, depth: () => 154 },
  wallet: { d: 'M0 0H600Q592 146 382 198Q300 220 218 198Q8 146 0 0Z', seal: .5, depth: x => 214 * (1 - ((x - 300) / 300) ** 2) },
});

// Sticker có tâm nằm trên nắp thì dán lên nắp (lật theo nắp khi mở), còn lại dán lên túi trước.
export function onFlap(shape, { x, y, width, height }) {
  const flap = FLAPS[shape] ?? FLAPS.classic;
  const cx = x + width / 2;
  return y + height / 2 < flap.depth(Math.max(0, Math.min(W, cx)));
}
const POCKET = Object.freeze({
  left: 'M0 8Q0 0 8 4L298 214Q306 220 298 226L8 396Q0 400 0 392Z',
  right: 'M600 8Q600 0 592 4L302 214Q294 220 302 226L592 396Q600 400 600 392Z',
  bottom: 'M0 394Q0 400 8 400H592Q600 400 600 394L314 196Q300 186 286 196Z',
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
  defs.append(svg('filter', { id, x: '-10%', y: '-10%', width: '120%', height: '140%' }, svg('feGaussianBlur', { stdDeviation: deviation })));
  return `url(#${id})`;
}

// Một mặt giấy: màu + hoa văn + chất liệu + dải sáng/tối của nếp gấp.
function paperShape(defs, d, envelope, shade) {
  const shape = svg('path', { d });
  const layers = paperLayers(defs, shape, { color: envelope.color, pattern: envelope.pattern, patternColor: envelope.patternColor,
    material: envelope.material, texture: envelope.texture, patternSize: 30 });
  if (shade) layers.push(svg('path', { d, fill: shade }));
  layers.push(svg('path', { d, fill: 'none', stroke: darken(envelope.color, .18), 'stroke-opacity': .45, 'stroke-width': 1.2, 'vector-effect': 'non-scaling-stroke' }));
  return layers;
}

function backFace(design, recipient) {
  const { root, defs } = canvas();
  const envelope = design.envelope;
  root.append(...paperShape(defs, 'M8 0H592Q600 0 600 8V392Q600 400 592 400H8Q0 400 0 392V8Q0 0 8 0Z', envelope,
    gradient(defs, [0, 0, 1, 1], [[0, '#ffffff', .16], [1, '#000000', .06]])));
  const ink = mix(envelope.color, '#1d1720', .78);
  root.append(
    svg('text', { x: 300, y: 196, 'text-anchor': 'middle', class: 'cs-env__address', fill: ink }, recipient),
    svg('path', { d: 'M170 230H430M200 262H400', stroke: ink, 'stroke-opacity': .3, 'stroke-width': 1.2, fill: 'none' }));
  return face('cs-env__back', root);
}

// Thành trong: lớp lót phủ gần kín, mép trên có bóng sâu như lòng phong thư thật.
function insideFace(design) {
  const { root, defs } = canvas();
  root.append(svg('rect', { width: W, height: H, rx: 8, fill: darken(design.envelope.color, .12) }));
  root.append(...paperLayers(defs, svg('rect', { x: 18, y: 14, width: W - 36, height: H - 28, rx: 4 }),
    { color: design.liner.color, pattern: design.liner.pattern, patternColor: design.liner.patternColor, patternSize: 32 }));
  root.append(svg('rect', { width: W, height: 120, fill: gradient(defs, [0, 0, 0, 1], [[0, '#1b1015', .32], [1, '#1b1015', 0]]) }));
  return face('cs-env__inside', root);
}

function pocketFace(design) {
  const { root, defs } = canvas();
  const envelope = design.envelope;
  const light = lighten(envelope.color, .22);
  const dark = darken(envelope.color, .12);
  root.append(
    ...paperShape(defs, POCKET.left, envelope, gradient(defs, [0, 0, 1, 0], [[0, light, .35], [1, dark, .28]])),
    ...paperShape(defs, POCKET.right, envelope, gradient(defs, [1, 0, 0, 0], [[0, light, .25], [1, dark, .34]])),
    // Bóng mềm do nắp dưới đè lên hai nắp bên.
    svg('path', { d: POCKET.bottom, fill: '#21131a', opacity: .16, filter: blur(defs, 5), transform: 'translate(0 -4)' }),
    ...paperShape(defs, POCKET.bottom, envelope, gradient(defs, [0, 1, 0, 0], [[0, dark, .18], [1, light, .3]])),
    // Nếp gấp: vệt sáng mảnh dọc mép gấp.
    svg('path', { d: 'M12 396L292 200M588 396L308 200', stroke: '#ffffff', 'stroke-opacity': .5, 'stroke-width': 1.4, fill: 'none', 'vector-effect': 'non-scaling-stroke' }));
  return face('cs-env__pocket', root);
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

function flapFaces(design, stickers, assetUrl) {
  const flap = FLAPS[design.envelope.shape] ?? FLAPS.classic;
  const outer = canvas();
  const envelope = design.envelope;
  outer.root.append(
    // Bóng nắp đổ xuống túi trước.
    svg('path', { d: flap.d, fill: '#21131a', opacity: .22, filter: blur(outer.defs, 6), transform: 'translate(0 7)' }),
    ...paperShape(outer.defs, flap.d, envelope, gradient(outer.defs, [0, 0, 0, 1], [[0, lighten(envelope.color, .18), .4], [1, darken(envelope.color, .1), .3]])),
    svg('path', { d: flap.d, fill: 'none', stroke: '#ffffff', 'stroke-opacity': .42, 'stroke-width': 1.6, transform: 'translate(0 1.5)', 'vector-effect': 'non-scaling-stroke' }));
  // Mặt trong của nắp: giấy + lớp lót thụt vào một chút so với mép.
  const inner = canvas();
  inner.root.append(svg('path', { d: flap.d, fill: darken(envelope.color, .05) }));
  const liner = svg('path', { d: flap.d, transform: 'translate(30 0) scale(.9 .88)' });
  inner.root.append(...paperLayers(inner.defs, liner, { color: design.liner.color, pattern: design.liner.pattern, patternColor: design.liner.patternColor, patternSize: 32 }));
  const node = html('div', 'cs-env__flap');
  node.append(face('cs-env__flap-out', outer.root, stickerLayer(stickers, assetUrl)), face('cs-env__flap-in', inner.root));
  return { node, seal: flap.seal };
}

const SEAL_MARKS = Object.freeze({
  heart: 'M50 64C38 56 31 49 33 42C35 35 45 34 50 41C55 34 65 35 67 42C69 49 62 56 50 64Z',
  star: 'M50 30L56 44L71 45L59 54L63 69L50 61L37 69L41 54L29 45L44 44Z',
  flower: 'M50 40a8 8 0 1 1 0 .1ZM50 60a8 8 0 1 1 0 .1ZM40 50a8 8 0 1 1 0 .1ZM60 50a8 8 0 1 1 0 .1Z',
  bow: 'M50 50C40 38 28 40 30 48C32 56 42 54 50 50ZM50 50C60 38 72 40 70 48C68 56 58 54 50 50ZM46 50L40 66M54 50L60 66',
});

/** Dấu niêm: sáp (mép chảy không đều, chữ/hoạ tiết dập nổi), nơ, hoặc sticker tròn. */
export function renderSeal(seal, initials) {
  if (seal.kind === 'none') return null;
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
  const outline = seal.kind === 'wax'
    ? 'M50 6C62 4 70 11 78 16C88 22 95 32 94 44C97 56 92 68 84 77C76 88 63 95 50 94C37 96 24 90 16 80C7 70 4 58 7 46C7 33 14 22 24 14C32 8 41 5 50 6Z'
    : 'M50 8a42 42 0 1 1 0 84a42 42 0 1 1 0-84Z';
  root.append(svg('path', { d: outline, fill: seal.kind === 'sticker' ? '#fffdf8' : shine, stroke: seal.kind === 'sticker' ? '#fffdf8' : darken(seal.color, .25), 'stroke-width': seal.kind === 'sticker' ? 6 : 1 }));
  if (seal.kind === 'sticker') root.append(svg('circle', { cx: 50, cy: 50, r: 38, fill: shine }));
  root.append(svg('circle', { cx: 50, cy: 50, r: 30, fill: 'none', stroke: darken(seal.color, .28), 'stroke-width': 2.2, opacity: .7 }));
  const emboss = darken(seal.color, .35);
  if (seal.mark === 'initials') {
    root.append(svg('text', { x: 50, y: 58, 'text-anchor': 'middle', class: 'cs-seal__initials', fill: emboss }, (seal.text || initials || 'M').slice(0, 3)));
  } else {
    root.append(svg('path', { d: SEAL_MARKS[seal.mark] ?? SEAL_MARKS.heart, fill: seal.mark === 'bow' ? 'none' : emboss, stroke: emboss, 'stroke-width': seal.mark === 'bow' ? 3 : 1, 'stroke-linecap': 'round' }));
  }
  // Ánh bóng trên mặt sáp.
  root.append(svg('path', { d: 'M28 30C34 20 44 16 54 16', stroke: '#ffffff', 'stroke-opacity': .45, 'stroke-width': 4, 'stroke-linecap': 'round', fill: 'none' }));
  return root;
}

function edges(color) {
  const tone = darken(color, .14);
  return ['top', 'bottom', 'left', 'right'].map(side => {
    const node = html('div', `cs-env__edge cs-env__edge--${side}`);
    node.style.background = tone;
    return node;
  });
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
  #flap = null;
  #seal = null;
  #sealHolder;
  #opened = false;

  /**
   * @param {{ onActivate?: (event: Event) => void, rotatable?: boolean, signal?: AbortSignal, label?: string }} options
   */
  constructor(options = {}) {
    this.#options = options;
    this.element = html('div', 'cs-env-stage');
    this.body = html('div', 'cs-env');
    // Bóng đổ trên mặt bàn: không xoay theo phong thư và không dùng filter trên phần tử 3D (filter ép phẳng các lớp giấy).
    this.element.append(html('div', 'cs-env__shadow'));
    this.items = html('div', 'cs-env__items');
    this.#sealHolder = html('button', 'cs-env__seal');
    this.#sealHolder.type = 'button';
    if (options.label) this.#sealHolder.setAttribute('aria-label', options.label);
    this.element.append(this.body);
    this.#bind();
  }

  get opened() {
    return this.#opened;
  }

  get rotation() {
    return { ...this.#rotation };
  }

  render(design, { recipient = '', initials = '', assetUrl } = {}) {
    const visible = design.envelope.stickers.filter(model => !model.hidden);
    const flapStickers = visible.filter(model => onFlap(design.envelope.shape, model));
    const flap = flapFaces(design, flapStickers, assetUrl);
    this.#flap = flap.node;
    this.#seal = renderSeal(design.seal, initials);
    this.#sealHolder.replaceChildren(...(this.#seal ? [this.#seal] : []));
    this.#sealHolder.hidden = !this.#seal;
    this.#sealHolder.dataset.kind = design.seal.kind;
    this.#sealHolder.style.top = `${flap.seal * 100}%`;
    const stickers = stickerLayer(visible.filter(model => !flapStickers.includes(model)), assetUrl);
    this.body.replaceChildren(backFace(design, recipient), insideFace(design), this.items, pocketFace(design), stickers, this.#flap,
      this.#sealHolder, ...edges(design.envelope.color));
    this.body.dataset.shape = design.envelope.shape;
    this.body.classList.toggle('is-open', this.#opened && !this.body.classList.contains('is-opening'));
    this.#apply();
    return this.element;
  }

  // Mở: niêm bung, nắp lật lên (kéo theo lớp lót), rồi Experience đưa vật phẩm lên.
  async open({ reducedMotion = false } = {}) {
    if (this.#opened) return;
    this.#opened = true;
    this.body.classList.add('is-opening');
    const timing = ms => (reducedMotion ? 1 : ms);
    const seal = this.#sealHolder;
    const steps = [];
    // Giữ translateZ để dấu niêm luôn nằm trên nắp trong lúc bung.
    if (!seal.hidden) steps.push(seal.animate([{ transform: 'translate(-50%, -50%) translateZ(6px) scale(1)', opacity: 1 },
      { transform: 'translate(-50%, -50%) translateZ(6px) scale(1.12) rotate(-8deg)', opacity: 1, offset: .35 },
      { transform: 'translate(-50%, -58%) translateZ(6px) scale(.6) rotate(14deg)', opacity: 0 }],
    { duration: timing(420), easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' }).finished);
    await Promise.all(steps);
    if (!this.#opened) return;
    await this.#flap.animate([{ transform: 'translateZ(3.5px) rotateX(0deg)' }, { transform: 'translateZ(-3.5px) rotateX(180deg)' }],
      { duration: timing(950), easing: 'cubic-bezier(.45,.05,.2,1)', fill: 'forwards' }).finished;
    this.body.classList.add('is-open');
    this.body.classList.remove('is-opening');
  }

  // Đóng lại ngay (Studio dùng để quay về trạng thái ban đầu).
  close() {
    this.#opened = false;
    for (const node of [this.#flap, this.#sealHolder]) for (const animation of node?.getAnimations() ?? []) animation.cancel();
    this.body.classList.remove('is-open', 'is-opening');
  }

  rotateTo(x, y) {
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
      if (event.button !== 0 || event.target.closest?.('[data-item]')) return;
      this.#drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: { ...this.#rotation }, moved: false };
    }, { signal });
    this.element.addEventListener('pointermove', event => {
      const drag = this.#drag;
      if (!drag || drag.id !== event.pointerId || this.#options.rotatable === false) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      if (!drag.moved) this.element.setPointerCapture?.(event.pointerId);
      drag.moved = true;
      this.element.classList.add('is-dragging');
      this.rotateTo(drag.start.x - dy * .25, drag.start.y + dx * .5);
    }, { signal });
    const end = event => {
      const drag = this.#drag;
      if (!drag || drag.id !== event.pointerId) return;
      this.#drag = null;
      this.element.classList.remove('is-dragging');
      if (!drag.moved && event.type === 'pointerup') this.#options.onActivate?.(event);
    };
    this.element.addEventListener('pointerup', end, { signal });
    this.element.addEventListener('pointercancel', end, { signal });
    // Bàn phím: Enter/Space trên dấu niêm mở thư; mũi tên xoay.
    this.#sealHolder.addEventListener('click', event => { if (event.detail === 0) this.#options.onActivate?.(event); }, { signal });
    this.element.addEventListener('keydown', event => {
      const step = { ArrowLeft: [0, -15], ArrowRight: [0, 15], ArrowUp: [8, 0], ArrowDown: [-8, 0] }[event.key];
      if (!step || this.#options.rotatable === false) return;
      event.preventDefault();
      this.rotateTo(this.#rotation.x + step[0], this.#rotation.y + step[1]);
    }, { signal });
  }
}
