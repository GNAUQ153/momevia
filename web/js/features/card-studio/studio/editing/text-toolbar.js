import { t } from '../../../../core/i18n.js';
import { selectControl } from '../../../../ui/select.js';
import { html } from '../../render/paint.js';
import { canRefresh, swatches } from '../controls.js';
import { icon } from '../icons.js';

// Thanh định dạng chữ gọn kiểu trình thiết kế: cỡ chữ, độ đậm, màu, B/I/U/S/Aa, căn lề, giãn chữ và giãn dòng.
// Không dùng thanh kéo: số đổi bằng nút −/+ (giữ để tăng liên tục), phím mũi tên hoặc gõ trực tiếp.

// Giới hạn trùng với kiểm tra trong shared/card-studio/model.js.
const LIMITS = Object.freeze({ size: [8, 200], letterSpacing: [-5, 40], lineHeight: [.7, 3] });
const WEIGHTS = [300, 400, 500, 600, 700, 800, 900];
const MAC = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');

// Bật/tắt định dạng. keys: phím tắt (mod = Ctrl hoặc ⌘).
const MARKS = Object.freeze([
  { key: 'bold', glyph: 'B', keys: ['B'], active: props => (props.weight ?? 400) >= 600, patch: on => ({ weight: on ? 700 : 400 }) },
  { key: 'italic', glyph: 'I', keys: ['I'], active: props => Boolean(props.italic), patch: on => ({ italic: on }) },
  { key: 'underline', glyph: 'U', keys: ['U'], active: props => Boolean(props.underline), patch: on => ({ underline: on }) },
  { key: 'strike', glyph: 'S', keys: ['shift', 'X'], active: props => Boolean(props.strike), patch: on => ({ strike: on }) },
  { key: 'uppercase', glyph: 'aA', keys: ['shift', 'K'], active: props => Boolean(props.uppercase), patch: on => ({ uppercase: on }) },
]);
// Thanh công cụ nổi trên canvas dùng chung mốc định dạng và giới hạn cỡ chữ với bảng thuộc tính.
export const TEXT_MARKS = MARKS;
export const TEXT_LIMITS = LIMITS;
const ALIGNS = Object.freeze([['left', 'L', 'cardStudio.text.alignLeft'], ['center', 'E', 'cardStudio.text.alignCenter'],
  ['right', 'R', 'cardStudio.text.alignRight']]);

const clamp = (value, [min, max]) => Math.min(max, Math.max(min, value));
const snap = (value, step) => Number((Math.round(value / step) * step).toFixed(2));

// "Ctrl+Shift+X" trên Windows, "⌘⇧X" trên macOS (hiện trong tooltip).
function shortcutLabel(keys) {
  const parts = [MAC ? '⌘' : 'Ctrl', ...keys.map(key => key === 'shift' ? (MAC ? '⇧' : 'Shift') : key)];
  return parts.join(MAC ? '' : '+');
}
const ariaShortcut = keys => [MAC ? 'Meta' : 'Control', ...keys.map(key => key === 'shift' ? 'Shift' : key)].join('+');

/**
 * Phím tắt định dạng cho đoạn chữ đang chọn. Trả về { key, patch } hoặc null nếu phím không thuộc định dạng chữ.
 * Ctrl/⌘+B/I/U, Ctrl/⌘+Shift+X (gạch ngang), +Shift+K (viết hoa), +Shift+L/E/R (căn lề), +Shift+. / , (cỡ chữ).
 */
export function textShortcut(event, props) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  // event.code không đổi theo bộ gõ hoặc bố cục bàn phím.
  const letter = /^Key[A-Z]$/.test(event.code) ? event.code.slice(3) : event.key.toUpperCase();
  for (const mark of MARKS) {
    const [first, second] = mark.keys;
    const shift = first === 'shift';
    if (event.shiftKey === shift && letter === (shift ? second : first))
      return { key: mark.key, patch: mark.patch(!mark.active(props)) };
  }
  if (!event.shiftKey) return null;
  const align = ALIGNS.find(([, key]) => key === letter);
  if (align) return { key: 'align', patch: { align: align[0] } };
  const grow = event.code === 'Period' ? 1 : event.code === 'Comma' ? -1 : 0;
  if (grow) return { key: 'size', patch: { size: clamp(Math.round(props.size) + grow, LIMITS.size) } };
  return null;
}

