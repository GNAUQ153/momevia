import { ENVELOPE_SIZE } from '../../../../shared/card-studio/index.js';
import { html } from '../../render/paint.js';

const W = ENVELOPE_SIZE.width;
const H = ENVELOPE_SIZE.height;
const MIN_SIZE = 24;
const DRAG_SLOP = 3;
// Xoay bám vào các góc tròn 0/45/90… khi lệch dưới 4°; giữ Shift để bám mỗi 15°.
const SNAP = 4;

const round = value => Math.round(value * 10) / 10;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const normalize = angle => ((angle + 180) % 360 + 360) % 360 - 180;

/**
 * Kéo, đổi cỡ, xoay sticker dán trên phong thư ngay trong khung thiết kế.
 * Phong thư được dựng lại sau mỗi thay đổi, nên trạng thái chọn được gắn lại qua sync().
 * @param {{ holder: HTMLElement, envelope: () => import('../../render/envelope.js').EnvelopeView, signal: AbortSignal,
 *   models: () => Array<{ id: string, x: number, y: number, width: number, height: number, rotation: number }>,
 *   enabled: () => boolean, flatten: () => void, label: (model: object) => string,
 *   onChange: (id: string, patch: object, mode?: 'nudge') => void, onRemove: (id: string) => void,
 *   onSelect?: (id: string | null) => void, texts: { resize: string, rotate: string } }} options
 */
export class EnvelopeStickerEditor {
  #options;
  #selected = null;
  #drag = null;
  // Phong thư dựng lại sau khi dịch bằng phím: đưa focus về đúng sticker mới.
  #refocus = null;

