import { soundtrackById } from '../../../shared/canvas/soundtracks.js';
import { CARD_RECORD_SECONDS, CARD_SIZE } from '../../../shared/card-studio/index.js';
import { particleEngine } from '../../../engines/index.js';
import { CardView } from './card.js';
import { EnvelopeView } from './envelope.js';
import { envelopeInserts, memoryPhoto, vinylLabel } from './inserts.js';
import { html } from './paint.js';
import { EnvelopeSounds } from './sfx.js';
import { renderSticker } from './sticker.js';
import { playPaperSurprise } from './paper-surprises.js';

// Phông nền theo thành phần: dựng bằng CSS (không ảnh ngoài), cùng một hàm cho Studio, Xem trước và người nhận.
export function applyBackground(node, { kind, color, accent }) {
  const soft = `color-mix(in srgb, ${accent} 46%, transparent)`;
  const layers = {
    solid: 'none',
    gingham: `linear-gradient(90deg, ${soft} 50%, transparent 50%), linear-gradient(${soft} 50%, transparent 50%)`,
    stripe: `repeating-linear-gradient(90deg, ${accent} 0 16px, transparent 16px 44px)`,
    dots: `radial-gradient(${accent} 18%, transparent 19%)`,
    confetti: `radial-gradient(${accent} 12%, transparent 13%), linear-gradient(60deg, transparent 46%, ${soft} 47% 53%, transparent 54%)`,
    paper: `radial-gradient(ellipse at 30% 20%, rgb(255 255 255 / 55%), transparent 60%), radial-gradient(ellipse at 80% 90%, ${soft}, transparent 55%)`,
  };
  const sizes = { gingham: '56px 56px', dots: '28px 28px', confetti: '46px 46px, 92px 92px', stripe: 'auto', paper: 'auto', solid: 'auto' };
  node.style.backgroundColor = color;
  node.style.backgroundImage = layers[kind] ?? 'none';
  node.style.backgroundSize = sizes[kind] ?? 'auto';
}

// Hiệu ứng bất ngờ theo chủ đề (plan cho engine hạt PixiJS); cường độ 1..3 nhân số hạt.
export function surprisePlan(design) {
  const { kind, intensity } = design.openEffect;
  const palette = [design.seal.color, design.liner.patternColor, design.background.accent, '#f6d56b', design.liner.color];
  const many = count => Math.round(count * (.6 + intensity * .4));
  const spread = { x: .9, y: .05 };
  const plans = {
    confetti: { duration: 3400, emitters: [{ count: many(70), origin: { x: .5, y: .38 }, spread: { x: .2, y: .05 }, shape: 'confetti', colors: palette,
      speed: [260, 520], angle: [200, 340], gravity: 520, drag: 1.4, spin: [180, 600], size: [7, 12], life: [2200, 3200], sway: 8 }] },
    petals: { duration: 5200, emitters: [{ count: many(34), origin: { x: .5, y: -.04 }, spread, stagger: 40, shape: 'petal', colors: [design.liner.patternColor, design.seal.color, '#f4c9c4'],
      speed: [30, 70], angle: [70, 110], gravity: 26, drag: .3, spin: [40, 140], size: [10, 16], life: [3600, 5000], sway: 18 }] },
    sparkles: { duration: 3600, emitters: [{ count: many(36), origin: { x: .5, y: .45 }, spread: { x: .7, y: .6 }, stagger: 30, shape: 'star', colors: ['#f6d56b', '#ffffff', design.background.accent],
      speed: [10, 40], angle: [0, 360], gravity: -6, drag: .4, spin: [30, 90], size: [8, 16], life: [1400, 2600], twinkle: true }] },
    snow: { duration: 6000, emitters: [{ count: many(44), origin: { x: .5, y: -.04 }, spread, stagger: 50, shape: 'glow', colors: ['#ffffff', '#e8f1ff'],
      speed: [24, 60], angle: [80, 100], gravity: 12, drag: .2, size: [8, 14], life: [4200, 5800], sway: 14 }] },
    hearts: { duration: 4200, emitters: [{ count: many(26), origin: { x: .5, y: .62 }, spread: { x: .4, y: .05 }, stagger: 60, shape: 'petal', colors: [design.seal.color, '#f29bb0', '#ffd1dc'],
      speed: [60, 120], angle: [250, 290], gravity: -20, drag: .5, spin: [10, 40], size: [12, 18], life: [2400, 3600], sway: 12 }] },
  };
  return plans[kind] ?? null;
}

