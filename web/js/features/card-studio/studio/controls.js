import { t } from '../../../core/i18n.js';
import { selectControl } from '../../../ui/select.js';
import { createButton, createTextControl } from '../../../ui/controls.js';
import { html } from '../render/paint.js';
import { icon } from './icons.js';

// Bộ điều khiển của bảng chỉnh sửa. Mỗi control trả về { node, update(design) } để Studio cập nhật giá trị
// mà không dựng lại bảng (giữ nguyên con trỏ khi đang gõ).

let sequence = 0;
const nextId = () => `cs-control-${++sequence}`;
export const canRefresh = input => document.activeElement !== input || input.hasAttribute('data-live-refresh');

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
      if (canRefresh(input) && value) input.value = value;
    },
  };
}

/**
 * Bảng chọn màu gọn: mỗi màu là một ô tròn nhỏ trên cùng một hàng (kèm nhãn và trạng thái "Theo thiệp"),
 * bấm ô nào mới mở bảng màu của ô đó ngay bên dưới; bấm lại để đóng. Nút "Theo thiệp chính" bỏ màu tự chọn.
 * @param {{ label: string, colors: string[], custom: string, inherit: string, auto: string,
 *   items: { key: string, label: string, read: Function, effective: Function, write: Function }[] }} options
 */
export function colorRow({ label, colors, custom, inherit, auto, items }) {
  const row = html('div', 'cs-color-row');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', label);
  const pickers = html('div', 'cs-color-row__pickers');
  let open = null;
  const entries = items.map(item => {
    const dot = html('span', 'cs-color-chip__dot');
    dot.setAttribute('aria-hidden', 'true');
    const state = html('small', 'cs-color-chip__state');
    const chip = html('button', 'cs-color-chip', dot, html('span', 'cs-color-chip__text', html('span', 'cs-color-chip__label', item.label), state));
    chip.type = 'button';
    chip.dataset.colorKey = item.key;
    chip.setAttribute('aria-expanded', 'false');
    const picker = swatches({ label: item.label, colors, custom, read: item.read, write: item.write });
    const reset = button(inherit, () => item.write(''), { className: 'cs-color-row__inherit', icon: icon('undo', 14) });
    const pane = html('div', 'cs-color-row__picker', picker.node, reset);
    pane.id = nextId();
    pane.hidden = true;
    chip.setAttribute('aria-controls', pane.id);
    chip.addEventListener('click', () => {
      open = open === item.key ? null : item.key;
      for (const entry of entries) {
        const active = entry.item.key === open;
        entry.pane.hidden = !active;
        entry.chip.setAttribute('aria-expanded', String(active));
      }
    });
    row.append(chip);
    pickers.append(pane);
    return { item, chip, dot, state, picker, reset, pane };
  });
  return {
    node: html('div', 'cs-field cs-color-field', html('span', 'cs-field__label', label), row, pickers),
    update(design) {
      for (const { item, dot, state, picker, reset } of entries) {
        const chosen = item.read(design);
        dot.style.setProperty('--swatch', item.effective(design) || '#ffffff');
        dot.classList.toggle('is-inherited', !chosen);
        state.textContent = chosen ? String(chosen).toUpperCase() : auto;
        reset.hidden = !chosen;
        picker.update(design);
      }
    },
  };
}

/**
 * @param {{ label: string, options: [string, string, Node?][], read: Function, write: Function, columns?: number, multiple?: boolean, hint?: string }} spec
 */
// Mỗi lựa chọn là một nút radio (hoặc checkbox khi chọn nhiều) có hình minh họa và tên.
function choiceButtons(options, multiple, write) {
  return options.map(([value, text, art]) => {
    const button = html('button', 'cs-choice');
    button.type = 'button';
    button.dataset.value = String(value);
    button.setAttribute('role', multiple ? 'checkbox' : 'radio');
    if (art) button.append(art);
    button.append(html('span', 'cs-choice__label', text));
    button.addEventListener('click', () => write(value));
    return button;
  });
}

