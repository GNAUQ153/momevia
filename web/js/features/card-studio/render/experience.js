import { soundtrackById } from '../../../shared/canvas/soundtracks.js';
import { t } from '../../../core/i18n.js';
import { CARD_PAPER_POPUP, CARD_RECORD_SECONDS, CARD_RISE_SPIN, CARD_SIZE, ITEM_OFFSET_LIMIT, cardBackgroundEffect, cardOpeningEffects, cardPages, envelopeLayers, itemRotation, pageViewCard } from '../../../shared/card-studio/index.js';
import { particleEngine } from '../../../engines/index.js';
import { CardAmbience, effectPalette, playParticleFallback } from './ambience.js';
import { CardView } from './card.js';
import { paperGeometry } from './paper-shape.js';
import { bindPageSwipe, turnPage } from './page-turn.js';
import { PAPER_ITEM_ID } from '../../../shared/card-studio/model.js';
import { coverCopy } from './details.js';
import { EnvelopeView } from './envelope.js';
import { CardMusic } from './music.js';
import { isFlowerBloom, playFlowerBloom, preloadFlowerTextures } from './flower-bloom.js';
import { countdownTicket, enclosureSticker, envelopeInserts, giftBox, memoryPhoto, vinylLabel, vinylLabelColor } from './inserts.js';
import { confettiBurst, renderRandomGift } from './random-gift.js';
import { applyBackground, html, svg } from './paint.js';
import { EnvelopeSounds } from './sfx.js';
import { watchCountdowns } from './utilities.js';
import { isPaperOpening, playCardOpening, playPocketPopup, playTearStrip } from './paper-openings.js';
import { playPaperSurprise } from './paper-surprises.js';
import { playGiltPetalBurst } from './gilt-petal-burst.js';
import { playButterflies } from './butterfly-flight.js';
import { boxingGloveImage, playBoxingGlove } from './boxing-glove.js';
import { JACK_IN_THE_BOX, JACK_SECONDS, playJackInTheBox } from './jack-in-the-box.js';
import { stickerFootprint } from './sticker.js';

export { applyBackground };

// Hiệu ứng bất ngờ theo chủ đề (plan cho engine hạt PixiJS); cường độ 1..3 nhân số hạt.
export function surprisePlan(design) {
  const { kind, intensity } = design.openEffect;
  const palette = [design.seal.color, design.liner.patternColor, design.background.accent, '#f6d56b', design.liner.color];
  const many = count => Math.round(count * (.6 + intensity * .4));
  const spread = { x: .94, y: .16 };
  const plans = {
    confetti: { emitters: [{ count: many(70), origin: { x: .5, y: .54 }, spread: { x: .2, y: .05 }, shape: 'confetti', colors: palette,
      speed: [260, 520], angle: [200, 340], gravity: 520, drag: 1.4, spin: [180, 600], size: [7, 12], life: [2200, 3200], sway: 8 }] },
    sparkles: { emitters: [{ count: many(36), origin: { x: .5, y: .45 }, spread: { x: .7, y: .6 }, stagger: 30, shape: 'star', colors: ['#f6d56b', '#ffffff', design.background.accent],
      speed: [10, 40], angle: [0, 360], gravity: -6, drag: .4, spin: [30, 90], size: [12, 21], life: [1400, 2600], twinkle: true }] },
    snow: { emitters: [{ count: many(44), origin: { x: .5, y: .06 }, spread, stagger: 32, shape: 'snowflake', colors: ['#ffffff', '#c4dcff', '#f4faff'],
      speed: [64, 112], angle: [80, 100], gravity: 12, drag: .14, spin: [10, 40], size: [12, 24], life: [4200, 5800], sway: 14 }] },
    hearts: { emitters: [{ count: many(26), origin: { x: .5, y: .58 }, spread: { x: .4, y: .05 }, stagger: 48, shape: 'heart', colors: ['#ed5786', '#f29bb0', '#c63865'],
      speed: [80, 148], angle: [246, 294], gravity: -20, drag: .4, spin: [2, 6], size: [14, 25], life: [2400, 3600], sway: 12 }] },
  };
  const plan = plans[kind];
  if (!plan) return null;
  const emitter = plan.emitters[0];
  emitter.colors = effectPalette(kind, design.background, emitter.colors);
  // Let the final staggered particle finish fading, even at maximum intensity.
  plan.duration = Math.max(...plan.emitters.map(e => (e.count - 1) * (e.stagger ?? 0) + e.life[1]));
  return plan;
}

// Phần trang kế tiếp ló lên dưới thiệp chính trong khung cuộn (px).
const VIEWER_PEEK = 56;

// Chỉ nền trống mới đưa người xem về phong thư. Không đóng khi kéo, cuộn
// hoặc khi bắt đầu bấm trên nội dung rồi thả ở bên ngoài.
function bindViewerBackground(viewer, close, signal) {
  const onBackground = node => node === viewer || node.matches('.cs-viewer__stage, .cs-viewer__content, .cs-viewer__art, .cs-viewer__album');
  const moved = (point, event) => Math.hypot(event.clientX - point.x, event.clientY - point.y) > 8;
  let start = null;
  viewer.addEventListener('pointerdown', event => {
    start = event.isPrimary && event.button === 0 && onBackground(event.target)
      ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null;
  }, { signal });
  viewer.addEventListener('pointermove', event => {
    if (start && start.id === event.pointerId && moved(start, event)) start = null;
  }, { signal });
  viewer.addEventListener('pointercancel', () => { start = null; }, { signal });
  viewer.addEventListener('click', event => {
    const tap = start;
    start = null;
    if (tap && !event.defaultPrevented && onBackground(event.target) && !moved(tap, event)) close();
  }, { signal });
}

// Biểu tượng của mâm đĩa than: phát, tạm dừng, phát lại từ đầu.
const PLAY_ICON = 'M8 5.6v12.8a1 1 0 0 0 1.5.86l10.3-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6Z';
const PAUSE_ICON = 'M7 5h3.2v14H7zM13.8 5H17v14h-3.2z';
const REPLAY_ICON = 'M12 5a7 7 0 1 1-6.62 4.7l1.9.64A5 5 0 1 0 12 7v3L7.5 6 12 2v3Z';
const clock = seconds => {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
};
const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/**
 * Chuyển động lò xo cho Web Animations: lấy mẫu dao động tắt dần thành easing linear() (vượt đích rồi nảy về).
 * Trình duyệt chưa hỗ trợ linear() dùng cubic-bezier vượt đích nhẹ. Thời lượng là lúc lò xo gần như đứng yên.
 */
