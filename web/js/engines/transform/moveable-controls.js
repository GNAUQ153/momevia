// Bộ tay cầm Moveable cho vùng thiết kế chính.
// Moveable bám vào một phần tử "proxy" (khung chọn), không bám vào lớp thật: vùng thiết kế tự vẽ lại các lớp
// từ hộp mới mà bộ này báo về, nên nhóm phần tử, giấy thư tự chảy và lịch sử Undo vẫn do Momevia quản lý.

const DIRECTIONS = Object.freeze({
  all: ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se'],
  corners: ['nw', 'ne', 'sw', 'se'],
});
const coarsePointer = () => Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches);
const SNAP_SIDES = Object.freeze({ left: true, top: true, right: true, bottom: true, center: true, middle: true });
const ROTATION_STEP = 15;

// Góc trong khoảng (-180, 180], làm tròn 0,01° để dữ liệu lưu gọn.
export function normalizeRotation(degrees) {
  const value = ((degrees + 180) % 360 + 360) % 360 - 180;
  const rounded = Math.round(value * 100) / 100;
  return rounded === -180 ? 180 : rounded || 0;
}

export function movedBox(start, [dx, dy]) {
  return { ...start, x: start.x + dx, y: start.y + dy };
}

// Moveable giữ góc đối diện bằng một phép dời trước khi xoay; dời đó chính là thay đổi của left/top.
export function resizedBox(start, { width, height, drag }) {
  const [dx, dy] = drag?.beforeDist ?? [0, 0];
  return { ...start, x: start.x + dx, y: start.y + dy, width, height };
}

export function rotatedBox(start, dist, step = 0) {
  let rotation = start.rotation + dist;
  if (step) rotation = Math.round(rotation / step) * step;
  return { ...start, rotation: normalizeRotation(rotation) };
}

export class MoveableControls {
  #moveable;
  #options;
  #proxy = null;
  #target = null;
  #mode = null;
  #start = null;
  #changed = false;
  #keys = { alt: false, shift: false };

