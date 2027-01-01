import { t } from '../../../../core/i18n.js';
import { html } from '../../render/paint.js';
import { icon } from '../icons.js';

// Mức thu phóng tính theo cỡ thật của thiệp (100% = thiệp 600px), giống các trình thiết kế quen thuộc.
export const ZOOM_PRESETS = Object.freeze([3, 2, 1.25, 1, .75, .5, .25, .1]);
export const ZOOM_MIN = .1;
export const ZOOM_MAX = 3;
const SLIDER = 1000;
const ASCENDING = [...ZOOM_PRESETS].sort((a, b) => a - b);
const near = (a, b) => Math.abs(a - b) < .004;
// Thanh trượt theo thang log: nửa trái tinh chỉnh vùng thu nhỏ, nửa phải vùng phóng to.
const toSlider = value => Math.round((Math.log(value) - Math.log(ZOOM_MIN)) / (Math.log(ZOOM_MAX) - Math.log(ZOOM_MIN)) * SLIDER);
const fromSlider = position => Math.exp(Math.log(ZOOM_MIN) + position / SLIDER * (Math.log(ZOOM_MAX) - Math.log(ZOOM_MIN)));
const percent = value => Math.round(value * 100) + '%';

/** Mức kế tiếp trong danh sách có sẵn: dùng cho nút −/+ và phím tắt Ctrl + / Ctrl -. */
export function nextZoomPreset(current, direction) {
  return direction > 0 ? ASCENDING.find(value => value > current + .004) ?? ZOOM_MAX
    : [...ASCENDING].reverse().find(value => value < current - .004) ?? ZOOM_MIN;
}

/**
 * Thanh thu phóng: thanh trượt, nút phần trăm mở danh sách mức có sẵn, Vừa khung và Đầy khung.
 * Trên màn nhỏ, thanh trượt nhường chỗ cho nút − và +.
 * @param {{ signal: AbortSignal, read: () => { scale: number, fit: boolean, fill: boolean },
 *   setScale: (scale: number) => void, fit: () => void, fill: () => void }} options
 *   scale: mức hiện tại theo cỡ thật; fit/fill: đang đúng ở Vừa khung / Đầy khung.
 */
export class ZoomControl {
  element;
  #options;
  #slider;
  #value;
  #menu;
  #items = [];
  #steps;
  #fit;

  constructor(options) {
    this.#options = options;
    const { signal } = options;
    const step = (name, key, direction) => {
      const node = html('button', 'cs-zoom__step', icon(name, 18));
      node.type = 'button';
      node.setAttribute('aria-label', t(key));
      node.title = t(key);
      node.addEventListener('click', () => this.#options.setScale(nextZoomPreset(this.#options.read().scale, direction)), { signal });
      return node;
    };
    this.#steps = { out: step('minus', 'cardStudio.zoom.out', -1), in: step('plus', 'cardStudio.zoom.in', 1) };
    this.#slider = Object.assign(html('input', 'cs-zoom__slider'), { type: 'range', min: '0', max: String(SLIDER), step: '1' });
    this.#slider.setAttribute('aria-label', t('cardStudio.zoom.slider'));
    this.#slider.addEventListener('input', () => this.#options.setScale(fromSlider(Number(this.#slider.value))), { signal });

    // Nút Vừa khung luôn thấy trên màn lớn: không phải mở danh sách mức mới tìm ra.
    this.#fit = html('button', 'cs-zoom__fit', icon('fit', 18));
    this.#fit.type = 'button';
    this.#fit.setAttribute('aria-label', t('cardStudio.zoom.fit'));
    this.#fit.title = t('cardStudio.zoom.fit');
    this.#fit.addEventListener('click', () => this.#options.fit(), { signal });

    const menuId = 'cs-zoom-menu-' + Math.random().toString(36).slice(2, 8);
    this.#value = html('button', 'cs-zoom__value', '100%');
    this.#value.type = 'button';
    this.#value.title = t('cardStudio.zoom.choose');
    this.#value.setAttribute('aria-haspopup', 'menu');
    this.#value.setAttribute('aria-expanded', 'false');
    this.#value.setAttribute('aria-controls', menuId);
    this.#value.addEventListener('click', () => this.#toggle(), { signal });
    this.#value.addEventListener('keydown', event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      this.#toggle(true);
    }, { signal });

