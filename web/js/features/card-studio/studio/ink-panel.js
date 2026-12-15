import { t } from '../../../core/i18n.js';
import { INK_LIMITS, INK_TOOLS } from '../../../shared/card-studio/ink.js';
import { html, uid } from '../render/paint.js';
import { choices, ControlSet, section, swatches } from './controls.js';
import { icon } from './icons.js';

const tools = [...Object.keys(INK_TOOLS), 'eraser'];
const colors = ['#292037', '#5941a0', '#ca425d', '#225ba0', '#247358', '#f9ce54', '#ffffff'];

export function inkSettings() {
  return { tool: 'pen', color: colors[0], ...INK_TOOLS.pen, pens: {}, eraseMode: 'part', eraseSize: 24 };
}

export function selectInkTool(settings, tool) {
  if (settings.tool === tool) return;
  if (settings.tool !== 'eraser') settings.pens[settings.tool] = { width: settings.width, opacity: settings.opacity };
  settings.tool = tool;
  if (tool !== 'eraser') Object.assign(settings, settings.pens[tool] ?? INK_TOOLS[tool]);
}

function slider(label, field, settings, min, max, unit) {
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
  });
  return { node: html('div', 'cs-field cs-ink-slider', html('div', 'cs-ink-slider__label', title, value), input), update };
}

export function inkPanel(settings) {
  const set = new ControlSet();
  const options = html('div', 'cs-ink-panel__options');
  const sliders = html('div', 'cs-ink-sliders',
    set.add(slider(t('cardStudio.ink.width'), 'width', settings, 1, INK_LIMITS.width, ' px')),
    set.add(slider(t('cardStudio.ink.opacity'), 'opacity', settings, 5, 100, '%')));
  const palette = swatches({
    label: t('cardStudio.ink.color'), colors, read: () => settings.color, custom: t('cardStudio.color.custom'),
    write: color => { settings.color = color; set.update(); },
  });
  palette.node.firstElementChild.classList.add('visually-hidden');
  const settingsLabel = t('cardStudio.ink.settings');
  const summary = html('summary', '', html('span', 'cs-ink-settings__label', settingsLabel),
    html('span', 'cs-ink-settings__chevron', icon('chevron-down', 14)),
    html('span', 'cs-ink-settings__sliders', icon('sliders', 20)));
  summary.title = settingsLabel;
  const details = html('details', 'cs-settings-fold cs-ink-settings',
    summary, sliders);
  options.append(set.add(palette), details);
  const mode = choices({
    label: t('cardStudio.ink.tool.eraser'), columns: 2,
    options: [['part', t('cardStudio.ink.erasePart')], ['stroke', t('cardStudio.ink.eraseStroke')]],
    read: () => settings.eraseMode, write(value) { settings.eraseMode = value; set.update(); },
  });
  mode.node.firstElementChild.classList.add('visually-hidden');
  const eraser = html('div', 'cs-ink-eraser', set.add(mode),
    set.add(slider(t('cardStudio.ink.eraseSize'), 'eraseSize', settings, 6, 80, ' px')));
  const toolPicker = choices({ label: t('cardStudio.ink.tool'), columns: tools.length,
    options: tools.map(tool => [tool, t(`cardStudio.ink.tool.${tool}`), icon(tool === 'pen' ? 'draw' : tool, 19)]),
    read: () => settings.tool,
    write(tool) {
      if (settings.tool === tool) return;
      selectInkTool(settings, tool);
      set.update();
    },
  });
  toolPicker.node.firstElementChild.classList.add('visually-hidden');
  set.add({ node: toolPicker.node, update() {
    toolPicker.update();
    options.hidden = settings.tool === 'eraser';
    eraser.hidden = !options.hidden;
  } });
  const panel = section(null, toolPicker.node, options, eraser);
  panel.classList.add('cs-ink-panel');
  return { set, nodes: [panel] };
}
