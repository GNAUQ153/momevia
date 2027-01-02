import { soundtrackById } from '../../../shared/canvas/resources/soundtracks.js';
import { t } from '../../../core/i18n.js';
import { selectControl } from '../../../ui/select.js';
import { CARD_PAPER_POPUP, CARD_RECORD_SECONDS, CARD_RISE_SPIN, CARD_SIZE, ITEM_OFFSET_LIMIT, UPLOADED_STICKER, cardBackgroundEffect, cardPages, envelopeLayers, itemRotation, pageViewCard } from '../../../shared/card-studio/index.js';
import { effectiveOpeningEffect, openingCardPage } from '../../../shared/card-studio/opening-effects.js';
import { packagingPreset } from '../../../shared/card-studio/packaging.js';
import { particleEngine } from '../../../engines/index.js';
import { CardAmbience, playParticleFallback } from './ambience.js';
import { CardView, cardPhotoUrl, mountReadingCard, readingMessages, recipientCardPhoto } from './card.js';
import { bindCardBackgroundTap, CARD_TRANSITION_EASING, cardPose, cardTransitionOrigin } from './card-transition.js';
import { paperGeometry } from './paper/paper-shape.js';
import { bindPageSwipe, turnPage } from './paper/page-turn.js';
import { enclosedStickerKeys, isEnclosedSticker, PAPER_ITEM_ID, STICKER_ITEM_LIMITS } from '../../../shared/card-studio/model.js';
import { coverCopy } from './details.js';
import { fitRedPacketInsert, packetInsertBounds, slideRedPacketInsert } from './red-packet.js';
import { EnvelopeView } from './envelope.js';
import { fitPackageItem, packageArea, placePackageItem } from './package-layout.js';
import { CardMusic } from './media/music.js';
import { isFlowerBloom, playFlowerBloom, preloadFlowerTextures } from './effects/flower-bloom.js';
import { countdownTicket, enclosureSticker, envelopeInserts, giftBox, memoryPhoto, vinylLabel, vinylLabelColor } from './inserts.js';
import { confettiBurst, renderRandomGift } from './paper/random-gift.js';
import { applyBackground, html, svg } from './paint.js';
import { EnvelopeSounds } from './media/sfx.js';
import { watchCountdowns } from './paper/utilities.js';
import { playInkReveal, playPocketPopup } from './effects/paper-openings.js';
import { playPaperSurprise } from './effects/paper-surprises.js';
import { playWeddingRings, weddingRingsImage } from './effects/wedding-rings.js';
import { playGiltPetalBurst } from './effects/gilt-petal-burst.js';
import { playButterflies } from './effects/butterfly-flight.js';
import { boxingGloveImage, playBoxingGlove } from './effects/boxing-glove.js';
import { JACK_IN_THE_BOX, JACK_SECONDS, playJackInTheBox } from './effects/jack-in-the-box.js';
import { insertEdges, riseFromPocket, surprisePlan, springMotion } from './experience-motion.js';
import { RecipientQuality, recipientRenderCost, waitForOpeningMotion } from './recipient-quality.js';
import { recipientRecovery } from './recipient-recovery.js';

export { applyBackground } from './paint.js';

// Phần trang kế tiếp ló lên dưới thiệp chính trong khung cuộn (px).
const VIEWER_PEEK = 56;
const VIEWER_ZOOM_LEVELS = [1, 1.25, 1.5, 2, 3];
// Người nhận thường mở thư khi chất lượng còn ở mức nhẹ (chưa đủ 8–10 giây chạy mượt để nâng mức):
// hiệu ứng mở thư người gửi đã chọn vẫn phải thấy rõ, nên có số hạt tối thiểu riêng.
const OPENING_MIN_PARTICLES = 12;
const openingParticles = budget => budget && (budget.particles ? Math.max(OPENING_MIN_PARTICLES, Math.floor(budget.particles / 2)) : 0);

// Chỉ nền trống mới đưa người xem về phong thư. Không đóng khi kéo, cuộn
// hoặc khi bắt đầu bấm trên nội dung rồi thả ở bên ngoài.
// Biểu tượng của mâm đĩa than: phát, tạm dừng, phát lại từ đầu.
const PLAY_ICON = 'M8 5.6v12.8a1 1 0 0 0 1.5.86l10.3-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6Z';
const PAUSE_ICON = 'M7 5h3.2v14H7zM13.8 5H17v14h-3.2z';
const clock = seconds => {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
};
const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

