import { t } from '../../../core/i18n.js';
import { PACKAGING_OPENINGS } from '../../../shared/card-studio/packaging.js';
import { html } from './paint.js';
import { mountScrollDepth, paintScrollDepth } from './scroll-depth.js';
import { packageProfile } from './package-profile.js';

const PARTS = {
  box: ['base', 'lid', 'ribbon-v', 'ribbon-loose', 'bow', 'tail-left', 'tail-right', 'loop-left', 'loop-right', 'knot'],
  drawer: ['base', 'tray', 'sleeve', 'handle', 'trim'],
  parcel: ['base', 'left', 'right', 'flap', 'seam', 'strip', 'peel'],
  scroll: ['base', 'roll', 'tie'],
  book: ['base', 'pages', 'spine', 'cover', 'ribbon'],
  gatefold: ['base', 'left', 'right', 'stamp'],
};

const STICKER_PART = { box: 'lid', drawer: 'sleeve', parcel: 'flap', scroll: 'roll', book: 'cover', gatefold: 'right' };
const CLOSE_EDGES = {
  box: [['lid', 'bottom']],
  drawer: [['tray', 'inline-end'], ['handle', 'full']],
  scroll: [['roll', 'full']],
  book: [['cover', 'inline-end']],
  gatefold: [['left', 'inline-end', 1], ['right', 'inline-start', -1]],
};

const after = (progress, start) => Math.max(0, (progress - start) / (1 - start));
const between = (progress, start, end) => Math.max(0, Math.min(1, (progress - start) / (end - start)));
const TEAR_START = .04;
const TEAR_END = .82;
const BOX_LID_START = .54;
const BOX_RIBBON_STATIONS = Array.from({ length: 21 }, (_, index) => index / 20);
const BOX_RIBBON_TOP = 38;
const BOX_ASPECT = 1.5;
const SCROLL_TRAVEL = PACKAGING_OPENINGS.scroll.travel * 200 / 3;
const drawerDistance = progress => Math.min(1, progress) * PACKAGING_OPENINGS.drawer.travel * 100;
const drawerTransform = progress => `translateX(${drawerDistance(progress)}cqw)`;

function scrollDistance(progress) {
  return Math.min(1, progress) * SCROLL_TRAVEL;
}

function looseRibbon(slip) {
  const top = 35 - 70 * slip;
  const bottom = 90 - 85 * slip;
  const pull = 8 + 8 * Math.sin(Math.PI * slip);
  const center = BOX_RIBBON_STATIONS.map(t => [
    50 + pull * (1 - t) ** 2 * Math.cos(t * Math.PI * 2) + 3 * slip * t,
    top + (bottom - top) * t,
  ]);
  const point = (x, y) => `${x.toFixed(2)}% ${((y + BOX_RIBBON_TOP) / (1 + BOX_RIBBON_TOP / 100)).toFixed(2)}%`;
  // Measure the band width across its bend in the box's 3:2 coordinate space.
  const edges = center.map(([x, y], index) => {
    const [priorX, priorY] = center[Math.max(0, index - 1)];
    const [nextX, nextY] = center[Math.min(center.length - 1, index + 1)];
    const dx = (nextX - priorX) * BOX_ASPECT;
    const dy = nextY - priorY;
    const halfWidth = 3.9 - .8 * Math.sin(Math.PI * BOX_RIBBON_STATIONS[index]);
    const width = halfWidth / Math.hypot(dx, dy);
    return [point(x - dy * width, y + dx * width * BOX_ASPECT), point(x + dy * width, y - dx * width * BOX_ASPECT)];
  });
  return `polygon(${[
    ...edges.map(([edge]) => edge),
    ...edges.slice().reverse().map(([, edge]) => edge),
    point(center[1][0], center[1][1]),
  ].join(',')})`;
}

