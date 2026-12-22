import { t } from '../../../../core/i18n.js';
import { INK_LIMITS, INK_TOOLS } from '../../../../shared/card-studio/ink.js';
import { inkPath } from '../../render/paper/ink.js';
import { html, svg, uid } from '../../render/paint.js';
import { choices, ControlSet, swatches } from '../controls.js';
import { icon } from '../icons.js';

const tools = [...Object.keys(INK_TOOLS), 'eraser'];
const colors = ['#292037', '#5941a0', '#ca425d', '#225ba0', '#247358', '#f9ce54', '#ffffff'];
const desktop = '(width > 860px)';

export function inkSettings() {
  return { tool: 'pen', color: colors[0], ...INK_TOOLS.pen, pens: {}, eraseMode: 'part', eraseSize: 24 };
}

export function selectInkTool(settings, tool) {
  if (settings.tool === tool) return;
  if (settings.tool !== 'eraser') settings.pens[settings.tool] = { width: settings.width, opacity: settings.opacity };
  settings.tool = tool;
  if (tool !== 'eraser') Object.assign(settings, settings.pens[tool] ?? INK_TOOLS[tool]);
}

// Đường lượn mẫu cho ô xem trước, toạ độ theo viewBox 220 × 64 (1 đơn vị = 1 px nét trên thiệp ở 100%).
const sample = Array.from({ length: 25 }, (_, i) => {
  const x = 26 + i * 7;
  return [x, 32 - Math.sin((i / 24) * Math.PI * 2) * 9];
}).flat();

function slider(label, field, settings, min, max, unit, onInput) {
  const input = html('input');
  input.type = 'range';
  input.id = uid('ink');
  input.min = min;
  input.max = max;
  const title = html('label', 'cs-field__label', label);
  title.htmlFor = input.id;
  const value = html('span', 'cs-ink-slider__value');
  const update = () => {
    input.value = settings[field];
    value.textContent = `${input.value}${unit}`;
    input.setAttribute('aria-valuetext', value.textContent);
  };
  input.addEventListener('input', () => {
    settings[field] = input.valueAsNumber;
    update();
    onInput?.();
  });
  return { node: html('div', 'cs-field cs-ink-slider', html('div', 'cs-ink-slider__label', title, value), input), update };
}

// Nét mẫu vẽ bằng đúng inkPath của thiệp: đổi dụng cụ, màu, độ dày hay độ đậm là thấy ngay nét sẽ ra sao.
function strokePreview(settings) {
  const art = svg('svg', { class: 'cs-ink-preview__art', viewBox: '0 0 220 64', 'aria-hidden': 'true' });
  const node = html('div', 'cs-ink-preview', art);
  return {
    node,
    update() {
      const { tool, color, width, opacity } = settings;
      art.replaceChildren(inkPath({ tool, color, width, opacity, points: sample }));
      // Mực sáng (trắng, vàng nhạt) đặt trên nền tối để vẫn nhìn rõ.
      const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
      node.classList.toggle('is-light-ink', 0.2126 * r + 0.7152 * g + 0.0722 * b > 215);
    },
  };
}

export function inkPanel(settings) {
  const set = new ControlSet();
  const preview = strokePreview(settings);
  const reset = html('button', 'cs-ink-reset', icon('rotate', 15), html('span', '', t('cardStudio.ink.reset')));
  reset.type = 'button';
  const refresh = () => {
    preview.update();
    const base = INK_TOOLS[settings.tool];
    reset.disabled = !base || (settings.width === base.width && settings.opacity === base.opacity);
  };
  reset.addEventListener('click', () => {
    Object.assign(settings, INK_TOOLS[settings.tool]);
    set.update();
  });
  const sliders = html('div', 'cs-ink-sliders',
    set.add(slider(t('cardStudio.ink.width'), 'width', settings, 1, INK_LIMITS.width, ' px', refresh)),
    set.add(slider(t('cardStudio.ink.opacity'), 'opacity', settings, 5, 100, '%', refresh)));
  const palette = swatches({
    label: t('cardStudio.ink.color'), colors, read: () => settings.color, custom: t('cardStudio.color.custom'),
    write: color => { settings.color = color; set.update(); },
  });
  palette.node.firstElementChild.classList.add('cs-ink-heading');
  const settingsLabel = t('cardStudio.ink.settings');
  const summary = html('summary', '', html('span', 'cs-ink-settings__label', settingsLabel),
    html('span', 'cs-ink-settings__chevron', icon('chevron-down', 14)),
    html('span', 'cs-ink-settings__sliders', icon('sliders', 20)));
  summary.title = settingsLabel;
  const details = html('details', 'cs-settings-fold cs-ink-settings',
    summary, html('div', 'cs-ink-stroke', preview.node, sliders, reset));
  details.open = globalThis.matchMedia?.(desktop).matches ?? false;
  const options = html('div', 'cs-ink-panel__options', set.add(palette), details);
  const eraseHint = html('p', 'cs-panel__note cs-ink-erase-hint', icon('eraser', 18), html('span', '', t('cardStudio.ink.eraseHint')));
  const mode = choices({
    label: t('cardStudio.ink.tool.eraser'), columns: 2,
    options: [['part', t('cardStudio.ink.erasePart')], ['stroke', t('cardStudio.ink.eraseStroke')]],
    read: () => settings.eraseMode, write(value) { settings.eraseMode = value; set.update(); },
  });
  mode.node.firstElementChild.classList.add('visually-hidden');
  const eraser = html('div', 'cs-ink-eraser', set.add(mode),
    set.add(slider(t('cardStudio.ink.eraseSize'), 'eraseSize', settings, 6, 80, ' px')), eraseHint);
  const toolPicker = choices({ label: t('cardStudio.ink.tool'), columns: tools.length,
    options: tools.map(tool => [tool, t(`cardStudio.ink.tool.${tool}`), icon(tool === 'pen' ? 'draw' : tool, 19)]),
    read: () => settings.tool,
    write(tool) {
      if (settings.tool === tool) return;
      selectInkTool(settings, tool);
      set.update();
    },
  });
  toolPicker.node.firstElementChild.classList.add('cs-ink-heading');
  set.add({ node: toolPicker.node, update() {
    toolPicker.update();
    options.hidden = settings.tool === 'eraser';
    eraser.hidden = !options.hidden;
    if (!options.hidden) refresh();
  } });
  const panel = html('section', 'cs-section cs-ink-panel', toolPicker.node, options, eraser);
  return { set, nodes: [panel] };
}