function toolButton(className, label, content, keys) {
  const node = html('button', 'cs-tt__button ' + className);
  node.type = 'button';
  node.setAttribute('aria-label', label);
  node.title = keys ? `${label} (${shortcutLabel(keys)})` : label;
  if (keys) node.setAttribute('aria-keyshortcuts', ariaShortcut(keys));
  node.append(content);
  return node;
}

// Ô số có nút −/+: giữ nút để đổi liên tục, mũi tên lên/xuống trong ô (Shift = bước × 10), Enter hoặc rời ô để áp dụng.
function stepper({ className, label, symbol, limits, step, digits, read, write, down, up }) {
  const input = html('input', 'cs-tt__value');
  input.type = 'text';
  input.inputMode = digits ? 'decimal' : 'numeric';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', label);
  // Giãn chữ bước 0,5: hiện "2" thay vì "2.0"; giãn dòng giữ đủ 2 chữ số thập phân.
  const format = value => digits && !(digits === 1 && Number.isInteger(value)) ? value.toFixed(digits) : String(value);
  let current = 0;
  const show = value => { input.value = format(value); };
  // Trả về true nếu giá trị thực sự đổi (giữ nút ở giới hạn thì dừng lặp).
  const commit = value => {
    const next = clamp(snap(value, step), limits);
    const changed = next !== current;
    if (changed) write(next);
    current = next;
    show(next);
    return changed;
  };
  const nudge = direction => commit(current + direction * step);
  const minus = toolButton('cs-tt__step', down, icon('minus', 16));
  const plus = toolButton('cs-tt__step', up, icon('plus', 16));
  for (const [button, direction] of [[minus, -1], [plus, 1]]) {
    let timer;
    const stop = () => { clearTimeout(timer); timer = undefined; };
    const repeat = delay => { timer = setTimeout(() => { if (nudge(direction)) repeat(60); }, delay); };
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      nudge(direction);
      repeat(420);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) button.addEventListener(type, stop);
    // Bấm bằng bàn phím (Enter/Space) không có pointerdown.
    button.addEventListener('click', event => { if (event.detail === 0) nudge(direction); });
  }
  input.addEventListener('keydown', event => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      nudge((event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      input.dispatchEvent(new Event('change'));
    }
  });
  input.addEventListener('change', () => {
    const value = Number.parseFloat(input.value.replace(',', '.'));
    if (Number.isFinite(value)) commit(value);
    else show(current);
  });
  input.addEventListener('focus', () => input.select());
  const node = html('div', 'cs-tt__stepper ' + className,
    symbol ? html('span', 'cs-tt__symbol', icon(symbol, 18)) : null, minus, input, plus);
  node.title = label;
  return {
    node,
    update(design) {
      current = read(design);
      minus.disabled = current <= limits[0];
      plus.disabled = current >= limits[1];
      if (canRefresh(input)) show(current);
    },
  };
}

/**
 * @param {{ read: (design: object, key: string) => unknown, update: (patch: object, key: string, merge: boolean) => void,
 *   colors: string[] }} options
 */