const MOVEMENT = {
  box(p) {
    const loosen = between(p, .02, .23);
    const slip = between(p, .14, BOX_LID_START);
    const release = between(p, .13, .23);
    const lid = between(p, BOX_LID_START, 1);
    const freeRibbon = release * (1 - between(slip, .82, 1));
    return {
      lid: [`rotateX(${127 * lid}deg)`],
      'ribbon-v': ['', 1 - release],
      'ribbon-loose': ['', freeRibbon, freeRibbon ? looseRibbon(slip) : undefined],
      bow: [`translateY(${-2 * loosen}cqw)`, 1 - release],
      'tail-right': [`rotate(${-39 - 14 * loosen}deg) scaleX(${1 + .1 * loosen})`],
      'tail-left': [`rotate(${-19 - 10 * loosen}deg) scaleX(${1 + .07 * loosen})`],
      'loop-left': [`rotate(${-9 + 16 * loosen}deg) scale(${1 - .48 * loosen}, ${1 - .27 * loosen})`],
      'loop-right': [`rotate(${10 - 21 * loosen}deg) scale(${1 - .56 * loosen}, ${1 - .27 * loosen})`],
      knot: [`rotate(${12 * loosen}deg) scale(${1 - .32 * loosen})`],
    };
  },
  drawer(p) {
    // The sleeve stays still. The attached handle travels exactly with the tray.
    const pull = drawerTransform(p);
    return { tray: [pull], handle: [pull] };
  },
  parcel(p, _fade, tear) {
    const flap = between(p, TEAR_END + .02, 1);
    const detach = between(p, TEAR_END, .94);
    return {
      flap: [`rotateX(${147 * flap}deg)`],
      seam: ['', 1 - flap],
      strip: ['', Number(tear < 1), `inset(0 0 0 ${tear * 100}%)`],
      peel: [`translate(${70 * tear + 10 * detach}cqw, ${-1.3 * tear - 9 * detach}cqw) rotate(${-5 - 10 * tear - 24 * detach}deg) scaleX(${.56 + .44 * tear})`, 1 - detach],
    };
  },
  scroll(p, fade) {
    const distance = scrollDistance(p);
    return {
      base: [`translateY(${distance - SCROLL_TRAVEL}cqw)`],
      roll: [`translateY(${distance}cqw) scaleY(${1 - .24 * p})`],
      tie: [`translate(${16 * p}cqw, ${distance - 8 * p}cqw) rotate(${28 * p}deg)`, String(Math.max(0, 2 * fade - 1))],
    };
  },
  book(p) {
    return { cover: [`rotateY(${-180 * Math.min(p, 1)}deg)`] };
  },
  gatefold(p, fade) {
    const hinge = after(p, .10);
    const left = [`rotateY(${-104 * hinge}deg)`], right = [`rotateY(${104 * hinge}deg)`];
    return { left, right, stamp: [`translate(${11 * p}cqw, ${5 * p}cqw) rotate(${26 * p}deg)`, fade] };
  },
};

export function colourPackage(art, colors) {
  art.style.setProperty('--pack-paper', colors[0]);
  art.style.setProperty('--pack-shade', colors[1]);
  art.style.setProperty('--pack-accent', colors[2]);
  art.style.setProperty('--pack-lining', colors[3]);
  art.style.setProperty('--pack-light', colors[4]);
}

function paintPose(art, parts, kind, progress, tear = 0) {
  const p = Math.max(0, Math.min(1.12, progress));
  if (kind === 'box' || kind === 'book' || kind === 'drawer') art.toggleAttribute('data-closed', p === 0);
  const fade = String(Math.max(0, 1 - p * 1.28));
  const poses = MOVEMENT[kind](p, fade, tear);
  if (kind === 'book') {
    const open = Math.min(1, p);
    if (art.hasAttribute('data-flat-renderer')) art.toggleAttribute('data-cover-turned', open > .5);
    art.style.translate = `${-17 * (1 - open) + 2 * open}% 0`;
    art.style.scale = String(1 + .24 * open);
    art.style.setProperty('--page-turn', (1 - open) * 180 + 'deg');
  }
  for (const [key, part] of Object.entries(parts)) {
    const [transform = '', opacity = 1, clip] = poses[key] ?? [];
    part.style.transform = transform;
    part.style.opacity = String(opacity);
    if (clip) part.style.clipPath = clip;
  }
  if (kind === 'scroll') {
    // Translate the clip and counter-translate the sheet, leaving its grain and printing at rest.
    parts.base.firstElementChild.style.transform = `translateY(${SCROLL_TRAVEL - scrollDistance(p)}cqw)`;
    paintScrollDepth(parts, p);
  }
}

// Each wall belongs to its moving face. It shares that face's hinge or slide
// without a second animation clock. The right end of the sleeve stays open.
function walls(face, sides = ['left', 'right', 'top', 'bottom']) {
  face.classList.add('cs-pack-depth');
  for (const side of sides) {
    const wall = html('span', 'cs-pack-depth__wall');
    wall.dataset.wall = side;
    face.append(wall);
  }
}

