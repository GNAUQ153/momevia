import { t } from '../../../core/i18n.js';
import { html } from '../render/paint.js';

// Bộ điều khiển của bảng chỉnh sửa. Mỗi control trả về { node, update(design) } để Studio cập nhật giá trị
// mà không dựng lại bảng (giữ nguyên con trỏ khi đang gõ).

let sequence = 0;
const nextId = () => `cs-control-${++sequence}`;

export function field(label, control, hint) {
  const node = html('div', 'cs-field');
  const title = html('span', 'cs-field__label', label);
  node.append(title, control);
  if (hint) node.append(html('span', 'cs-field__hint', hint));
  return node;
}

export function section(title, ...children) {
  const node = html('section', 'cs-section');
  if (title) node.append(html('h3', 'cs-section__title', title));
  node.append(...children.filter(Boolean));
  return node;
}

/**
 * Swatch tròn + swatch cầu vồng (chọn màu tuỳ ý). Bảng dài chỉ hiện `limit` màu đầu, nút "+" mở phần còn lại
 * (tự mở khi màu đang chọn nằm trong phần ẩn) để bảng chỉnh sửa không ngợp màu.
 * @param {{ label: string, colors: string[], read: (design: object) => string, write: (value: string) => void, custom: string, limit?: number }} options
 */
export function swatches({ label, colors, read, write, custom, limit = 9 }) {
  const group = html('div', 'cs-swatches');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  const buttons = [...new Set(colors.map(color => color.toLowerCase()))].map(color => {
    const button = html('button', 'cs-swatch');
    button.type = 'button';
    button.style.setProperty('--swatch', color);
    button.dataset.value = color;
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', color);
    button.addEventListener('click', () => write(color));
    return button;
  });
  const extra = buttons.length > limit + 1 ? buttons.slice(limit) : [];
  let more = null;
  const expand = () => {
    for (const button of extra) button.hidden = false;
    more?.remove();
    more = null;
  };
  if (extra.length) {
    for (const button of extra) button.hidden = true;
    more = html('button', 'cs-swatch cs-swatch--more', '+');
    more.type = 'button';
    more.setAttribute('aria-label', t('cardStudio.color.more', { count: extra.length }));
    more.title = t('cardStudio.color.more', { count: extra.length });
    more.addEventListener('click', () => {
      expand();
      extra[0]?.focus();
    });
  }
  const rainbow = html('label', 'cs-swatch cs-swatch--rainbow');
  rainbow.title = custom;
  const input = document.createElement('input');
  input.type = 'color';
  input.setAttribute('aria-label', `${label}: ${custom}`);
  input.addEventListener('input', () => write(input.value));
  rainbow.append(input);
  group.append(...buttons, ...(more ? [more] : []), rainbow);
  return {
    node: field(label, group),
    update(design) {
      const value = read(design)?.toLowerCase();
      let matched = false;
      for (const button of buttons) {
        const active = button.dataset.value === value;
        matched ||= active;
        button.setAttribute('aria-checked', String(active));
        if (active && button.hidden) expand();
      }
      rainbow.classList.toggle('is-active', !matched);
      rainbow.style.setProperty('--swatch', value || '#ffffff');
      if (document.activeElement !== input && value) input.value = value;
    },
  };
}

/**
 * Chip lựa chọn một giá trị (radio).
 * @param {{ label: string, options: [string, string, Node?][], read: Function, write: Function, columns?: number }} spec
 */
export function choices({ label, options, read, write, columns }) {
  const group = html('div', 'cs-choices');
  if (columns) group.style.setProperty('--columns', String(columns));
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  const buttons = options.map(([value, text, art]) => {
    const button = html('button', 'cs-choice');
    button.type = 'button';
    button.dataset.value = String(value);
    button.setAttribute('role', 'radio');
    if (art) button.append(art);
    button.append(html('span', 'cs-choice__label', text));
    button.addEventListener('click', () => write(value));
    return button;
  });
  group.append(...buttons);
  return {
    node: field(label, group),
    update(design) {
      const value = String(read(design));
      for (const button of buttons) button.setAttribute('aria-checked', String(button.dataset.value === value));
    },
  };
}

/** Menu thả xuống cho lựa chọn phụ (ít dùng), gọn hơn một hàng chip. */
export function dropdown({ label, options, read, write }) {
  const select = html('select', 'cs-select', ...options.map(([value, text]) => {
    const node = html('option', '', text);
    node.value = String(value);
    return node;
  }));
  select.id = nextId();
  select.addEventListener('change', () => write(select.value));
  const node = field(label, select);
  node.querySelector('.cs-field__label').replaceWith(Object.assign(html('label', 'cs-field__label', label), { htmlFor: select.id }));
  return {
    node,
    update(design) {
      const value = String(read(design));
      if (select.value !== value) select.value = value;
    },
  };
}

export function slider({ label, min, max, step = 1, read, write, format = value => String(value) }) {
  const input = document.createElement('input');
  input.type = 'range';
  Object.assign(input, { min, max, step });
  const output = html('output', 'cs-slider__value');
  const node = html('div', 'cs-slider', input, output);
  input.addEventListener('input', () => write(Number(input.value)));
  input.setAttribute('aria-label', label);
  return {
    node: field(label, node),
    update(design) {
      const value = read(design);
      if (document.activeElement !== input) input.value = String(value);
      output.textContent = format(value);
    },
  };
}

export function textInput({ label, read, write, max, multiline = false, placeholder = '', type = 'text' }) {
  const input = document.createElement(multiline ? 'textarea' : 'input');
  if (!multiline) input.type = type;
  input.id = nextId();
  if (max) input.maxLength = max;
  if (multiline) input.rows = 4;
  input.placeholder = placeholder;
  input.addEventListener('input', () => write(input.value));
  const node = field(label, input);
  node.querySelector('.cs-field__label').replaceWith(Object.assign(html('label', 'cs-field__label', label), { htmlFor: input.id }));
  return {
    node,
    input,
    update(design) {
      const value = read(design) ?? '';
      if (document.activeElement !== input && input.value !== value) input.value = value;
    },
  };
}

export function toggle({ label, read, write }) {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('role', 'switch');
  const node = html('label', 'cs-toggle', input, html('span', 'cs-toggle__track'), html('span', 'cs-toggle__label', label));
  input.addEventListener('change', () => write(input.checked));
  return {
    node,
    update(design) {
      input.checked = Boolean(read(design));
    },
  };
}

export function button(label, onClick, { className = '', icon } = {}) {
  const node = html('button', `cs-button ${className}`.trim());
  node.type = 'button';
  if (icon) node.append(icon);
  node.append(html('span', '', label));
  node.addEventListener('click', onClick);
  return node;
}

/** Gom các control: cập nhật tất cả theo thiết kế hiện tại. */
export class ControlSet {
  #controls = [];

  add(control) {
    this.#controls.push(control);
    return control.node;
  }

  update(design) {
    for (const control of this.#controls) control.update(design);
  }
}