export function choices({ label, options, read, write, columns, multiple = false, hint }) {
  const group = html('div', 'cs-choices');
  if (columns) group.style.setProperty('--columns', String(columns));
  group.setAttribute('role', multiple ? 'group' : 'radiogroup');
  group.setAttribute('aria-label', label);
  const buttons = choiceButtons(options, multiple, write);
  group.append(...buttons);
  const node = field(label, group, hint);
  return {
    node,
    update(design) {
      const value = read(design);
      for (const button of buttons) button.setAttribute('aria-checked', String(multiple ? value.includes(button.dataset.value) : button.dataset.value === String(value)));
    },
  };
}

// Danh sách nổi ngoài vùng cuộn của bảng để giữ nguyên vị trí các hàng, kể cả trên điện thoại.
export function choiceMenu({ label, options, read, write, available, multiple = false, closeOnSelect = !multiple, placeholder = '', hint }) {
  const list = html('div', 'cs-choices cs-choice-menu__list');
  list.id = nextId();
  list.popover = 'auto';
  list.setAttribute('role', multiple ? 'group' : 'radiogroup');
  list.setAttribute('aria-label', label);
  const title = html('span', 'cs-field__label', label);
  title.id = nextId();
  const current = html('span', 'cs-choice-menu__current');
  current.id = nextId();
  const chevron = html('span', 'cs-choice-menu__chevron', icon('chevron-down', 18));
  const trigger = createButton({ class: 'cs-choice-menu__trigger', 'aria-expanded': 'false', 'aria-controls': list.id,
    'aria-labelledby': title.id + ' ' + current.id }, current, chevron);
  trigger.popoverTargetElement = list;
  const wrap = html('div', 'cs-choice-menu', trigger, list);
  function dismiss() {
    if (list.matches(':popover-open')) list.hidePopover();
  }
  function closeAndFocus() {
    dismiss();
    trigger.focus({ preventScroll: true });
  }
  list.addEventListener('beforetoggle', event => {
    const open = event.newState === 'open';
    wrap.classList.toggle('is-open', open);
    trigger.setAttribute('aria-expanded', String(open));
    const panel = wrap.closest('.cs-panel__body');
    if (open) {
      globalThis.addEventListener('resize', dismiss);
      panel?.addEventListener('scroll', dismiss);
    } else {
      globalThis.removeEventListener('resize', dismiss);
      panel?.removeEventListener('scroll', dismiss);
    }
  });
  function openMenu() {
    const box = trigger.getBoundingClientRect();
    const gap = 6;
    const below = innerHeight - box.bottom - 2 * gap;
    const above = box.top - 2 * gap;
    list.style.width = Math.min(box.right - gap, Math.max(220, box.width)) + 'px';
    list.style.right = (innerWidth - box.right) + 'px';
    list.style.removeProperty('max-height');
    list.showPopover();
    const height = list.offsetHeight;
    const up = below < height && above > below;
    list.style.top = up ? 'auto' : (box.bottom + gap) + 'px';
    list.style.bottom = up ? (innerHeight - box.top + gap) + 'px' : 'auto';
    const room = up ? above : below;
    if (height > room) list.style.maxHeight = room + 'px';
    const checked = list.querySelector('.cs-choice:not([hidden])[aria-checked="true"]');
    (checked ?? list.querySelector('.cs-choice:not([hidden])'))?.focus({ preventScroll: true });
    list.scrollTop = checked ? checked.offsetTop - (list.clientHeight - checked.offsetHeight) / 2 : 0;
  }
  trigger.addEventListener('click', event => {
    event.preventDefault();
    if (list.matches(':popover-open')) dismiss();
    else openMenu();
  });
  trigger.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' || list.matches(':popover-open')) return;
    event.preventDefault();
    openMenu();
  });
  // Phím mũi tên đi giữa các dòng, Home/End về đầu/cuối, Esc đóng và trả focus về nút.
  list.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeAndFocus();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const items = [...list.querySelectorAll('.cs-choice:not([hidden])')];
    const index = items.indexOf(event.target.closest('.cs-choice'));
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : Math.min(items.length - 1, Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1)));
    event.preventDefault();
    items[next]?.focus();
  });
  const buttons = choiceButtons(options, multiple, value => {
    write(value);
    if (closeOnSelect) closeAndFocus();
  });
  list.append(...buttons);
  // cs-field--menu: nhãn đứng yên cạnh nút khi danh sách xổ ra (xem mục Hiệu ứng).
  const node = html('div', 'cs-field cs-field--menu', title, wrap);
  if (hint) node.append(html('span', 'cs-field__hint', hint));
  // Hình minh họa của một lựa chọn (bỏ qua tên và huy hiệu khóa).
  const artOf = button => {
    const art = button.firstElementChild;
    return art && !art.matches('.cs-choice__label, .cs-plan-badge') ? art.cloneNode(true) : null;
  };
  return {
    node,
    update(design) {
      if (available) {
        const values = new Set(available(design));
        let changed = false;
        for (const button of buttons) {
          const hidden = !values.has(button.dataset.value);
          changed ||= button.hidden !== hidden;
          button.hidden = hidden;
        }
        if (changed && list.matches(':popover-open')) closeAndFocus();
      }
      const value = read(design);
      const chosen = (multiple ? value : [value]).map(String);
      for (const button of buttons) button.setAttribute('aria-checked', String(!button.hidden && chosen.includes(button.dataset.value)));
      const selected = buttons.filter(button => button.getAttribute('aria-checked') === 'true');
      const names = selected.map(button => button.querySelector('.cs-choice__label').textContent).join(', ');
      const badge = selected.find(button => button.classList.contains('is-plan-locked'))?.querySelector('.cs-plan-badge');
      current.replaceChildren(...(selected.length ? [
        html('span', 'cs-choice-menu__arts', ...selected.slice(0, 3).map(artOf).filter(Boolean)),
        html('span', 'cs-choice__label', names),
        badge ? badge.cloneNode(true) : null,
      ].filter(Boolean) : [html('span', 'cs-choice-menu__placeholder', placeholder)]));
    },
  };
}