function mountDepth(art, parts, kind) {
  if (kind === 'drawer') {
    walls(parts.base, ['left', 'top', 'bottom']);
    walls(parts.tray);
  }
  if (kind === 'box') {
    walls(parts.base);
    walls(parts.lid);
  }
  if (kind === 'book') {
    walls(parts.base);
    walls(parts.pages);
    walls(parts.spine, ['left']);
    walls(parts.cover);
  }
  if (kind === 'parcel' || kind === 'gatefold') walls(parts.base);
  if (kind === 'scroll') mountScrollDepth(art, parts);
}

export function packageArtwork(preset, colors = preset.colors) {
  const art = html('div', `cs-package cs-package--${preset.kind}`);
  colourPackage(art, colors);
  const parts = Object.fromEntries(PARTS[preset.kind].map(name => [name, html('span', `cs-package__part cs-package__${name}`)]));
  if (preset.kind === 'scroll') parts.base.append(html('span', 'cs-package__parchment'));
  // Tờ giấy trong cuộn thư chứa các nút mở vật phẩm.
  for (const part of Object.values(parts)) {
    if (preset.kind !== 'scroll' || part !== parts.base) part.setAttribute('aria-hidden', 'true');
  }
  const nested = preset.kind === 'box' ? PARTS.box.slice(PARTS.box.indexOf('bow') + 1) : [];
  for (const [name, part] of Object.entries(parts)) {
    if (name === 'ribbon-loose') art.append(html('span', 'cs-package__ribbon-cast', part));
    else (nested.includes(name) ? parts.bow : art).append(part);
  }
  paintPose(art, parts, preset.kind, 0);
  return { art, parts };
}

export class PackageView {
  #profile;
  #view;
  #kind;
  #parts;
  #contents;
  #prompt;
  #progress = 0;
  #tear = 0;
  #release;
  #gesture;
  #tracking = 0;
  #nextProgress;
  #ignoreClick = false;
  #events = new AbortController();
  #closeEdges = [];
  art;
  trigger;

