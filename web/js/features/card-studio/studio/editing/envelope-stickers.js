import { ENVELOPE_SIZE } from '../../../../shared/card-studio/index.js';
import { exteriorExposed, onFlap, placeEnvelopeSticker } from '../../render/envelope.js';
import { html } from '../../render/paint.js';

const W = ENVELOPE_SIZE.width;
const H = ENVELOPE_SIZE.height;
const MIN_SIZE = 24;
const DRAG_SLOP = 3;
const DOUBLE_TAP_MS = 450;
const STICKER = '.cs-env__sticker';
const INSIDE = 'cs-env__stickers--inside';
// Xoay bám vào các góc tròn 0/45/90… khi lệch dưới 4°; giữ Shift để bám mỗi 15°.
const SNAP = 4;

const round = value => Math.round(value * 10) / 10;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const normalize = angle => ((angle + 180) % 360 + 360) % 360 - 180;

// Đo một lần sau khi đưa gói về chính diện. Hai mặt có kích thước khác nhau,
// nhất là ống cuộn và tờ giấy, nên không dùng chung tỉ lệ dịch chuyển.
function dropFaces(body) {
  if (!body.classList.contains('is-open') || !exteriorExposed(body.dataset.packaging)) return null;
  const outside = body.querySelector('.cs-package__decals, :scope > .cs-env__stickers:not(.' + INSIDE + ')');
  const inside = body.querySelector('.' + INSIDE);
  if (!inside || !outside) return null;
  const measure = layer => ({ layer, bounds: layer.getBoundingClientRect() });
  return {
    outside: measure(outside), inside: measure(inside),
    shape: body.matches('[data-packaging], [data-red-packet]') ? null : body.dataset.shape,
  };
}

function distanceTo({ bounds }, x, y) {
  return Math.hypot(Math.max(bounds.left - x, 0, x - bounds.right), Math.max(bounds.top - y, 0, y - bounds.bottom));
}

function moveSticker(drag, dx, dy) {
  const { model, center, faces, source } = drag;
  const x = center.x + dx;
  const y = center.y + dy;
  let target = source;
  if (faces) {
    // Nắp phong thư đã lật ra sau. Đừng để sticker rơi lên mặt bị khuất khi thả.
    const { outside, inside, shape } = faces;
    const b = outside.bounds;
    const overFlap = shape && onFlap(shape, { x: (x - b.left) * W / b.width, y: (y - b.top) * H / b.height, width: 0, height: 0 });
    target = overFlap || distanceTo(inside, x, y) < distanceTo(outside, x, y) ? inside : outside;
  }
  const { layer, bounds } = target;
  if (drag.node.parentElement !== layer) layer.append(drag.node);
  const patch = {
    x: round(clamp((x - bounds.left) * W / bounds.width, 0, W) - model.width / 2),
    y: round(clamp((y - bounds.top) * H / bounds.height, 0, H) - model.height / 2),
  };
  if (layer !== source.layer) patch.surface = layer.classList.contains(INSIDE) ? 'inside' : null;
  return patch;
}

/**
 * Kéo, đổi cỡ, xoay sticker dán trên phong thư ngay trong khung thiết kế.
 * Phong thư được dựng lại sau mỗi thay đổi, nên trạng thái chọn được gắn lại qua sync().
 * @param {{ holder: HTMLElement, envelope: () => import('../../render/envelope.js').EnvelopeView, signal: AbortSignal,
 *   models: () => Array<{ id: string, x: number, y: number, width: number, height: number, rotation: number }>,
 *   enabled: () => boolean, flatten: () => void, label: (model: object) => string,
 *   onChange: (id: string, patch: object, mode?: 'nudge') => void, onRemove: (id: string) => void,
 *   onSelect?: (id: string | null) => void, onOpen: (event: PointerEvent) => void,
 *   texts: { resize: string, rotate: string } }} options
 */