export function springMotion({ stiffness = 170, damping = 18, mass = 1 } = {}) {
  const omega = Math.sqrt(stiffness / mass);
  const zeta = Math.min(.95, damping / (2 * Math.sqrt(stiffness * mass)));
  const settle = -Math.log(.002) / (zeta * omega);
  const duration = Math.round(settle * 1000);
  if (!globalThis.CSS?.supports?.('animation-timing-function', 'linear(0, 1)'))
    return { duration: Math.min(duration, 780), easing: 'cubic-bezier(.34,1.45,.64,1)' };
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  const at = time => 1 - Math.exp(-zeta * omega * time) * (Math.cos(damped * time) + zeta * omega / damped * Math.sin(damped * time));
  const steps = 48;
  const points = Array.from({ length: steps + 1 }, (_, index) => (index === steps ? 1 : Number(at(settle * index / steps).toFixed(4))));
  return { duration, easing: `linear(${points.join(', ')})` };
}
// Printed edges relative to the insert's layout origin on the envelope plane.
function insertEdges(node, style, angle) {
  const halfWidth = node.offsetWidth / 2, halfHeight = node.offsetHeight / 2;
  const rise = node.offsetHeight * parseFloat(style.getPropertyValue('--item-rise')) / 100;
  let matrix = new DOMMatrix().translate(0, halfHeight - rise).rotate(angle).translate(-halfWidth, -halfHeight);
  let box = { x: 0, y: 0, width: node.offsetWidth, height: node.offsetHeight }, rim = 0;
  const art = node.querySelector('.cs-insert__art');
  const sticker = art?.querySelector('svg');
  if (sticker) {
    const footprint = stickerFootprint(sticker);
    box = footprint.box;
    rim = footprint.rim;
    matrix = matrix.translate(art.offsetLeft, art.offsetTop).multiply(footprint.matrix);
  }
  const center = matrix.transformPoint({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  const radius = (a, b) => (Math.abs(a) * box.width + Math.abs(b) * box.height) / 2 + rim * Math.hypot(a, b);
  const rx = radius(matrix.a, matrix.c);
  const ry = radius(matrix.b, matrix.d);
  return { left: center.x - rx, right: center.x + rx, top: center.y - ry, bottom: center.y + ry,
    gripX: center.x, gripY: center.y - Math.min(rx, ry) * .35 };
}

function riseFromPocket(node, index, mouth, compact = false, pop = false) {
  // Layout offsets share the pocket's local coordinates, including when the envelope is rotated.
  const dx = mouth.x - node.offsetLeft;
  const dy = mouth.y - node.offsetTop;
  // Thiệp mời: thiệp chính bật khỏi túi bằng lò xo (vượt lên rồi nảy về) trước khi phóng to.
  if (pop) return node.animate([
    { transform: `translate(calc(-50% + ${dx}px), ${dy}px) rotate(0deg) scale(.94)`, clipPath: 'inset(0 0 100% 0)' },
    { transform: 'translate(-50%, calc(var(--item-rise) * -1)) rotate(var(--item-angle)) scale(1)', clipPath: 'inset(-10%)' },
  ], { ...springMotion({ stiffness: 190, damping: 14 }), delay: index * 90, fill: 'backwards' });
  return node.animate([
    { transform: `translate(calc(-50% + ${dx}px), ${dy}px) rotate(0deg)`, clipPath: 'inset(0 0 100% 0)' },
    { transform: 'translate(-50%, calc(var(--item-rise) * -1.04)) rotate(var(--item-angle))', clipPath: 'inset(0)', offset: .82 },
    { transform: 'translate(-50%, calc(var(--item-rise) * -1)) rotate(var(--item-angle))', clipPath: 'inset(-10%)' },
  ], { duration: compact ? 570 : 730, delay: index * (compact ? 65 : 90), easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'backwards' });
}

/**
 * Trải nghiệm người nhận: phong thư đóng → mở → vật phẩm nhô lên → nhấn vật phẩm để xem toàn màn hình → quay lại.
 * Studio (xem trước) và trang người nhận dùng chung lớp này nên luôn hiển thị giống nhau.
 */
export class CardExperience {
  #options;
  #design = null;
  #document = null;
  #envelope;
  #sounds = new EnvelopeSounds();
  #viewer;
  #ambience;
  #music;
  // Nút góc (bật/tắt nhạc nền, hiệu ứng): theo thiệp vào khung xem vật phẩm rồi quay lại phong thư.
  #corner;
  #ambienceActive = false;
  #viewerCard;
  #viewerKind = null;
  #pageId = null;
  #clock = null;
  #insertClock = null;
  #scene;
  #back;
  #stopAudio;
  #cardItem = null;
  #cardObserver = null;
  #inserts = [];
  #lifecycle = new AbortController();
  #opening = null;
  #envelopePresented = false;
  #closing = null;
  #effectPlayback = null;
  #flowerPlayback = null;
  #flowerTextures = null;
  // Thiệp mời: phong thư ngả ra sau (3D) trong lúc mở, huỷ khi thiệp đã phóng to.
  #lean = null;
  element;

  /**
   * @param {HTMLElement} host
   * @param {{ assetUrl: (id: string) => string, labels: { open: string, back: string, ambience: string, item: (name: string) => string, card: string },
   *   signal?: AbortSignal, modalViewer?: boolean, closeLabel?: string, closeOnEdge?: boolean, showHint?: boolean,
   *   text: (document: object, element: object) => string, initials: (document: object) => string,
   *   recipient: (document: object) => string, onOpen?: () => void, onItem?: (kind: string) => void,
   *   editItem?: (kind: string, options: { reveal: boolean }) => boolean, paintBackground?: boolean,
   *   onItemMove?: (kind: string, position: object) => void, onItemRemove?: (kind: string) => void,
   *   details?: () => HTMLElement | null, photoPlaceholder?: boolean }} options
   * `details` (thiệp mời): vùng nội dung chi tiết đặt ngay dưới thiệp chính khi chạm vào thiệp, người nhận lướt xuống để đọc.
   * `paintBackground: false` (Studio): không tự vẽ phông nền; khung chứa vẽ một lớp phủ kín, không co theo mức thu phóng.
   * `photoPlaceholder` (Studio): thiệp chính trong phong thư hiện ô ảnh trống bằng cảnh trời mây như khung thiết kế.
   */
  constructor(host, options) {
    this.#options = options;
    const signal = AbortSignal.any([this.#lifecycle.signal, ...(options.signal ? [options.signal] : [])]);
    this.signal = signal;
    this.element = html('section', 'cs-experience');
    this.#ambience = new CardAmbience(options.labels.ambience, signal);
    this.#music = new CardMusic(options.labels.music, signal);
    this.#corner = html('div', 'cs-experience__corner', this.#music.button, this.#ambience.button);
    this.#envelope = new EnvelopeView({
      signal, label: options.labels.open, onActivate: () => void this.open(),
      closeLabel: options.closeLabel,
      closeOnEdge: options.closeOnEdge,
      onClose: options.closeLabel || options.closeOnEdge ? () => void this.#closeEnvelope() : undefined,
    });
    this.hint = html('p', 'cs-experience__hint', options.labels.open);
    this.hint.hidden = options.showHint === false;
    // Bìa thiệp mời: dòng mở đầu, tiêu đề, ngày phía trên phong thư và nút "Mở phong thư" bên dưới.
    this.cover = html('header', 'cs-cover');
    this.cover.hidden = true;
    this.coverOpen = html('button', 'cs-cover__open', options.labels.coverOpen ?? options.labels.open);
    this.coverOpen.type = 'button';
    this.coverOpen.hidden = true;
    this.coverOpen.addEventListener('click', () => void this.open(), { signal });
    this.#viewer = html(options.modalViewer ? 'dialog' : 'div', 'cs-viewer');
    this.#viewer.hidden = true;
    this.#viewer.setAttribute('role', 'dialog');
    this.#viewer.setAttribute('aria-modal', 'true');
    // Nút quay lại gọn ở góc trên bên trái (đối xứng với nút nhạc bên phải), không chiếm chỗ dưới thiệp.
    this.#back = html('button', 'cs-viewer__back', svg('svg', {
      viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
    }, svg('path', { d: 'M15 5l-7 7 7 7' })));
    this.#back.type = 'button';
    this.#back.setAttribute('aria-label', options.labels.back);
    this.#back.title = options.labels.back;
    const dismiss = () => this.closeItem({ animate: true });
    this.#back.addEventListener('click', dismiss, { signal });
    bindViewerBackground(this.#viewer, dismiss, signal);
    this.#viewerCard = html('div', 'cs-viewer__stage');
    this.#viewerCard.addEventListener('scroll', () => this.#shadeText(), { passive: true, signal });
    // Bấm vào nội dung không tương tác vẫn giữ phím Esc trong khung xem vật phẩm.
    this.#viewerCard.tabIndex = -1;
    if (options.modalViewer) {
      this.#viewer.append(this.#back, this.#viewerCard);
      this.#viewer.addEventListener('cancel', event => {
        event.preventDefault();
        dismiss();
      }, { signal });
    } else {
      this.#viewer.append(this.#viewerCard, this.#back);
    }
    this.#viewer.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }
      if (event.key !== 'Tab') return;
      const controls = [...this.#viewer.querySelectorAll('button, input, select, textarea, summary, a[href], video[controls]')]
        .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') && !control.closest('[inert]') && control.getClientRects().length);
      const next = controls[event.shiftKey ? controls.length - 1 : 0];
      if (event.target !== this.#viewerCard && globalThis.document.activeElement !== controls[event.shiftKey ? 0 : controls.length - 1]) return;
      event.preventDefault();
      next?.focus();
    }, { signal });
    this.#scene = html('div', 'cs-experience__scene', this.#envelope.element);
    this.element.append(this.cover, this.#scene, this.hint, this.coverOpen, this.#viewer, this.#ambience.element, this.#corner);
    host.append(this.element);
    // Đĩa than, video, khối Nhạc phát thì nhạc nền nhường; sự kiện phát không nổi bọt nên nghe ở pha capture.
    const media = event => event.target instanceof HTMLMediaElement ? event.target : null;
    this.element.addEventListener('play', event => { if (media(event)) this.#music.hold(event.target); }, { capture: true, signal });
    for (const type of ['pause', 'ended'])
      this.element.addEventListener(type, event => { if (media(event)) this.#music.release(event.target); }, { capture: true, signal });
    const observer = new ResizeObserver(() => {
      this.#fitViewer();
      this.#fitItems();
      this.#fitScene();
    });
    observer.observe(this.element);
    observer.observe(this.#viewer);
    // Phong thư đổi cỡ (bìa ẩn khi mở thư, khung Xem trước đổi máy tính/điện thoại, chừa chỗ phía trên):
    // co lại nội dung thiệp theo khung mới, tránh dải trống hoặc mép bị cắt ở thiệp chính.
    this.#cardObserver = new ResizeObserver(() => this.#scaleCard());
    this.#cardObserver.observe(this.#viewer);
    signal.addEventListener('abort', () => {
      observer.disconnect();
      this.#cardObserver.disconnect();
      this.reset();
      this.#flowerTextures = null;
      this.#sounds.dispose();
      this.element.remove();
    }, { once: true });
  }

  get opened() {
    return this.#envelope.opened;
  }

  get envelope() {
    return this.#envelope;
  }

  // Dựng lại từ dữ liệu (Studio gọi mỗi khi thiết kế đổi): giữ trạng thái mở/xoay hiện tại.
  render(document) {
    const focus = this.element.ownerDocument.activeElement;
    const focusedItem = this.#inserts.find(node => node.contains(focus))?.dataset.item;
    const focusedSeal = this.#envelope.body.contains(focus) && focus.matches('.cs-env__seal, .cs-env__open-surface');
    if (JSON.stringify(this.#design && cardOpeningEffects(this.#design)) !== JSON.stringify(cardOpeningEffects(document.cardStudio))) {
      this.#flowerPlayback?.abort();
      this.#effectPlayback?.abort();
      if (cardOpeningEffects(document.cardStudio).includes('boxing-glove') && !reducedMotion()) boxingGloveImage();
    }
    this.#document = document;
    this.#design = document.cardStudio;
    if (cardOpeningEffects(this.#design).some(isFlowerBloom)) {
      if (!reducedMotion()) this.#flowerTextures ??= preloadFlowerTextures();
    } else {
      this.#flowerTextures = null;
    }
    if (this.#options.paintBackground !== false) applyBackground(this.element, this.#design.background);
    this.element.dataset.mode = this.#design.mode;
    this.#music.render(this.#design, this.#options.assetUrl);
    this.#envelope.render(this.#design, { recipient: this.#options.recipient(document), initials: this.#options.initials(document), assetUrl: this.#options.assetUrl });
    const tearStrip = cardOpeningEffects(this.#design).includes('tear-strip');
    this.#envelope.body.toggleAttribute('data-tear-strip', tearStrip);
    this.#envelope.body.style.setProperty('--opening-paper', tearStrip ? this.#design.envelope.color : '');
    this.#envelope.body.style.setProperty('--opening-accent', tearStrip ? this.#design.seal.color : '');
    this.#renderItems();
    this.#renderCover();
    if (focusedItem && this.#viewer.hidden && this.opened) {
      const item = this.#inserts.find(node => node.dataset.item === focusedItem) ?? this.#inserts[0];
      item?.focus({ preventScroll: true });
    } else if (focusedSeal && !this.opened) {
      focus.focus({ preventScroll: true });
    }
    if (this.#ambienceActive || !this.#viewer.hidden) this.#renderAmbience();
    if (this.#viewerKind === 'content' && !this.#zoom?.close) {
      this.#cancelZoom();
      this.#showCard();
    }
  }

  #renderItems() {
    const revealed = this.opened && this.#envelope.body.classList.contains('is-open');
    const itemButton = (kind, style, art, place = this.#design.items[kind]) => {
      const labels = this.#options.labels;
      const name = kind.startsWith('decor:') ? labels.stickerName(place.stickerId) : labels[kind];
      const node = html('button', `cs-insert cs-item ${style}`.trim(), art);
      let edgePressed = false;
      if (kind === 'card' && this.#options.closeOnEdge) {
        // Movable cards capture the pointer, so remember the hit before the click is retargeted.
        node.addEventListener('pointerdown', event => {
          if (event.isPrimary && event.button === 0) edgePressed = Boolean(event.target.closest?.('.cs-item__close-edge'));
        });
        node.addEventListener('pointercancel', () => { edgePressed = false; });
      }
      node.type = 'button';
      node.dataset.item = kind;
      if (!kind.startsWith('decor:')) node.style.setProperty('--item-angle', itemRotation(this.#design.items, kind) + 'deg');
      this.#positionItem(node, place);
      if (this.#options.onItemMove) this.#bindItemMove(node);
      node.tabIndex = revealed ? 0 : -1;
      node.setAttribute('aria-label', labels.item(name));
      node.addEventListener('click', event => {
        event.stopPropagation();
        const closeAtEdge = edgePressed && event.detail > 0;
        edgePressed = false;
        if (this.#closing || !this.#envelope.items.classList.contains('is-risen')) return;
        if (closeAtEdge) return void this.#closeEnvelope();
        // Hình trang trí: chạm vào chỉ rung nhẹ hoặc phát sáng, không mở màn hình xem.
        if (kind.startsWith('decor:')) return this.#playDecor(node, kind);
        this.openItem(kind, node);
      });
      return node;
    };
    const inserts = envelopeInserts(this.#design, this.#options.assetUrl, itemButton);
    const paperInsert = (kind, model, width, edge) => {
      const card = new CardView({ assetUrl: this.#options.assetUrl, thumbnail: true,
        photoPlaceholder: Boolean(this.#options.photoPlaceholder), text: element => this.#options.text(this.#document, element) });
      const content = card.render({ ...this.#design, card: model });
      const node = itemButton(kind, 'cs-insert--' + kind, html('span', 'cs-item__card', content, edge));
      const geometry = paperGeometry(model);
      node.style.width = width * geometry.size + '%';
      node.style.aspectRatio = CARD_SIZE.width + ' / ' + geometry.height;
      // Keep the upper edge reachable when a short sheet is tucked in the pocket.
      if (kind === 'paper' || geometry.height !== CARD_SIZE.height || geometry.size !== 1) {
        const rise = kind === 'paper' ? 71 : inserts.length ? 30 : 20;
        const relativeHeight = geometry.size * geometry.height / CARD_SIZE.height;
        node.style.setProperty('--item-rise', ((rise + 50) / relativeHeight - 50) + '%');
      }
      content.style.top = (geometry.height - CARD_SIZE.height) / 2 / geometry.height * 100 + '%';
      return node;
    };
    if (this.#design.items.paper) inserts.push(paperInsert('paper', this.#design.items.paper.card, 42));
    this.#cardItem = null;
    if (this.#design.items.card.enabled) {
      const edge = this.#options.closeOnEdge ? html('span', 'cs-item__close-edge') : null;
      this.#cardItem = paperInsert('card', pageViewCard(this.#design, this.#entryPage()), inserts.length ? 56 : 60, edge);
    }
    this.#cardObserver.disconnect();
    if (this.#cardItem) this.#cardObserver.observe(this.#cardItem);
    for (const node of inserts) if (node.dataset.item === 'paper') this.#cardObserver.observe(node);
    this.#inserts = [this.#cardItem, ...inserts].filter(Boolean);
    this.#envelope.items.classList.toggle('has-inserts', inserts.length > 0);
    this.#envelope.items.classList.toggle('has-card', Boolean(this.#cardItem));
    // Thứ tự lớp do người gửi sắp xếp (mặc định: thiệp dưới cùng, hình trang trí trên cùng).
    const layers = new Map(envelopeLayers(this.#design).map((entry, index) => [entry.key, index + 1]));
    for (const node of this.#inserts) node.style.zIndex = String(layers.get(node.dataset.item) ?? 1);
    this.#envelope.items.replaceChildren(...this.#inserts);
    this.#envelope.items.classList.toggle('is-risen', revealed);
    clearInterval(this.#insertClock);
    if (revealed) this.#insertClock = watchCountdowns(this.#envelope.items);
    requestAnimationFrame(() => {
      this.#scaleCard();
      this.#fitItems();
      this.#fitScene();
    });
  }

  // Chừa đủ chỗ phía trên phong thư cho vật phẩm nhô cao nhất (kể cả khi người gửi kéo thiệp lên),
  // để Xem trước, trang người nhận và Studio không cắt mất mép trên hay bóng đổ của thiệp.
  // Tính theo tỉ lệ bề rộng phong thư nên không đổi khi khung co giãn; CSS dùng nó để chọn cỡ phong thư vừa khung.
  #fitScene() {
    const width = this.#envelope.body.offsetWidth;
    if (!width || !this.#inserts.length) return;
    const items = this.#envelope.items;
    let top = 0;
    for (const node of this.#inserts) {
      const style = getComputedStyle(node);
      const rise = (Number.parseFloat(style.getPropertyValue('--item-rise')) || 0) / 100;
      const angle = (Number.parseFloat(style.getPropertyValue('--item-angle')) || 0) * Math.PI / 180;
      const tilt = Math.abs(Math.sin(angle)) * node.offsetWidth / 2;
      top = Math.min(top, items.offsetTop + node.offsetTop - rise * node.offsetHeight - tilt);
    }
    if (this.#cardItem && cardOpeningEffects(this.#design).includes(CARD_PAPER_POPUP) && !reducedMotion()) {
      top = Math.min(top, items.offsetTop + this.#popupCardTop(this.#cardItem, this.#envelope.insertOrigin));
    }
    // 0.41: chỗ cho nắp mở và thiệp ở vị trí mặc định; thêm 6% cho bóng đổ.
    const lift = Math.min(1.1, Math.max(.41, -top / width + .06));
    this.element.style.setProperty('--scene-lift', lift.toFixed(3));
  }

  #popupCardTop(card, mouth) {
    const { items, body } = this.#envelope;
    const center = items.offsetLeft + mouth.x;
    const half = card.offsetWidth / 2;
    const edge = Math.min(this.#envelope.pocketLipAt(center - half), this.#envelope.pocketLipAt(center + half));
    // Leave room for the foot to unfold above the pocket.
    return edge - items.offsetTop - card.offsetHeight - body.clientWidth * .045;
  }

  #renderCover() {
    const design = this.#design;
    const copy = coverCopy(design);
    this.element.toggleAttribute('data-cover', Boolean(copy));
    this.element.style.setProperty('--cover-accent', this.#design.seal.color);
    // Bỏ phần trống: replaceChildren(null) sẽ in ra chữ "null" khi thiệp mời chưa có tên hoặc ngày sự kiện.
    this.cover.replaceChildren(...(copy ? [
      html('p', 'cs-cover__kicker', copy.kicker),
      copy.title ? html('h1', 'cs-cover__title', copy.title) : null,
      copy.date ? html('p', 'cs-cover__date', copy.date) : null,
    ].filter(Boolean) : []));
    const closed = !this.opened && !this.#opening;
    this.cover.hidden = !copy || !closed;
    this.coverOpen.hidden = !copy || !closed;
    this.hint.classList.toggle('is-covered', Boolean(copy));
  }

  // Thiệp mời: thiệp chính luôn là trang 'main'; các trang khác thuộc Nội dung chi tiết.
  #entryPage() {
    if (this.#design.mode === 'invitation') return 'main';
    return this.#design.items.card.pageId ?? cardPages(this.#design)[0].id;
  }

  #cardPages() {
    if (this.#pageId === PAPER_ITEM_ID) return [{ id: PAPER_ITEM_ID, title: '' }];
    if (this.#design.mode !== 'invitation') return cardPages(this.#design);
    const pages = cardPages(this.#design);
    const main = pages.find(page => page.id === 'main');
    return this.#design.items.card.pageMode === 'paged' ? [main, ...pages.filter(page => page !== main)] : [main];
  }

  #playDecor(node, kind) {
    const id = kind.slice('decor:'.length);
    const entry = this.#design.items.decor?.stickers.find(item => item.id === id);
    if (!entry) return;
    node.classList.remove('is-shake', 'is-glow');
    // Đọc kích thước để trình duyệt chạy lại hoạt ảnh khi chạm liên tiếp.
    void node.offsetWidth;
    node.classList.add('is-' + entry.effect);
    node.addEventListener('animationend', () => node.classList.remove('is-' + entry.effect), { once: true });
    this.#options.editItem?.('decor');
  }

  #positionItem(node, { x = 0, y = 0 }) {
    node.style.setProperty('--item-shift-x', x + '%');
    node.style.setProperty('--item-shift-y', y + '%');
  }

  #fitItems() {
    for (const node of this.#inserts) {
      const kind = node.dataset.item;
      const place = kind.startsWith('decor:')
        ? this.#design.items.decor?.stickers.find(entry => entry.id === kind.slice('decor:'.length))
        : this.#design.items[kind];
      if (!place || (!place.x && !place.y && place.rotation === undefined && !(kind === 'sticker' && place.size > 100))) continue;
      const bounds = this.#moveBounds(node);
      if (bounds) this.#positionItem(node, this.#containItem(place.x ?? 0, place.y ?? 0, bounds));
    }
  }

  #currentPosition(node) {
    return { x: parseFloat(node.style.getPropertyValue('--item-shift-x')), y: parseFloat(node.style.getPropertyValue('--item-shift-y')) };
  }

  positionAtAngle(kind, angle) {
    const node = this.#inserts.find(item => item.dataset.item === kind);
    const bounds = node && this.#moveBounds(node, angle);
    if (!bounds) return {};
    const { x, y } = this.#currentPosition(node);
    return this.#containItem(x, y, bounds);
  }

  #moveBounds(node, angle = parseFloat(getComputedStyle(node).getPropertyValue('--item-angle')) || 0) {
    const layer = this.#envelope.items;
    const width = layer.clientWidth, height = layer.clientHeight;
    if (!width || !height || !node.offsetWidth) return null;
    const style = getComputedStyle(node);
    const art = insertEdges(node, style, angle);
    const anchor = layer.offsetLeft + width * (parseFloat(style.getPropertyValue('--item-left')) || 50) / 100;
    const top = layer.offsetTop + height - node.offsetHeight;
    const minX = -(anchor + art.left) / width * 100;
    const maxX = (this.#envelope.body.clientWidth - anchor - art.right) / width * 100;
    const center = (minX + maxX) / 2;
    return { width, height, gripX: anchor + art.gripX, gripY: top + art.gripY,
      minX: Math.min(minX, center), maxX: Math.max(maxX, center),
      minY: Math.min(0, -this.#envelope.openFlapHeight - top - art.top) / height * 100,
      maxY: (this.#envelope.body.clientHeight - top - art.bottom) / height * 100 };
  }

  #containItem(x, y, bounds) {
    const clamp = (value, min, max, limit) => {
      const inside = Math.max(min, Math.min(value, max));
      return Math.round(Math.max(-limit, Math.min(inside, limit)) * 10) / 10;
    };
    x = clamp(x, bounds.minX, bounds.maxX, ITEM_OFFSET_LIMIT.x);
    const lip = this.#envelope.pocketLipAt(bounds.gripX + x * bounds.width / 100);
    const maxY = Math.min(bounds.maxY, (lip - bounds.gripY) / bounds.height * 100 - 2);
    return { x, y: clamp(y, Math.min(bounds.minY, maxY), maxY, ITEM_OFFSET_LIMIT.y) };
  }

  #bindItemMove(node) {
    let drag;
    let moved = false;
    node.classList.add('is-movable');
    node.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      const bounds = this.#moveBounds(node);
      if (!bounds) return;
      const svg = this.#envelope.body.querySelector('.cs-env__inside > svg');
      const projection = svg.getScreenCTM();
      if (!projection || Math.abs(projection.a * projection.d - projection.b * projection.c) < 1e-6) return;
      const inverse = projection.inverse();
      drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, bounds, inverse,
        sx: this.#envelope.body.clientWidth / svg.viewBox.baseVal.width, sy: this.#envelope.body.clientHeight / svg.viewBox.baseVal.height,
        origin: this.#currentPosition(node) };
      moved = false;
      node.focus({ preventScroll: true });
      node.setPointerCapture(event.pointerId);
    });
    node.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      const localX = drag.inverse.a * dx + drag.inverse.c * dy, localY = drag.inverse.b * dx + drag.inverse.d * dy;
      drag.position = this.#containItem(drag.origin.x + localX * drag.sx / drag.bounds.width * 100,
        drag.origin.y + localY * drag.sy / drag.bounds.height * 100, drag.bounds);
      this.#positionItem(node, drag.position);
    });
    node.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return;
      const position = drag.position;
      drag = null;
      if (position) this.#options.onItemMove(node.dataset.item, position);
    });
    node.addEventListener('lostpointercapture', () => {
      if (!drag) return;
      this.#positionItem(node, drag.origin);
      drag = null;
    });
    node.addEventListener('click', event => {
      if (moved && event.detail !== 0) {
        moved = false;
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    });
    node.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      if (this.#options.onItemRemove && (event.key === 'Delete' || event.key === 'Backspace')) {
        event.preventDefault();
        if (!event.repeat) this.#options.onItemRemove(node.dataset.item);
        return;
      }
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      const bounds = this.#moveBounds(node);
      if (!bounds) return;
      const { x, y } = this.#currentPosition(node);
      const distance = event.shiftKey ? 10 : 1;
      this.#options.onItemMove(node.dataset.item, this.#containItem(x + step[0] * distance, y + step[1] * distance, bounds));
    });
  }

  // Co thiệp theo bề rộng của chính khung bấm, kể cả khi phong thư đang xoay.
  #scaleCard() {
    for (const node of this.#inserts) {
      if (['card', 'paper'].includes(node.dataset.item)) node.style.setProperty('--card-scale', String(node.offsetWidth / CARD_SIZE.width));
    }
  }

  // Mở phong thư: âm thanh → niêm bung → nắp mở → vật phẩm lần lượt nhô lên và nảy nhẹ → hiệu ứng bất ngờ.
  async open({ quiet = false, previewEffect = false, silent = false, focus = true } = {}) {
    if (this.opened || this.#opening || this.#closing || !this.#design) return;
    // Nhạc nền bắt đầu ngay trong lần chạm mở thư (Safari chỉ cho phát âm thanh trong thao tác của người dùng).
    const kinds = cardOpeningEffects(this.#design);
    const jackSelected = kinds.includes(JACK_IN_THE_BOX);
    const jack = jackSelected && !quiet && !reducedMotion();
    const jackAudio = jack && this.#design.openEffect.sound && !silent ? Symbol() : null;
    if (jackAudio) {
      this.#sounds.prepareJack();
      this.#music.hold(jackAudio);
    }
    if (!quiet && !silent) this.#music.start();
    const opening = Symbol();
    const document = this.element.ownerDocument;
    const initialFocus = document.activeElement;
    this.#opening = opening;
    let calm = quiet || reducedMotion();
    const compact = Boolean(this.#options.closeLabel);
    if (compact) this.element.setAttribute('data-stage-expanded', '');
    const [openingKind] = kinds;
    const riseSpin = openingKind === CARD_RISE_SPIN;
    const paperPopup = openingKind === CARD_PAPER_POPUP;
    const { intensity } = this.#design.openEffect;
    const openingEffects = [];
    // Thiệp mời (Xem trước, trang người nhận): mở thư xong thì thiệp chính tự bật ra và phóng to,
    // các trang A4 thông tin chi tiết nối liền bên dưới.
    const revealCard = this.#design.mode === 'invitation';
    const reveal = !quiet && revealCard && Boolean(this.#options.details) && Boolean(this.#cardItem);
    this.hint.hidden = true;
    this.cover.hidden = true;
    this.coverOpen.hidden = true;
    this.#effectPlayback?.abort();
    this.#effectPlayback = calm ? null : new AbortController();
    const signal = this.#effectPlayback?.signal;
    try {
      if (riseSpin && !quiet) {
        if (!this.#envelopePresented) {
          await this.#envelope.present({ travel: this.element.clientHeight, intensity, reducedMotion: calm });
          if (this.#opening !== opening) return;
          this.#envelopePresented = true;
        }
        if (previewEffect) {
          this.#ambienceActive = true;
          this.#renderAmbience();
          this.hint.hidden = this.#options.showHint === false;
          return;
        }
        calm ||= reducedMotion();
      }
      const sound = !jackSelected && this.#design.openEffect.sound && !calm && !silent;
      if (!calm && openingKind === 'tear-strip') {
        await playTearStrip(this.#envelope.body, this.#design.envelope.color, this.#design.seal.color, signal);
        if (this.#opening !== opening) return;
      }
      if (reveal && !riseSpin && !paperPopup && !calm) this.#leanBack();
      if (sound) {
        this.#sounds.seal();
        globalThis.setTimeout(() => { if (this.#opening === opening) this.#sounds.paper(); }, 380);
      }
      await this.#envelope.open({
        reducedMotion: calm, compact,
        onFlapOpening: () => {
          if (!signal || signal.aborted) return;
          this.#flowerPlayback?.abort();
          this.#flowerPlayback = new AbortController();
          for (const kind of kinds) {
            if (kind === 'butterfly-flock' || kind === 'boxing-glove') {
              const play = kind === 'boxing-glove' ? playBoxingGlove : playButterflies;
              openingEffects.push(play(this.element, this.#envelope, { kind, intensity }, signal));
            } else if (kind === 'gilt-petal-burst') {
              openingEffects.push(playGiltPetalBurst(this.element, this.#envelope.body, intensity, signal));
            } else if (isFlowerBloom(kind)) {
              this.#flowerTextures ??= preloadFlowerTextures();
              void playFlowerBloom(this.element, this.#envelope.body, this.#flowerTextures, {
                kind, intensity, signal: this.#flowerPlayback.signal,
              }).catch(() => { /* Artwork failure leaves the envelope and card usable. */ });
            }
          }
        },
      });
      if (this.#opening !== opening) return;
      if (!calm && signal && jack) {
        await playJackInTheBox(this.element, this.#envelope, {
          intensity, signal, onPop: jackAudio ? () => this.#sounds.jack(JACK_SECONDS) : undefined,
        });
        if (this.#opening !== opening || signal.aborted) return;
        if (jackAudio) this.#music.release(jackAudio);
      }
      this.#ambienceActive = !quiet;
      if (this.#ambienceActive) this.#renderAmbience();
      this.#envelope.items.classList.add('is-risen');
      clearInterval(this.#insertClock);
      this.#insertClock = watchCountdowns(this.#envelope.items);
      this.#fitItems();
      for (const node of this.#inserts) node.tabIndex = 0;
      if (!calm) {
        // Start the burst as the card emerges, before the invitation zooms in.
        if (openingKind) void this.#surprise(openingKind);
        // Start just behind the V of the front pocket and fan out to the saved layout.
        const mouth = this.#envelope.insertOrigin;
        const animations = this.#inserts.map((node, index) => {
          if (paperPopup && node === this.#cardItem) {
            return playPocketPopup(node, pageViewCard(this.#design, this.#entryPage()), {
              mouth, top: this.#popupCardTop(node, mouth), intensity, compact, signal,
            });
          }
          return riseFromPocket(node, index, mouth, compact, reveal && !riseSpin && node === this.#cardItem).finished;
        });
        if (isPaperOpening(openingKind) && openingKind !== 'tear-strip') {
          const effect = playCardOpening(this.#cardItem?.querySelector('.cs-item__card'), pageViewCard(this.#design, this.#entryPage()),
            { kind: openingKind, intensity, delay: compact ? 360 : 450, signal });
          if (effect) openingEffects.push(effect);
        }
        if (sound && this.#cardItem) this.#sounds.pop();
        await Promise.all(animations);
      }
      if (this.#opening !== opening) return;
      this.#envelope.items.classList.add('is-settled');
      this.#envelope.enableClose();
      if (quiet) return;
      this.#options.onOpen?.();
      if (reveal && this.#viewer.hidden) {
        // Để người nhận kịp thấy thiệp nằm trên phong thư (và hiệu ứng bất ngờ) rồi mới phóng to.
        if (openingEffects.length) await Promise.all(openingEffects);
        else if (!calm && !riseSpin && !paperPopup && !isPaperOpening(openingKind)) await new Promise(resolve => globalThis.setTimeout(resolve, kinds.length ? 700 : 260));
        if (this.#opening !== opening || !this.#viewer.hidden) return;
        await this.#revealCard(calm, focus);
        return;
      }
      if (focus && this.#viewer.hidden && (document.activeElement === initialFocus || document.activeElement === document.body)) {
        this.#inserts[0]?.focus({ preventScroll: true });
      }
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      if (jackAudio) this.#music.release(jackAudio);
      if (this.#opening === opening) this.#opening = null;
    }
  }

  // Phong thư ngả ra sau theo chiều sâu trong lúc nắp mở: người nhận như đang cầm thư nhìn vào trong.
  #leanBack() {
    const body = this.#envelope.body;
    const base = body.style.transform;
    this.#lean?.cancel();
    this.#lean = body.animate([{ transform: base || 'none' }, { transform: `${base} rotateX(16deg) translateZ(-24px)`.trim() }],
      { duration: 1100, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' });
  }

  // Automatic invitations and manual opens use the same hand-off from the pocket.
  async #revealCard(calm, focus) {
    const source = this.#cardItem;
    this.openItem('card', source, { reveal: true, focus });
    try {
      if (!calm && !this.#viewer.hidden) await this.#zoomItem();
    } finally {
      this.#lean?.cancel();
      this.#lean = null;
    }
  }

  async #closeEnvelope() {
    if (this.#opening || this.#closing || !this.opened || !this.#viewer.hidden) return;
    const closing = Symbol();
    this.#closing = closing;
    this.#envelope.disableClose();
    this.#envelope.items.inert = true;
    const still = reducedMotion();
    try {
      if (!still) {
        const animations = this.#inserts.map((node, index) => node.animate([
          { transform: 'translate(-50%, calc(var(--item-rise) * -1)) rotate(var(--item-angle))' },
          { transform: 'translate(-50%, 24%) rotate(0deg)' },
        ], { duration: 380, delay: index * 30, easing: 'cubic-bezier(.45,.05,.6,1)', fill: 'forwards' }));
        await Promise.all(animations.map(animation => animation.finished));
      }
      if (this.#closing !== closing) return;
      this.#envelope.items.classList.remove('is-risen');
      await this.#envelope.foldClosed(still);
      if (this.#closing === closing) this.reset();
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      if (this.#closing === closing) {
        this.#envelope.items.inert = false;
        this.#closing = null;
      }
    }
  }

  // Studio can change the ambient layers while the flap and inserts are moving.
  // Keep their animated nodes attached instead of rebuilding the envelope.
  updateEffects(document) {
    this.#document = document;
    this.#design = document.cardStudio;
    this.#ambienceActive = true;
    this.#renderAmbience();
  }

  async #surprise(kind) {
    const playback = this.#effectPlayback;
    const signal = playback?.signal;
    if (!signal || signal.aborted || reducedMotion()) return;
    const design = { ...this.#design, openEffect: { ...this.#design.openEffect, kind } };
    if (playPaperSurprise(this.element, design, signal)) return;
    const plan = surprisePlan(design);
    if (!plan) return;
    const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => playback.abort();
    motion.addEventListener('change', stop, { signal });
    try {
      const field = await (await particleEngine())?.mount(this.element);
      if (field && !field.disposed && !signal.aborted) return await field.play(plan, { signal });
    } catch { /* Use the same particle motion without WebGL. */ }
    if (!signal.aborted && !motion.matches) playParticleFallback(this.element, kind, plan, signal);
  }

  #renderAmbience() {
    const effect = cardBackgroundEffect(this.#design);
    const inViewer = !this.#viewer.hidden && (this.#options.modalViewer || effect.kinds.includes('butterfly-glide'));
    const parent = inViewer ? this.#viewer : this.element;
    if (this.#ambience.element.parentNode !== parent) parent.append(this.#ambience.element);
    if (!effect.kinds.length) this.#ambience.reset();
    else this.#ambience.render(effect, this.#design.background);
    this.#shadeText();
  }

  #shadeFrame = null;

  #shadeText() {
    const layer = this.#ambience.element;
    if (this.#viewer.hidden || this.signal.aborted || !layer.childElementCount) {
      layer.style.removeProperty('mask-image');
      return;
    }
    if (this.#shadeFrame !== null) return;
    this.#shadeFrame = requestAnimationFrame(() => {
      this.#shadeFrame = null;
      if (this.signal.aborted || this.#viewer.hidden) return;
      const box = layer.getBoundingClientRect();
      const masks = ['radial-gradient(ellipse at center, #0009, #000 85%)'];
      for (const text of this.#viewerCard.querySelectorAll('.cs-viewer__card .cs-el__text, .cs-viewer__sheet h2, .cs-viewer__intro, .cs-detail__title, .cs-page-nav')) {
        if (masks.length > 8) break;
        const rect = text.getBoundingClientRect();
        if (!rect.width || rect.bottom < box.top || rect.top > box.bottom) continue;
        const x = rect.left - box.left + rect.width / 2;
        const y = rect.top - box.top + rect.height / 2;
        masks.push(`radial-gradient(ellipse ${rect.width * .75 + 12}px ${rect.height + 10}px at ${x}px ${y}px, #0005 50%, #000 100%)`);
      }
      layer.style.maskImage = masks.join(', ');
    });
  }

  // Đóng phong thư về trạng thái ban đầu (Studio/Xem trước).
  reset({ restoreFocus = true, animateSeal = false } = {}) {
    clearInterval(this.#insertClock);
    this.#effectPlayback?.abort();
    this.#flowerPlayback?.abort();
    this.#flowerPlayback = null;
    this.closeItem({ restoreFocus });
    this.#opening = null;
    this.#closing = null;
    this.#envelopePresented = false;
    this.#ambienceActive = false;
    this.#ambience.reset();
    this.#music.stop();
    this.#lean?.cancel();
    this.#lean = null;
    this.#envelope.close({ animateSeal });
    this.#envelope.items.inert = false;
    this.element.removeAttribute('data-stage-expanded');
    this.#envelope.items.classList.remove('is-risen', 'is-settled');
    for (const node of this.#inserts) for (const animation of node.getAnimations()) animation.cancel();
    for (const node of this.#inserts) node.tabIndex = -1;
    this.hint.hidden = this.#options.showHint === false;
    if (this.#design) this.#renderCover();
  }

  openItem(kind, origin, { reveal = false, focus = true } = {}) {
    // Automatic zoom shares the opening timeline. Manual navigation still cancels it.
    if (!reveal) {
      this.#effectPlayback?.abort();
      this.#flowerPlayback?.abort();
    }
    if (this.#options.editItem?.(kind, { reveal })) return;
    this.#cancelZoom();
    this.#viewer.removeAttribute('data-closing');
    this.#source = origin?.closest('.cs-insert') ?? null;
    this.#returnFocus = focus ? origin : null;
    this.#viewerKind = kind;
    this.#viewer.hidden = false;
    this.#viewer.append(this.#corner);
    this.#viewer.setAttribute('aria-label', origin?.getAttribute('aria-label') ?? this.#options.labels.card);
    this.#scene.inert = true;
    const modal = this.#options.modalViewer;
    this.#viewer.setAttribute('aria-modal', String(Boolean(modal || focus)));
    if (modal) this.#viewer.showModal();
    else if (this.#options.paintBackground !== false) applyBackground(this.#viewer, this.#design.background);
    const controls = this.#showItem(kind);
    this.#renderAmbience();
    if (focus) (modal ? this.#back : controls ?? this.#back).focus({ preventScroll: true });
    if (!reveal && !reducedMotion()) void this.#zoomItem();
  }

  #returnFocus = null;
  #source = null;
  #zoom = null;

  #cancelZoom() {
    const zoom = this.#zoom;
    this.#zoom = null;
    if (!zoom) return;
    for (const animation of zoom.animations) animation.cancel();
    this.#viewer.classList.remove('is-revealing');
  }

  async #zoomItem(close) {
    const target = this.#viewerCard.querySelector('.cs-viewer__card') ?? this.#viewerCard.firstElementChild;
    if (!target) return close?.();
    // Reverse all layers on the same timeline, including a Back tap mid-spring.
    if (close && this.#zoom?.target === target) {
      // reverse() seeks to the far end when playback hasn't started yet.
      if (!(this.#zoom.animations[0].currentTime > 0)) return close();
      this.#zoom.close = close;
      for (const animation of this.#zoom.animations) animation.playbackRate = -1;
      return;
    }
    this.#cancelZoom();
    const source = this.#source?.isConnected ? this.#source
      : this.#inserts.find(node => node.dataset.item === this.#source?.dataset.item);
    const from = source?.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    if (!to.width || !to.height) return close?.();
    const inPocket = from?.width && from.height && !this.#viewerCard.scrollTop;
    let origin = 'scale(.95)';
    if (inPocket) {
      const dx = from.left + from.width / 2 - to.left - to.width / 2;
      const dy = from.top + from.height / 2 - to.top - to.height / 2;
      const angle = parseFloat(getComputedStyle(source).getPropertyValue('--item-angle')) || 0;
      // Bounding rectangles include the tilt. Use the unrotated insert for scale.
      const scale = Math.min(source.offsetWidth / to.width, source.offsetHeight / to.height);
      origin = `translate(${dx}px,${dy}px) rotate(${angle}deg) scale(${scale})`;
    }
    const duration = close ? 310 : 460;
    const animations = [];
    const play = (node, frames) => {
      const animation = node.animate(frames, { duration, fill: 'both', direction: close ? 'reverse' : 'normal' });
      animations.push(animation);
      return animation;
    };
    // The envelope and the viewer share their backdrop. Only cross-fade the
    // original insert while the moving copy is still at its exact position.
    if (!this.#viewerCard.scrollTop && !this.#options.modalViewer) this.#viewer.classList.add('is-revealing');
    const move = play(target, [
      { transform: origin, opacity: 0 },
      { transform: origin, opacity: 1, offset: .09, easing: close ? 'cubic-bezier(.55,0,.75,.98)' : 'cubic-bezier(.26,.05,.22,1)' },
      ...(close ? [] : [{ transform: 'translate(0,0) rotate(0deg) scale(1.016)', opacity: 1, offset: .72, easing: 'ease-in-out' }]),
      { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1 },
    ]);
    play(this.#scene, [{ opacity: 1 }, { opacity: 1, offset: .09 }, { opacity: 0, offset: .74 }, { opacity: 0 }]);
    if (inPocket) play(source, [{ opacity: 1 }, { opacity: 0, offset: .075 }, { opacity: 0 }]);
    const controls = [this.#back, ...this.#viewerCard.querySelectorAll('.cs-page-nav, .cs-viewer__read, .cs-viewer__stage > .cs-details')];
    for (const node of controls) play(node, [{ opacity: 0 }, { opacity: 0, offset: .48 }, { opacity: 1 }]);
    const zoom = this.#zoom = { target, animations, close };
    try {
      await move.finished;
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    }
    if (this.#zoom !== zoom) return;
    this.#cancelZoom();
    if (zoom.close) zoom.close();
    else this.#shadeText();
  }

  /** Mở thiệp chính rồi cuộn tới vùng nội dung chi tiết bên dưới (nút "Xem chi tiết sự kiện" trên phong thư). */
  openDetails(origin) {
    this.openItem('card', origin);
    if (this.#design.items.card.pageMode === 'paged' && this.#cardPages().length > 1) {
      this.#cancelZoom();
      this.#pageId = this.#cardPages()[1].id;
      this.#showCard();
      this.#back.focus({ preventScroll: true });
      return;
    }
    const details = this.#viewerCard.querySelector('.cs-details');
    if (!details) return;
    details.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
    details.querySelector('h2')?.setAttribute('tabindex', '-1');
    details.querySelector('h2')?.focus({ preventScroll: true });
  }

  closeItem({ restoreFocus = true, animate = false } = {}) {
    if (this.#viewer.hidden) return;
    if (animate && !reducedMotion()) {
      if (this.#viewer.hasAttribute('data-closing')) return;
      this.#viewer.setAttribute('data-closing', '');
      void this.#zoomItem(() => this.closeItem({ restoreFocus }));
      return;
    }
    this.#cancelZoom();
    this.#viewer.removeAttribute('data-closing');
    this.#source = null;
    this.#effectPlayback?.abort();
    // Nội dung chi tiết được giữ lại cho lần mở sau: dừng nhạc của khối Nhạc khi rời thiệp.
    for (const audio of this.#viewerCard.querySelectorAll('audio')) audio.pause();
    this.#stopAudio?.();
    this.#stopAudio = null;
    this.#viewerKind = null;
    clearInterval(this.#clock);
    this.#clock = null;
    if (this.#options.modalViewer) this.#viewer.close();
    this.#viewer.hidden = true;
    this.#shadeText();
    if (this.#ambienceActive) this.#renderAmbience();
    else {
      if (this.#ambience.element.parentNode !== this.element) this.element.append(this.#ambience.element);
      this.#ambience.reset();
    }
    this.element.append(this.#corner);
    this.#viewerCard.replaceChildren();
    this.#viewerCard.classList.remove('is-scroll');
    this.#scene.inert = false;
    if (restoreFocus && !this.signal.aborted) {
      const origin = this.#returnFocus;
      const trigger = origin?.isConnected ? origin : this.#inserts.find(item => item.dataset.item === origin?.dataset.item);
      trigger?.focus({ preventScroll: true });
    }
    this.#returnFocus = null;
  }

  #showItem(kind) {
    const labels = this.#options.labels;
    const { gift, photo, sticker, video } = this.#design.items;
    if (kind === 'card' || kind === 'paper') {
      // Chạm vào thiệp là thấy ngay nội dung thiệp, không qua trang giới thiệu.
      this.#viewerKind = 'content';
      this.#pageId = kind === 'paper' ? PAPER_ITEM_ID : this.#entryPage();
      this.#showCard();
      return null;
    }
    if (kind === 'record') return this.#showRecord();
    if (kind === 'countdown') {
      const ticket = countdownTicket(this.#design.items.countdown);
      this.#viewerCard.replaceChildren(ticket);
      clearInterval(this.#clock);
      this.#clock = watchCountdowns(ticket);
      return null;
    }
    if (kind === 'gift' && gift.prizes?.length) {
      this.#showGiftDraw(gift);
      return null;
    }
    if (kind === 'gift') {
      // Hộp quà cũ (chưa có Random Gift): nắp bật lên rồi lộ lời nhắn (và ảnh nếu có) bên trong.
      const box = giftBox(gift);
      let image = null;
      if (gift.assetId) {
        image = memoryPhoto(gift, this.#options.assetUrl, gift.title || labels.gift);
        image.className = 'cs-viewer__gift-photo';
      }
      const sheet = html('div', 'cs-viewer__sheet cs-viewer__gift', box,
        html('h2', '', gift.title?.trim() || labels.giftTitle),
        image, gift.message?.trim() ? html('p', 'cs-viewer__intro', gift.message.trim()) : null);
      this.#viewerCard.replaceChildren(sheet);
      requestAnimationFrame(() => box.classList.add('is-open'));
      return null;
    }
    if (kind === 'video') {
      if (video.empty) {
        this.#viewerCard.replaceChildren(html('div', 'cs-viewer__sheet', t('cardStudio.videoItem.noClip')));
        return null;
      }
      const player = html('video', 'cs-viewer__video');
      player.controls = true;
      player.playsInline = true;
      player.preload = 'metadata';
      player.src = this.#options.assetUrl(video.assetId);
      if (video.posterId) player.poster = this.#options.assetUrl(video.posterId);
      this.#viewerCard.replaceChildren(player);
      return null;
    }
    if (kind === 'photo') {
      if (photo.photoAssetIds?.length) {
        const captions = (photo.caption || '').split('\n');
        const album = html('div', 'cs-viewer__album');
        photo.photoAssetIds.forEach((id, i) => {
          const label = captions[i] || t('cardStudio.print.number', { number: i + 1 });
          const image = memoryPhoto({ assetId: id }, this.#options.assetUrl, label);
          const note = html('span', '', label);
          const tile = html('button', 'cs-viewer__album-print', image, note);
          tile.type = 'button';
          note.hidden = true;
          tile.setAttribute('aria-pressed', 'false');
          tile.addEventListener('click', () => {
            image.hidden = !image.hidden;
            note.hidden = !image.hidden;
            tile.setAttribute('aria-pressed', String(image.hidden));
          });
          album.append(tile);
        });
        this.#viewerCard.replaceChildren(album);
        return null;
      }
      // Ảnh không khung: chạm vào chỉ phóng to ảnh.
      const image = memoryPhoto(photo, this.#options.assetUrl, photo.caption || labels.photo);
      const frame = html('figure', 'cs-viewer__photo cs-viewer__photo--plain', image);
      image.addEventListener('error', () => frame.replaceChildren(html('p', '', labels.imageError)), { once: true });
      this.#viewerCard.replaceChildren(frame);
    } else {
      const note = sticker.note?.trim();
      this.#viewerCard.replaceChildren(html('div', 'cs-viewer__sheet cs-viewer__sticker',
        enclosureSticker(sticker, this.#options.assetUrl), html('h2', '', labels.stickerName(sticker.stickerId)),
        note ? html('p', 'cs-viewer__intro', note) : null));
    }
    return null;
  }

  // Hộp quà có Random Gift: nắp bật tung kèm pháo giấy, thẻ quà úp bật lên từ trong hộp; người nhận quay để lộ món quà,
  // trúng quà thì pháo giấy bung lần nữa và lời nhắn của người gửi hiện ra.
  #showGiftDraw(gift) {
    const labels = this.#options.labels;
    const box = giftBox(gift);
    const colors = [gift.color ?? '#c8243f', gift.ribbon ?? '#f6d56b', '#ffffff', '#f4cf78', '#e9a7a2'];
    const message = gift.message?.trim() ? html('p', 'cs-viewer__intro cs-viewer__gift-message', gift.message.trim()) : null;
    if (message) message.hidden = true;
    const sheet = html('div', 'cs-viewer__sheet cs-viewer__gift cs-viewer__gift--draw');
    const draw = html('div', 'cs-viewer__gift-draw', renderRandomGift(gift, {
      interactive: true, assetUrl: this.#options.assetUrl, celebrate: true, mystery: true,
      onWin: () => {
        if (!message?.hidden) return;
        message.hidden = false;
        if (!reducedMotion()) message.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
          { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      },
    }));
    sheet.append(box, html('h2', '', gift.title?.trim() || labels.giftTitle), draw, ...[message].filter(Boolean));
    this.#viewerCard.replaceChildren(sheet);
    requestAnimationFrame(() => box.classList.add('is-open'));
    if (reducedMotion()) return;
    draw.animate([{ opacity: 0, transform: 'translateY(-46px) scale(.55)' }, { opacity: 1, transform: 'none' }],
      { ...springMotion({ stiffness: 210, damping: 16 }), delay: 420, fill: 'backwards' });
    const viewer = this.#viewer;
    globalThis.setTimeout(() => {
      if (viewer.hidden || !box.isConnected) return;
      const sheetBox = sheet.getBoundingClientRect();
      const lid = box.getBoundingClientRect();
      confettiBurst(sheet, { x: (lid.left + lid.width / 2 - sheetBox.left) / sheetBox.width,
        y: (lid.top + lid.height * .3 - sheetBox.top) / Math.max(1, sheetBox.height), colors, spread: 1.4 });
    }, 360);
  }

  // Mâm đĩa than: đĩa quay và cần đọc hạ xuống khi phát; tên bài, lời nhắn, thanh tiến trình kéo được và nút phát tròn.
  #showRecord() {
    const labels = this.#options.labels;
    const record = this.#design.items.record;
    const track = record.trackId && soundtrackById(record.trackId);
    const audio = html('audio');
    audio.preload = 'none';
    if (!record.empty) audio.src = track ? track.src : this.#options.assetUrl(record.assetId);
    const feedback = html('p', 'cs-viewer__audio-status cs-record__feedback');
    feedback.setAttribute('role', 'status');
    const disc = html('div', 'cs-viewer__vinyl', html('span', 'cs-vinyl cs-viewer__disc', vinylLabel(this.#design)));
    const deck = html('div', 'cs-record__deck', disc,
      html('span', 'cs-record__arm', html('span', 'cs-record__head')), html('span', 'cs-record__light'));
    deck.setAttribute('aria-hidden', 'true');
    const title = record.title?.trim() || (track ? labels.track(track.titleKey) : labels.voice);
    const artist = track ? (record.title?.trim() ? labels.track(track.titleKey) + ' · ' + track.artist : track.artist) : null;
    const state = html('p', 'cs-record__state', html('span', 'cs-record__bars', html('i'), html('i'), html('i'), html('i')),
      html('span', '', ''));
    const player = html('div', 'cs-viewer__sheet cs-viewer__record-player', deck, state, html('h2', '', title),
      artist ? html('p', 'cs-record__artist', artist) : null,
      record.message ? html('p', 'cs-viewer__intro cs-record__message', record.message) : null);
    player.style.setProperty('--record-tint', vinylLabelColor(this.#design));
    this.#viewerCard.replaceChildren(player);
    if (record.empty) {
      state.hidden = true;
      feedback.textContent = t('cardStudio.packet.noAudio');
      player.append(feedback);
      return null;
    }
    const iconPath = d => svg('svg', { viewBox: '0 0 24 24', width: 22, height: 22, 'aria-hidden': 'true' }, svg('path', { d }));
    const button = (className, label, d) => {
      const node = html('button', className, iconPath(d));
      node.type = 'button';
      node.setAttribute('aria-label', label);
      node.title = label;
      return node;
    };
    const play = button('cs-record__play', labels.audioPlay, PLAY_ICON);
    const replay = button('cs-record__replay', t('cardStudio.packet.replay'), REPLAY_ICON);
    const elapsed = html('span', 'cs-record__time', '0:00');
    const total = html('span', 'cs-record__time', '–:––');
    const seek = html('input', 'cs-record__seek');
    Object.assign(seek, { type: 'range', min: '0', max: '1', step: '0.1', value: '0' });
    seek.setAttribute('aria-label', t('cardStudio.packet.seek'));
    player.append(html('div', 'cs-record__progress', elapsed, seek, total),
      html('div', 'cs-record__controls', replay, play), audio, feedback);
    // Đoạn nhạc thư viện và âm cá nhân đều dừng sau tối đa 10 giây.
    const length = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      return record.fullTrack ? duration : Math.min(duration || CARD_RECORD_SECONDS, CARD_RECORD_SECONDS);
    };
    const progress = () => {
      const end = length();
      const at = Math.min(audio.currentTime, end || audio.currentTime);
      seek.max = String(Math.max(end, .1));
      if (!seek.matches(':active')) seek.value = String(at);
      elapsed.textContent = clock(at);
      total.textContent = end ? clock(end) : '–:––';
      seek.setAttribute('aria-valuetext', clock(at) + ' / ' + (end ? clock(end) : '–:––'));
      player.style.setProperty('--record-progress', end ? (at / end * 100).toFixed(2) + '%' : '0%');
    };
    const start = () => {
      feedback.textContent = '';
      void audio.play().catch(error => {
        if (error.name !== 'AbortError') feedback.textContent = labels.audioError;
      });
    };
    play.addEventListener('click', () => {
      if (audio.paused) start();
      else audio.pause();
    });
    replay.addEventListener('click', () => {
      audio.currentTime = 0;
      progress();
      start();
    });
    seek.addEventListener('input', () => {
      audio.currentTime = Number(seek.value);
      progress();
    });
    const sync = () => {
      const playing = !audio.paused;
      const label = playing ? labels.audioPause : labels.audioPlay;
      play.setAttribute('aria-label', label);
      play.title = label;
      play.firstElementChild.firstElementChild.setAttribute('d', playing ? PAUSE_ICON : PLAY_ICON);
      player.classList.toggle('is-playing', playing);
      disc.firstElementChild.classList.toggle('is-playing', playing);
      state.lastElementChild.textContent = t(playing ? 'cardStudio.packet.nowPlaying' : 'cardStudio.packet.paused');
    };
    for (const name of ['playing', 'pause', 'ended']) audio.addEventListener(name, sync);
    for (const name of ['loadedmetadata', 'durationchange', 'timeupdate', 'seeked']) audio.addEventListener(name, progress);
    if (!record.fullTrack) audio.addEventListener('timeupdate', () => {
      if (audio.currentTime < CARD_RECORD_SECONDS) return;
      audio.pause();
      audio.currentTime = 0;
    });
    this.#stopAudio = () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    };
    sync();
    progress();
    start();
    return play;
  }

  #showCard() {
    const labels = this.#options.labels;
    const pages = this.#cardPages();
    let index = pages.findIndex(page => page.id === this.#pageId);
    if (index < 0) index = 0;
    this.#pageId = pages[index].id;
    // Thiệp mời: nội dung chi tiết nằm ngay dưới thiệp chính trong cùng khung cuộn.
    const details = this.#pageId !== PAPER_ITEM_ID && index === pages.length - 1
      ? this.#options.details?.() ?? null : null;
    const scroll = this.#viewerCard.scrollTop;
    const onRsvp = this.#options.onRsvp
      ? () => {
        // Biểu mẫu xác nhận ở ngay bên dưới thiệp thì chỉ cuộn tới, không đóng thiệp.
        if (index < pages.length - 1 && this.#design.items.card.pageMode === 'paged') {
          this.#pageId = pages.at(-1).id;
          this.#showCard();
        } else if (!details?.querySelector('[data-rsvp-host]')) this.closeItem();
        this.#options.onRsvp();
      } : null;
    const card = new CardView({ assetUrl: this.#options.assetUrl, text: element => this.#options.text(this.#document, element),
      interactive: true, onRsvp });
    const holder = html('div', 'cs-viewer__card', card.render({ ...this.#design, card: pageViewCard(this.#design, this.#pageId) }));
    const art = html('div', 'cs-viewer__art', holder);
    // Preserve the original paragraphs at reading size even in a tiny template slot.
    const messages = [...holder.querySelectorAll('.cs-el__message')];
    if (messages.length) {
      const label = t('cardStudio.player.readMessage');
      const read = html('button', 'cs-viewer__read', label);
      read.type = 'button';
      read.addEventListener('click', () => {
        const close = html('button', 'cs-tool', t('cardStudio.reply.close'));
        close.type = 'button';
        const values = new Set(messages.map(node => node.textContent));
        const body = html('div', 'cs-message-reader__body', ...[...values].map(value => html('p', '', value)));
        body.tabIndex = 0;
        const dialog = html('dialog', 'cs-message-reader', close, body);
        dialog.setAttribute('aria-label', label);
        dialog.addEventListener('keydown', event => event.stopPropagation());
        dialog.addEventListener('close', () => dialog.remove(), { once: true });
        close.onclick = () => dialog.close();
        art.append(dialog);
        dialog.showModal();
      });
      art.append(read);
    }
    const event = details || index < pages.length - 1 ? null : this.#eventDetails();
    const navigation = pages.length > 1 ? html('nav', 'cs-page-nav') : null;
    if (navigation) {
      const change = (offset, peek) => {
        const target = pages[index + offset];
        if (!target || !holder.isConnected || this.#viewer.hasAttribute('data-closing')) return;
        this.#cancelZoom();
        this.#effectPlayback?.abort();
        for (const media of holder.querySelectorAll('audio, video')) media.pause();
        this.#pageId = target.id;
        this.#showCard();
        this.#viewerCard.scrollTop = 0;
        const current = this.#viewerCard.querySelector('.cs-viewer__card');
        turnPage(holder, current, target.transition ?? 'none', offset, peek)?.addEventListener('finish', () => this.#shadeText(), { once: true });
        this.#viewerCard.querySelector('.cs-page-nav__label')?.focus({ preventScroll: true });
      };
      bindPageSwipe(art, holder, pages, index, change, id => {
        const peek = new CardView({ assetUrl: this.#options.assetUrl, thumbnail: true,
          text: element => this.#options.text(this.#document, element) });
        const model = pageViewCard(this.#design, id);
        const under = html('div', '', peek.render({ ...this.#design, card: model }));
        this.#fitPage(under, model, art.getBoundingClientRect());
        return under;
      });
      const go = (offset, label) => {
        const target = pages[index + offset];
        const button = html('button', 'cs-tool', label);
        button.type = 'button';
        button.disabled = !target;
        button.addEventListener('click', () => change(offset));
        return button;
      };
      const label = html('span', 'cs-page-nav__label', pages[index].title || labels.pageNumber(index + 1));
      label.tabIndex = -1;
      navigation.append(go(-1, labels.previousPage), label, go(1, labels.nextPage));
    }
    // Các trang thông tin nối liền ngay dưới thiệp chính (ngăn cách bằng đường gạch nhẹ), không cần nút "Lướt xuống".
    this.#viewerCard.classList.toggle('is-scroll', Boolean(details));
    // Thiệp chúc không có phần chi tiết: không truyền null vào replaceChildren (sẽ thành chữ "null").
    this.#viewerCard.replaceChildren(...[html('div', 'cs-viewer__content', art, navigation, event), details].filter(Boolean));
    this.#viewerCard.scrollTop = scroll;
    clearInterval(this.#clock);
    this.#clock = watchCountdowns(holder);
    this.#fitViewer();
  }

  #eventDetails() {
    if (this.#design.mode !== 'invitation') return null;
    const event = this.#design.event;
    const fields = ['title', 'date', 'time', 'place', 'dressCode', 'schedule', 'notes'].filter(key => event?.[key]?.trim());
    if (!fields.length) return null;
    const labels = this.#options.labels;
    const details = html('details', 'cs-viewer__event', html('summary', '', labels.event),
      html('dl', '', ...fields.flatMap(key => [html('dt', '', labels.eventField(key)), html('dd', '', event[key])])));
    details.addEventListener('toggle', () => this.#fitViewer());
    return details;
  }

  #fitViewer() {
    this.#scaleCard();
    const holder = this.#viewerCard.querySelector('.cs-viewer__card');
    if (!holder || this.#viewer.hidden) return;
    // Khung cuộn (thiệp mời có trang thông tin): thiệp vừa chiều cao khung, chừa một dải nhỏ để trang kế tiếp ló lên,
    // báo cho người xem biết còn nội dung bên dưới.
    const scrolling = this.#viewerCard.classList.contains('is-scroll');
    const navHeight = this.#viewerCard.querySelector('.cs-page-nav')?.offsetHeight ?? 0;
    const box = scrolling ? { width: this.#viewerCard.clientWidth, height: this.#viewerCard.clientHeight - VIEWER_PEEK - navHeight }
      : holder.parentElement.getBoundingClientRect();
    const scale = this.#fitPage(holder, pageViewCard(this.#design, this.#pageId), box);
    this.#shadeText();
    this.#viewerCard.style.setProperty('--detail-column', Math.round(CARD_SIZE.width * scale) + 'px');
  }

  #fitPage(holder, model, box) {
    const geometry = paperGeometry(model);
    const base = Math.min(box.width / CARD_SIZE.width, box.height / geometry.height);
    const desired = base * geometry.size;
    const margin = this.#viewerCard.classList.contains('is-scroll') ? 0 : 16;
    const scale = Math.min(desired, (Math.min(box.width, this.#viewerCard.clientWidth) + margin) / CARD_SIZE.width,
      box.height / geometry.height);
    holder.style.height = geometry.height * Math.max(.1, scale) + 'px';
    holder.firstElementChild.style.top = (geometry.height - CARD_SIZE.height) / 2 * Math.max(.1, scale) + 'px';
    holder.style.setProperty('--card-scale', String(Math.max(.1, scale)));
    return Math.max(.1, scale);
  }

  /** Studio rời khung phong thư: dừng nhạc nền đang phát thử. */
  stopMusic() {
    this.#music.stop();
  }

  dispose() {
    this.#lifecycle.abort();
  }
}