export function textToolbar({ read, update, colors }) {
  const props = design => ({ weight: read(design, 'weight'), italic: read(design, 'italic'), underline: read(design, 'underline'),
    strike: read(design, 'strike'), uppercase: read(design, 'uppercase') });

  const size = stepper({ className: 'cs-tt__stepper--size', label: t('cardStudio.text.size'), limits: LIMITS.size, step: 1, digits: 0,
    down: t('cardStudio.text.sizeDown'), up: t('cardStudio.text.sizeUp'),
    read: design => read(design, 'size'), write: value => update({ size: value }, 'size', true) });
  const spacing = stepper({ className: 'cs-tt__stepper--spacing', label: t('cardStudio.text.spacing'), symbol: 'letter-spacing',
    limits: LIMITS.letterSpacing, step: .5, digits: 1, down: t('cardStudio.text.spacingDown'), up: t('cardStudio.text.spacingUp'),
    read: design => read(design, 'letterSpacing') ?? 0, write: value => update({ letterSpacing: value }, 'letterSpacing', true) });
  const lineHeight = stepper({ className: 'cs-tt__stepper--line', label: t('cardStudio.text.lineHeight'), symbol: 'line-height',
    limits: LIMITS.lineHeight, step: .05, digits: 2, down: t('cardStudio.text.lineHeightDown'), up: t('cardStudio.text.lineHeightUp'),
    read: design => read(design, 'lineHeight') ?? 1.25, write: value => update({ lineHeight: value }, 'lineHeight', true) });

  const weight = selectControl({ label: t('cardStudio.text.weight'),
    options: WEIGHTS.map(value => [String(value), t('cardStudio.weight.' + value)]),
    onChange: value => update({ weight: Number(value) }, 'weight', false) });
  weight.classList.add('cs-tt__weight');
  weight.title = t('cardStudio.text.weight');

  // Nút "A" có vạch màu hiện tại; bấm để mở khay màu ngay dưới thanh công cụ.
  const color = swatches({ label: t('cardStudio.text.color'), colors, custom: t('cardStudio.color.custom'),
    read: design => read(design, 'color'), write: value => update({ color: value }, 'color', true) });
  const tray = html('div', 'cs-tt__tray', color.node);
  tray.id = `cs-tt-tray-${Math.random().toString(36).slice(2, 9)}`;
  tray.hidden = true;
  const bar = html('span', 'cs-tt__color-bar');
  const colorButton = toolButton('cs-tt__color', t('cardStudio.text.color'), html('span', 'cs-tt__color-glyph', 'A', bar));
  colorButton.setAttribute('aria-expanded', 'false');
  colorButton.setAttribute('aria-controls', tray.id);
  const setTray = open => {
    tray.hidden = !open;
    colorButton.setAttribute('aria-expanded', String(open));
  };
  colorButton.addEventListener('click', () => setTray(tray.hidden));
  const closeTray = event => {
    if (event.key !== 'Escape' || tray.hidden) return;
    // Chặn Esc lan lên Studio (Esc ở đó bỏ chọn đoạn chữ).
    event.preventDefault();
    setTray(false);
    colorButton.focus();
  };

  const marks = MARKS.map(mark => {
    const node = toolButton('cs-tt__mark cs-tt__mark--' + mark.key, t('cardStudio.text.' + mark.key), mark.glyph, mark.keys);
    node.setAttribute('aria-pressed', 'false');
    node.addEventListener('click', () => update(mark.patch(node.getAttribute('aria-pressed') !== 'true'), mark.key, false));
    return { node, mark };
  });
  const aligns = ALIGNS.map(([value, key, label]) => {
    const node = toolButton('cs-tt__align', t(label), icon('align-' + value, 18), ['shift', key]);
    node.setAttribute('aria-pressed', 'false');
    node.addEventListener('click', () => update({ align: value }, 'align', false));
    return { node, value };
  });

  const group = (label, ...children) => {
    const node = html('div', 'cs-tt__group', ...children);
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', label);
    return node;
  };
  const node = html('div', 'cs-text-toolbar',
    html('div', 'cs-tt__row', size.node, weight, colorButton),
    html('div', 'cs-tt__row',
      group(t('cardStudio.text.format'), ...marks.map(entry => entry.node)),
      group(t('cardStudio.text.align'), ...aligns.map(entry => entry.node))),
    html('div', 'cs-tt__row', spacing.node, lineHeight.node),
    tray);
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', t('cardStudio.text.toolbar'));
  node.dataset.textToolbar = '';
  node.addEventListener('keydown', closeTray);

  return {
    node,
    update(design) {
      size.update(design);
      spacing.update(design);
      lineHeight.update(design);
      color.update(design);
      bar.style.setProperty('--swatch', read(design, 'color') || '#241b33');
      // Độ đậm ngoài bảng (ví dụ 650 từ mẫu cũ) hiện theo mức gần nhất.
      const value = String(clamp(Math.round((read(design, 'weight') ?? 400) / 100) * 100, [300, 900]));
      if (weight.value !== value) weight.value = value;
      const state = props(design);
      for (const { node: button, mark } of marks) button.setAttribute('aria-pressed', String(mark.active(state)));
      const align = read(design, 'align');
      for (const { node: button, value: option } of aligns) button.setAttribute('aria-pressed', String(option === align));
    },
  };
}
