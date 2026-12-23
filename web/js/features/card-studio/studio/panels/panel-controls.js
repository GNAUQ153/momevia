import { setCardEventField } from '../../../../shared/card-studio/layout/detail-pages.js';
import { t } from '../../../../core/i18n.js';
import { CARD_CHOICES } from '../../../../shared/card-studio/index.js';
import { FLAPS } from '../../render/envelope.js';
import { html, svg } from '../../render/paint.js';
import { button, choiceMenu, slider, swatches, textInput, toggle } from '../controls.js';
import { createButton } from '../../../../ui/controls.js';
import { icon } from '../icons.js';

const PALETTE = Object.freeze(['#fbf5ea', '#efe2cc', '#f6e3d6', '#f4d6d0', '#e9b0bc', '#c8243f', '#9e1b32', '#f6d56b', '#c9a45c',
  '#cbc3f3', '#7c6cf2', '#2d3bbf', '#1f2a44', '#6f8f5b', '#2f6f52', '#ffffff', '#2b2230']);
const option = (group, values) => values.map(value => [value, t(`cardStudio.option.${group}.${value}`)]);
const palette = (...extra) => [...extra.filter(Boolean), ...PALETTE];

// Hình minh hoạ nhỏ cho lựa chọn kiểu phong thư (vẽ từ cùng dữ liệu nắp với renderer).
function shapeArt(shape) {
  const root = svg('svg', { viewBox: '0 0 600 400', class: 'cs-choice__art', 'aria-hidden': 'true' });
  root.append(svg('rect', { width: 600, height: 400, rx: 18, fill: '#efe2cc', stroke: '#2b2230', 'stroke-width': 10 }),
    svg('path', { d: FLAPS[shape].d, fill: '#e4d2b4', stroke: '#2b2230', 'stroke-width': 10 }));
  return root;
}
function patternArt(kind) {
  const node = html('span', `cs-choice__pattern cs-pattern--${kind}`);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

// Mẫu giấy nhỏ minh họa chất liệu hoặc texture trong menu thả xuống.
function paperArt(group, value) {
  const node = html('span', `cs-choice__paper cs-paper--${group}-${value}`);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

// Chất liệu và texture: hai menu thả xuống có mẫu giấy nhỏ, thay cho hai lưới nút chiếm nhiều chỗ.
function paperMenus(set, read, write) {
  const menu = group => choiceMenu({ label: t(`cardStudio.envelope.${group}`),
    options: CARD_CHOICES[group].map(value => [value, t(`cardStudio.option.${group}.${value}`), paperArt(group, value)]),
    read: design => read(design)[group], write: write(group) });
  return [set.add(menu('material')), set.add(menu('texture'))];
}

// Hình minh hoạ nhỏ cho từng kiểu khung ảnh trong menu Kiểu khung: ô trời xanh, đồi cỏ theo đúng dáng khung.
function frameArt(frame) {
  const ink = { fill: 'none', stroke: '#2b2230', 'stroke-width': 2 };
  const sky = '#bfe5fb';
  const shape = {
    rect: () => svg('rect', { x: 14, y: 6, width: 32, height: 32, rx: 2, ...ink, fill: sky }),
    arch: () => svg('path', { d: 'M14 38V22a16 16 0 0 1 32 0v16Z', ...ink, fill: sky }),
    circle: () => svg('circle', { cx: 30, cy: 22, r: 16, ...ink, fill: sky }),
    polaroid: () => svg('g', {}, svg('rect', { x: 16, y: 3, width: 28, height: 38, rx: 1.5, ...ink, fill: '#ffffff' }),
      svg('rect', { x: 19.5, y: 6.5, width: 21, height: 23, fill: sky })),
    stamp: () => svg('g', {}, svg('rect', { x: 15, y: 4, width: 30, height: 36, ...ink, fill: '#ffffff', 'stroke-dasharray': '2.5 2' }),
      svg('rect', { x: 19, y: 8, width: 22, height: 28, fill: sky })),
  }[frame];
  return svg('svg', { viewBox: '0 0 60 44', class: 'cs-choice__art cs-frame-art', 'aria-hidden': 'true', focusable: 'false' }, shape?.());
}

// Giấy: ba lựa chọn chính luôn hiện (kiểu dáng, màu, họa tiết); chất liệu và texture là hai menu thả xuống, lớp lót gập lại.
function gradientControls(read, write) {
  const defaults = { end: '#e2c9f4', angle: 135 };
  let gradient = defaults;
  const toggleGradient = toggle({ label: t('cardStudio.gradient.enabled'), read,
    write: enabled => write(enabled ? gradient : null) });
  const endColor = swatches({ label: t('cardStudio.gradient.end'), colors: palette(defaults.end),
    custom: t('cardStudio.color.custom'), read: design => read(design)?.end ?? defaults.end,
    write: end => write({ ...gradient, end }) });
  const angle = slider({ label: t('cardStudio.gradient.angle'), min: 0, max: 360,
    read: design => read(design)?.angle ?? defaults.angle, format: value => value + '\u00b0',
    write: angle => write({ ...gradient, angle }) });
  const settings = html('div', 'cs-gradient-controls', endColor.node, angle.node);
  return {
    node: html('div', 'cs-gradient-controls', toggleGradient.node, settings),
    update(design) {
      const value = read(design);
      if (value) gradient = value;
      settings.hidden = !value;
      toggleGradient.update(design);
      endColor.update(design);
      angle.update(design);
    },
  };
}

function iconButton(name, label, onClick) {
  const node = createButton({ class: 'cs-icon-button', 'aria-label': label, title: label }, icon(name, 18));
  node.addEventListener('click', onClick);
  return node;
}

function bindingInput(key, api, multiline = key === 'message') {
  const eventField = { eventDate: 'date', eventMonth: 'date', eventDay: 'date', eventTime: 'time', eventAddress: 'mapQuery' }[key];
  if (eventField) return textInput({ label: t('cardStudio.event.' + eventField),
    type: eventField === 'mapQuery' ? 'text' : eventField, max: 300,
    read: design => design.event?.[eventField] || (eventField === 'mapQuery' ? design.event?.place : '') || '',
    write: value => api.update(design => setCardEventField(design, eventField, value, t), t('cardStudio.history.event'), { merge: 'event.' + eventField }) });
  const control = textInput({ label: t(key === 'recipientName' ? 'delivery.displayName' : `cardStudio.binding.${key}`),
    multiline, max: key === 'message' ? 1000 : 60,
    read: () => api.document().bindings[key].value,
    write: value => api.updateBinding(key, value) });
  control.input.dataset.cardBinding = key;
  if (api.publishedEdit && key === 'recipientName' && (api.document().personalization?.mode ?? 'manual') !== 'manual')
    control.input.readOnly = true;
  return control;
}

// Chia bảng dài thành vài nhóm nhỏ dạng tab, mỗi lúc chỉ hiện một nhóm.
// Nhớ nhóm đang mở theo từng bảng để vẽ lại bảng (đổi gói, hoàn tác) không nhảy về nhóm đầu.
const openGroups = new Map();
let groupSerial = 0;
function panelGroups(key, groups) {
  const shown = groups.filter(group => group.children.some(Boolean));
  const remembered = openGroups.get(key);
  let current = shown.some(group => group.id === remembered) ? remembered : shown[0]?.id;
  const serial = ++groupSerial;
  const list = html('div', 'cs-panel-groups__tabs');
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', t('cardStudio.groups.label'));
  const tabs = [];
  const panels = shown.map(group => {
    const tab = html('button', 'cs-panel-groups__tab', t(group.label));
    const panel = html('div', 'cs-panel-groups__panel', ...group.children.filter(Boolean));
    tab.type = 'button';
    tab.id = `cs-group-${serial}-${group.id}`;
    tab.dataset.panelGroup = group.id;
    tab.setAttribute('role', 'tab');
    panel.id = `cs-group-${serial}-${group.id}-panel`;
    panel.dataset.panelGroupPanel = group.id;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    tab.setAttribute('aria-controls', panel.id);
    tab.addEventListener('click', () => select(group.id));
    tabs.push(tab);
    list.append(tab);
    return panel;
  });
  function select(id, focus = false) {
    current = id;
    openGroups.set(key, id);
    tabs.forEach((tab, index) => {
      const active = shown[index].id === id;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[index].hidden = !active;
      if (active && focus) tab.focus();
    });
  }
  // Mũi tên trái/phải, Home, End chuyển nhóm như một tablist chuẩn.
  list.addEventListener('keydown', event => {
    const index = shown.findIndex(group => group.id === current);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: shown.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(shown[(next + shown.length) % shown.length].id, true);
  });
  if (current) select(current);
  const node = html('div', 'cs-panel-groups', list, ...panels);
  node.dataset.panelGroups = key;
  return node;
}

function folded(labelKey, ...children) {
  const node = html('details', 'cs-settings-fold', html('summary', '', t(labelKey)), ...children);
  node.dataset.panelFold = labelKey;
  return node;
}

// So khớp không phân biệt dấu: "hoa" tìm được "Hoa cúc", "tim" tìm được "Tem trái tim".
const searchable = value => value.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').replace(/đ/gu, 'd').replace(/Đ/gu, 'D').toLocaleLowerCase('vi');

function imageUploadControls(api, label, apply, allowed = true, { iconOnly = false } = {}) {
  if (!allowed) return [];
  const file = document.createElement('input');
  file.type = 'file';
  file.hidden = true;
  file.accept = 'image/png,image/jpeg,image/webp';
  const chooseFile = () => file.click();
  const upload = iconOnly ? iconButton('upload', t(label), chooseFile)
    : button(t(label), chooseFile, { icon: icon('upload', 16) });
  file.addEventListener('change', async () => {
    const image = file.files[0];
    file.value = '';
    if (!image) return;
    upload.disabled = true;
    try {
      const assetId = await api.uploadPhoto(image);
      if (file.isConnected) apply(assetId);
    } catch (error) { api.reportError(error); }
    finally { upload.disabled = false; }
  });
  return [file, upload];
}

function itemSetting(set, kind, control) {
  return set.add({ node: control.node, update(design) {
    control.node.hidden = !design.items[kind];
    control.update(design);
  } });
}

// Gói thiệp: huy hiệu "Gói" mang logo Momevia trên lựa chọn bị khóa và ghi chú ngắn ở đầu mục.
// Người gửi vẫn thử được trong bản nháp.
function planBadge() {
  const mark = document.createElement('img');
  Object.assign(mark, { className: 'cs-plan-badge__mark', src: '/assets/momevia-mark.webp', alt: '', width: 22, height: 10, decoding: 'async' });
  const badge = html('span', 'cs-plan-badge', mark, html('span', '', t('cardStudio.plan.badge')));
  badge.title = t('cardStudio.plan.badgeHint');
  return badge;
}

function markPlanChoices(control, api, kind) {
  for (const choice of control.node.querySelectorAll('.cs-choice[data-value]')) {
    if (!api.planLocked(kind, choice.dataset.value)) continue;
    choice.classList.add('is-plan-locked');
    choice.append(planBadge());
    // Chỉ báo khi vừa chọn.
    choice.addEventListener('click', () => setTimeout(() => {
      if (choice.getAttribute('aria-checked') === 'true')
        api.planNudge?.(kind, choice.dataset.value, choice.querySelector('.cs-choice__label')?.textContent ?? '');
    }));
  }
  return control;
}

function planNote(api, key) {
  const plan = api.cardPlan();
  if (!plan) return null;
  return html('p', 'cs-plan-note', icon('lock', 14), html('span', '', t(key, {
    price: { format: 'currency', value: plan.settings.basePriceVnd }, count: plan.settings.baseRecipients,
  })));
}

export { palette, shapeArt, gradientControls, patternArt, paperMenus, panelGroups, folded, option, planNote, markPlanChoices, iconButton, imageUploadControls, searchable, planBadge, itemSetting, bindingInput, frameArt };