export function selectField({ label, ...options }) {
  const select = selectControl({ label, ...options });
  select.id = nextId();
  const title = html('label', 'cs-field__label', label);
  title.htmlFor = select.id;
  return { select, node: html('div', 'cs-field', title, select) };
}

export function dropdown({ label, options, read, write }) {
  const { select, node } = selectField({ label, options, onChange: write });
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
      if (canRefresh(input)) input.value = String(value);
      output.textContent = format(value);
    },
  };
}

export function transparencySlider(read, write, visible = () => true) {
  const control = slider({ label: t('cardStudio.photo.transparency'), min: 0, max: 100,
    read: design => 100 - (read(design) ?? 100), write: value => write(100 - value),
    format: value => value + '%' });
  return { node: control.node, update(design) {
    control.node.hidden = !visible(design);
    control.update(design);
  } };
}

export function textInput({ label, read, write, max, multiline = false, placeholder = '', type = 'text', commitOnChange = false }) {
  const input = createTextControl({ multiline, type: multiline ? null : type, id: nextId(), maxlength: max || null,
    rows: multiline ? 4 : null, placeholder });
  input.addEventListener(commitOnChange ? 'change' : 'input', () => write(input.value));
  const node = field(label, input);
  node.querySelector('.cs-field__label').replaceWith(Object.assign(html('label', 'cs-field__label', label), { htmlFor: input.id }));
  return {
    node,
    input,
    update(design) {
      const value = read(design) ?? '';
      if (canRefresh(input) && input.value !== value) input.value = value;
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
  const node = createButton({ class: `cs-button ${className}`.trim() }, icon, html('span', '', label));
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