  constructor(preset, colors, activate, close) {
    this.#kind = preset.kind;
    const { art, parts } = packageArtwork(preset, colors);
    mountDepth(art, parts, this.#kind);
    this.#profile = packageProfile(this.#kind, art);
    this.art = art;
    this.#parts = parts;
    const label = t(`cardStudio.packaging.open.${preset.kind}`);
    this.#prompt = html('span', 'cs-package__prompt', label);
    this.trigger = html('button', 'cs-package__trigger', this.#prompt);
    this.trigger.type = 'button';
    this.trigger.setAttribute('aria-label', t('cardStudio.packaging.openOrTap', { gesture: label }));
    this.trigger.dataset.axis = this.opening.axis;
    this.#bind(this.trigger, 1, this.opening.direction, activate);
    if (close) {
      for (const [part, edge, direction = -this.opening.direction] of CLOSE_EDGES[this.#kind] ?? []) {
        const target = html('span', 'cs-package__close-edge');
        target.dataset.edge = edge;
        target.hidden = true;
        parts[part].append(target);
        this.#closeEdges.push(target);
        this.#bind(target, 0, direction, close);
      }
    }
    this.reset(false);
  }

  get opening() { return PACKAGING_OPENINGS[this.#kind]; }

  orient(stage, rotation) {
    if (!this.#profile) return;
    this.#view = { stage, rotation };
    this.#profile.update(stage, rotation, this.#progress);
  }

  mountStickers(layer) {
    layer.classList.add('cs-package__decals');
    this.#parts[STICKER_PART[this.#kind]].append(layer);
  }

  setCloseEdges(enabled) {
    for (const edge of this.#closeEdges) edge.hidden = !enabled;
  }

  mountContents(node) {
    const [left, top, width, height] = this.opening.well;
    Object.assign(node.style, { inset: 'auto', left: `${left * 100}%`, top: `${top * 100}%`,
      width: `${width * 100}%`, height: `${height * 100}%` });
    node.classList.add('cs-package__contents');
    this.#contents = node;
    const holder = this.#kind === 'scroll' ? this.#parts.base.firstElementChild : this.art;
    holder.append(node);
    this.#draw(this.#progress);
  }

  releaseContents() {
    const node = this.#contents;
    if (!node) return;
    node.classList.remove('cs-package__contents');
    for (const property of ['inset', 'left', 'top', 'width', 'height', 'opacity', 'transform', 'clip-path']) node.style.removeProperty(property);
    this.#contents = null;
  }

  #draw(progress) {
    const p = Math.max(0, Math.min(1.12, progress));
    this.#progress = p;
    if (this.#view && this.#view.rotation.y % 180) this.#profile.update(this.#view.stage, this.#view.rotation, p);
    if (this.#kind === 'parcel') this.#tear = Math.max(this.#tear, between(p, TEAR_START, TEAR_END));
    paintPose(this.art, this.#parts, this.#kind, p, this.#tear);
    if (this.#kind === 'scroll') {
      const offset = scrollDistance(p) - 1.92 * p;
      this.#prompt.style.translate = `0 calc(var(--env-width, min(540px, 82vw)) * ${offset / 100})`;
      this.#prompt.style.opacity = String(Math.max(0, 1 - after(p, .76)));
    } else if (this.#kind === 'drawer') {
      this.#prompt.style.translate = `calc(var(--env-width, min(540px, 82vw)) * ${drawerDistance(p) / 200}) 0`;
      this.#prompt.style.opacity = String(Math.max(0, 1 - after(p, .76)));
    }
    if (this.#contents) {
      const start = { box: .54, gatefold: .12 }[this.#kind];
      this.#contents.style.opacity = start === undefined ? '1' : String(Math.min(1, after(p, start) * 2));
      if (this.#kind === 'parcel') {
        const opening = between(p, TEAR_END + .06, .99);
        this.#contents.style.clipPath = opening === 1 ? 'none' : `inset(${100 * (1 - opening)}% 0 0)`;
      }
      if (this.#kind === 'drawer') this.#contents.style.transform = drawerTransform(p);
    }
  }

  #stop() {
    this.#release?.stop();
  }

  #flushTracking() {
    if (!this.#tracking) return;
    globalThis.cancelAnimationFrame(this.#tracking);
    this.#tracking = 0;
    this.#draw(this.#nextProgress);
  }

  reset(open) {
    this.#stop();
    this.#flushTracking();
    const gesture = this.#gesture;
    this.#gesture = null;
    if (gesture?.node.hasPointerCapture(gesture.id)) gesture.node.releasePointerCapture(gesture.id);
    this.setCloseEdges(false);
    this.trigger.hidden = open;
    this.#tear = Number(open);
    this.#draw(open ? 1 : 0);
  }

  settle(target, velocity = 0, instant = false) {
    this.#stop();
    const preference = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
    const from = this.#kind === 'drawer' ? Math.min(1, this.#progress) : this.#progress;
    const distance = target - from;
    if (instant || preference.matches || Math.abs(distance) < .001) {
      this.#draw(target);
      return Promise.resolve(true);
    }
    // Rút ngắn phần đường còn lại khi thả tay. Cùng một đường cong cho kéo và bấm,
    // tiếp nối vận tốc theo hướng đích và dừng hẳn tại mép.
    const duration = (target ? 540 : 410) * Math.max(.28, Math.sqrt(Math.abs(distance)));
    const slope = Math.max(0, Math.min(2.5, velocity * duration / (1000 * distance)));
    return new Promise(resolve => {
      let frame;
      const animations = [];
      const finish = completed => {
        if (this.#release !== release) return;
        this.#release = null;
        preference.removeEventListener('change', complete);
        if (frame) globalThis.cancelAnimationFrame(frame);
        if (completed) this.#draw(target);
        for (const animation of animations) animation.cancel();
        resolve(completed);
      };
      const complete = () => finish(true);
      const release = { stop: () => {
        // Chạm lại khi ngăn đang trượt về: bắt đầu từ đúng vị trí nhìn thấy.
        const progress = animations[0]?.effect.getComputedTiming().progress;
        if (progress != null) this.#draw(from + distance * progress);
        finish(false);
      } };
      this.#release = release;
      preference.addEventListener('change', complete);
      if (this.#kind === 'drawer' && this.#contents && this.art.animate) {
        // Khay, tay nắm và toàn bộ ngăn dùng cùng đồng hồ của trình duyệt.
        // Tránh ghi lại style của ba lớp ở mỗi khung hình khi Studio đang bận.
        this.art.removeAttribute('data-closed');
        const frames = [from, target].map(p => ({ transform: drawerTransform(p) }));
        const options = { duration, easing: `cubic-bezier(.333333,${slope / 3},.666667,1)`, fill: 'both' };
        for (const node of [this.#parts.tray, this.#parts.handle, this.#contents]) {
          animations.push(node.animate(frames, options));
        }
        Promise.all(animations.map(animation => animation.finished)).then(complete, () => finish(false));
        return;
      }
      const start = globalThis.performance.now();
      const tick = now => {
        const t = Math.max(0, (now - start) / duration);
        if (t >= 1) return complete();
        const progress = t * t * (3 - 2 * t) + slope * t * (1 - t) ** 2;
        this.#draw(from + distance * progress);
        frame = globalThis.requestAnimationFrame(tick);
      };
      frame = globalThis.requestAnimationFrame(tick);
    });
  }

  #bind(node, target, direction, activate) {
    const { signal } = this.#events;
    const { axis, travel = .36 } = this.opening;
    const rest = 1 - target;
    const sign = target ? 1 : -1;
    const point = event => (axis === 'x' ? event.clientX : event.clientY) * direction;
    node.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      this.#stop();
      this.#ignoreClick = false;
      const bounds = this.art.parentElement.getBoundingClientRect();
      this.#gesture = { node, id: event.pointerId, origin: point(event), start: this.#progress, last: point(event), time: event.timeStamp,
        travel: Math.max(44, (axis === 'x' ? bounds.width : bounds.height) * travel), velocity: 0,
        tap: target && event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY } : null };
      node.setPointerCapture(event.pointerId);
    }, { signal });
    node.addEventListener('pointermove', event => {
      const drag = this.#gesture;
      if (drag?.id !== event.pointerId) return;
      if (drag.tap && Math.hypot(event.clientX - drag.tap.x, event.clientY - drag.tap.y) >= 7) drag.tap = null;
      const delta = point(event) - drag.origin;
      if (!this.#ignoreClick && Math.abs(delta) < 7) return;
      this.#ignoreClick = true;
      const elapsed = event.timeStamp - drag.time;
      if (elapsed > 0) drag.velocity = (point(event) - drag.last) / elapsed * 1000 / drag.travel;
      drag.last = point(event);
      drag.time = event.timeStamp;
      const progress = drag.start + sign * delta / drag.travel;
      this.#nextProgress = progress > 1 ? 1 + (progress - 1) * .2 : progress;
      if (!this.#tracking) this.#tracking = globalThis.requestAnimationFrame(() => {
        this.#tracking = 0;
        this.#draw(this.#nextProgress);
      });
    }, { signal });
    const end = event => {
      const drag = this.#gesture;
      if (drag?.id !== event.pointerId) return;
      this.#gesture = null;
      this.#flushTracking();
      const velocity = event.timeStamp - drag.time < 100 ? drag.velocity : 0;
      const distance = (this.#progress - rest) * sign;
      if (event.type === 'pointerup' && this.#ignoreClick && (distance >= .48 || (distance >= .18 && velocity > 1.8))) {
        if (activate(sign * velocity) !== false) return;
      }
      // Chromium can omit the click for a fresh touch after the user drags the package shut.
      if (event.type === 'pointerup' && drag.tap && !this.#ignoreClick
        && Math.hypot(event.clientX - drag.tap.x, event.clientY - drag.tap.y) < 7
        && node.contains(node.ownerDocument.elementFromPoint(event.clientX, event.clientY))) {
        this.#ignoreClick = true;
        activate(0, event);
        return;
      }
      if (this.#ignoreClick || event.type !== 'pointerup' || this.#progress !== rest) {
        // Once separated, the perforation stays torn until the package resets.
        const paused = this.#kind === 'parcel' && this.#tear > 0 ? TEAR_START + this.#tear * (TEAR_END - TEAR_START) : rest;
        void this.settle(paused, paused === rest ? sign * velocity : 0);
      }
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(type, end, { signal });
    if (target) node.addEventListener('click', event => {
      if (!this.#ignoreClick || event.detail === 0) activate(0);
    }, { signal });
  }

  dispose() {
    this.reset(false);
    this.#profile?.remove();
    this.releaseContents();
    this.#events.abort();
  }
}