  /**
   * @param {Function} Moveable lớp Moveable (vendor)
   * @param {{ container: HTMLElement, signal?: AbortSignal, snap?: () => boolean,
   *   onStart: (mode: string, direction?: number[]) => void, onChange: (mode: string, box: object) => void, onEnd: (changed: boolean) => void }} options
   */
  constructor(Moveable, options) {
    this.#options = options;
    this.#moveable = new Moveable(options.container, {
      // Đo theo chính khung chứa (mặc định Moveable đo theo thẻ bọc của nó, nằm dưới artboard nên lệch).
      container: options.container,
      target: null,
      className: 'editor-transform-controls',
      draggable: true,
      resizable: false,
      rotatable: false,
      origin: false,
      keepRatio: false,
      renderDirections: DIRECTIONS.all,
      rotationPosition: 'top',
      throttleDrag: 0,
      throttleResize: 0,
      throttleRotate: 0,
      snappable: false,
      snapThreshold: 6,
      isDisplaySnapDigit: false,
      snapDirections: SNAP_SIDES,
      elementSnapDirections: SNAP_SIDES,
      elementGuidelines: [],
      checkInput: true,
    });
    this.#bindEvents();
    const signal = options.signal;
    const key = event => this.#key(event);
    globalThis.addEventListener('keydown', key, { signal });
    globalThis.addEventListener('keyup', key, { signal });
    globalThis.addEventListener('blur', () => this.#key({ altKey: false, shiftKey: false }), { signal });
    signal?.addEventListener('abort', () => this.dispose(), { once: true });
  }

  get active() {
    return Boolean(this.#mode);
  }

  /**
   * Gắn tay cầm vào khung chọn (hoặc gỡ khi proxy là null).
   * @param {HTMLElement|null} proxy
   * @param {{ resizable?: boolean, rotatable?: boolean, ratio?: 'lock'|'prefer'|'free'|'corners',
   *   box?: object, min?: number[], max?: number[], guides?: Element[] }} target
   */
  setTarget(proxy, target = {}) {
    if (!this.#moveable || this.#mode) return;
    this.#proxy = proxy;
    this.#target = proxy ? target : null;
    this.#moveable.setState({
      target: proxy,
      resizable: Boolean(proxy && target.resizable),
      rotatable: Boolean(proxy && target.rotatable),
      // Màn hình cảm ứng: chỉ 4 góc để tay cầm lớn không che phần tử nhỏ.
      renderDirections: target.ratio === 'lock' || coarsePointer() ? DIRECTIONS.corners : DIRECTIONS.all,
      elementGuidelines: target.guides ?? [],
      ...this.#modifiers(),
    }, () => {
      // Cùng proxy nhưng hộp đã đổi (sau khi lưu hoặc giấy thư chảy lại): đo lại để tay cầm khớp.
      if (proxy?.isConnected && !this.#mode) this.#moveable?.updateRect();
      this.#hideFromAssistiveTech();
    });
  }

  // Bắt đầu kéo khi người dùng nhấn vào lớp thật (proxy không nhận chuột). Cần MouseEvent hoặc TouchEvent.
  dragStart(event) {
    if (!this.#moveable || !this.#proxy || this.#mode) return false;
    this.#key(event);
    this.#moveable.dragStart(event, event.target);
    return Boolean(this.#mode);
  }

  // Đo lại khung chọn sau khi vùng thiết kế đổi kích thước, thu phóng hoặc cuộn.
  update() {
    if (this.#moveable && this.#proxy?.isConnected && !this.#mode) this.#moveable.updateRect();
  }

  // Huỷ thao tác đang dở; vùng thiết kế tự vẽ lại từ dữ liệu đã lưu.
  stop() {
    if (!this.#mode) return;
    this.#mode = null;
    this.#moveable?.stopDrag();
    this.#options.onEnd(false);
  }

  dispose() {
    if (!this.#moveable) return;
    this.#mode = null;
    this.#moveable.destroy();
    this.#moveable = null;
    this.#proxy = null;
  }

  #bindEvents() {
    const moveable = this.#moveable;
    moveable.on('dragStart', () => this.#begin('move'));
    moveable.on('drag', event => this.#emit('move', movedBox(this.#start, event.beforeDist)));
    moveable.on('resizeStart', event => {
      if (!this.#begin('resize', event.direction)) return;
      // A side handle reflows text on one axis. Corners keep the original aspect ratio.
      if (this.#target.ratio === 'corners' && event.direction.includes(0)) event.setRatio(0);
      if (this.#target.min) event.setMin(this.#target.min);
      if (this.#target.max) event.setMax(this.#target.max);
    });
    moveable.on('resize', event => this.#emit('resize', resizedBox(this.#start, event)));
    moveable.on('rotateStart', () => this.#begin('rotate'));
    moveable.on('rotate', event => this.#emit('rotate', rotatedBox(this.#start, event.beforeDist, this.#keys.shift ? ROTATION_STEP : 0)));
    for (const name of ['dragEnd', 'resizeEnd', 'rotateEnd']) moveable.on(name, () => this.#finish());
  }

  #begin(mode, direction) {
    if (this.#mode || !this.#target?.box) return false;
    this.#mode = mode;
    this.#start = { ...this.#target.box };
    this.#changed = false;
    this.#options.onStart(mode, direction);
    return true;
  }

  #emit(mode, box) {
    if (this.#mode !== mode) return;
    this.#changed = true;
    this.#options.onChange(mode, box);
  }

  #finish() {
    if (!this.#mode) return;
    this.#mode = null;
    this.#options.onEnd(this.#changed);
  }

  // Alt tạm tắt bắt dính; Shift đổi khoá tỉ lệ ảnh và xoay theo bước 15°.
  #key(event) {
    const next = { alt: Boolean(event.altKey), shift: Boolean(event.shiftKey) };
    if (next.alt === this.#keys.alt && next.shift === this.#keys.shift) return;
    this.#keys = next;
    this.#moveable?.setState(this.#modifiers());
  }

  #modifiers() {
    const ratio = this.#target?.ratio ?? 'free';
    return {
      snappable: Boolean(this.#proxy) && (this.#options.snap?.() ?? true) && !this.#keys.alt,
      keepRatio: ratio === 'lock' || ratio === 'corners' || (ratio === 'prefer' && !this.#keys.shift),
    };
  }

  #hideFromAssistiveTech() {
    // Tay cầm chỉ dành cho chuột/chạm; bàn phím chỉnh vị trí qua bảng thuộc tính.
    this.#moveable?.getControlBoxElement?.()?.setAttribute('aria-hidden', 'true');
  }
}