    const item = (label, action, kind) => {
      const node = html('button', 'cs-zoom__option', html('span', 'cs-zoom__option-label', label), icon('check', 18));
      node.type = 'button';
      node.setAttribute('role', 'menuitemradio');
      node.tabIndex = -1;
      node.dataset.kind = kind;
      node.addEventListener('click', () => {
        action();
        this.#close(true);
      }, { signal });
      this.#items.push(node);
      return node;
    };
    const presets = ZOOM_PRESETS.map(value => Object.assign(item(percent(value), () => this.#options.setScale(value), 'preset'), { zoomValue: value }));
    const separator = html('div', 'cs-zoom__separator');
    separator.setAttribute('role', 'separator');
    const fit = item(t('cardStudio.zoom.fitShort'), () => this.#options.fit(), 'fit');
    fit.title = t('cardStudio.zoom.fit');
    const fill = item(t('cardStudio.zoom.fill'), () => this.#options.fill(), 'fill');
    fill.title = t('cardStudio.zoom.fillHint');
    this.#menu = html('div', 'cs-zoom__menu', ...presets, separator, fit, fill);
    this.#menu.id = menuId;
    this.#menu.hidden = true;
    this.#menu.setAttribute('role', 'menu');
    this.#menu.setAttribute('aria-label', t('cardStudio.zoom.choose'));
    this.#menu.addEventListener('keydown', event => this.#menuKey(event), { signal });

    // Màn lớn: thanh trượt + ô phần trăm. Màn nhỏ: − ô phần trăm + (CSS ẩn phần không dùng).
    this.element = html('div', 'cs-zoom', this.#steps.out, this.#slider, this.#value, this.#steps.in, this.#fit, this.#menu);
    this.element.setAttribute('role', 'group');
    this.element.setAttribute('aria-label', t('cardStudio.zoom.label'));
    // Bấm ra ngoài hoặc focus rời khỏi thanh thu phóng thì đóng danh sách.
    this.element.ownerDocument.addEventListener('pointerdown', event => {
      if (!this.#menu.hidden && !this.element.contains(event.target)) this.#close(false);
    }, { signal, capture: true });
    this.element.addEventListener('focusout', event => {
      if (!this.#menu.hidden && !this.element.contains(event.relatedTarget)) this.#close(false);
    }, { signal });
    this.refresh();
  }

  // Cập nhật số hiển thị, thanh trượt và dấu chọn theo mức hiện tại.
  refresh() {
    const { scale, fit, fill } = this.#options.read();
    const shown = Number.isFinite(scale) && scale > 0 ? scale : 1;
    const text = percent(shown);
    this.#value.textContent = text;
    this.#slider.value = String(toSlider(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, shown))));
    this.#slider.setAttribute('aria-valuetext', text);
    this.#slider.style.setProperty('--zoom-fill', (Number(this.#slider.value) / SLIDER * 100) + '%');
    this.#steps.out.disabled = shown <= ZOOM_MIN + .004;
    this.#steps.in.disabled = shown >= ZOOM_MAX - .004;
    // Không tắt nút khi đã vừa khung (để focus không rơi mất), chỉ đánh dấu trạng thái.
    this.#fit.setAttribute('aria-pressed', String(fit));
    // Vừa / Đầy khung được đánh dấu trước; nếu không, đánh dấu mức có sẵn trùng số đang hiển thị.
    const presetMatch = !fit && !fill;
    for (const node of this.#items) {
      const checked = node.dataset.kind === 'fit' ? fit : node.dataset.kind === 'fill' ? fill && !fit
        : presetMatch && near(node.zoomValue, shown);
      node.setAttribute('aria-checked', String(checked));
    }
  }

  get open() {
    return !this.#menu.hidden;
  }

  #toggle(fromKeyboard = false) {
    if (this.#menu.hidden) this.#openMenu(fromKeyboard);
    else this.#close(true);
  }

  #openMenu() {
    this.refresh();
    this.#menu.hidden = false;
    this.#value.setAttribute('aria-expanded', 'true');
    const target = this.#items.find(node => node.getAttribute('aria-checked') === 'true') ?? this.#items[0];
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: 'nearest' });
  }

  #close(restoreFocus) {
    if (this.#menu.hidden) return;
    this.#menu.hidden = true;
    this.#value.setAttribute('aria-expanded', 'false');
    if (restoreFocus) this.#value.focus({ preventScroll: true });
  }

  #menuKey(event) {
    const index = this.#items.indexOf(event.target);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.#close(true);
      return;
    }
    if (event.key === 'Tab') {
      this.#close(false);
      return;
    }
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: this.#items.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.#items[(next + this.#items.length) % this.#items.length].focus({ preventScroll: true });
  }
}