export class EnvelopeStickerEditor {
  #options;
  #selected = null;
  #drag = null;
  #lastTap = null;
  #stickerPress = false;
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
    holder.addEventListener('lostpointercapture', event => this.#pointerUp(event, true), { signal });
    // Sau pointerup, trình duyệt cảm ứng còn có thể gửi click cho nút mở gói nằm trên sticker.
    holder.addEventListener('click', event => {
      if (!this.#stickerPress || !event.detail) return;
      this.#stickerPress = false;
      event.stopPropagation();
      event.preventDefault();
    }, { capture: true, signal });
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
    this.#lastTap = null;
    this.#selected = id;
    this.sync();
    this.#options.onSelect?.(id);
  }

  // Gọi sau mỗi lần phong thư dựng lại: bật thao tác, gắn khung chọn và tay nắm cho sticker đang chọn.
  sync() {
    const enabled = this.#options.enabled();
    this.#options.holder.toggleAttribute('data-sticker-edit', enabled);
    const models = this.#options.models();
    if (!this.#lastTap?.node.isConnected) this.#lastTap = null;
    if (this.#selected && !models.some(model => model.id === this.#selected)) this.#selected = null;
    for (const node of this.#nodes()) {
      const id = this.#stickerId(node);
      const model = models.find(item => item.id === id);
      const active = enabled && Boolean(model) && this.#editableFace(node);
      node.tabIndex = active ? 0 : -1;
      if (active) {
        node.setAttribute('role', 'button');
        node.setAttribute('aria-label', this.#options.label(model));
      } else {
        node.removeAttribute('role');
        node.removeAttribute('aria-label');
      }
      const selected = active && id === this.#selected;
      node.classList.toggle('is-selected', selected);
      node.setAttribute('aria-pressed', String(selected));
      const handles = node.querySelectorAll(':scope > .cs-env-handle');
      if (selected && !handles.length) node.append(this.#handle('resize'), this.#handle('rotate'));
      if (!selected) for (const handle of handles) handle.remove();
      // Khi sticker trên nắp lộn ngược, đặt tay xoay ở cạnh hướng lên để tránh dấu niêm.
      node.toggleAttribute('data-rotate-opposite', selected && Math.abs(model.rotation) > 90 && Boolean(node.closest('.cs-env__flap-out')));
      if (active && this.#refocus === id) node.focus({ preventScroll: true });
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
    return this.#options.envelope().body.querySelectorAll(STICKER);
  }

  #editableFace(node) {
    const { body, element } = this.#options.envelope();
    if (body.matches('.is-opening, .is-folding')) return false;
    const back = element.dataset.side === 'back';
    const inside = node.parentElement.classList.contains(INSIDE);
    if (body.classList.contains('is-open')) {
      return !back && !node.dataset.stickerCopyId && (inside ||
        (exteriorExposed(body.dataset.packaging) && !node.closest('.cs-env__flap-out')));
    }
    return !inside && back === Boolean(node.dataset.stickerCopyId);
  }

  #stickerId(node) {
    return node.dataset.elementId ?? node.dataset.stickerCopyId;
  }

  #model(id) {
    return this.#options.models().find(model => model.id === id) ?? null;
  }

  // Nút niêm phong và vùng mở gói nằm cao hơn hình dán. Chỉ tìm xuyên qua
  // các nút này, để vật phẩm đã lấy ra vẫn nhận thao tác của chính nó.
  #hit(event) {
    if (!event.target.closest?.('.cs-env__seal, .cs-env__open-surface, .cs-env__close-flap, .cs-env__close-edge, .cs-package__trigger, .cs-package__close-edge, [data-red-packet-control]')) return event.target;
    const body = this.#options.envelope().body;
    return body.ownerDocument.elementsFromPoint(event.clientX, event.clientY)
      .find(node => body.contains(node) && node.closest('.cs-env__sticker[role="button"]')) ?? event.target;
  }

  #pointerDown(event) {
    this.#stickerPress = false;
    if (!this.#options.enabled() || !event.isPrimary || event.button !== 0) return;
    const hit = this.#hit(event);
    const target = hit.closest?.(STICKER);
    if (!target || !this.#options.envelope().body.contains(target) || !this.#editableFace(target)) {
      // Bấm ra ngoài sticker: bỏ chọn, phong thư vẫn xoay hoặc mở như thường.
      if (this.#selected && !event.target.closest?.('.cs-env-handle')) this.select(null);
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    this.#stickerPress = true;
    const id = this.#stickerId(target);
    // Đưa phong thư về mặt phẳng để kéo đúng hướng.
    this.#options.flatten();
    this.select(id);
    const node = target;
    const model = this.#model(id);
    if (!model) return;
    const kind = hit.closest('.cs-env-handle')?.dataset.handle ?? 'move';
    const faces = kind === 'move' && dropFaces(this.#options.envelope().body);
    const layer = node.parentElement;
    const source = faces ? (layer === faces.inside.layer ? faces.inside : faces.outside) : { layer, bounds: layer.getBoundingClientRect() };
    const box = node.getBoundingClientRect();
    const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    this.#drag = {
      id, node, pointer: event.pointerId, kind, faces, source, next: node.nextSibling,
      start: { x: event.clientX, y: event.clientY }, model: { ...model }, center,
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
      patch = moveSticker(drag, dx, dy);
    }
    drag.patch = patch;
    placeEnvelopeSticker(drag.node, { ...start, ...patch });
  }

  #pointerUp(event, cancelled = false) {
    const drag = this.#drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    this.#drag = null;
    this.#options.holder.classList.remove('is-sticker-dragging');
    if (this.#options.holder.hasPointerCapture?.(event.pointerId)) this.#options.holder.releasePointerCapture(event.pointerId);
    const previous = this.#lastTap;
    this.#lastTap = null;
    if (cancelled || !drag.moved || !drag.patch) {
      if (drag.node.parentElement !== drag.source.layer) drag.source.layer.insertBefore(drag.node, drag.next);
      placeEnvelopeSticker(drag.node, drag.model);
      if (cancelled || drag.kind !== 'move' || drag.moved || !drag.node.isConnected || !this.#options.enabled()) return;
      const { pointerType, clientX: x, clientY: y, timeStamp } = event;
      const slop = pointerType === 'touch' ? 20 : 8;
      if (previous?.node === drag.node && previous.pointerType === pointerType && timeStamp - previous.timeStamp <= DOUBLE_TAP_MS
        && Math.hypot(x - previous.x, y - previous.y) <= slop) {
        this.select(null);
        this.#options.onOpen(event);
      } else this.#lastTap = { node: drag.node, pointerType, x, y, timeStamp };
      return;
    }
    this.#options.onChange(drag.id, drag.patch);
  }

  #keyDown(event) {
    const node = event.target.closest?.(STICKER);
    if (!node || !this.#options.enabled() || !this.#editableFace(node) || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const id = this.#stickerId(node);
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