const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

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
  #viewerCard;
  #viewerKind = null;
  #scene;
  #back;
  #stopAudio;
  #cardItem = null;
  #inserts = [];
  #lifecycle = new AbortController();
  #opening = null;
  #effectPlayback = null;
  element;

  /**
   * @param {HTMLElement} host
   * @param {{ assetUrl: (id: string) => string, labels: { open: string, back: string, item: (name: string) => string, card: string },
   *   signal?: AbortSignal, text: (document: object, element: object) => string, initials: (document: object) => string,
   *   recipient: (document: object) => string, onOpen?: () => void, onItem?: (kind: string) => void }} options
   */
  constructor(host, options) {
    this.#options = options;
    const signal = AbortSignal.any([this.#lifecycle.signal, ...(options.signal ? [options.signal] : [])]);
    this.signal = signal;
    this.element = html('section', 'cs-experience');
    this.#envelope = new EnvelopeView({ signal, label: options.labels.open, onActivate: () => void this.open() });
    this.hint = html('p', 'cs-experience__hint', options.labels.open);
    this.#viewer = html('div', 'cs-viewer');
    this.#viewer.hidden = true;
    this.#viewer.setAttribute('role', 'dialog');
    this.#viewer.setAttribute('aria-modal', 'true');
    this.#back = html('button', 'cs-viewer__back', options.labels.back);
    this.#back.type = 'button';
    this.#back.addEventListener('click', () => this.closeItem(), { signal });
    this.#viewerCard = html('div', 'cs-viewer__stage');
    this.#viewer.append(this.#viewerCard, this.#back);
    this.#viewer.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.closeItem();
      }
      if (event.key !== 'Tab') return;
      const controls = [...this.#viewer.querySelectorAll('button:not(:disabled), summary')];
      const next = controls[event.shiftKey ? controls.length - 1 : 0];
      if (globalThis.document.activeElement !== controls[event.shiftKey ? 0 : controls.length - 1]) return;
      event.preventDefault();
      next?.focus();
    }, { signal });
    this.#scene = html('div', 'cs-experience__scene', this.#envelope.element);
    this.element.append(this.#scene, this.hint, this.#viewer);
    host.append(this.element);
    const observer = new ResizeObserver(() => this.#fitViewer());
    observer.observe(this.element);
    signal.addEventListener('abort', () => {
      observer.disconnect();
      this.reset();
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
    this.#document = document;
    this.#design = document.cardStudio;
    applyBackground(this.element, this.#design.background);
    this.element.dataset.mode = this.#design.mode;
    this.#envelope.render(this.#design, { recipient: this.#options.recipient(document), initials: this.#options.initials(document), assetUrl: this.#options.assetUrl });
    this.#renderItems();
    if (this.#viewerKind === 'content') this.#showCard();
  }

  #renderItems() {
    const revealed = this.opened && this.#envelope.body.classList.contains('is-open');
    const itemButton = (kind, style, art) => {
      const node = html('button', `cs-insert cs-item ${style}`.trim(), art);
      node.type = 'button';
      node.dataset.item = kind;
      node.tabIndex = revealed ? 0 : -1;
      node.setAttribute('aria-label', this.#options.labels.item(this.#options.labels[kind]));
      node.addEventListener('click', event => {
        event.stopPropagation();
        if (this.#envelope.items.classList.contains('is-risen')) this.openItem(kind, node);
      });
      return node;
    };
    const inserts = envelopeInserts(this.#design, this.#options.assetUrl, itemButton);
    this.#cardItem = null;
    if (this.#design.items.card.enabled) {
      const card = new CardView({ assetUrl: this.#options.assetUrl, text: element => this.#options.text(this.#document, element) });
      this.#cardItem = itemButton('card', 'cs-insert--card', html('span', 'cs-item__card', card.render(this.#design)));
    }
    this.#inserts = [this.#cardItem, ...inserts].filter(Boolean);
    this.#envelope.items.classList.toggle('has-inserts', inserts.length > 0);
    this.#envelope.items.replaceChildren(...this.#inserts);
    this.#envelope.items.classList.toggle('is-risen', revealed);
    requestAnimationFrame(() => this.#scaleCard());
  }

  // Co thiệp theo bề rộng của chính khung bấm, kể cả khi phong thư đang xoay.
  #scaleCard() {
    if (this.#cardItem) this.#cardItem.style.setProperty('--card-scale', String(this.#cardItem.offsetWidth / CARD_SIZE.width));
  }

  // Mở phong thư: âm thanh → niêm bung → nắp mở → vật phẩm lần lượt nhô lên và nảy nhẹ → hiệu ứng bất ngờ.
  async open({ quiet = false } = {}) {
    if (this.opened || this.#opening || !this.#design) return;
    const opening = Symbol();
    this.#opening = opening;
    const calm = quiet || reducedMotion();
    const sound = this.#design.openEffect.sound && !calm;
    this.hint.hidden = true;
    if (sound) {
      this.#sounds.seal();
      globalThis.setTimeout(() => { if (this.#opening === opening) this.#sounds.paper(); }, 380);
    }
    try {
      await this.#envelope.open({ reducedMotion: calm });
      if (this.#opening !== opening) return;
      this.#envelope.items.classList.add('is-risen');
      for (const node of this.#inserts) node.tabIndex = 0;
      if (!calm) {
        // Các tấm giấy trượt lên sau miệng túi và xoè nhẹ, không đổi thứ tự lớp.
        const animations = this.#inserts.map((node, index) => node.animate([
          { transform: 'translate(-50%, 0) rotate(0deg)' },
          { transform: 'translate(-50%, calc(var(--item-rise) * -1.04)) rotate(var(--item-angle))', offset: .82 },
          { transform: 'translate(-50%, calc(var(--item-rise) * -1)) rotate(var(--item-angle))' },
        ], { duration: 730, delay: index * 90, easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'backwards' }));
        if (sound && this.#cardItem) this.#sounds.pop();
        await Promise.all(animations.map(animation => animation.finished));
      }
      if (this.#opening !== opening || quiet) return;
      this.#options.onOpen?.();
      if (!calm) void this.#surprise();
      this.#inserts[0]?.focus({ preventScroll: true });
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      if (this.#opening === opening) this.#opening = null;
    }
  }

  async #surprise() {
    if (this.signal.aborted || reducedMotion()) return;
    this.#effectPlayback?.abort();
    this.#effectPlayback = new AbortController();
    const signal = this.#effectPlayback.signal;
    if (playPaperSurprise(this.element, this.#design, signal)) return;
    const plan = surprisePlan(this.#design);
    if (!plan) return;
    try {
      const field = await (await particleEngine())?.mount(this.element);
      if (field && !signal.aborted) await field.play(plan, { signal });
    } catch { /* Không vẽ được hạt: trải nghiệm vẫn đầy đủ. */ }
  }

  // Đóng phong thư về trạng thái ban đầu (Studio/Xem trước).
  reset() {
    this.#effectPlayback?.abort();
    this.closeItem();
    this.#opening = null;
    this.#envelope.close();
    this.#envelope.items.classList.remove('is-risen');
    for (const node of this.#inserts) for (const animation of node.getAnimations()) animation.cancel();
    for (const node of this.#inserts) node.tabIndex = -1;
    this.hint.hidden = false;
  }

  openItem(kind, origin) {
    this.#effectPlayback?.abort();
    // Studio: nhấn vật phẩm để phóng lớn và chỉnh chi tiết thay vì xem toàn màn hình.
    if (this.#options.onItem) return this.#options.onItem(kind);
    this.#returnFocus = origin;
    this.#viewerKind = kind;
    this.#viewer.hidden = false;
    this.#viewer.setAttribute('aria-label', origin.getAttribute('aria-label'));
    this.#scene.inert = true;
    applyBackground(this.#viewer, this.#design.background);
    const controls = this.#showItem(kind);
    (controls ?? this.#back).focus({ preventScroll: true });
    if (!reducedMotion()) this.#viewerCard.animate([{ opacity: 0, transform: 'scale(.94) translateY(16px)' }, { opacity: 1, transform: 'none' }],
      { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  #returnFocus = null;

  closeItem() {
    if (this.#viewer.hidden) return;
    this.#stopAudio?.();
    this.#stopAudio = null;
    this.#viewerKind = null;
    this.#viewer.hidden = true;
    this.#viewerCard.replaceChildren();
    this.#scene.inert = false;
    if (!this.signal.aborted) {
      const origin = this.#returnFocus;
      const trigger = origin?.isConnected ? origin : this.#inserts.find(item => item.dataset.item === origin?.dataset.item);
      trigger?.focus({ preventScroll: true });
    }
    this.#returnFocus = null;
  }

  #showItem(kind) {
    const labels = this.#options.labels;
    const { card, photo, sticker } = this.#design.items;
    if (kind === 'card') {
      const read = html('button', 'cs-viewer__primary', labels.read(this.#design.mode));
      read.type = 'button';
      read.addEventListener('click', () => {
        this.#viewerKind = 'content';
        this.#showCard();
        this.#back.focus({ preventScroll: true });
      });
      this.#viewerCard.replaceChildren(html('div', 'cs-viewer__sheet',
        html('h2', '', card.title?.trim() || labels.title(this.#design.mode)),
        html('p', 'cs-viewer__intro', card.intro?.trim() || labels.intro), read));
      return read;
    }
    if (kind === 'record') return this.#showRecord();
    if (kind === 'photo') {
      const image = memoryPhoto(photo, this.#options.assetUrl, photo.caption || labels.photo);
      const frame = html('figure', 'cs-viewer__photo', image, photo.caption ? html('figcaption', '', photo.caption) : null);
      image.addEventListener('error', () => frame.replaceChildren(html('p', '', labels.imageError)), { once: true });
      this.#viewerCard.replaceChildren(frame);
    } else {
      this.#viewerCard.replaceChildren(html('div', 'cs-viewer__sheet cs-viewer__sticker',
        renderSticker(sticker.stickerId), html('h2', '', labels.stickerName(sticker.stickerId))));
    }
    return null;
  }

  #showRecord() {
    const labels = this.#options.labels;
    const record = this.#design.items.record;
    const track = record.trackId && soundtrackById(record.trackId);
    const audio = html('audio');
    audio.preload = 'none';
    audio.src = track ? track.src : this.#options.assetUrl(record.assetId);
    const play = html('button', 'cs-viewer__primary', labels.audioPlay);
    play.type = 'button';
    const feedback = html('p', 'cs-viewer__audio-status');
    feedback.setAttribute('role', 'status');
    const player = html('div', 'cs-viewer__sheet',
      html('div', 'cs-insert--record cs-viewer__record', vinylLabel(this.#design)),
      html('h2', '', track ? labels.track(track.titleKey) : labels.voice),
      track ? html('p', 'cs-viewer__audio-status', track.artist) : null, play, audio, feedback);
    this.#viewerCard.replaceChildren(player);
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
    const sync = () => { play.textContent = audio.paused ? labels.audioPlay : labels.audioPause; };
    audio.addEventListener('playing', sync);
    audio.addEventListener('pause', sync);
    audio.addEventListener('ended', sync);
    // Đoạn nhạc thư viện và âm cá nhân đều dừng sau tối đa 10 giây.
    audio.addEventListener('timeupdate', () => {
      if (audio.currentTime < CARD_RECORD_SECONDS) return;
      audio.pause();
      audio.currentTime = 0;
    });
    this.#stopAudio = () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    };
    start();
    return play;
  }

  #showCard() {
    const card = new CardView({ assetUrl: this.#options.assetUrl, text: element => this.#options.text(this.#document, element) });
    const holder = html('div', 'cs-viewer__card', card.render(this.#design));
    const art = html('div', 'cs-viewer__art', holder);
    const event = this.#eventDetails();
    this.#viewerCard.replaceChildren(html('div', 'cs-viewer__content', art, event));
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
    const box = holder.parentElement.getBoundingClientRect();
    const scale = Math.min(box.width / CARD_SIZE.width, box.height / CARD_SIZE.height);
    holder.style.setProperty('--card-scale', String(Math.max(.1, scale)));
  }

  dispose() {
    this.#lifecycle.abort();
  }
}