function navigationArrow(offset, label) {
  const button = html('button', 'cs-page-nav__step', svg('svg', {
    viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  }, svg('path', { d: offset < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7' })));
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.title = label;
  return button;
}

/**
 * Trải nghiệm người nhận: phong thư đóng → mở → vật phẩm nhô lên → nhấn vật phẩm để xem toàn màn hình → quay lại.
 * Studio (xem trước) và trang người nhận dùng chung lớp này nên luôn hiển thị giống nhau.
 */
export class CardExperience {
  #options;
  #quality;
  #recovery;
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
  // Trang đã tải trước (ảnh, phông chữ) cho thiệp đang mở, để chuyển trang không phải chờ tải.
  #warmed = new WeakMap();
  #viewerKind = null;
  #closePending = false;
  #viewerZoom;
  #viewerZoomIndex = 0;
  #readMessage;
  #pageId = null;
  #preparedPage = null;
  #photoTimer = null;
  #insertViews = [];
  #pendingInserts = [];
  #viewerView;
  #peekView;
  #disposeMessage;
  #itemWork;
  #clock = null;
  #insertClock = null;
  #scene;
  #back;
  #packageClose;
  #packetPicker = null;
  #packetAction = null;
  #packetHint = html('button', 'cs-red-packet__hint');
  #stopAudio;
  #cardItem = null;
  #cardObserver = null;
  #inserts = [];
  #stickerKeys = [];
  #packageSlots = new WeakMap();
  // Vật phẩm đang kéo: khung đổi cỡ giữa chừng không được kéo nó về chỗ đã lưu.
  #draggedItem = null;
  #lifecycle = new AbortController();
  #opening = null;
  #openingTap = false;
  #openingWork;
  #envelopePresented = false;
  #closing = null;
  #closingWork;
  #effectPlayback = null;
  #flowerPlayback = null;
  #flowerTextures = null;
  #releaseOpeningBudget = null;
  #measureFrame = 0;
  #insertFrame = 0;
  // Thiệp mời: phong thư ngả ra sau (3D) trong lúc mở, huỷ khi thiệp đã phóng to.
  #lean = null;
  // Gốc công khai cho nút nổi của trình đọc và lớp nền của bản xem trước.
  element;

  /**
   * @param {HTMLElement} host
   * @param {{ assetUrl: (id: string) => string, labels: { open: string, back: string, ambience: string, item: (name: string) => string, card: string },
   *   signal?: AbortSignal, modalViewer?: boolean, closeLabel?: string, closeOnEdge?: boolean, showHint?: boolean,
   *   text: (document: object, element: object) => string, initials: (document: object) => string,
   *   recipient: (document: object) => string, onOpen?: () => void, onItem?: (kind: string) => void,
   *   editItem?: (kind: string, options: { reveal: boolean, origin?: HTMLElement }) => boolean, paintBackground?: boolean,
   *   selectCard?: (origin: HTMLElement) => void,
   *   onItemMove?: (kind: string, position: object) => void, onItemRemove?: (kind: string) => void,
   *   details?: () => HTMLElement | null, photoPlaceholder?: boolean, preparePagePhotos?: boolean, viewerZoom?: boolean,
   *   quietPreview?: boolean,
   *   recipientRendering?: { safe: boolean }, onDetailsVisibility?: (visible: boolean) => void }} options
   * `details` (thiệp mời): vùng nội dung chi tiết đặt ngay dưới thiệp chính khi chạm vào thiệp, người nhận lướt xuống để đọc.
   * `paintBackground: false` (Studio): không tự vẽ phông nền; khung chứa vẽ một lớp phủ kín, không co theo mức thu phóng.
   * `photoPlaceholder` (Studio): thiệp chính trong phong thư hiện ô ảnh trống bằng cảnh trời mây như khung thiết kế.
   */
  constructor(host, options) {
    this.#options = options;
    const signal = AbortSignal.any([this.#lifecycle.signal, ...(options.signal ? [options.signal] : [])]);
    this.signal = signal;
    this.element = html('section', 'cs-experience');
    if (options.recipientRendering) {
      this.#recovery = recipientRecovery(host.ownerDocument.defaultView, signal);
      this.#quality = new RecipientQuality(host.ownerDocument, {
        safe: options.recipientRendering.safe || this.#recovery.safe, signal,
        onChange: budget => this.#qualityChanged(budget),
      });
      this.element.dataset.quality = this.#quality.budget.name;
    }
    this.#ambience = new CardAmbience(options.labels.ambience, signal, this.#quality ? () => this.#syncStickerMotion() : undefined);
    this.#music = new CardMusic(options.labels.music, signal);
    this.#corner = html('div', 'cs-experience__corner', this.#music.button, this.#ambience.button);
    this.#envelope = new EnvelopeView({
      signal, label: options.labels.open, onActivate: event => void this.open({ activation: event }),
      onPacketAction: control => {
        if (this.#options.showHint === false || this.#packetAction === control) return;
        this.#packetAction = control;
        this.#packetHint.textContent = control.title;
      },
      closeLabel: options.closeLabel,
      closeOnEdge: options.closeOnEdge,
      onClose: () => void this.#closeEnvelope(),
      onPackageClose: velocity => this.closePackage(velocity),
    });
    this.#packetHint.type = 'button';
    // The matching flap/flip button already owns the keyboard action.
    this.#packetHint.tabIndex = -1;
    this.#packetHint.addEventListener('click', () => this.#packetAction?.click(), { signal });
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
    const dismiss = () => this.closeItem({ animate: true, closePacket: true });
    this.#back.addEventListener('click', dismiss, { signal });
    this.#packageClose = html('button', 'cs-package-close', t('cardStudio.packaging.close'));
    this.#packageClose.type = 'button';
    this.#packageClose.hidden = true;
    this.#packageClose.addEventListener('click', () => this.closeRedPacket() || this.closePackage(), { signal });
    bindCardBackgroundTap(this.#viewer, ({ target }) => target === this.#viewer
      || target.matches('.cs-viewer__stage, .cs-viewer__content, .cs-viewer__art, .cs-viewer__album'), dismiss, signal);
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
    if (options.viewerZoom) {
      const control = (label, symbol, action) => {
        const button = html('button', '', symbol);
        button.type = 'button';
        button.setAttribute('aria-label', label);
        button.title = label;
        button.addEventListener('click', action, { signal });
        return button;
      };
      const less = control(t('cardStudio.zoom.out'), '−', () => this.#setViewerZoom(this.#viewerZoomIndex - 1));
      const fit = control(t('cardStudio.zoom.fit'), '100%', () => this.#setViewerZoom(0));
      const more = control(t('cardStudio.zoom.in'), '+', () => this.#setViewerZoom(this.#viewerZoomIndex + 1));
      const group = html('div', 'cs-viewer__zoom', less, fit, more);
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', t('cardStudio.player.zoom'));
      group.hidden = true;
      this.#viewerZoom = { group, less, fit, more };
      this.#viewer.append(group);
    }
    this.#viewer.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }
      if (event.key !== 'Tab') return;
      const controls = [...this.#viewer.querySelectorAll('button, input, select, textarea, summary, a[href], video[controls], [tabindex="0"]')]
        .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') && !control.closest('[inert]') && control.getClientRects().length);
      const next = controls[event.shiftKey ? controls.length - 1 : 0];
      if (event.target !== this.#viewerCard && globalThis.document.activeElement !== controls[event.shiftKey ? 0 : controls.length - 1]) return;
      event.preventDefault();
      next?.focus();
    }, { signal });
    this.#scene = html('div', 'cs-experience__scene', this.#envelope.element);
    this.element.append(this.cover, this.#scene, this.hint, this.coverOpen, this.#viewer, this.#ambience.element, this.#corner, this.#packageClose);
    host.append(this.element);
    // WebKit có thể gửi click của lần chạm mở gói đến vật phẩm vừa lộ ra.
    // Lần chạm mới vẫn dùng được ngay, kể cả khi đang giảm chuyển động.
    this.element.addEventListener('pointerdown', () => { this.#openingTap = false; }, { capture: true, signal });
    this.element.addEventListener('click', event => {
      const openingTap = this.#openingTap;
      this.#openingTap = false;
      if (!openingTap || event.detail === 0 || !event.target.closest?.('.cs-insert, .cs-player__read')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true, signal });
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
      cancelAnimationFrame(this.#insertFrame);
      cancelAnimationFrame(this.#measureFrame);
      this.reset();
      if (this.#quality) this.#music.dispose();
      this.#flowerTextures = null;
      this.#sounds.dispose();
      this.element.remove();
    }, { once: true });
    if (this.#quality) this.element.addEventListener('load', event => {
      if (event.target instanceof HTMLImageElement) this.#measureArtwork();
    }, { capture: true, signal });
  }

  get opened() {
    return this.#envelope.opened;
  }

  get envelope() {
    return this.#envelope;
  }

  returnCardFrom(source) {
    if (!source || !this.opened || this.#still() || this.#envelope.element.dataset.side === 'back') return;
    const target = this.#cardItem?.querySelector('.cs-item__card');
    if (!target) return;
    const from = cardTransitionOrigin(source, target.getBoundingClientRect());
    if (!from) return;
    target.animate([{ transform: from }, { transform: 'none' }],
      { duration: 320, easing: CARD_TRANSITION_EASING, fill: 'backwards' });
  }

  closePackage(velocity = 0) {
    if (!this.#envelope.packageOpening || !this.opened || this.#opening || this.#closing || !this.#viewer.hidden) return false;
    void this.#closeEnvelope(velocity);
    return true;
  }

  closeFromStudio() {
    if (this.#closing) return;
    if (!this.opened || !this.#viewer.hidden) {
      this.reset({ restoreFocus: false, animateSeal: true });
    } else if (this.#opening) {
      this.#closePending = true;
    } else {
      void this.#closeEnvelope();
    }
  }

  #hasOtherContents() {
    return this.#inserts.some(node => node !== this.#cardItem) ||
      this.#design.envelope.stickers.some(item => item.surface === 'inside' && !item.hidden);
  }

  #syncPackageClose() {
    const packet = this.#design?.envelope.delivery === 'red-packet' && this.#hasOtherContents() && !this.#options.onItemMove;
    this.#packageClose.textContent = t(packet ? 'cardStudio.canvas.close' : 'cardStudio.packaging.close');
    const ready = (this.#envelope.packageOpening || packet) && this.opened && this.#viewer.hidden && !this.#closing
      && this.#envelope.items.classList.contains('is-settled');
    // Studio has its own close button. The reader still needs the floating one.
    this.#packageClose.hidden = !ready || Boolean(this.#options.onItemMove);
    if (this.#packetPicker) this.#packetPicker.hidden = !ready;
    this.#envelope.setPackageCloseEdges(Boolean(ready));
  }

  #setDocument(document) {
    if (document !== this.#document) this.#clearPreparedPage();
    const opening = effectiveOpeningEffect(document.cardStudio, element => this.#options.text(document, element));
    const previous = this.#design && effectiveOpeningEffect(this.#design, element => this.#options.text(this.#document, element));
    if (previous !== opening) {
      this.#flowerPlayback?.abort();
      this.#effectPlayback?.abort();
      if (!this.#quality && opening === 'boxing-glove' && !reducedMotion()) boxingGloveImage();
      if (!this.#quality && opening === 'wedding-rings' && !reducedMotion()) weddingRingsImage();
    }
    this.#document = document;
    this.#design = document.cardStudio;
    this.#quality?.setCost(recipientRenderCost(this.#design, element => this.#options.text(document, element)));
    if (!this.#quality && !this.#options.quietPreview && opening && isFlowerBloom(opening)) {
      if (!reducedMotion()) this.#flowerTextures ??= preloadFlowerTextures();
    } else {
      this.#flowerTextures = null;
    }
  }

  #still() {
    return reducedMotion() || this.#quality?.budget.opening === 'instant';
  }

  // Dựng lại từ dữ liệu (Studio gọi mỗi khi thiết kế đổi): giữ trạng thái mở/xoay hiện tại.
  render(document) {
    if (this.#design && (this.#design.envelope.packaging !== document.cardStudio.envelope.packaging || this.#design.envelope.delivery !== document.cardStudio.envelope.delivery)) {
      this.reset({ restoreFocus: false });
    }
    const focus = this.element.ownerDocument.activeElement;
    const focusedItem = this.#inserts.find(node => node.contains(focus))?.dataset.item;
    const launchSelector = '.cs-package__trigger:not([hidden]), .cs-env__seal[tabindex="0"], .cs-env__open-surface[tabindex="0"]';
    const focusedSeal = this.#envelope.body.contains(focus) && focus.matches(launchSelector);
    this.#setDocument(document);
    if (this.#options.paintBackground !== false) applyBackground(this.element, this.#design.background, this.#options.assetUrl);
    this.element.dataset.mode = this.#design.mode;
    const packet = this.#design.envelope.delivery === 'red-packet';
    this.element.toggleAttribute('data-red-packet', packet);
    const wrap = packet ? null : packagingPreset(this.#design.envelope.packaging);
    if (wrap) this.element.dataset.packaging = wrap.kind;
    else delete this.element.dataset.packaging;
    this.coverOpen.textContent = wrap ? t(`cardStudio.packaging.open.${wrap.kind}`) : (this.#options.labels.coverOpen ?? this.#options.labels.open);
    const backLabel = wrap ? t('cardStudio.packaging.back') : this.#options.labels.back;
    this.#back.setAttribute('aria-label', backLabel);
    this.#back.title = backLabel;
    this.#music.render(this.#design, this.#options.assetUrl);
    this.#envelope.render(this.#design, { recipient: this.#options.recipient(document), initials: this.#options.initials(document), assetUrl: this.#options.assetUrl });
    this.#renderItems();
    this.#renderCover();
    this.#syncPackageClose();
    if (focusedItem && this.#viewer.hidden && this.opened) {
      const item = this.#inserts.find(node => node.dataset.item === focusedItem) ?? this.#inserts[0];
      item?.focus({ preventScroll: true });
    } else if (focusedSeal && !this.opened) {
      this.#envelope.body.querySelector(launchSelector)?.focus({ preventScroll: true });
    }
    if (this.#ambienceActive || !this.#viewer.hidden) this.#renderAmbience();
    if (this.#viewerKind === 'content' && !this.#zoom?.close) {
      this.#cancelZoom();
      this.#showCard();
    }
    this.#recovery?.mark('interactive');
    this.#observeQuality();
  }

  #renderItems() {
    for (const view of this.#insertViews) view.dispose();
    this.#insertViews = [];
    this.#pendingInserts = [];
    this.#stickerKeys = enclosedStickerKeys(this.#design.items);
    const revealed = this.opened && this.#envelope.body.classList.contains('is-open');
    const itemButton = (kind, style, art, place = this.#design.items[kind]) => {
      const labels = this.#options.labels;
      let name = kind.startsWith('decor:') ? labels.stickerName(place.stickerId) : labels[kind];
      if (isEnclosedSticker(kind)) {
        name = this.#stickerKeys.length === 1 ? labels.sticker
          : t('cardStudio.packet.stickerNumber', { name: labels.stickerName(place.stickerId), number: this.#stickerKeys.indexOf(kind) + 1 });
      }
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
      const activate = event => {
        event.stopPropagation();
        const closeAtEdge = edgePressed && (event.detail > 0 || event.pointerType === 'touch');
        edgePressed = false;
        if (this.#closing || !this.#envelope.items.classList.contains('is-risen')) return;
        if (closeAtEdge) return void this.#closeEnvelope();
        if (kind === 'card' && this.#options.selectCard && (event.detail > 0 || event.pointerType === 'touch')) {
          this.#options.selectCard(node);
          return;
        }
        // Hình trang trí: chạm vào chỉ rung nhẹ hoặc phát sáng, không mở màn hình xem.
        if (kind.startsWith('decor:')) return this.#playDecor(node, kind);
        this.openItem(kind, node);
      };
      let touchOpened = false;
      node.addEventListener('click', event => {
        if (touchOpened && event.detail) {
          event.stopPropagation();
          return;
        }
        activate(event);
      });
      if (kind === 'card' && this.#envelope.packageOpening) {
        // A browser can suppress the synthetic click immediately after the wrap drag.
        // A stationary touch ending on the printed card can open it on pointerup.
        let tap = null;
        node.addEventListener('pointerdown', event => {
          touchOpened = false;
          if (event.isPrimary && event.pointerType === 'touch') tap = { id: event.pointerId, x: event.clientX, y: event.clientY };
        });
        node.addEventListener('pointermove', event => {
          if (tap?.id === event.pointerId && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8) tap = null;
        });
        node.addEventListener('pointercancel', () => { tap = null; });
        node.addEventListener('pointerup', event => {
          const start = tap;
          tap = null;
          if (start?.id !== event.pointerId || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8
            || !node.contains(node.ownerDocument.elementFromPoint(event.clientX, event.clientY))) return;
          touchOpened = true;
          activate(event);
        });
      }
      return node;
    };
    const inserts = envelopeInserts(this.#design, this.#options.assetUrl, itemButton, this.#stickerKeys);
    const paperInsert = (kind, model, width, edge) => {
      const card = new CardView({ assetUrl: this.#options.assetUrl, thumbnail: true,
        publicView: Boolean(this.#quality), lazyPhotos: Boolean(this.#quality), responsivePhotos: Boolean(this.#quality),
        photoPlaceholder: Boolean(this.#options.photoPlaceholder), text: element => this.#options.text(this.#document, element) });
      const render = () => card.render({ ...this.#design, card: model });
      if (this.#quality) this.#insertViews.push(card);
      // A sliding tray or hinged cover exposes the thumbnail before pointerup.
      // Only the two paper pockets keep it completely hidden until the rise.
      if (this.#quality && !revealed && !this.#envelope.packageOpening) this.#pendingInserts.push(render);
      else render();
      const content = card.element;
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
    this.#packetPicker?.remove();
    this.#packetPicker = null;
    if (this.#design.envelope.delivery === 'red-packet' && !this.#options.onItemMove) {
      const readable = this.#inserts.filter(node => !node.dataset.item.startsWith('decor:'));
      if (readable.length > 1) {
        // Keep covered inserts reachable without moving the sender's layers.
        const label = t('cardStudio.tf.group.enclosures');
        const picker = selectControl({
          label, options: [['', label], ...readable.map(node => [node.dataset.item, node.getAttribute('aria-label')])],
          onChange: kind => {
            const source = readable.find(node => node.dataset.item === kind);
            picker.value = '';
            if (!source || picker.hidden) return;
            this.openItem(kind, source);
            if (!this.#viewer.hidden) this.#returnFocus = picker;
          },
        });
        picker.classList.add('cs-packet-picker');
        picker.hidden = true;
        this.#packetPicker = picker;
        this.element.append(picker);
      }
    }
    this.#envelope.items.classList.toggle('has-inserts', inserts.length > 0);
    this.#envelope.items.classList.toggle('has-card', Boolean(this.#cardItem));
    // Thứ tự lớp do người gửi sắp xếp (mặc định: thiệp dưới cùng, hình trang trí trên cùng).
    const layers = new Map(envelopeLayers(this.#design).map((entry, index) => [entry.key, index + 1]));
    for (const node of this.#inserts) node.style.zIndex = String(layers.get(node.dataset.item) ?? 1);
    const inside = this.#envelope.items.querySelector(':scope > .cs-env__stickers--inside');
    this.#envelope.items.replaceChildren(...this.#inserts, ...(inside ? [inside] : []));
    // An open package can be rendered again after autosave. Fit its replacement
    // inserts before making them visible so they never paint outside the well.
    if (this.#envelope.packageOpening) this.#fitItems();
    if (revealed && this.#options.onItemMove && this.#design.envelope.delivery === 'red-packet') {
      this.#fitItems();
      this.#fitScene();
    }
    this.#envelope.items.classList.toggle('is-risen', revealed);
    clearInterval(this.#insertClock);
    if (this.#quality) this.#refreshClocks();
    else if (revealed) this.#insertClock = watchCountdowns(this.#envelope.items);
    if (this.#insertFrame) cancelAnimationFrame(this.#insertFrame);
    this.#insertFrame = requestAnimationFrame(() => {
      this.#insertFrame = 0;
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
    if (this.#envelope.packageOpening) {
      this.element.style.setProperty('--scene-lift', '.14');
      return;
    }
    const items = this.#envelope.items;
    let top = 0;
    for (const node of this.#inserts) {
      const style = getComputedStyle(node);
      const packet = this.#design.envelope.delivery === 'red-packet';
      const rise = (Number.parseFloat(style.getPropertyValue('--item-rise')) || 0) / 100;
      const angle = (Number.parseFloat(style.getPropertyValue('--item-angle')) || 0) * Math.PI / 180;
      const tilt = Math.abs(Math.sin(angle)) * node.offsetWidth / 2;
      const packetSticker = packet && isEnclosedSticker(node.dataset.item);
      // Mỗi hàng sticker cần khoảng trượt riêng. Các vật phẩm cũ dùng chung miệng bao.
      if (packetSticker) node.style.setProperty('--packet-rise', 'var(--item-rise)');
      const lift = packet && !packetSticker ? fitRedPacketInsert(node, items) : rise * node.offsetHeight;
      top = Math.min(top, items.offsetTop + node.offsetTop - lift - tilt);
    }
    // 0.41: chỗ cho nắp mở và thiệp ở vị trí mặc định; thêm 6% cho bóng đổ.
    const limit = this.#design.envelope.delivery === 'red-packet' ? 2.4 : 1.1;
    // Leave drag room above the open packet so small moves don't recenter the
    // entire workspace on release. Larger offsets still expand the scene.
    const editingPacket = this.#options.onItemMove && this.opened && this.#design.envelope.delivery === 'red-packet';
    const lift = Math.min(limit, Math.max(editingPacket ? 1.22 : .41, -top / width + .06));
    this.element.style.setProperty('--scene-lift', lift.toFixed(3));
  }

  #renderCover() {
    const design = this.#design;
    if (design.envelope.delivery === 'red-packet') {
      if (!this.hint.contains(this.#packetHint)) this.hint.replaceChildren(this.#packetHint);
    } else {
      this.#packetAction = null;
      this.hint.textContent = this.#options.labels.open;
    }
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
    this.coverOpen.hidden = !copy || !closed || this.#design.envelope.delivery === 'red-packet';
    this.hint.classList.toggle('is-covered', Boolean(copy));
  }

  // Thiệp mời: thiệp chính luôn là trang 'main'; các trang khác thuộc Nội dung chi tiết.
  #entryPage() {
    return openingCardPage(this.#design);
  }

  #cardPages(pageId = this.#pageId) {
    if (pageId === PAPER_ITEM_ID) return [{ id: PAPER_ITEM_ID, title: '' }];
    if (this.#design.mode !== 'invitation') return cardPages(this.#design);
    const pages = cardPages(this.#design);
    const main = pages.find(page => page.id === 'main');
    return this.#design.items.card.pageMode === 'paged' ? [main, ...pages.filter(page => page !== main)] : [main];
  }

  #preparePagePhotos(id) {
    if (!this.#options.preparePagePhotos || !id || this.#preparedPage?.id === id) return;
    const budget = this.#quality?.budget;
    if (budget) {
      this.#clearPreparedPage();
      if (!this.#quality.pagePhotos || !this.#quality.visible) return;
      this.#photoTimer = globalThis.setTimeout(() => {
        this.#photoTimer = null;
        if (!this.signal.aborted && this.#quality.visible) this.#loadPagePhotos(id, this.#quality.pagePhotos);
      }, 450);
    } else this.#loadPagePhotos(id, Infinity);
  }

  #loadPagePhotos(id, limit) {
    const photos = new Map();
    const card = pageViewCard(this.#design, id);
    for (const element of card.elements) {
      if (photos.size >= limit) break;
      if (element.hidden || element.type !== 'image') continue;
      const variant = this.#quality && !this.#viewerZoomIndex ? recipientCardPhoto(element, this.element.ownerDocument) : null;
      const src = variant?.src ?? cardPhotoUrl(element.props, this.#options.assetUrl);
      if (!src) continue;
      const image = this.element.ownerDocument.createElement('img');
      image.decoding = 'async';
      image.fetchPriority = 'low';
      image.src = src;
      photos.set(element.id, image);
    }
    // Giữ chính node đã tải, kể cả với URL ảnh riêng dùng Cache-Control: no-store.
    this.#preparedPage = { id, photos };
  }

  #clearPreparedPage() {
    globalThis.clearTimeout(this.#photoTimer);
    this.#photoTimer = null;
    if (this.#quality) for (const image of this.#preparedPage?.photos.values() ?? []) image.removeAttribute('src');
    this.#preparedPage = null;
  }

  #pagePhoto(id, consume = false) {
    const prepared = this.#preparedPage;
    if (!prepared || prepared.id !== id) return undefined;
    if (consume && !this.#quality) this.#preparedPage = null;
    return (elementId, src) => {
      const image = prepared.photos.get(elementId);
      if (image && image.getAttribute('src') === src && (!image.complete || image.naturalWidth)) {
        if (consume) prepared.photos.delete(elementId);
        return image;
      }
      return null;
    };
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
    const slot = this.#packageSlots.get(node);
    if (slot) return placePackageItem(node, slot, { x, y });
    node.style.setProperty('--item-shift-x', x + '%');
    node.style.setProperty('--item-shift-y', y + '%');
  }

  #itemPlacement(key) {
    return key.startsWith('decor:')
      ? this.#design.items.decor?.stickers.find(entry => entry.id === key.slice('decor:'.length))
      : this.#design.items[key];
  }

  #fitItems() {
    if (this.#envelope.packageOpening) {
      const well = this.#envelope.items;
      if (!this.#inserts.length || !well.clientWidth || !well.clientHeight) return;
      const drawer = this.#envelope.body.dataset.packaging === 'drawer';
      const area = packageArea(well, this.#envelope.body.dataset.packaging);
      const main = drawer && this.#inserts.length > 1 ? this.#cardItem : null;
      const items = main ? this.#inserts.filter(node => node !== main) : this.#inserts;
      const multiple = this.#stickerKeys.length > 1;
      // Nửa vùng kéo tay nắm ngăn kéo có thể phủ cột cuối trên điện thoại.
      const availableWidth = drawer && multiple ? well.clientWidth - Math.min(22, well.clientWidth * .2) : well.clientWidth;
      const primaryHeight = main ? well.clientHeight * (multiple ? .45 : .68) : 0;
      const columns = multiple
        ? Math.min(items.length, Math.ceil(Math.sqrt(items.length * availableWidth / (well.clientHeight - primaryHeight))))
        : Math.min(3, items.length);
      const rows = Math.ceil(items.length / columns);
      const width = availableWidth / columns, height = (well.clientHeight - primaryHeight) / rows;
      const fit = (node, left, top, width, height) => {
        if (node === this.#draggedItem) return;
        const [across, down] = getComputedStyle(node).aspectRatio.split('/').map(Number);
        const ratio = across > 0 && down > 0 ? across / down : node.offsetWidth / Math.max(1, node.offsetHeight);
        const key = node.dataset.item;
        const place = this.#itemPlacement(key);
        const sticker = isEnclosedSticker(key);
        const angle = sticker ? itemRotation(this.#design.items, key) : place.rotation ?? 0;
        const size = sticker ? (place.size ?? 100) / STICKER_ITEM_LIMITS.maxSize : 1;
        const slot = fitPackageItem(area, { left, top, width, height }, Math.max(.25, ratio), angle, size);
        this.#packageSlots.set(node, slot);
        Object.assign(node.style, { width: slot.itemWidth + 'px', height: slot.itemHeight + 'px', rotate: area.left < 0 ? '' : angle + 'deg' });
        if (area.left < 0) node.style.setProperty('--spread-angle', angle + 'deg');
        placePackageItem(node, slot, place.packagePosition ?? slot);
      };
      if (main) fit(main, 0, 0, well.clientWidth, primaryHeight);
      for (const [index, node] of items.entries()) {
        const row = Math.floor(index / columns);
        const count = Math.min(columns, items.length - row * columns);
        const x = (availableWidth - count * width) / 2 + (index % columns) * width;
        fit(node, x, primaryHeight + row * height, width, height);
      }
      this.#scaleCard();
      return;
    }
    for (const node of this.#inserts) {
      const kind = node.dataset.item;
      const place = this.#itemPlacement(kind);
      if (node === this.#draggedItem) continue;
      if (!place || (!place.x && !place.y && place.rotation === undefined && !(isEnclosedSticker(kind) && place.size > 100))) continue;
      const bounds = this.#moveBounds(node);
      if (bounds) this.#positionItem(node, this.#containItem(place.x ?? 0, place.y ?? 0, bounds));
    }
  }

  #currentPosition(node) {
    return { x: parseFloat(node.style.getPropertyValue('--item-shift-x')), y: parseFloat(node.style.getPropertyValue('--item-shift-y')) };
  }

  positionAtAngle(kind, angle) {
    if (this.#envelope.packageOpening) return {};
    const node = this.#inserts.find(item => item.dataset.item === kind);
    const bounds = node && this.#moveBounds(node, angle);
    if (!bounds) return {};
    const { x, y } = this.#currentPosition(node);
    return this.#containItem(x, y, bounds);
  }

  #moveBounds(node, angle = parseFloat(getComputedStyle(node).getPropertyValue('--item-angle')) || 0) {
    if (this.#envelope.packageOpening) return this.#packageSlots.get(node);
    const layer = this.#envelope.items;
    const width = layer.clientWidth, height = layer.clientHeight;
    if (!width || !height || !node.offsetWidth) return null;
    const style = getComputedStyle(node);
    const anchor = layer.offsetLeft + width * (parseFloat(style.getPropertyValue('--item-left')) || 50) / 100;
    const packet = this.#design.envelope.delivery === 'red-packet';
    if (packet && !isEnclosedSticker(node.dataset.item)) {
      const box = packetInsertBounds(node, angle);
      const center = (layer.offsetLeft + width / 2 - anchor) / width * 100;
      const range = Math.max(0, width - box.width) / width * 50;
      return { width, height, gripX: anchor, gripY: 0, minX: center - range, maxX: center + range,
        minY: Math.min(0, (box.height + 6 - this.#envelope.body.clientWidth * 2.3) / height * 100), maxY: 0 };
    }
    const art = insertEdges(node, style, angle);
    const top = layer.offsetTop + height - node.offsetHeight;
    const minX = -(anchor + art.left) / width * 100;
    const maxX = (this.#envelope.body.clientWidth - anchor - art.right) / width * 100;
    const center = (minX + maxX) / 2;
    // Các hàng sticker có thể nhô cao hơn nắp; vẫn cho phép dịch lên trong phần khung dành cho vật phẩm.
    const raised = isEnclosedSticker(node.dataset.item) && (packet || this.#stickerKeys.length > 1);
    const headroom = raised ? this.#envelope.body.clientWidth * (packet ? 2.3 : 1.04) : this.#envelope.openFlapHeight;
    return { width, height, gripX: anchor + art.gripX, gripY: top + art.gripY,
      minX: Math.min(minX, center), maxX: Math.max(maxX, center),
      minY: Math.min(0, -headroom - top - art.top) / height * 100,
      maxY: (this.#envelope.body.clientHeight - top - art.bottom) / height * 100 };
  }

  #containItem(x, y, bounds) {
    const clamp = (value, min, max, limit) => {
      const inside = Math.max(min, Math.min(value, max));
      return Math.round(Math.max(-limit, Math.min(inside, limit)) * 10) / 10;
    };
    x = clamp(x, bounds.minX, bounds.maxX, ITEM_OFFSET_LIMIT.x);
    if (this.#envelope.packageOpening) return { x, y: clamp(y, bounds.minY, bounds.maxY, 100) };
    const lip = this.#envelope.pocketLipAt(bounds.gripX + x * bounds.width / 100);
    const maxY = Math.min(bounds.maxY, (lip - bounds.gripY) / bounds.height * 100 - 2);
    return { x, y: clamp(y, Math.min(bounds.minY, maxY), maxY, ITEM_OFFSET_LIMIT.y) };
  }

  #bindItemMove(node) {
    let drag;
    let moved = false;
    const commit = position => this.#options.onItemMove(node.dataset.item,
      this.#envelope.packageOpening ? { packagePosition: position } : position);
    node.classList.add('is-movable');
    node.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || this.#closing) return;
      const bounds = this.#moveBounds(node);
      if (!bounds) return;
      const projection = this.#envelope.itemDragProjection();
      if (!projection) return;
      drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, bounds, ...projection,
        origin: this.#currentPosition(node) };
      moved = false;
      this.#draggedItem = node;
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
      if (this.#design.envelope.delivery === 'red-packet' && !drag.frame) {
        // Fit tall drags while the user can still adjust the placement.
        drag.frame = requestAnimationFrame(() => {
          if (!drag || this.#draggedItem !== node || !node.isConnected) return;
          drag.frame = 0;
          this.#fitScene();
        });
      }
    });
    node.addEventListener('pointerup', event => {
      if (drag?.id !== event.pointerId) return;
      const position = drag.position;
      if (drag.frame) cancelAnimationFrame(drag.frame);
      drag = null;
      if (this.#draggedItem === node) this.#draggedItem = null;
      if (position) {
        event.stopImmediatePropagation();
        // A synthetic click can target the new insert after commit rebuilds it.
        if (event.pointerType === 'touch') this.#openingTap = true;
        commit(position);
      }
    });
    node.addEventListener('lostpointercapture', () => {
      if (!drag) return;
      this.#positionItem(node, drag.origin);
      if (drag.frame) cancelAnimationFrame(drag.frame);
      if (this.#design.envelope.delivery === 'red-packet') this.#fitScene();
      drag = null;
      if (this.#draggedItem === node) this.#draggedItem = null;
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
      commit(this.#containItem(x + step[0] * distance, y + step[1] * distance, bounds));
    });
  }

  // Co thiệp theo bề rộng của chính khung bấm, kể cả khi phong thư đang xoay.
  #scaleCard() {
    for (const node of this.#inserts) {
      if (['card', 'paper'].includes(node.dataset.item)) node.style.setProperty('--card-scale', String(node.offsetWidth / CARD_SIZE.width));
    }
    for (const view of this.#insertViews) {
      const item = view.element.parentElement?.parentElement;
      const scale = Number(item?.style.getPropertyValue('--card-scale'));
      if (scale > 0) view.updatePhotoScale(scale, false);
    }
  }

  // Mở phong thư: âm thanh → niêm bung → nắp mở → vật phẩm lần lượt nhô lên và nảy nhẹ → hiệu ứng bất ngờ.
  async open({ quiet = false, previewEffect = false, silent = false, focus = true, activation } = {}) {
    if (this.opened || this.#opening || this.#closing || !this.#design) return;
    this.#quality?.boundary();
    const budget = this.#quality?.budget;
    if (!this.#quality && this.#options.preparePagePhotos && this.#design.items.card.enabled) {
      const entry = this.#entryPage();
      const pages = this.#cardPages(entry);
      this.#preparePagePhotos(pages[pages.findIndex(page => page.id === entry) + 1]?.id);
    }
    // Nhạc nền bắt đầu ngay trong lần chạm mở thư (Safari chỉ cho phát âm thanh trong thao tác của người dùng).
    const wrapped = Boolean(this.#envelope.packageOpening);
    const selected = budget?.opening === 'instant' ? 'none'
      : effectiveOpeningEffect(this.#design, element => this.#options.text(this.#document, element));
    const kinds = !wrapped && selected !== 'none' ? [selected] : [];
    const packageEffect = wrapped && selected !== 'none' ? selected : null;
    const jackSelected = kinds.includes(JACK_IN_THE_BOX);
    // Hộp bật chỉ là một ảnh và vài chuyển động: chạy ở mọi mức trừ an toàn (mức này đã bỏ hiệu ứng mở thư).
    const jack = jackSelected && !quiet && !reducedMotion();
    let jackAudio = jack && this.#design.openEffect.sound && !silent ? Symbol() : null;
    if (jackAudio) {
      try {
        this.#sounds.prepareJack();
        this.#music.hold(jackAudio);
      } catch (error) {
        if (!this.#quality) throw error;
        jackAudio = null;
      }
    }
    if (!quiet && !silent) this.#music.start();
    const opening = Symbol();
    const document = this.element.ownerDocument;
    const initialFocus = document.activeElement;
    this.#opening = opening;
    this.#openingTap = activation?.type === 'pointerup';
    if (this.#quality) {
      this.#openingWork = new AbortController();
      this.#recovery.begin();
    }
    let calm = quiet || this.#still();
    const compact = Boolean(this.#options.closeLabel) || budget?.opening === 'short';
    if (this.#options.closeLabel) this.element.setAttribute('data-stage-expanded', '');
    const [openingKind] = kinds;
    const riseSpin = openingKind === CARD_RISE_SPIN;
    const paperPopup = openingKind === CARD_PAPER_POPUP;
    const paperOpening = paperPopup || openingKind === 'ink-reveal';
    const { intensity } = this.#design.openEffect;
    const openingEffects = [];
    // Thiệp mời (Xem trước, trang người nhận): mở thư xong thì thiệp chính tự bật ra và phóng to,
    // các trang A4 thông tin chi tiết nối liền bên dưới.
    const packet = this.#design.envelope.delivery === 'red-packet';
    // Khi có thêm vật phẩm, người nhận chọn món muốn xem trước.
    const revealCard = !this.#hasOtherContents() && (packet || (this.#design.mode === 'invitation' && this.#options.details));
    const reveal = !this.#options.onItemMove && !quiet && !wrapped && Boolean(revealCard && this.#cardItem);
    this.hint.hidden = true;
    this.cover.hidden = true;
    this.coverOpen.hidden = true;
    this.#effectPlayback?.abort();
    this.#effectPlayback = calm || (wrapped && !packageEffect) ? null : new AbortController();
    const signal = this.#effectPlayback?.signal;
    const openingLimit = budget ? Math.max(1, openingParticles(budget)) : undefined;
    if (budget && signal && selected !== 'none') this.#holdOpeningBudget(signal);
    let flowerArtwork;
    // Mức nhẹ không đủ ngân sách điểm ảnh cho hoa bung: thay bằng mưa cánh hoa vàng (luôn hiện được) với số hạt tối thiểu.
    if (budget && signal && budget.photos && isFlowerBloom(openingKind)) {
      this.#flowerPlayback = this.#effectPlayback;
      flowerArtwork = preloadFlowerTextures(budget, signal);
    }
    const openingSignal = this.#openingWork?.signal;
    const wait = (motion, timeout) => openingSignal ? waitForOpeningMotion(motion, timeout, openingSignal) : motion;
    const decorate = motion => {
      if (budget) void motion.catch(() => this.#quality.fail());
      else openingEffects.push(motion);
    };
    this.#observeQuality();
    try {
      if (riseSpin && !quiet) {
        if (!this.#envelopePresented) {
          await wait(this.#envelope.present({ travel: this.element.clientHeight, intensity, reducedMotion: calm || budget?.opening === 'short' }), 4300);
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
      if (reveal && !this.#envelope.packageOpening && !riseSpin && !paperPopup && !calm && budget?.opening !== 'short') this.#leanBack();
      if (sound) {
        this.#sounds.seal();
        this.#after(380, () => { if (this.#opening === opening) this.#sounds.paper(); }, openingSignal);
      }
      if (budget?.opening === 'instant') this.#envelope.finishOpening();
      else await wait(this.#envelope.open({
        reducedMotion: calm, compact,
        onFlapOpening: () => {
          if (!signal || signal.aborted) return;
          if (!budget) {
            this.#flowerPlayback?.abort();
            this.#flowerPlayback = new AbortController();
          }
          for (const kind of kinds) {
            if (kind === 'butterfly-flock' || kind === 'boxing-glove') {
              const play = kind === 'boxing-glove' ? playBoxingGlove : playButterflies;
              decorate(play(this.element, this.#envelope, { kind, intensity, limit: openingLimit }, signal));
            } else if (kind === 'wedding-rings') {
              decorate(playWeddingRings(this.#envelope.body, intensity, signal));
            } else if (kind === 'gilt-petal-burst') {
              decorate(playGiltPetalBurst(this.element, this.#envelope.body, intensity, signal, openingLimit));
            } else if (isFlowerBloom(kind)) {
              if (budget && !flowerArtwork) {
                decorate(playGiltPetalBurst(this.element, this.#envelope.body, intensity, signal, openingLimit));
              } else {
                const textures = budget ? flowerArtwork : (this.#flowerTextures ??= preloadFlowerTextures());
                void playFlowerBloom(this.element, this.#envelope.body, textures, {
                  kind, intensity, signal: this.#flowerPlayback.signal, budget, limit: openingLimit,
                  onFailure: budget ? () => this.#quality.fail() : undefined,
                }).catch(() => { if (budget) this.#quality.fail(); });
              }
            }
          }
        },
      }), 2800);
      if (this.#opening !== opening) return;
      calm ||= this.#still();
      if (!calm && signal && !signal.aborted && jack) {
        await wait(playJackInTheBox(this.element, this.#envelope, {
          intensity, signal, onPop: jackAudio ? () => this.#sounds.jack(JACK_SECONDS) : undefined,
        }), 3800);
        if (this.#opening !== opening || (!this.#quality && signal.aborted)) return;
        if (jackAudio) this.#music.release(jackAudio);
      }
      if (paperOpening) calm ||= reducedMotion();
      const deferAmbience = paperOpening && !calm;
      this.#ambienceActive = !quiet && !deferAmbience;
      if (this.#ambienceActive) this.#renderAmbience();
      this.#raiseInserts();
      if (!calm && !wrapped) {
        // Start the burst as the card emerges, before the invitation zooms in.
        if (openingKind) this.#startSurprise(openingKind);
        // Start just behind the V of the front pocket and fan out to the saved layout.
        const mouth = this.#envelope.insertOrigin;
        const insertDelay = paperPopup && this.#cardItem ? (compact ? 150 : 200) : 0;
        // Nhiều lớp vẫn phải xuất hiện hết trước thời hạn chờ hiệu ứng mở thư.
        const stagger = Math.min(1, 12 / this.#inserts.length);
        const animations = this.#inserts.map((node, index) => {
          if (paperPopup && node === this.#cardItem) {
            return playPocketPopup(node, { mouth, intensity, compact, signal, packet });
          }
          if (packet) return slideRedPacketInsert(node, index * stagger, false, compact).finished;
          const spring = reveal && !riseSpin && !paperOpening && node === this.#cardItem;
          return riseFromPocket(node, index * stagger, mouth, compact, spring, insertDelay).finished;
        });
        if (openingKind === 'ink-reveal' && this.#cardItem) {
          const effect = playInkReveal(this.#cardItem, pageViewCard(this.#design, this.#entryPage()),
            { intensity, delay: compact ? 360 : 450, signal });
          if (effect) animations.push(effect);
        }
        if (sound && this.#cardItem) this.#sounds.pop();
        await wait(Promise.all(animations), 2300);
      }
      if (this.#opening !== opening) return;
      // Let the paper settle before the background starts moving over the printed face.
      if (deferAmbience) {
        this.#ambienceActive = true;
        if (this.#viewer.hidden) this.#renderAmbience();
        calm ||= reducedMotion();
      }
      this.#settleInserts();
      if (packageEffect) this.#startSurprise(packageEffect, this.#envelope.items);
      if (quiet) return;
      this.#options.onOpen?.();
      if (reveal && this.#viewer.hidden) {
        // Để người nhận kịp thấy thiệp nằm trên phong thư (và hiệu ứng bất ngờ) rồi mới phóng to.
        if (openingEffects.length) await wait(Promise.all(openingEffects), 2100);
        else if (!budget && !calm && !riseSpin && !paperOpening) await new Promise(resolve => globalThis.setTimeout(resolve, kinds.length ? 700 : 260));
        if (this.#opening !== opening || !this.#viewer.hidden) return;
        await this.#revealCard(calm, focus);
        return;
      }
      if (focus && this.#viewer.hidden && (document.activeElement === initialFocus || document.activeElement === document.body)) {
        this.#inserts[0]?.focus({ preventScroll: true });
      }
    } catch (error) {
      if (!this.#quality) {
        if (error.name !== 'AbortError') throw error;
      } else if (this.#opening === opening && !this.signal.aborted) {
        this.#effectPlayback?.abort();
        this.#flowerPlayback?.abort();
        this.#lean?.cancel();
        this.#lean = null;
        this.#envelope.finishOpening();
        for (const node of this.#inserts) for (const animation of node.getAnimations()) animation.cancel();
        this.#quality.fail();
        this.#raiseInserts();
        const first = this.#settleInserts();
        if (!quiet && first) this.#options.onOpen?.();
        if (!quiet && reveal && this.#viewer.hidden) await this.#revealCard(true, focus);
        else if (focus && this.#viewer.hidden && (document.activeElement === initialFocus || document.activeElement === document.body)) {
          this.#inserts[0]?.focus({ preventScroll: true });
        }
      }
    } finally {
      if (jackAudio) this.#music.release(jackAudio);
      if (this.#opening === opening) {
        this.#opening = null;
        this.#openingWork?.abort();
        this.#openingWork = null;
        if (this.#closePending) {
          this.#closePending = false;
          void this.#closeEnvelope();
        }
      }
    }
  }

  #raiseInserts() {
    for (const render of this.#pendingInserts) render();
    this.#pendingInserts = [];
    this.#envelope.items.classList.add('is-risen');
    if (this.#quality) this.#refreshClocks();
    else {
      clearInterval(this.#insertClock);
      this.#insertClock = watchCountdowns(this.#envelope.items);
    }
    this.#fitItems();
    if (this.#design.envelope.delivery === 'red-packet') this.#fitScene();
    for (const node of this.#inserts) node.tabIndex = 0;
    this.#syncStickerMotion();
  }

  #settleInserts() {
    const fresh = !this.#envelope.items.classList.contains('is-settled');
    this.#envelope.items.classList.add('is-settled');
    this.#envelope.enableClose();
    this.#syncPackageClose();
    if (this.#viewer.hidden) this.#recovery?.settled('opened');
    return fresh;
  }

  #observeQuality() {
    this.#quality?.observe(22_000, () => !this.#opening && !this.#closing && !this.#zoom,
      () => !this.#ambience.paused && (this.#ambience.active || this.element.querySelector('[data-recipient-motion]')));
  }

  #qualityChanged(budget) {
    const previous = this.element.dataset.quality;
    this.element.dataset.quality = budget.name;
    if (!this.#quality.pagePhotos || !this.#quality.visible) this.#clearPreparedPage();
    if (!this.#quality.visible || (previous !== budget.name && this.#releaseOpeningBudget)) {
      this.#effectPlayback?.abort();
      this.#flowerPlayback?.abort();
    }
    this.#syncStickerMotion();
    this.#music.setSuspended(!this.#quality.visible);
    if (this.#viewerCard.querySelector('.cs-details')) this.#options.onDetailsVisibility?.(this.#quality.visible);
    this.#refreshClocks();
    if (this.#design && (this.#ambienceActive || !this.#viewer.hidden)) this.#renderAmbience();
  }

  #after(delay, action, signal) {
    if (signal?.aborted) return;
    const clear = () => globalThis.clearTimeout(timer);
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', clear);
      action();
    }, delay);
    signal?.addEventListener('abort', clear, { once: true });
  }

  #measureArtwork() {
    if (this.#measureFrame || this.signal.aborted) return;
    this.#measureFrame = requestAnimationFrame(() => {
      this.#measureFrame = 0;
      const visible = this.#viewer.hidden ? this.element : this.#viewer;
      const images = new Map();
      for (const image of visible.querySelectorAll('img')) {
        if (image.naturalWidth && !image.closest('[hidden], [inert]')) {
          images.set(image.currentSrc || image.src, image.naturalWidth * image.naturalHeight);
        }
      }
      const pixels = [...images.values()].reduce((total, size) => total + size, 0);
      const elements = visible.querySelectorAll('.cs-el, .cs-insert, .cs-ambient__particle').length;
      const animations = (visible.getAnimations?.({ subtree: true }) ?? []).filter(item => item.playState === 'running').length;
      this.#quality.setSceneLoad(pixels, elements, animations);
    });
  }

  #holdOpeningBudget(signal) {
    const playback = this.#effectPlayback;
    const timer = globalThis.setTimeout(() => playback.abort(), 6600);
    const release = () => {
      globalThis.clearTimeout(timer);
      this.#releaseOpeningBudget = null;
      if (!this.signal.aborted && (this.#ambienceActive || !this.#viewer.hidden)) this.#renderAmbience();
    };
    this.#releaseOpeningBudget = release;
    signal.addEventListener('abort', release, { once: true });
  }

  #syncStickerMotion() {
    if (!this.#quality) return;
    const shown = this.#viewer.hidden ? this.#scene : this.#viewer;
    const limit = this.#quality.visible && !this.#ambience.paused ? this.#quality.budget.stickers : 0;
    const stickers = [...this.element.querySelectorAll('.cs-sticker:is(.is-animated, [data-motion])')];
    const visible = limit ? stickers.filter(node => shown.contains(node) && !node.closest('[hidden], [inert], .cs-turn-out')
      && (this.opened || !this.#envelope.items.contains(node))) : [];
    const finite = visible.filter(node => node.hasAttribute('data-finite-motion'));
    const active = new Set([...finite, ...visible.filter(node => !node.hasAttribute('data-finite-motion'))].slice(0, limit));
    for (const node of stickers) node.toggleAttribute('data-recipient-motion', active.has(node));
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
      if (!calm && !this.#viewer.hidden) await this.#playZoom();
    } finally {
      this.#lean?.cancel();
      this.#lean = null;
    }
  }

  closeRedPacket() {
    if (this.#design?.envelope.delivery !== 'red-packet' || !this.opened) return false;
    if (this.#opening) this.#closePending = true;
    else void this.#closeEnvelope();
    return true;
  }

  async #closeEnvelope(velocity = 0) {
    if (this.#opening || this.#closing || !this.opened || !this.#viewer.hidden) return;
    const closing = Symbol();
    this.#closing = closing;
    if (this.#quality) this.#closingWork = new AbortController();
    if (this.#envelope.packageOpening) this.#effectPlayback?.abort();
    this.#syncPackageClose();
    this.#envelope.disableClose();
    this.#envelope.items.inert = true;
    const still = this.#still();
    const signal = this.#closingWork?.signal;
    const wait = motion => signal ? waitForOpeningMotion(motion, 2000, signal) : motion;
    try {
      if (still && this.#quality) {
        this.reset();
        return;
      }
      if (!still && !this.#envelope.packageOpening) {
        const packet = this.#design.envelope.delivery === 'red-packet';
        const animations = this.#inserts.map((node, index) => packet ? slideRedPacketInsert(node, index, true) : node.animate([
          { transform: 'translate(-50%, calc(var(--item-rise) * -1)) rotate(var(--item-angle))' },
          { transform: 'translate(-50%, 24%) rotate(0deg)' },
        ], { duration: 380, delay: index * 30, easing: 'cubic-bezier(.45,.05,.6,1)', fill: 'forwards' }));
        await wait(Promise.all(animations.map(animation => animation.finished)));
      }
      if (this.#closing !== closing) return;
      this.#envelope.items.classList.remove('is-risen');
      await wait(this.#envelope.foldClosed(still, velocity));
      if (this.#closing === closing) this.reset();
    } catch (error) {
      if (!this.#quality) {
        if (error.name !== 'AbortError') throw error;
      } else if (!this.signal.aborted && this.#closing === closing) {
        this.#quality.fail();
        this.reset();
      }
    } finally {
      if (this.#closing === closing) {
        this.#envelope.items.inert = false;
        this.#closing = null;
        this.#closingWork?.abort();
        this.#closingWork = null;
        this.#syncPackageClose();
      }
    }
  }

  // Studio can change the ambient layers while the flap and inserts are moving.
  // Keep their animated nodes attached instead of rebuilding the envelope.
  updateEffects(document, { openingChanged = false } = {}) {
    this.#setDocument(document);
    if (openingChanged && !this.#ambienceActive) return;
    this.#ambienceActive = true;
    this.#renderAmbience();
  }

  #startSurprise(kind, compartment) {
    const play = this.#surprise(kind, compartment);
    if (this.#quality) void play.catch(() => this.#quality.fail());
    else void play;
  }

  async #surprise(kind, compartment) {
    const playback = this.#effectPlayback;
    const signal = playback?.signal;
    const budget = this.#quality?.budget;
    const limit = budget ? openingParticles(budget) : undefined;
    if (!signal || signal.aborted || this.#still() || limit === 0) return;
    const design = { ...this.#design, openEffect: { ...this.#design.openEffect, kind } };
    const interval = budget?.opening === 'short' ? 110 : undefined;
    if (compartment) {
      const stage = this.element.getBoundingClientRect();
      const well = compartment.getBoundingClientRect();
      if (!stage.width || !stage.height || !well.width) return;
      const plan = surprisePlan(design, {
        x: (well.left + well.width / 2 - stage.left) / stage.width,
        y: (well.top + well.height * .025 - stage.top) / stage.height,
        width: well.width / stage.width, height: well.height / stage.height,
      }, limit);
      if (plan) playParticleFallback(this.element, kind, plan, signal, interval);
      return;
    }
    if (playPaperSurprise(this.element, design, signal, limit)) return;
    const plan = surprisePlan(design, undefined, limit);
    if (!plan) return;
    const motion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => playback.abort();
    motion.addEventListener('change', stop, { signal });
    if (!budget || budget.name === 'full') {
      try {
        const engine = await particleEngine();
        if (signal.aborted) return;
        const field = await engine?.mount(this.element, budget ? { signal, budget, onFailure: () => this.#quality.fail() } : undefined);
        if (field && !field.disposed && !signal.aborted) {
          try { return await field.play(plan, { signal }); }
          finally { if (budget) field.dispose(); }
        }
      } catch { /* Use the same particle motion without WebGL. */ }
    }
    if (!signal.aborted && !motion.matches) playParticleFallback(this.element, kind, plan, signal, interval);
  }

  #renderAmbience() {
    const budget = this.#quality?.budget;
    this.#syncStickerMotion();
    if (budget && (!budget.particles || !this.#quality.visible)) {
      this.#ambience.reset({ keepPreference: true });
      this.#shadeText();
      return;
    }
    const effect = cardBackgroundEffect(this.#design);
    const inViewer = !this.#viewer.hidden && (this.#options.modalViewer || effect.kinds.includes('butterfly-glide'));
    const parent = inViewer ? this.#viewer : this.element;
    if (this.#ambience.element.parentNode !== parent) parent.append(this.#ambience.element);
    if (!effect.kinds.length && !effect.assetId) this.#ambience.reset({ keepPreference: Boolean(budget) });
    else this.#ambience.render(effect, this.#design.background, this.#options.assetUrl,
      budget ? budget.particles - (this.#releaseOpeningBudget ? Math.floor(budget.particles / 2) : 0) : undefined);
    this.#shadeText();
  }

  #shadeFrame = null;

  #shadeText() {
    const layer = this.#ambience.element;
    const mask = () => !this.#quality || (this.#quality.visible && this.#quality.budget.name === 'full');
    if (this.#viewer.hidden || this.signal.aborted || !layer.childElementCount || !mask()) {
      if (this.#shadeFrame !== null) cancelAnimationFrame(this.#shadeFrame);
      this.#shadeFrame = null;
      layer.style.removeProperty('mask-image');
      return;
    }
    if (this.#shadeFrame !== null) return;
    this.#shadeFrame = requestAnimationFrame(() => {
      this.#shadeFrame = null;
      if (this.signal.aborted || this.#viewer.hidden || !mask()) return;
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
  reset({ restoreFocus = true, animateSeal = false, keepAmbience = false } = {}) {
    clearInterval(this.#insertClock);
    this.#effectPlayback?.abort();
    this.#flowerPlayback?.abort();
    this.#flowerPlayback = null;
    this.closeItem({ restoreFocus });
    if (this.#quality) this.#clearPreparedPage();
    this.#opening = null;
    this.#closePending = false;
    this.#openingTap = false;
    this.#openingWork?.abort();
    this.#openingWork = null;
    this.#recovery?.clear();
    this.#closing = null;
    this.#closingWork?.abort();
    this.#closingWork = null;
    this.#envelopePresented = false;
    if (!keepAmbience) {
      this.#ambienceActive = false;
      this.#ambience.reset({ keepPreference: Boolean(this.#quality) });
    }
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
    this.#syncPackageClose();
    this.#syncStickerMotion();
    this.#refreshClocks();
  }

  openItem(kind, origin, { reveal = false, focus = true } = {}) {
    if (this.#quality && !this.#viewer.hidden && (this.#viewerKind === kind ||
      (this.#viewerKind === 'content' && kind === 'card' && this.#pageId !== PAPER_ITEM_ID))) return;
    // Automatic zoom shares the opening timeline. Manual navigation still cancels it.
    if (!reveal) {
      this.#effectPlayback?.abort();
      this.#flowerPlayback?.abort();
    }
    if (this.#options.editItem?.(kind, { reveal, origin })) return;
    this.#recovery?.begin();
    if (this.#quality && kind !== 'card' && kind !== 'paper') this.#releaseViewerContent();
    this.#cancelZoom();
    this.#viewer.removeAttribute('data-closing');
    this.#source = origin?.closest('.cs-insert') ?? (kind === 'card' && this.opened ? this.#cardItem : null);
    this.#sourcePose = this.#envelope.element.dataset.side === 'back' ? null : cardPose(this.#source);
    this.#returnFocus = focus ? origin : null;
    this.#viewerKind = kind;
    this.#viewer.hidden = false;
    this.#syncPackageClose();
    this.#viewer.append(this.#corner);
    this.#viewer.setAttribute('aria-label', origin?.getAttribute('aria-label') ?? this.#options.labels.card);
    this.#scene.inert = true;
    const modal = this.#options.modalViewer;
    this.#viewer.setAttribute('aria-modal', String(Boolean(modal || focus)));
    if (modal) this.#viewer.showModal();
    else if (this.#options.paintBackground !== false) {
      applyBackground(this.#viewer, this.#design.background, this.#options.assetUrl, this.#quality ? this.element : undefined);
    }
    const controls = this.#showItem(kind);
    this.#refreshClocks();
    this.#recovery?.settled('read');
    this.#renderAmbience();
    if (this.#quality) this.#measureArtwork();
    this.#observeQuality();
    if (focus) (modal ? this.#back : controls ?? this.#back).focus({ preventScroll: true });
    if (!reveal && !this.#still()) void this.#playZoom();
  }

  async #playZoom(close) {
    if (!this.#quality) return this.#zoomItem(close);
    try {
      await waitForOpeningMotion(this.#zoomItem(close), 900, this.signal);
    } catch {
      const finishClosing = this.#zoom?.close ?? close;
      this.#cancelZoom();
      if (this.signal.aborted) return;
      this.#quality.fail();
      if (finishClosing && !this.#viewer.hidden) finishClosing();
    }
  }

  #returnFocus = null;
  #source = null;
  #sourcePose = null;
  #zoom = null;

  #cancelZoom() {
    const zoom = this.#zoom;
    this.#zoom = null;
    this.#viewer.classList.remove('is-revealing');
    for (const animation of zoom?.animations ?? []) animation.cancel();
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
    const hasScroll = Boolean(this.#viewerCard.scrollTop);
    // Commit the reveal layout before measuring, so unclipping the stage cannot shift the first frame.
    if (!hasScroll && !this.#options.modalViewer) this.#viewer.classList.add('is-revealing');
    const to = target.getBoundingClientRect();
    if (!to.width || !to.height) {
      this.#viewer.classList.remove('is-revealing');
      return close?.();
    }
    const origin = !hasScroll && this.#envelope.element.dataset.side !== 'back'
      && cardTransitionOrigin(close ? cardPose(source) : this.#sourcePose, to);
    const duration = close ? 310 : 360;
    const animations = [];
    const zoom = this.#zoom = { target, animations, close };
    const play = (node, frames) => {
      const animation = node.animate(frames, { duration, fill: 'both', direction: close ? 'reverse' : 'normal' });
      animations.push(animation);
      return animation;
    };
    const move = play(target, [
      { transform: origin || 'scale(.97)', opacity: 0 },
      { transform: origin || 'scale(.97)', opacity: 1, offset: .06, easing: close ? 'cubic-bezier(.55,0,.75,.98)' : CARD_TRANSITION_EASING },
      { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1 },
    ]);
    play(this.#scene, [{ opacity: 1 }, { opacity: 1, offset: .09 }, { opacity: 0, offset: .74 }, { opacity: 0 }]);
    if (origin && source) play(source, [{ opacity: 1 }, { opacity: 0, offset: .06 }, { opacity: 0 }]);
    const controls = [this.#back, ...this.#viewer.querySelectorAll('.cs-page-nav, .cs-viewer__read, .cs-viewer__zoom, .cs-viewer__stage > .cs-details')];
    for (const node of controls) play(node, [{ opacity: 0 }, { opacity: 0, offset: .48 }, { opacity: 1 }]);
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
    details.scrollIntoView({ block: 'start', behavior: this.#still() ? 'auto' : 'smooth' });
    details.querySelector('h2')?.setAttribute('tabindex', '-1');
    details.querySelector('h2')?.focus({ preventScroll: true });
  }

  closeItem({ restoreFocus = true, animate = false, closePacket = false } = {}) {
    if (this.#viewer.hidden) return;
    if (animate && !this.#viewerZoomIndex && !this.#still()) {
      if (this.#viewer.hasAttribute('data-closing')) return;
      this.#viewer.setAttribute('data-closing', '');
      void this.#playZoom(() => this.closeItem({ restoreFocus, closePacket }));
      return;
    }
    this.#cancelZoom();
    this.#viewer.removeAttribute('data-closing');
    this.#source = null;
    this.#sourcePose = null;
    this.#effectPlayback?.abort();
    // Nội dung chi tiết được giữ lại cho lần mở sau: dừng nhạc của khối Nhạc khi rời thiệp.
    if (this.#quality) {
      this.#releaseViewerContent();
      this.#clearPreparedPage();
    } else for (const audio of this.#viewerCard.querySelectorAll('audio')) audio.pause();
    this.#stopAudio?.();
    this.#stopAudio = null;
    this.#viewerKind = null;
    clearInterval(this.#clock);
    this.#clock = null;
    if (this.#options.modalViewer) this.#viewer.close();
    this.#viewer.hidden = true;
    if (this.#quality && this.#options.paintBackground !== false && this.#design?.background.assetId) {
      applyBackground(this.element, this.#design.background, this.#options.assetUrl, this.#viewer);
    }
    this.#syncPackageClose();
    this.#shadeText();
    if (this.#ambienceActive) this.#renderAmbience();
    else {
      if (this.#ambience.element.parentNode !== this.element) this.element.append(this.#ambience.element);
      this.#ambience.reset({ keepPreference: Boolean(this.#quality) });
    }
    this.element.append(this.#corner);
    this.#viewerCard.replaceChildren();
    this.#viewerCard.classList.remove('is-scroll', 'is-uniform');
    this.#readMessage?.remove();
    this.#readMessage = null;
    this.#viewerZoomIndex = 0;
    if (this.#viewerZoom) this.#viewerZoom.group.hidden = true;
    this.#scene.inert = false;
    this.#syncStickerMotion();
    this.#refreshClocks();
    if (restoreFocus && !this.signal.aborted) {
      const origin = this.#returnFocus;
      const trigger = origin?.isConnected ? origin : this.#inserts.find(item => item.dataset.item === origin?.dataset.item);
      trigger?.focus({ preventScroll: true });
    }
    this.#returnFocus = null;
    if (closePacket && !this.#hasOtherContents()) this.closeRedPacket();
  }

  #releaseViewerContent() {
    this.#itemWork?.abort();
    this.#itemWork = null;
    this.#stopAudio?.();
    this.#stopAudio = null;
    this.#disposeMessage?.();
    this.#viewerView?.dispose();
    this.#viewerView = null;
    this.#disposePeek();
    this.#options.onDetailsVisibility?.(false);
    for (const media of this.#viewerCard.querySelectorAll('audio, video')) {
      media.pause();
      this.#music.release(media);
      if (!media.closest('.cs-details')) {
        media.removeAttribute('src');
        media.load();
      }
    }
  }

  #refreshClocks() {
    if (!this.#quality) return;
    clearInterval(this.#insertClock);
    clearInterval(this.#clock);
    this.#insertClock = this.#clock = null;
    if (!this.#quality.visible || this.signal.aborted) return;
    if (this.#viewer.hidden) {
      if (this.opened) this.#insertClock = watchCountdowns(this.#envelope.items);
    } else {
      const card = this.#viewerCard.querySelector('.cs-viewer__card');
      if (card || this.#viewerKind === 'countdown') this.#clock = watchCountdowns(card ?? this.#viewerCard);
    }
  }

  #giftOptions() {
    if (!this.#quality) return undefined;
    return {
      motion: () => !this.#still() && this.#quality.visible && !this.signal.aborted,
      wait: motion => waitForOpeningMotion(motion, 1900, (this.#itemWork ??= new AbortController()).signal),
      celebrate: (host, options) => this.#celebrate(host, options),
      reserve: () => this.signal.aborted ? null : this.#reserveCelebration(),
    };
  }

  giftRendering() { return this.#giftOptions(); }

  #disposePeek() {
    this.#peekView?.dispose();
    this.#peekView = null;
  }

  #reserveCelebration() {
    const count = Math.floor(this.#quality.budget.particles / 2);
    if (!count || !this.#quality.visible) return null;
    this.#effectPlayback?.abort();
    const playback = this.#effectPlayback = new AbortController();
    this.#holdOpeningBudget(playback.signal);
    this.#renderAmbience();
    return { count, signal: playback.signal, stop: () => playback.abort() };
  }

  #celebrate(host, options) {
    if (!host.isConnected) return;
    const budget = this.#reserveCelebration();
    if (!budget) return;
    try {
      const burst = confettiBurst(host, { ...options, count: budget.count, signal: budget.signal });
      if (burst) void burst.finally(budget.stop);
      else budget.stop();
    } catch {
      budget.stop();
      host.querySelector('.cs-confetti')?.remove();
    }
  }

  // Duyệt được cả những sticker người gửi xếp chồng. Nút quay lại vẫn
  // đưa tiêu điểm về vật phẩm đã dùng để mở khung xem.
  #stickerNavigation(kind) {
    const index = this.#stickerKeys.indexOf(kind);
    const step = (offset, label) => {
      const button = navigationArrow(offset, label);
      const next = this.#stickerKeys[index + offset];
      button.disabled = !next;
      button.addEventListener('click', () => {
        if (!this.#design.items[next] || this.#viewer.hasAttribute('data-closing')) return;
        this.#cancelZoom();
        this.#viewerKind = next;
        const trigger = this.#inserts.find(node => node.dataset.item === next);
        this.#viewer.setAttribute('aria-label', trigger.getAttribute('aria-label'));
        this.#showItem(next);
        this.#syncStickerMotion();
        const controls = this.#viewerCard.querySelectorAll('.cs-page-nav__step:not(:disabled)');
        controls[offset > 0 ? controls.length - 1 : 0]?.focus({ preventScroll: true });
      });
      return button;
    };
    return html('div', 'cs-page-nav',
      step(-1, t('cardStudio.packet.previousSticker')),
      html('span', 'cs-page-nav__label', `${index + 1}/${this.#stickerKeys.length}`),
      step(1, t('cardStudio.packet.nextSticker')));
  }

  #showItem(kind) {
    const labels = this.#options.labels;
    const { gift, photo, video } = this.#design.items;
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
      if (!this.#quality) {
        clearInterval(this.#clock);
        this.#clock = watchCountdowns(ticket);
      }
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
      if (this.#quality) box.classList.add('is-open');
      else requestAnimationFrame(() => box.classList.add('is-open'));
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
    } else if (isEnclosedSticker(kind)) {
      const sticker = this.#design.items[kind];
      const note = sticker.note?.trim();
      const uploaded = sticker.stickerId === UPLOADED_STICKER;
      const art = enclosureSticker(sticker, this.#options.assetUrl);
      const content = html('div', 'cs-viewer__sticker ' + (uploaded ? 'cs-viewer__sticker--uploaded' : 'cs-viewer__sheet'));
      const image = html('div', 'cs-viewer__sticker-art', art);
      const scale = (sticker.size ?? 100) / 100;
      const width = (uploaded ? 320 : 220) * scale;
      image.style.width = `min(68%, ${(uploaded ? 42 : 32) * scale}cqh, ${width}px)`;
      image.style.rotate = itemRotation(this.#design.items, kind) + 'deg';
      content.append(image);
      if (!uploaded) content.append(html('h2', '', labels.stickerName(sticker.stickerId)));
      if (this.#stickerKeys.length > 1) content.append(this.#stickerNavigation(kind));
      if (note) content.append(html('p', 'cs-viewer__intro', note));
      this.#viewerCard.replaceChildren(content);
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
      recipientGift: this.#giftOptions(),
      onWin: () => {
        if (!message?.hidden) return;
        message.hidden = false;
        if (!this.#still()) message.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
          { duration: 420, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      },
    }));
    sheet.append(box, html('h2', '', gift.title?.trim() || labels.giftTitle), draw, ...[message].filter(Boolean));
    this.#viewerCard.replaceChildren(sheet);
    if (this.#quality) box.classList.add('is-open');
    else requestAnimationFrame(() => box.classList.add('is-open'));
    if (this.#still()) return;
    try {
      draw.animate([{ opacity: 0, transform: 'translateY(-46px) scale(.55)' }, { opacity: 1, transform: 'none' }],
        { ...springMotion({ stiffness: 210, damping: 16 }), delay: 420, fill: 'backwards' });
    } catch (error) {
      if (!this.#quality) throw error;
      return;
    }
    const viewer = this.#viewer;
    this.#after(360, () => {
      if (viewer.hidden || !box.isConnected) return;
      const sheetBox = sheet.getBoundingClientRect();
      const lid = box.getBoundingClientRect();
      const options = { x: (lid.left + lid.width / 2 - sheetBox.left) / sheetBox.width,
        y: (lid.top + lid.height * .3 - sheetBox.top) / Math.max(1, sheetBox.height), colors, spread: 1.4 };
      if (this.#quality) this.#celebrate(sheet, options);
      else void confettiBurst(sheet, options);
    }, this.#quality ? (this.#itemWork ??= new AbortController()).signal : undefined);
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
    const recordDisc = html('span', 'cs-vinyl cs-viewer__disc', vinylLabel(this.#design));
    const disc = html('div', 'cs-viewer__vinyl', recordDisc);
    const deck = html('div', 'cs-record__deck', disc,
      html('span', 'cs-record__arm', html('span', 'cs-record__head')), html('span', 'cs-record__light'));
    deck.setAttribute('aria-hidden', 'true');
    const title = record.title?.trim() || (track ? labels.track(track.titleKey) : labels.voice);
    const artist = track ? (record.title?.trim() ? labels.track(track.titleKey) + ' · ' + track.artist : track.artist) : null;
    const state = html('p', 'cs-record__state');
    const trackInfo = html('div', 'cs-record__track', html('h2', '', title),
      artist ? html('p', 'cs-record__artist', artist) : null, state);
    const player = html('div', 'cs-viewer__sheet cs-viewer__record-player', deck, trackInfo,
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
    const button = (className, label, glyph) => {
      const node = html('button', className, glyph);
      node.type = 'button';
      node.setAttribute('aria-label', label);
      node.title = label;
      return node;
    };
    const play = button('cs-record__play', labels.audioPlay, iconPath(PLAY_ICON));
    const skipIcon = forward => svg('svg', { viewBox: '0 0 24 24', width: 22, height: 22, 'aria-hidden': 'true' },
      svg('path', { d: 'M4 11a8 8 0 1 1 2 7.3M4 5v6h6', fill: 'none', stroke: 'currentColor',
        'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        ...(forward ? { transform: 'translate(24 0) scale(-1 1)' } : {}) }));
    const back5 = button('cs-record__skip cs-record__skip--back', t('cardStudio.packet.back5'), skipIcon(false));
    const forward5 = button('cs-record__skip cs-record__skip--forward', t('cardStudio.packet.forward5'), skipIcon(true));
    const elapsed = html('span', 'cs-record__time', '0:00');
    const total = html('span', 'cs-record__time', '–:––');
    const seek = html('input', 'cs-record__seek');
    Object.assign(seek, { type: 'range', min: '0', max: '1', step: '0.1', value: '0' });
    seek.setAttribute('aria-label', t('cardStudio.packet.seek'));
    player.append(html('div', 'cs-record__progress', elapsed, seek, total),
      html('div', 'cs-record__controls', back5, play, forward5), audio, feedback);
    // Đoạn nhạc thư viện và âm cá nhân đều dừng sau tối đa 10 giây.
    const length = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      return record.fullTrack ? duration : Math.min(duration || CARD_RECORD_SECONDS, CARD_RECORD_SECONDS);
    };
    const progress = () => {
      const end = length();
      back5.disabled = forward5.disabled = audio.readyState < 1 || end <= 0;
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
      if (length() && audio.currentTime >= length()) audio.currentTime = 0;
      void audio.play().catch(error => {
        if (error.name !== 'AbortError') feedback.textContent = labels.audioError;
      });
    };
    play.addEventListener('click', () => {
      if (audio.paused) start();
      else audio.pause();
    });
    const seekTo = time => {
      const end = length();
      if (audio.readyState < 1 || !end) return;
      audio.currentTime = Math.min(end, Math.max(0, time));
      progress();
    };
    seek.addEventListener('input', () => seekTo(Number(seek.value)));
    back5.addEventListener('click', () => seekTo(audio.currentTime - 5));
    forward5.addEventListener('click', () => seekTo(audio.currentTime + 5));
    const sync = () => {
      const playing = !audio.paused;
      const label = playing ? labels.audioPause : labels.audioPlay;
      play.setAttribute('aria-label', label);
      play.title = label;
      play.firstElementChild.firstElementChild.setAttribute('d', playing ? PAUSE_ICON : PLAY_ICON);
      player.classList.toggle('is-playing', playing);
      state.textContent = t(playing ? 'cardStudio.packet.nowPlaying' : 'cardStudio.packet.paused');
    };
    for (const name of ['playing', 'pause', 'ended']) audio.addEventListener(name, sync);
    for (const name of ['loadedmetadata', 'durationchange', 'timeupdate', 'seeked']) audio.addEventListener(name, progress);
    if (!record.fullTrack) audio.addEventListener('timeupdate', () => {
      if (audio.paused || audio.currentTime < CARD_RECORD_SECONDS) return;
      audio.pause();
      audio.currentTime = CARD_RECORD_SECONDS;
      progress();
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
    if (this.#quality) this.#releaseViewerContent();
    const labels = this.#options.labels;
    const pages = this.#cardPages();
    let index = pages.findIndex(page => page.id === this.#pageId);
    if (index < 0) index = 0;
    this.#pageId = pages[index].id;
    const takePhoto = this.#pagePhoto(this.#pageId, true);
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
    const model = pageViewCard(this.#design, this.#pageId);
    const text = element => this.#options.text(this.#document, element);
    const card = new CardView({ assetUrl: this.#options.assetUrl, text, interactive: true, onRsvp, takePhoto,
      publicView: Boolean(this.#quality), responsivePhotos: Boolean(this.#quality && !this.#viewerZoomIndex), recipientGift: this.#giftOptions() });
    if (this.#quality) this.#viewerView = card;
    const holder = html('div', 'cs-viewer__card', card.render({ ...this.#design, card: model }));
    if (this.#quality) this.#clearPreparedPage();
    const art = html('div', 'cs-viewer__art', holder);
    this.#readMessage?.remove();
    this.#readMessage = null;
    const messages = readingMessages(model, text);
    if (messages.size) {
      const label = t('cardStudio.player.readMessage');
      const read = html('button', 'cs-viewer__read', label);
      read.type = 'button';
      read.addEventListener('click', () => {
        const close = html('button', 'cs-tool', t('cardStudio.reply.close'));
        close.type = 'button';
        const body = html('div', 'cs-message-reader__body');
        body.tabIndex = 0;
        const header = html('header', 'cs-message-reader__header', close);
        const dialog = html('dialog', 'cs-message-reader', header, body);
        dialog.setAttribute('aria-label', label);
        dialog.addEventListener('keydown', event => event.stopPropagation());
        close.onclick = () => dialog.close();
        art.append(dialog);
        dialog.showModal();
        const dispose = mountReadingCard(body, { ...this.#design, card: model }, {
          assetUrl: this.#options.assetUrl, text, messages, publicView: Boolean(this.#quality),
        });
        const cleanup = () => {
          dispose();
          dialog.remove();
          if (this.#disposeMessage === cleanup) this.#disposeMessage = null;
        };
        if (this.#quality) this.#disposeMessage = cleanup;
        dialog.addEventListener('close', () => {
          cleanup();
          if (read.isConnected) read.focus({ preventScroll: true });
        }, { once: true });
      });
      if (this.#viewerZoom) {
        this.#readMessage = read;
        this.#viewer.append(read);
      } else art.append(read);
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
        if (!this.#viewerZoomIndex) turnPage(holder, current, this.#pageTransition(target), offset, peek)
          ?.addEventListener('finish', () => this.#shadeText(), { once: true });
        this.#viewerCard.querySelector('.cs-page-nav__label')?.focus({ preventScroll: true });
      };
      bindPageSwipe(art, holder, pages, index, change, id => {
        const peek = new CardView({ assetUrl: this.#options.assetUrl, thumbnail: true,
          takePhoto: this.#quality ? undefined : this.#pagePhoto(id), lazyPhotos: Boolean(this.#quality),
          publicView: Boolean(this.#quality), responsivePhotos: Boolean(this.#quality),
          text: element => this.#options.text(this.#document, element) });
        if (this.#quality) this.#peekView = peek;
        const model = pageViewCard(this.#design, id);
        const under = html('div', '', peek.render({ ...this.#design, card: model }));
        const scale = this.#fitPage(under, model, this.#pageBox(art));
        peek.updatePhotoScale(scale, false);
        return under;
      }, page => this.#pageTransition(page), this.#quality ? () => this.#disposePeek() : undefined);
      // Trang người nhận: nút chia sẻ nằm cùng hàng, nút chuyển trang thu gọn thành mũi tên tròn. Trang cuối có phần
      // hồi đáp nối bên dưới cũng giữ hàng này, để lật trang không đổi kiểu nút và nút story nổi không hiện lại.
      const action = this.#options.pageAction?.() ?? null;
      const go = (offset, label) => {
        const target = pages[index + offset];
        const button = action ? navigationArrow(offset, label) : html('button', 'cs-tool', label);
        button.type = 'button';
        button.disabled = !target;
        button.addEventListener('click', () => change(offset));
        return button;
      };
      const title = pages[index].title || (action ? labels.pageOf(index + 1, pages.length) : labels.pageNumber(index + 1));
      const label = html('span', 'cs-page-nav__label', title);
      label.tabIndex = -1;
      if (action) {
        label.title = title;
        navigation.classList.add('cs-page-nav--with-action');
        // Cụm chuyển trang bên phải: gần ngón cái và cùng hướng vuốt sang trang sau.
        navigation.append(action, html('div', 'cs-page-nav__pager', go(-1, labels.previousPage), label, go(1, labels.nextPage)));
      } else navigation.append(go(-1, labels.previousPage), label, go(1, labels.nextPage));
    }
    // Các trang thông tin nối liền ngay dưới thiệp chính (ngăn cách bằng đường gạch nhẹ), không cần nút "Lướt xuống".
    this.#viewerCard.classList.toggle('is-scroll', Boolean(details));
    // Các trang dùng chung khung với trang cuối thì cũng đặt thiệp sát trên như trang cuối (xem card-studio-details.css).
    this.#viewerCard.classList.toggle('is-uniform', this.#uniformPages());
    // Thiệp chúc không có phần chi tiết: không truyền null vào replaceChildren (sẽ thành chữ "null").
    this.#viewerCard.replaceChildren(...[html('div', 'cs-viewer__content', art, navigation, event), details].filter(Boolean));
    if (details) this.#options.onDetailsVisibility?.(true);
    this.#viewerCard.scrollTop = scroll;
    if (this.#quality) this.#refreshClocks();
    else {
      clearInterval(this.#clock);
      this.#clock = watchCountdowns(holder);
    }
    if (this.#viewerZoom) {
      this.#viewerZoom.group.hidden = false;
      this.#setViewerZoom(this.#viewerZoomIndex);
    } else this.#fitViewer();
    this.#syncStickerMotion();
    this.#observeQuality();
    this.#preparePagePhotos(pages[index + 1]?.id);
    if (navigation && !this.#quality) {
      this.#warmPages([pages[index - 1], this.#options.preparePagePhotos ? null : pages[index + 1]]);
    }
  }

  #pageTransition(page) {
    const transition = page?.transition ?? 'none';
    const quality = this.#quality?.budget.name;
    if (quality === 'safe') return 'none';
    if (quality === 'light' && transition !== 'none' && transition !== 'stack') return 'fade';
    if (quality === 'balanced' && ['cube', 'rotate', 'curtain', 'flip'].includes(transition)) return 'fade';
    return transition;
  }

  // Dựng sẵn trang kề bên ngoài màn hình (ẩn, không nhận thao tác) để trình duyệt tải trước ảnh và phông chữ;
  // khi chuyển trang, bản dựng thật lấy lại từ bộ nhớ đệm nên hiện ngay. Chờ một nhịp để trang đang xem tải trước.
  #warmPages(targets) {
    const design = this.#design;
    let warmed = this.#warmed.get(design);
    if (!warmed) this.#warmed.set(design, warmed = new Set());
    const ids = targets.map(page => page?.id).filter(id => id && id !== PAPER_ITEM_ID && !warmed.has(id));
    if (!ids.length) return;
    for (const id of ids) warmed.add(id);
    setTimeout(() => {
      if (this.#design !== design || !this.#viewer.isConnected) return;
      for (const id of ids) {
        const view = new CardView({ assetUrl: this.#options.assetUrl, thumbnail: true,
          text: element => this.#options.text(this.#document, element) });
        const page = view.render({ ...design, card: pageViewCard(design, id) });
        // Bản đồ nhúng, video và âm thanh không cần tải trước.
        for (const media of page.querySelectorAll('iframe, video, audio')) media.remove();
        const shelf = html('div', 'cs-page-warm', page);
        shelf.setAttribute('aria-hidden', 'true');
        shelf.inert = true;
        this.#viewer.append(shelf);
        const images = [...shelf.querySelectorAll('img')];
        const loaded = images.map(image => image.complete ? null
          : new Promise(resolve => { image.addEventListener('load', resolve, { once: true }); image.addEventListener('error', resolve, { once: true }); }));
        const fonts = globalThis.document?.fonts?.ready ?? Promise.resolve();
        Promise.race([Promise.all([...loaded, fonts]), new Promise(resolve => setTimeout(resolve, 20000))])
          .then(() => setTimeout(() => shelf.remove(), 1000));
      }
    }, 700);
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
    const scrolling = this.#viewerCard.classList.contains('is-scroll');
    const art = holder.parentElement;
    const box = this.#pageBox(art);
    if ((scrolling || this.#uniformPages()) && this.#viewerZoomIndex) art.style.maxHeight = `${Math.max(0, box.height)}px`;
    const scale = this.#fitPage(holder, pageViewCard(this.#design, this.#pageId), box, VIEWER_ZOOM_LEVELS[this.#viewerZoomIndex]);
    this.#viewerView?.updatePhotoScale(scale, this.#viewerZoomIndex > 0);
    this.#shadeText();
    this.#viewerCard.style.setProperty('--detail-column', Math.round(CARD_SIZE.width * scale) + 'px');
  }

  #setViewerZoom(index) {
    const art = this.#viewerCard.querySelector('.cs-viewer__art');
    if (!art || index < 0 || index >= VIEWER_ZOOM_LEVELS.length) return;
    if (index !== this.#viewerZoomIndex) this.#cancelZoom();
    // The fitted public page has no scroll anchor to restore. Its first layout
    // can wait until the zoom controls and the new page are both in place.
    const anchor = index > 0 || !this.#quality ? {
      x: (art.scrollLeft + art.clientWidth / 2) / Math.max(art.scrollWidth, 1),
      y: art.scrollTop / Math.max(art.scrollHeight - art.clientHeight, 1),
    } : null;
    this.#viewerZoomIndex = index;
    art.toggleAttribute('data-zoomed', index > 0);
    if (index > 0) {
      art.tabIndex = 0;
      art.setAttribute('role', 'region');
      art.setAttribute('aria-label', t('cardStudio.player.zoomedCard'));
    } else {
      art.removeAttribute('tabindex');
      art.removeAttribute('role');
      art.removeAttribute('aria-label');
      art.style.maxHeight = '';
    }
    const { less, fit, more } = this.#viewerZoom;
    const focused = art.ownerDocument.activeElement;
    less.disabled = index === 0;
    more.disabled = index === VIEWER_ZOOM_LEVELS.length - 1;
    fit.textContent = `${VIEWER_ZOOM_LEVELS[index] * 100}%`;
    fit.setAttribute('aria-label', t('cardStudio.player.zoomReset', { value: fit.textContent }));
    if ((focused === less && less.disabled) || (focused === more && more.disabled)) fit.focus({ preventScroll: true });
    this.#fitViewer();
    if (index > 0) {
      art.scrollLeft = anchor.x * art.scrollWidth - art.clientWidth / 2;
      art.scrollTop = anchor.y * (art.scrollHeight - art.clientHeight);
    }
  }

  // Khung cuộn (trang cuối nối phần thông tin / hồi đáp): thiệp vừa chiều cao khung, chừa một dải nhỏ để phần kế tiếp ló lên,
  // báo cho người xem biết còn nội dung bên dưới. Thiệp nhiều trang có khung cuộn ở trang cuối thì mọi trang dùng cùng
  // khung đó, để lật trang thiệp không đổi cỡ.
  #uniformPages() {
    return this.#cardPages().length > 1 && Boolean(this.#options.hasDetails?.());
  }

  #pageBox(art) {
    if (!this.#viewerCard.classList.contains('is-scroll') && !this.#uniformPages()) return art.getBoundingClientRect();
    const navHeight = this.#viewerCard.querySelector('.cs-page-nav')?.offsetHeight ?? 0;
    return { width: this.#viewerCard.clientWidth, height: this.#viewerCard.clientHeight - VIEWER_PEEK - navHeight };
  }

  #fitPage(holder, model, box, zoom = 1) {
    const geometry = paperGeometry(model);
    const base = Math.min(box.width / CARD_SIZE.width, box.height / geometry.height);
    const desired = base * geometry.size;
    const margin = this.#viewerCard.classList.contains('is-scroll') || this.#uniformPages() ? 0 : 16;
    const scale = Math.min(desired, (Math.min(box.width, this.#viewerCard.clientWidth) + margin) / CARD_SIZE.width,
      box.height / geometry.height);
    const fitted = Math.max(.1, scale);
    const displayed = fitted * zoom;
    holder.style.height = geometry.height * displayed + 'px';
    holder.firstElementChild.style.top = (geometry.height - CARD_SIZE.height) / 2 * displayed + 'px';
    holder.style.setProperty('--card-scale', String(displayed));
    return fitted;
  }

  /** Studio rời khung phong thư: dừng nhạc nền đang phát thử. */
  stopMusic() {
    this.#music.stop();
  }

  dispose() {
    this.#clearPreparedPage();
    for (const view of this.#insertViews) view.dispose();
    this.#pendingInserts = [];
    this.#insertViews = [];
    this.#lifecycle.abort();
  }
}
export { surprisePlan } from './experience-motion.js';
export { springMotion } from './experience-motion.js';
