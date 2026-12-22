import { darken, html, lighten, mix, svg } from './paint.js';
import { ANIMAL_SKINS } from '../../../shared/card-studio/media/paper-prints.js';
import { renderSticker } from './sticker.js';
import { canvas, surface, BODY, gradient, insidePaper, W, H, FLAPS, flapSvg, POCKET_MOUTH, onFlap, renderSeal, pocketSvg } from '../../../shared/card-studio/render/envelope-art.js';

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
    return {
      inside: layer('.cs-env__inside'),
      pocket: layer('.cs-env__pocket', ':scope > .cs-env__stickers'),
      flap: layer('.cs-env__flap-out'),
      seal: layer('.cs-env__seal'),
    };
  }

  // Cố định phép chiếu khi bắt đầu kéo để cử động con trỏ khớp với góc xoay phong thư.
  itemDragProjection() {
    const svg = this.body.querySelector('.cs-env__inside > svg');
    const projection = svg.getScreenCTM();
    if (!projection || Math.abs(projection.a * projection.d - projection.b * projection.c) < 1e-6) return null;
    return {
      inverse: projection.inverse(),
      sx: this.body.clientWidth / svg.viewBox.baseVal.width,
      sy: this.body.clientHeight / svg.viewBox.baseVal.height,
    };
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
    const pocket = face('cs-env__pocket', pocketSvg(design.envelope, this.#options.closeOnEdge, assetUrl));
    const [topEdge, ...edgesAroundBody] = edges(design.envelope.color);
    this.#topEdge = topEdge;
    this.body.replaceChildren(backFace(design, recipient, assetUrl), insideFace(design, assetUrl), this.items, pocket, stickers, this.#flap,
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
export { FLAPS } from '../../../shared/card-studio/render/envelope-art.js';
export { onFlap } from '../../../shared/card-studio/render/envelope-art.js';
export { ENVELOPE_POCKET_PATHS } from '../../../shared/card-studio/render/envelope-art.js';
export { pocketSvg } from '../../../shared/card-studio/render/envelope-art.js';
export { flapSvg } from '../../../shared/card-studio/render/envelope-art.js';
export { SEAL_MARKS } from '../../../shared/card-studio/render/envelope-art.js';
export { MOMEVIA_MARK } from '../../../shared/card-studio/render/envelope-art.js';
export { renderSeal } from '../../../shared/card-studio/render/envelope-art.js';
