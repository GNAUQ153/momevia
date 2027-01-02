import { darken, html, lighten, mix, svg } from './paint.js';
import { ANIMAL_SKINS } from '../../../shared/card-studio/media/paper-prints.js';
import { packagingColors, packagingPreset } from '../../../shared/card-studio/packaging.js';
import { envelopeSurfaceStickers } from '../../../shared/card-studio/templates.js';
import { t } from '../../../core/i18n.js';
import { redPacketControl, redPacketFaces } from './red-packet.js';
import { PackageView } from './packaging.js';
import { packageProfile } from './package-profile.js';
import { setSpreadSide } from './package-layout.js';
import { renderSticker } from './sticker.js';
import { canvas, surface, BODY, gradient, insidePaper, W, H, FLAPS, flapSvg, POCKET_MOUTH, onFlap, renderSeal, pocketSvg } from '../../../shared/card-studio/render/envelope-art.js';

const flapPose = angle => `translateZ(${3.5 - angle / 180 * 7}px) rotateX(${angle}deg)`;

function face(className, ...children) {
  const node = html('div', `cs-env__face ${className}`);
  node.append(...children);
  return node;
}

function backFace(design, recipient, assetUrl) {
  const { root, defs } = canvas();
  const envelope = design.envelope;
  const { color } = envelope;
  root.append(
    ...surface(defs, svg('path', { d: BODY }), envelope,
      gradient(defs, [0, 0, .68, 1], [[0, lighten(color, .24), .28], [.53, color, 0], [1, darken(color, .30), .48]]),
      null, undefined, assetUrl));
  const ink = mix(envelope.color, '#1d1720', .78);
  if (Object.hasOwn(ANIMAL_SKINS, envelope.pattern) || (envelope.assetId && envelope.imageOpacity !== 0 && recipient)) {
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

function insideFace(design, assetUrl) {
  const { root, defs } = canvas();
  root.setAttribute('class', 'cs-env__inside-folded');
  root.append(...insidePaper(defs, design, { body: true, assetUrl }));
  const flat = canvas();
  flat.root.setAttribute('class', 'cs-env__inside-flat');
  flat.root.append(...insidePaper(flat.defs, design, { body: true, flap: true, assetUrl }));
  return face('cs-env__inside', root, flat.root);
}

// Trên mặt trong, tâm dùng tọa độ tương đối của tờ giấy. Chiều cao theo tỉ lệ
// gốc của sticker để đổi từ hộp ngang sang ngăn kéo dọc vẫn giữ đúng hình.
export function placeEnvelopeSticker(node, model) {
  const inside = model.surface === 'inside';
  const x = inside ? model.x + model.width / 2 : model.x;
  const y = inside ? model.y + model.height / 2 : model.y;
  if (inside) setSpreadSide(node, x / W);
  Object.assign(node.style, {
    left: `${x / W * 100}%`, top: `${y / H * 100}%`,
    width: `${model.width / W * 100}%`,
    height: inside ? 'auto' : `${model.height / H * 100}%`,
    aspectRatio: inside ? `${model.width} / ${model.height}` : '',
    transform: model.rotation ? `rotate(${model.rotation}deg)` : '',
  });
}

// Các nắp hộp, bìa sổ, nếp gói và cánh thiệp quay lưng khi mở.
export function exteriorExposed(kind) {
  return !kind || kind === 'drawer' || kind === 'scroll';
}

function stickerLayer(models, assetUrl) {
  const layer = html('div', 'cs-env__stickers');
  for (const model of models) {
    const node = html('div', 'cs-env__sticker');
    node.dataset.elementId = model.id;
    placeEnvelopeSticker(node, model);
    const art = renderSticker(model.props.sticker, model.props, assetUrl);
    if (art) node.append(art);
    layer.append(node);
  }
  return layer;
}

function flapFaces(design, stickers, assetUrl) {
  const flap = FLAPS[design.envelope.shape] ?? FLAPS.classic;
  const outer = flapSvg(design.envelope, assetUrl);
  const inner = canvas();
  inner.root.append(
    // The home demo uses the flap outline as its click target after the paper settles.
    svg('path', { d: flap.d, fill: 'transparent', class: 'cs-env__close-edge' }),
    svg('g', { transform: `translate(${W} 0) scale(-1 -1)` },
      ...insidePaper(inner.defs, design, { flap: true, assetUrl })));
  const node = html('div', 'cs-env__flap');
  node.append(face('cs-env__flap-out', outer, stickerLayer(stickers, assetUrl)), face('cs-env__flap-in', inner.root));
  return { node, seal: flap.seal };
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
  #shellKey = null;
  #options;
  element;
  // Mặt phẳng xoay mà Studio đo khi thu phóng, đặt nhãn dán và kéo vật phẩm.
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
  #package;
  #paperProfile;
  #packageVelocity = 0;
  #packetControls = null;
  #packetDecals = null;

  /**
   * @param {{ onActivate?: (event: Event) => void, onPacketAction?: (button: HTMLButtonElement) => void, onClose?: () => void, onPackageClose?: (velocity: number) => boolean, closeLabel?: string, closeOnEdge?: boolean, rotatable?: boolean, signal?: AbortSignal, label?: string, staticOpen?: boolean }} options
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

  get packageOpening() { return this.#package?.opening; }

  // Xuất từng lớp độc lập để việc nhúng ảnh và kiểu chữ không làm thay đổi phong thư.
  clonePrintLayers() {
    const layer = (...selectors) => {
      const copy = html('div', 'cs-env');
      for (const selector of selectors) {
        const source = this.body.querySelector(selector);
        if (source) copy.append(source.cloneNode(true));
      }
      return copy;
    };
    if (this.#package) {
      const pocket = layer('.cs-package');
      pocket.querySelector('.cs-env__stickers--inside')?.remove();
      return { inside: layer(), pocket, flap: layer(), seal: layer() };
    }
    return {
      inside: layer('.cs-env__inside'),
      pocket: layer('.cs-env__pocket', ':scope > .cs-env__stickers:not(.cs-env__stickers--inside), :scope > .cs-env__back > .cs-env__stickers'),
      flap: layer('.cs-env__flap-out'),
      seal: layer('.cs-env__seal'),
    };
  }

  // Cố định phép chiếu khi bắt đầu kéo để cử động con trỏ khớp với góc xoay phong thư.
  itemDragProjection() {
    // Đo tại ngăn chứa để tính cả tỷ lệ mở bìa sổ, góc nghiêng và mức thu phóng.
    const marker = this.#package && svg('svg', { width: 1, height: 1, 'aria-hidden': 'true' });
    if (marker) {
      marker.style.position = 'absolute';
      this.items.append(marker);
    }
    const plane = marker || this.body.querySelector('.cs-env__inside > svg');
    const projection = plane.getScreenCTM();
    marker?.remove();
    if (!projection || Math.abs(projection.a * projection.d - projection.b * projection.c) < 1e-6) return null;
    return {
      inverse: projection.inverse(),
      sx: marker ? 1 : this.body.clientWidth / plane.viewBox.baseVal.width,
      sy: marker ? 1 : this.body.clientHeight / plane.viewBox.baseVal.height,
    };
  }

  // Convert the SVG mouth to the inserts' coordinate system before CSS perspective is applied.
  get insertOrigin() {
    const [x, y] = this.#package?.opening.mouth ?? [POCKET_MOUTH.x / W, POCKET_MOUTH.y / H];
    return {
      x: this.body.clientWidth * x - this.items.offsetLeft,
      y: this.body.clientHeight * y - this.items.offsetTop,
    };
  }

  get rotation() {
    return { ...this.#rotation };
  }

  get mouthBounds() {
    const anchor = html('span');
    const [x, y] = this.#package?.opening.mouth ?? [POCKET_MOUTH.x / W, POCKET_MOUTH.y / H];
    anchor.style.position = 'absolute';
    anchor.style.left = (100 * x) + '%';
    anchor.style.top = (100 * y) + '%';
    this.body.append(anchor);
    const bounds = anchor.getBoundingClientRect();
    anchor.remove();
    return bounds;
  }

  // Sample the same opaque pocket paths that cover and hit-test the inserts.
  pocketLipAt(localX) {
    if (this.#package) return this.body.clientHeight * this.#package.opening.mouth[1];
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
    if (this.#package) return 0;
    return FLAPS[this.body.dataset.shape].depth(W / 2) * this.body.clientHeight / H;
  }

  render(design, { recipient = '', initials = '', assetUrl } = {}) {
    const packet = design.envelope.delivery === 'red-packet';
    const preset = packet ? null : packagingPreset(design.envelope.packaging);
    const shellKey = JSON.stringify([design.templateId, design.envelope.shape, design.envelope.packaging, packet]);
    const firstRender = this.#shellKey === null;
    const newShell = this.#shellKey !== null && this.#shellKey !== shellKey;
    this.#shellKey = shellKey;
    this.body.toggleAttribute('data-red-packet', packet);
    if (newShell) this.#faceFront();
    if (packet && (newShell || firstRender) && !this.#opened) this.rotateTo(0, 180);
    if (this.#package && !preset) {
      this.items.inert = false;
      this.items.removeAttribute('aria-hidden');
    }
    this.#package?.dispose();
    this.#paperProfile?.remove();
    this.#paperProfile = preset ? null : packageProfile(packet ? 'red-packet' : 'envelope', null, design.envelope.color);
    this.#package = preset ? new PackageView(preset, packagingColors(preset, design), (velocity, event) => {
      this.#packageVelocity = velocity;
      this.#options.onActivate?.(event);
    }, this.#options.onPackageClose) : null;
    this.#package?.reset(this.#opened);
    if (this.#package && this.#opened) this.body.classList.remove('is-opening');
    if (preset) this.body.dataset.packaging = preset.kind;
    else delete this.body.dataset.packaging;
    this.#lipHeights.clear();
    const visible = envelopeSurfaceStickers(design, Boolean(preset)).filter(model => !model.hidden);
    const flapStickers = this.#package || packet ? [] : visible.filter(model => onFlap(design.envelope.shape, model));
    const packetFaces = packet ? redPacketFaces(design, { recipient, assetUrl }) : null;
    const flap = packetFaces ? { node: packetFaces.flap, seal: .13 } : flapFaces(design, flapStickers, assetUrl);
    this.#flap = flap.node;
    if (this.#closeFlap) {
      const lining = this.#flap.querySelector('.cs-env__flap-in');
      lining.addEventListener('click', () => {
        if (!this.#closeFlap.hidden) this.#options.onClose();
      }, { signal: this.#options.signal });
    }
    this.#seal = packet ? null : renderSeal(design.seal, initials);
    this.#sealHolder.replaceChildren(...(this.#seal ? [this.#seal] : []));
    this.#sealHolder.className = this.#seal ? 'cs-env__seal' : 'cs-env__open-surface';
    this.#sealHolder.tabIndex = this.#opened || this.#package ? -1 : 0;
    this.#sealHolder.dataset.kind = design.seal.kind;
    this.#sealHolder.style.top = this.#seal ? `${flap.seal * 100}%` : '';
    const stickers = stickerLayer(visible.filter(model => !flapStickers.includes(model)), assetUrl);
    if (this.#package) this.#package.mountStickers(stickers);
    const pocket = packetFaces?.pocket ?? face('cs-env__pocket', pocketSvg(design.envelope, this.#options.closeOnEdge, assetUrl));
    const front = packetFaces?.front ?? backFace(design, recipient, assetUrl);
    const inside = packetFaces?.inside ?? insideFace(design, assetUrl);
    this.#packetDecals = packet ? { front, stickers } : null;
    const [topEdge, ...edgesAroundBody] = edges(design.envelope.color);
    this.#topEdge = topEdge;
    this.body.replaceChildren(front, inside, this.items, pocket,
      ...(this.#package ? [] : [stickers]), this.#flap,
      ...(packet ? [] : [this.#sealHolder]), ...(this.#closeFlap ? [this.#closeFlap] : []),
      ...(this.#opened ? [] : [topEdge]), ...edgesAroundBody, ...(this.#package ? [this.#package.art, this.#package.trigger] : []));
    this.#packetControls?.flip.remove();
    this.#packetControls?.open.remove();
    this.#packetControls = null;
    if (packet && !this.#options.staticOpen) {
      const flip = redPacketControl(t('cardStudio.delivery.flip'), 'flip', () => this.#turnPacket());
      const open = redPacketControl(t('cardStudio.delivery.open'), 'open', event => this.#options.onActivate?.(event));
      this.element.append(flip, open);
      this.#packetControls = { flip, open };
    }
    this.#package?.mountContents(this.items);
    this.items.querySelector(':scope > .cs-env__stickers--inside')?.remove();
    const innerModels = envelopeSurfaceStickers(design, Boolean(preset), true).filter(model => !model.hidden);
    // Cần cả vùng thả trống khi mặt ngoài và mặt trong cùng lộ ra.
    if (innerModels.length || exteriorExposed(preset?.kind)) {
      const layer = stickerLayer(innerModels, assetUrl);
      layer.classList.add('cs-env__stickers--inside');
      if (packet) layer.style.inset = packetFaces.insideStickerInset;
      const host = this.#package ? this.items : this.body;
      host.append(layer);
    }
    this.body.dataset.shape = design.envelope.shape;
    this.body.classList.toggle('is-open', this.#opened && !this.body.classList.contains('is-opening'));
    this.#apply();
    return this.element;
  }

  // Mở: niêm bung, nắp lật lên (kéo theo lớp lót), rồi Experience đưa vật phẩm lên.
  async open({ reducedMotion = false, compact = false, onFlapOpening } = {}) {
    if (this.#opened) return;
    if (this.element.dataset.side === 'back') this.#faceFront();
    if (this.#package) {
      const wrap = this.#package;
      this.#opened = true;
      this.body.classList.add('is-opening');
      onFlapOpening?.();
      const opened = await wrap.settle(1, this.#packageVelocity, reducedMotion);
      this.#packageVelocity = 0;
      if (!opened || wrap !== this.#package || !this.#opened) return;
      wrap.trigger.hidden = true;
      this.body.classList.remove('is-opening');
      this.body.classList.add('is-open');
      return;
    }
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
    this.#apply();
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
      const from = this.#packetControls ? this.#flap.style.transform : '';
      this.#flap.style.removeProperty('transform');
      const flap = this.#flap.animate([{ transform: from || flapPose(0) }, { transform: flapPose(180) }],
        { duration: from ? timing(360, 240) : timing(950, 570), easing: 'cubic-bezier(.45,.05,.2,1)', fill: 'forwards' });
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

  finishOpening() {
    if (this.element.dataset.side === 'back') this.#faceFront();
    const opening = this.#openingMotion;
    this.#openingMotion = null;
    opening?.forEach(motion => motion.cancel());
    this.#sealReturn?.cancel();
    this.#sealReturn = null;
    this.#clearPresentation();
    this.#package?.reset(true);
    this.#packageVelocity = 0;
    this.#opened = true;
    this.#topEdge?.remove();
    this.#sealHolder.tabIndex = -1;
    this.body.classList.remove('is-opening', 'is-folding');
    this.body.classList.add('is-open');
    this.#apply();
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
    if (this.#closeFlap) this.#closeFlap.hidden = Boolean(this.#package);
    this.element.toggleAttribute('data-close-on-edge', !this.#package && Boolean(this.#options.closeOnEdge));
    // The landing demo closes with its button, leaving the flap out of the insert hit area.
    this.element.toggleAttribute('data-swipe-flap', !this.#package && !this.#closeFlap && Boolean(this.#options.onClose));
  }

  disableClose() {
    if (this.#closeFlap) this.#closeFlap.hidden = true;
    this.element.removeAttribute('data-close-on-edge');
    this.element.removeAttribute('data-swipe-flap');
  }

  // Nắp chỉ gập lại sau khi các vật phẩm đã thu vào trong.
  setPackageCloseEdges(enabled) {
    this.#package?.setCloseEdges(enabled);
  }

  async foldClosed(reducedMotion, velocity = 0) {
    this.disableClose();
    if (this.#package) {
      const wrap = this.#package;
      if (!await wrap.settle(0, velocity, reducedMotion) || wrap !== this.#package) return;
      this.close();
      if (this.element.dataset.side === 'back') {
        this.element.tabIndex = -1;
        this.element.focus({ preventScroll: true });
      } else wrap.trigger.focus({ preventScroll: true });
      return;
    }
    if (!reducedMotion) {
      const from = this.#flap.style.transform || flapPose(180);
      this.body.classList.add('is-folding');
      const flap = this.#flap.animate([
        { transform: from },
        { transform: flapPose(0) },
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
    (this.#packetControls?.flip ?? this.#sealHolder).focus({ preventScroll: true });
  }

  // Đóng lại ngay (Studio dùng để quay về trạng thái ban đầu).
  close({ animateSeal = false } = {}) {
    const reseal = !this.#package && animateSeal && this.#seal && this.#opened && !globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let startPose = { opacity: 0, transform: 'translate(-50%, -50%) translateZ(6px) scale(.97)' };
    if (reseal && this.#openingMotion && this.#sealHolder.isConnected) {
      const visible = getComputedStyle(this.#sealHolder);
      if (Number(visible.opacity) > 0) startPose = { opacity: visible.opacity, transform: visible.transform };
    }
    this.#opened = false;
    this.#package?.reset(false);
    this.#packageVelocity = 0;
    const opening = this.#openingMotion;
    this.#openingMotion = null;
    opening?.forEach(motion => motion.cancel());
    const folding = this.#foldMotion;
    this.#foldMotion = null;
    folding?.cancel();
    this.#clearPresentation();
    if (this.#topEdge && !this.#topEdge.parentNode) this.body.append(this.#topEdge);
    this.disableClose();
    this.#sealHolder.tabIndex = this.#package ? -1 : 0;
    this.#flap?.style.removeProperty('transform');
    if (this.#packetControls) this.rotateTo(0, 180);
    this.body.classList.remove('is-open', 'is-opening', 'is-folding');
    if (reseal) {
      // Keep the mark centered on the seam as it settles. The closed CSS pose owns the final frame.
      this.#sealReturn = this.#sealHolder.animate([startPose,
        { opacity: 1, transform: 'translate(-50%, -50%) translateZ(6px)' }],
        { duration: 220, easing: 'ease-out' });
    }
  }

  #turnPacket() {
    if (!this.#packetControls || this.#opened) return;
    this.rotateTo(0, 0);
    this.#packetControls.open.focus({ preventScroll: true });
  }

  #faceFront() {
    const drag = this.#drag;
    this.#drag = null;
    if (drag && this.element.hasPointerCapture(drag.id)) this.element.releasePointerCapture(drag.id);
    this.element.classList.remove('is-dragging');
    this.element.setAttribute('data-reorienting', '');
    this.rotateTo(0, 0);
    // Commit the front pose before re-enabling animated rotation for the next gesture.
    void this.body.offsetWidth;
    this.element.removeAttribute('data-reorienting');
  }

  rotateTo(x, y) {
    this.#clearPresentation();
    this.#rotation = { x: Math.max(-28, Math.min(28, x)), y: ((y % 360) + 360) % 360 };
    this.#apply();
  }

  #apply() {
    this.body.style.transform = `rotateX(${this.#rotation.x}deg) rotateY(${this.#rotation.y}deg)`;
    this.#shadow.style.scale = `${Math.max(.18, Math.abs(Math.cos(this.#rotation.y * Math.PI / 180)))} 1`;
    const back = this.#rotation.y > 90 && this.#rotation.y < 270;
    this.element.dataset.side = back ? 'back' : 'front';
    this.#paperProfile?.update(this.element, this.#rotation, 0);
    // Một lớp hình dán duy nhất đi theo mặt bao đang chỉnh, kể cả khi đổi góc nhìn.
    if (this.#packetDecals) {
      const { front, stickers } = this.#packetDecals;
      const host = back ? front : this.body;
      if (stickers.parentElement !== host) {
        for (const sticker of stickers.children) {
          if (back) sticker.dataset.stickerCopyId = sticker.dataset.elementId;
          else delete sticker.dataset.stickerCopyId;
        }
        host.append(stickers);
      }
    }
    if (this.#packetControls) {
      this.#packetControls.flip.hidden = this.#opened || !back;
      this.#packetControls.open.hidden = this.#opened || back;
      if (!this.#opened) this.#options.onPacketAction?.(back ? this.#packetControls.flip : this.#packetControls.open);
    }
    if (this.#package) {
      this.#package.orient(this.element, this.#rotation);
      this.#package.trigger.tabIndex = back ? -1 : 0;
      if (back) this.#package.trigger.setAttribute('aria-hidden', 'true');
      else this.#package.trigger.removeAttribute('aria-hidden');
    }
    // Lật mặt sau: chuyển tiêu điểm khỏi các vật phẩm và tiếp tục xoay bằng phím.
    const focused = this.element.ownerDocument.activeElement;
    if (back && (focused === this.#package?.trigger || this.items.contains(focused))) {
      this.element.tabIndex = -1;
      this.element.focus({ preventScroll: true });
    }
    this.items.inert = back;
    this.items.toggleAttribute('data-blank-backs', back && !this.#package);
    if (back) this.items.setAttribute('aria-hidden', 'true');
    else this.items.removeAttribute('aria-hidden');
  }

  // Kéo ngang xoay quanh trục đứng (360°), kéo dọc nghiêng nhẹ; nhấn không kéo là "mở".
  #bind() {
    const signal = this.#options.signal;
    this.element.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || event.target.closest?.('[data-item], .cs-env__close-flap, .cs-package__trigger, .cs-package__close-edge, video')) return;
      const close = this.element.hasAttribute('data-close-on-edge') && Boolean(event.target.closest?.('.cs-env__close-edge'));
      const flap = this.element.hasAttribute('data-swipe-flap') && Boolean(event.target.closest?.('.cs-env__flap .cs-env__close-edge'));
      const lift = this.#packetControls && event.target === this.#packetControls.open;
      this.#drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: { ...this.#rotation }, moved: false, close,
        started: event.timeStamp, lift, flap: flap || lift ? this.#flap : null,
        travel: lift ? Math.max(44, event.target.offsetHeight * 1.5) : flap ? Math.max(44, this.body.clientHeight * .34) : 0, fold: 0 };
      this.element.setPointerCapture(event.pointerId);
    }, { signal });
    this.element.addEventListener('pointermove', event => {
      const drag = this.#drag;
      if (!drag || drag.id !== event.pointerId || this.#options.rotatable === false || this.#presentation) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      drag.moved = true;
      if (drag.flap) {
        drag.fold = Math.max(0, Math.min(1, (drag.lift ? -dy : dy) / drag.travel));
        if (drag.lift) {
          drag.flap.style.transform = flapPose(165 * drag.fold);
          return;
        }
        // Keep the flap above the inserts until they begin to tuck inside.
        drag.flap.style.transform = flapPose(180 - 76 * drag.fold);
        return;
      }
      this.element.classList.add('is-dragging');
      const spin = this.#packetControls ? 220 / Math.max(104, this.body.clientWidth) : .5;
      this.rotateTo(drag.start.x - dy * .25, drag.start.y + dx * spin);
    }, { signal });
    const end = event => {
      const drag = this.#drag;
      if (!drag || drag.id !== event.pointerId) return;
      this.#drag = null;
      this.element.classList.remove('is-dragging');
      const released = event.type === 'pointerup';
      const elapsed = Math.max(1, event.timeStamp - drag.started);
      if (drag.lift && (drag.flap !== this.#flap || this.#opened)) return;
      if (drag.flap && (drag.moved || drag.lift)) {
        const lift = !drag.moved || drag.fold >= .4 || (drag.fold > .18 && (drag.y - event.clientY) / elapsed > .5);
        if (drag.lift && released && lift) this.#options.onActivate?.(event);
        else if (!drag.lift && drag.flap === this.#flap && released && drag.fold >= .48) this.#options.onClose?.();
        else {
          const from = drag.flap.style.transform;
          drag.flap.style.removeProperty('transform');
          if (from && !globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            drag.flap.animate([{ transform: from }, { transform: flapPose(drag.lift ? 0 : 180) }], { duration: 180, easing: 'ease-out' });
          }
        }
        return;
      }
      if (this.#packetControls && !this.#opened) {
        if (!released) this.rotateTo(drag.start.x, drag.start.y);
        else if (drag.moved) {
          const dx = Math.abs(event.clientX - drag.x);
          const flick = dx > this.body.clientWidth * .18 && dx > Math.abs(event.clientY - drag.y) && dx / elapsed > .5;
          const startedBack = drag.start.y > 90 && drag.start.y < 270;
          const back = flick ? !startedBack : this.element.dataset.side === 'back';
          this.rotateTo(0, back ? 180 : 0);
        } else if (this.element.dataset.side === 'back') this.#turnPacket();
        return;
      }
      if (drag.moved || event.type !== 'pointerup') return;
      if (drag.close) {
        const hit = this.element.ownerDocument.elementFromPoint(event.clientX, event.clientY);
        if (this.element.hasAttribute('data-close-on-edge') && this.element.contains(hit) && hit?.closest('.cs-env__close-edge')) {
          this.#options.onClose?.();
        }
      } else if (!this.#package && (!this.#packetControls || this.#opened)) this.#options.onActivate?.(event);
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
export { FLAPS } from '../../../shared/card-studio/render/envelope-art.js';
export { onFlap } from '../../../shared/card-studio/render/envelope-art.js';
export { ENVELOPE_POCKET_PATHS } from '../../../shared/card-studio/render/envelope-art.js';
export { pocketSvg } from '../../../shared/card-studio/render/envelope-art.js';
export { flapSvg } from '../../../shared/card-studio/render/envelope-art.js';
export { SEAL_MARKS } from '../../../shared/card-studio/render/envelope-art.js';
export { MOMEVIA_MARK } from '../../../shared/card-studio/render/envelope-art.js';
export { renderSeal } from '../../../shared/card-studio/render/envelope-art.js';