  constructor(options) {
    this.#options = options;
    const { holder, signal } = options;
    // Bắt ở pha capture: sticker nằm trong khối xoay phong thư, phải chặn trước khi phong thư nhận cú kéo để xoay.
    holder.addEventListener('pointerdown', event => this.#pointerDown(event), { capture: true, signal });
    holder.addEventListener('pointermove', event => this.#pointerMove(event), { signal });
    holder.addEventListener('pointerup', event => this.#pointerUp(event), { signal });
    holder.addEventListener('pointercancel', event => this.#pointerUp(event, true), { signal });
    // Capture: chặn phím mũi tên trước khi phong thư dùng để xoay.
    holder.addEventListener('keydown', event => this.#keyDown(event), { capture: true, signal });
    holder.addEventListener('dragstart', event => {
      if (event.target.closest?.('.cs-env__sticker')) event.preventDefault();
    }, { signal });
  }

  get selected() {
    return this.#selected;
  }

  select(id) {
    if (this.#selected === id) return;
    this.#selected = id;
    this.sync();
    this.#options.onSelect?.(id);
  }

  // Gọi sau mỗi lần phong thư dựng lại: bật thao tác, gắn khung chọn và tay nắm cho sticker đang chọn.
  sync() {
    const enabled = this.#options.enabled();
    this.#options.holder.toggleAttribute('data-sticker-edit', enabled);
    const models = this.#options.models();
    if (this.#selected && !models.some(model => model.id === this.#selected)) this.#selected = null;
    for (const node of this.#nodes()) {
      const model = models.find(item => item.id === node.dataset.elementId);
      const active = enabled && Boolean(model);
      node.tabIndex = active ? 0 : -1;
      if (active) {
        node.setAttribute('role', 'button');
        node.setAttribute('aria-label', this.#options.label(model));
      } else {
        node.removeAttribute('role');
        node.removeAttribute('aria-label');
      }
      const selected = active && node.dataset.elementId === this.#selected;
      node.classList.toggle('is-selected', selected);
      node.setAttribute('aria-pressed', String(selected));
      const handles = node.querySelectorAll(':scope > .cs-env-handle');
      if (selected && !handles.length) node.append(this.#handle('resize'), this.#handle('rotate'));
      if (!selected) for (const handle of handles) handle.remove();
      if (active && this.#refocus === node.dataset.elementId) node.focus({ preventScroll: true });
    }
    this.#refocus = null;
  }

  #handle(kind) {
    const node = html('span', 'cs-env-handle cs-env-handle--' + kind);
    node.dataset.handle = kind;
    node.title = this.#options.texts[kind];
    node.setAttribute('aria-hidden', 'true');
    return node;
  }

  #nodes() {
    return this.#options.envelope().body.querySelectorAll('.cs-env__sticker[data-element-id]');
  }

  #node(id) {
    return [...this.#nodes()].find(node => node.dataset.elementId === id) ?? null;
  }

  #model(id) {
    return this.#options.models().find(model => model.id === id) ?? null;
  }

  #pointerDown(event) {
    if (!this.#options.enabled() || !event.isPrimary || event.button !== 0) return;
    const target = event.target.closest?.('.cs-env__sticker[data-element-id]');
    if (!target || !this.#options.envelope().body.contains(target)) {
      // Bấm ra ngoài sticker: bỏ chọn, phong thư vẫn xoay hoặc mở như thường.
      if (this.#selected && !event.target.closest?.('.cs-env-handle')) this.select(null);
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    const id = target.dataset.elementId;
    // Phong thư đang mở hoặc đang nghiêng: đưa về mặt trước, nằm phẳng để kéo đúng hướng.
    this.#options.flatten();
    this.select(id);
    const node = this.#node(id);
    const model = this.#model(id);
    if (!node || !model) return;
    const body = this.#options.envelope().body;
    const bounds = (body.hasAttribute('data-packaging') ? node.parentElement : body).getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    this.#drag = {
      id, node, pointer: event.pointerId, kind: event.target.closest('.cs-env-handle')?.dataset.handle ?? 'move',
      unitX: W / Math.max(1, bounds.width), unitY: H / Math.max(1, bounds.height), start: { x: event.clientX, y: event.clientY }, model: { ...model }, center,
      angle: Math.atan2(event.clientY - center.y, event.clientX - center.x), distance: Math.hypot(event.clientX - center.x, event.clientY - center.y),
      moved: false, patch: null,
    };
    this.#options.holder.setPointerCapture?.(event.pointerId);
    this.#options.holder.classList.add('is-sticker-dragging');
    node.focus({ preventScroll: true });
  }

  #pointerMove(event) {
    const drag = this.#drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    event.preventDefault();
    const dx = event.clientX - drag.start.x;
    const dy = event.clientY - drag.start.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_SLOP) return;
    drag.moved = true;
    const start = drag.model;
    let patch;
    if (drag.kind === 'resize') {
      // Đổi cỡ quanh tâm, giữ nguyên tỉ lệ sticker.
      const scale = Math.hypot(event.clientX - drag.center.x, event.clientY - drag.center.y) / Math.max(1, drag.distance);
      const ratio = start.height / start.width;
      const width = clamp(start.width * scale, Math.max(MIN_SIZE, MIN_SIZE / ratio), Math.min(W, W / ratio));
      const height = width * ratio;
      patch = { x: round(start.x + (start.width - width) / 2), y: round(start.y + (start.height - height) / 2), width: round(width), height: round(height) };
    } else if (drag.kind === 'rotate') {
      const angle = Math.atan2(event.clientY - drag.center.y, event.clientX - drag.center.x);
      let rotation = normalize(start.rotation + (angle - drag.angle) * 180 / Math.PI);
      const step = event.shiftKey ? 15 : 45;
      const snapped = Math.round(rotation / step) * step;
      if (event.shiftKey || Math.abs(rotation - snapped) < SNAP) rotation = normalize(snapped);
      patch = { rotation: Math.round(rotation) };
    } else {
      // Tâm sticker luôn nằm trên mặt phong thư.
      const x = clamp(start.x + dx * drag.unitX, -start.width / 2, W - start.width / 2);
      const y = clamp(start.y + dy * drag.unitY, -start.height / 2, H - start.height / 2);
      patch = { x: round(x), y: round(y) };
    }
    drag.patch = patch;
    this.#paint(drag.node, { ...start, ...patch });
  }

  #pointerUp(event, cancelled = false) {
    const drag = this.#drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    this.#drag = null;
    this.#options.holder.classList.remove('is-sticker-dragging');
    if (this.#options.holder.hasPointerCapture?.(event.pointerId)) this.#options.holder.releasePointerCapture(event.pointerId);
    if (cancelled || !drag.moved || !drag.patch) {
      this.#paint(drag.node, drag.model);
      return;
    }
    this.#options.onChange(drag.id, drag.patch);
  }

  #paint(node, model) {
    Object.assign(node.style, {
      left: `${model.x / W * 100}%`, top: `${model.y / H * 100}%`,
      width: `${model.width / W * 100}%`, height: `${model.height / H * 100}%`,
      transform: model.rotation ? `rotate(${model.rotation}deg)` : '',
    });
  }

  #keyDown(event) {
    const node = event.target.closest?.('.cs-env__sticker[data-element-id]');
    if (!node || !this.#options.enabled() || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const id = node.dataset.elementId;
    const model = this.#model(id);
    if (!model) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.select(this.#selected === id ? null : id);
      return;
    }
    if (event.key === 'Escape' && this.#selected) {
      event.preventDefault();
      this.select(null);
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      this.#options.onRemove(id);
      return;
    }
    const step = event.shiftKey ? 20 : 4;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!move) return;
    // Chặn phím mũi tên xoay phong thư khi đang chỉnh sticker.
    event.preventDefault();
    this.select(id);
    this.#refocus = id;
    this.#options.onChange(id, {
      x: round(clamp(model.x + move[0], -model.width / 2, W - model.width / 2)),
      y: round(clamp(model.y + move[1], -model.height / 2, H - model.height / 2)),
    }, 'nudge');
  }
}
