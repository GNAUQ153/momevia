import { t } from '../../../core/i18n.js';
import { soundtrackById } from '../../../shared/canvas/soundtracks.js';
import { CARD_CHOICES, CARD_RECORD_TRACKS, CARD_SIZE, ENVELOPE_SIZE, STICKERS, STICKER_THEMES, cardTemplate,
  elementId, stickerById } from '../../../shared/card-studio/index.js';
import { FLAPS } from '../render/envelope.js';
import { html, svg } from '../render/paint.js';
import { renderSticker } from '../render/sticker.js';
import { ControlSet, button, choices, section, slider, swatches, textInput, toggle } from './controls.js';
import { icon } from './icons.js';

// 11 nhóm công cụ của thanh bên trái (bộ thiết kế chọn ở trang Khám phá, không đổi trong Studio); nhóm 'card' và sticker dán lên thiệp chỉnh trên thiệp phóng lớn.
export const TABS = Object.freeze(['envelope', 'liner', 'card', 'sound', 'photos', 'video', 'stickers', 'background', 'effects', 'event', 'reply']);
// Các nhóm thuộc giai đoạn sau: bảng chỉ giới thiệu, không có nút giả.
export const UPCOMING = Object.freeze(['video', 'reply']);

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

function envelopePanel(api, set) {
  const env = design => design.envelope;
  const write = (key, label) => value => api.update(design => { design.envelope[key] = value; }, label, { merge: `envelope.${key}` });
  const seal = (key, label) => value => api.update(design => { design.seal[key] = value; }, label, { merge: `seal.${key}` });
  const label = t('cardStudio.history.envelope');
  const template = cardTemplate(api.design().templateId);
  return [
    section(t('cardStudio.envelope.look'),
      set.add(choices({ label: t('cardStudio.envelope.shape'), columns: 4, options: CARD_CHOICES.envelopeShape.map(value => [value, t(`cardStudio.option.shape.${value}`), shapeArt(value)]),
        read: design => env(design).shape, write: write('shape', label) })),
      set.add(swatches({ label: t('cardStudio.envelope.color'), colors: palette(template?.envelope.color), custom: t('cardStudio.color.custom'),
        read: design => env(design).color, write: write('color', label) })),
      set.add(choices({ label: t('cardStudio.envelope.material'), options: option('material', CARD_CHOICES.material), read: design => env(design).material, write: write('material', label) })),
      set.add(choices({ label: t('cardStudio.envelope.texture'), options: option('texture', CARD_CHOICES.texture), read: design => env(design).texture, write: write('texture', label) })),
      set.add(choices({ label: t('cardStudio.envelope.pattern'), columns: 4, options: CARD_CHOICES.pattern.map(value => [value, t(`cardStudio.option.pattern.${value}`), patternArt(value)]),
        read: design => env(design).pattern, write: write('pattern', label) })),
      set.add(swatches({ label: t('cardStudio.envelope.patternColor'), colors: palette(template?.envelope.patternColor), custom: t('cardStudio.color.custom'),
        read: design => env(design).patternColor, write: write('patternColor', label) }))),
    section(t('cardStudio.seal.title'),
      set.add(choices({ label: t('cardStudio.seal.kind'), options: option('seal', CARD_CHOICES.sealKind), read: design => design.seal.kind, write: seal('kind', label) })),
      set.add(swatches({ label: t('cardStudio.seal.color'), colors: palette(template?.seal.color, '#b3263c', '#3a3f73'), custom: t('cardStudio.color.custom'),
        read: design => design.seal.color, write: seal('color', label) })),
      set.add(choices({ label: t('cardStudio.seal.mark'), options: option('mark', CARD_CHOICES.sealMark), read: design => design.seal.mark, write: seal('mark', label) })),
      set.add(textInput({ label: t('cardStudio.seal.text'), max: 3, placeholder: t('cardStudio.seal.textHint'),
        read: design => design.seal.text, write: value => api.update(design => { design.seal.text = value.slice(0, 3); }, label, { merge: 'seal.text' }) }))),
    section(t('cardStudio.envelope.stickers'),
      html('p', 'cs-panel__note', t('cardStudio.envelope.stickersHint')),
      stickerList(api, set, 'envelope')),
  ];
}

function linerPanel(api, set) {
  const label = t('cardStudio.history.liner');
  const write = key => value => api.update(design => { design.liner[key] = value; }, label, { merge: `liner.${key}` });
  const template = cardTemplate(api.design().templateId);
  return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.liner.lead')),
    set.add(swatches({ label: t('cardStudio.liner.color'), colors: palette(template?.liner.color), custom: t('cardStudio.color.custom'), read: design => design.liner.color, write: write('color') })),
    set.add(choices({ label: t('cardStudio.liner.pattern'), columns: 4, options: CARD_CHOICES.pattern.map(value => [value, t(`cardStudio.option.pattern.${value}`), patternArt(value)]),
      read: design => design.liner.pattern, write: write('pattern') })),
    set.add(swatches({ label: t('cardStudio.liner.patternColor'), colors: palette(template?.liner.patternColor), custom: t('cardStudio.color.custom'),
      read: design => design.liner.patternColor, write: write('patternColor') })))];
}

// Danh sách sticker đã dán (phong thư hoặc thiệp): ẩn/hiện, xoá.
function printPhotoControl(api, model, target) {
  const input = html('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp';
  input.multiple = true;
  input.hidden = true;
  input.dataset.printUpload = target;
  const pick = button(t('cardStudio.print.choose'), () => input.click(), { icon: icon('photos', 16) });
  input.addEventListener('change', async () => {
    const files = Array.from(input.files);
    input.value = '';
    pick.disabled = true;
    try { await api.uploadPrints(target, model.id, files); }
    finally { pick.disabled = false; }
  });
  const list = html('ol', 'cs-print-photos');
  let current;
  return { node: section(t('cardStudio.print.title'), pick, input, list), update(design) {
    const elements = target === 'card' ? design.card.elements : design.envelope.stickers;
    const ids = elements.find(item => item.id === model.id)?.props.photoAssetIds ?? [];
    if (current === ids.join(',')) return;
    current = ids.join(',');
    list.replaceChildren(...ids.map((id, index) => {
      const photo = html('img');
      photo.src = api.assetUrl(id);
      photo.alt = '';
      const label = t('cardStudio.print.number', { number: index + 1 });
      const earlier = iconButton('up', t('cardStudio.print.earlier', { number: index + 1 }), () => api.editPrint(target, model.id, id, true));
      earlier.disabled = index === 0;
      return html('li', 'cs-layer', photo, html('span', 'cs-layer__name', label), earlier,
        iconButton('trash', t('cardStudio.print.remove', { number: index + 1 }), () => api.editPrint(target, model.id, id, false)));
    }));
  } };
}

function framePhotoControl(api, model, target) {
  const input = html('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp';
  input.hidden = true;
  input.dataset.frameUpload = target;
  const pick = button(t('cardStudio.photo.upload'), () => input.click(), { icon: icon('photos', 16) });
  let currentPhoto;
  const clear = button(t('cardStudio.frame.transparent'), () => api.editPrint(target, model.id, currentPhoto, false));
  input.addEventListener('change', () => {
    const [file] = input.files;
    input.value = '';
    if (file) void api.uploadPrints(target, model.id, [file]);
  });
  return { node: section(t('cardStudio.frame.title'), clear, pick, input), update(design) {
    const items = target === 'card' ? design.card.elements : design.envelope.stickers;
    currentPhoto = items.find(item => item.id === model.id)?.props.photoAssetIds?.[0];
    clear.setAttribute('aria-pressed', String(!currentPhoto));
    pick.querySelector('span').textContent = t(currentPhoto ? 'cardStudio.photo.replace' : 'cardStudio.photo.upload');
  } };
}

function loopControl(api, model, target) {
  const defaults = stickerById(model.props.sticker).defaultLoops;
  const select = html('select');
  const label = t('cardStudio.loop.title');
  select.setAttribute('aria-label', label);
  for (const [value, text] of [['default', t('cardStudio.loop.default', { count: defaults })],
    ['count', t('cardStudio.loop.custom')], ['infinite', t('cardStudio.loop.infinite')]]) {
    const option = html('option', '', text);
    option.value = value;
    select.append(option);
  }
  const count = html('input');
  count.type = 'number';
  count.min = count.step = '1';
  count.required = true;
  const countLabel = html('label', 'cs-field', html('span', 'cs-field__label', t('cardStudio.loop.count')), count);
  const node = html('div', 'cs-loop-settings', html('label', 'cs-field', html('span', 'cs-field__label', label), select), countLabel);
  if (model.props.sticker === 'instant-print') node.append(html('span', 'cs-field__hint', t('cardStudio.loop.album')));
  const find = design => (target === 'card' ? design.card.elements : design.envelope.stickers).find(el => el.id === model.id);
  function write(value) {
    api.update(design => {
      const props = find(design)?.props;
      if (!props) return;
      if (value === 'default') delete props.loopCount;
      else props.loopCount = value;
    }, label);
  }
  select.addEventListener('change', () => {
    write(select.value === 'count' ? defaults : select.value);
    if (select.value === 'count') { count.focus(); count.select(); }
  });
  count.addEventListener('change', () => {
    if (Number.isSafeInteger(count.valueAsNumber) && count.valueAsNumber >= 1) write(count.valueAsNumber);
    else {
      count.reportValidity();
      count.value = String(find(api.design()).props.loopCount);
    }
  });
  count.addEventListener('keydown', event => { if (event.key === 'Enter') count.blur(); });
  return { node, update(design) {
    const loops = find(design)?.props.loopCount;
    select.value = typeof loops === 'number' ? 'count' : loops ?? 'default';
    countLabel.hidden = select.value !== 'count';
    if (document.activeElement !== count) count.value = String(typeof loops === 'number' ? loops : defaults);
  } };
}

function stickerList(api, set, target) {
  const list = html('ul', 'cs-layer-list');
  let rowKey;
  let loopControls = [];
  set.add({ node: list, update(design) {
    const items = target === 'envelope' ? design.envelope.stickers : [];
    const nextKey = JSON.stringify(items.map(item => [item.id, item.hidden, item.props.sticker, item.props.animate, item.props.photoAssetIds]));
    if (rowKey === nextKey) {
      for (const control of loopControls) control.update(design);
      return;
    }
    rowKey = nextKey;
    loopControls = [];
    list.replaceChildren(...items.map(model => {
      const row = html('li', 'cs-layer');
      row.append(html('span', 'cs-layer__name', t(`cardStudio.sticker.${model.props.sticker}`)),
        iconButton(model.hidden ? 'eye' : 'eye', t(model.hidden ? 'cardStudio.layer.show' : 'cardStudio.layer.hide'), () =>
          api.update(next => { const item = next.envelope.stickers.find(entry => entry.id === model.id); item.hidden = !item.hidden; }, t('cardStudio.history.sticker'))),
        iconButton('trash', t('cardStudio.layer.delete'), () =>
          api.update(next => { next.envelope.stickers = next.envelope.stickers.filter(entry => entry.id !== model.id); }, t('cardStudio.history.sticker'))));
      row.classList.toggle('is-hidden', Boolean(model.hidden));
      if (stickerById(model.props.sticker)?.photoWindow) {
        const frame = framePhotoControl(api, model, target);
        frame.update(design);
        return html('li', 'cs-sticker-layer', html('div', row.className, ...Array.from(row.children)), frame.node);
      }
      if (stickerById(model.props.sticker)?.motion) {
        const motion = iconButton('play', t('cardStudio.sticker.animate'), () =>
          api.update(next => {
            const item = next.envelope.stickers.find(entry => entry.id === model.id);
            item.props.animate = item.props.animate === false;
          }, t('cardStudio.history.sticker')));
        motion.setAttribute('aria-pressed', String(model.props.animate !== false));
        row.insertBefore(motion, row.children[1]);
        const control = loopControl(api, model, target);
        loopControls.push(control);
        control.update(design);
        const wrapper = html('li', 'cs-sticker-layer', html('div', row.className, ...Array.from(row.children)), control.node);
        if (model.props.sticker === 'instant-print') {
          wrapper.classList.add('cs-camera-layer');
          const photos = printPhotoControl(api, model, target);
          photos.update(design);
          wrapper.append(photos.node);
        }
        return wrapper;
      }
      return row;
    }));
    if (!items.length) list.append(html('li', 'cs-layer cs-layer--empty', t('cardStudio.envelope.noStickers')));
  } });
  return list;
}

function iconButton(name, label, onClick) {
  const node = html('button', 'cs-icon-button', icon(name, 18));
  node.type = 'button';
  node.setAttribute('aria-label', label);
  node.title = label;
  node.addEventListener('click', onClick);
  return node;
}

function bindingInput(key, api, multiline = key === 'message') {
  const control = textInput({ label: t(`cardStudio.binding.${key}`), multiline, max: key === 'message' ? 1000 : 60,
    read: () => api.document().bindings[key].value,
    write: value => api.updateBinding(key, value) });
  control.input.dataset.cardBinding = key;
  return control;
}

function cardPanel(api, set) {
  const label = t('cardStudio.history.card');
  const write = key => value => api.update(design => { design.card[key] = value; }, label, { merge: `card.${key}` });
  const template = cardTemplate(api.design().templateId);
  const layers = html('ul', 'cs-layer-list');
  set.add({ node: layers, update(design) {
    layers.replaceChildren(...[...design.card.elements].reverse().map(model => {
      const name = html('button', 'cs-layer__name', layerName(model, api));
      name.type = 'button';
      name.addEventListener('click', () => api.select(model.id));
      const row = html('li', 'cs-layer', name,
        iconButton('eye', t(model.hidden ? 'cardStudio.layer.show' : 'cardStudio.layer.hide'), () => api.updateElement(model.id, item => { item.hidden = !item.hidden; }, 'visibility')),
        iconButton('trash', t('cardStudio.layer.delete'), () => api.removeElement(model.id)));
      row.classList.toggle('is-hidden', Boolean(model.hidden));
      row.classList.toggle('is-selected', model.id === api.selection());
      return row;
    }));
  } });
  const add = (kind) => () => api.addElement(kind);
  return [
    section(t('cardStudio.sendNotice.details'),
      ...['recipientName', 'senderName', 'message'].map(key => set.add(bindingInput(key, api)))),
    section(t('cardStudio.card.item'),
      set.add(toggle({ label: t('cardStudio.card.enabled'), read: design => design.items.card.enabled,
        write: value => api.update(design => { design.items.card.enabled = value; }, label) })),
      ...['intro', 'title'].map(key => set.add(textInput({ label: t(`cardStudio.packet.${key}`), max: key === 'intro' ? 400 : 100,
        multiline: key === 'intro', read: design => design.items.card[key] ?? '',
        write: value => api.update(design => { design.items.card[key] = value; }, label, { merge: `cover.${key}` }) })))),
    section(t('cardStudio.card.add'),
      html('div', 'cs-button-row',
        button(t('cardStudio.card.addText'), add('text'), { icon: icon('plus', 16) }),
        button(t('cardStudio.card.addPhoto'), add('image'), { icon: icon('photos', 16) }),
        button(t('cardStudio.card.addShape'), add('shape'), { icon: icon('plus', 16) }),
        button(t('cardStudio.card.addSticker'), () => api.showTab('stickers'), { icon: icon('stickers', 16) }))),
    section(t('cardStudio.card.layers'), html('p', 'cs-panel__note', t('cardStudio.card.layersHint')), layers),
    section(t('cardStudio.card.paper'),
      set.add(swatches({ label: t('cardStudio.card.paperColor'), colors: palette(template?.card.paper), custom: t('cardStudio.color.custom'), read: design => design.card.paper, write: write('paper') })),
      set.add(choices({ label: t('cardStudio.envelope.material'), options: option('material', CARD_CHOICES.material), read: design => design.card.material, write: write('material') })),
      set.add(choices({ label: t('cardStudio.envelope.texture'), options: option('texture', CARD_CHOICES.texture), read: design => design.card.texture, write: write('texture') })),
      set.add(choices({ label: t('cardStudio.envelope.pattern'), columns: 4, options: CARD_CHOICES.pattern.map(value => [value, t(`cardStudio.option.pattern.${value}`), patternArt(value)]),
        read: design => design.card.pattern, write: write('pattern') })),
      set.add(swatches({ label: t('cardStudio.envelope.patternColor'), colors: palette(template?.card.patternColor), custom: t('cardStudio.color.custom'),
        read: design => design.card.patternColor, write: write('patternColor') })),
      set.add(choices({ label: t('cardStudio.card.border'), options: option('border', CARD_CHOICES.cardBorder), read: design => design.card.border, write: write('border') })),
      set.add(swatches({ label: t('cardStudio.card.borderColor'), colors: palette(template?.card.borderColor), custom: t('cardStudio.color.custom'),
        read: design => design.card.borderColor, write: write('borderColor') }))),
  ];
}

function layerName(model, api) {
  if (model.type === 'text') {
    if (model.props.binding && model.props.binding !== 'none') return t(`cardStudio.binding.${model.props.binding}`);
    return model.props.text.trim().slice(0, 32) || t('cardStudio.element.text');
  }
  if (model.type === 'sticker') return t(`cardStudio.sticker.${model.props.sticker}`);
  return t(`cardStudio.element.${model.type}`);
}

/** Bảng thuộc tính của element đang chọn trên thiệp chính. */
export function elementPanel(model, api) {
  const set = new ControlSet();
  const read = (design, key) => design.card.elements.find(item => item.id === model.id)?.props[key];
  const prop = (key, merge = true) => value => api.updateElement(model.id, item => { item.props[key] = value; }, key, merge);
  const nodes = [];
  if (model.type === 'text') {
    const binding = model.props.binding && model.props.binding !== 'none' ? model.props.binding : null;
    const content = binding ? bindingInput(binding, api, true) : textInput({ label: t('cardStudio.text.content'), multiline: true,
      max: 600, read: design => read(design, 'text'), write: prop('text') });
    nodes.push(section(t('cardStudio.text.title'), set.add(content),
      set.add(choices({ label: t('cardStudio.text.binding'), options: option('binding', CARD_CHOICES.binding), read: design => read(design, 'binding') ?? 'none',
        write: value => api.updateElement(model.id, item => { item.props.binding = value; }, 'binding', false) }))));
    nodes.push(section(t('cardStudio.text.style'),
      set.add(choices({ label: t('cardStudio.text.font'), columns: 3, options: CARD_CHOICES.font.map(value => {
        const sample = html('span', `cs-font-sample cs-font-sample--${value}`, 'Aa');
        return [value, t(`cardStudio.option.font.${value}`), sample];
      }), read: design => read(design, 'font'), write: prop('font', false) })),
      set.add(slider({ label: t('cardStudio.text.size'), min: 8, max: 160, read: design => read(design, 'size'), write: prop('size'), format: value => `${value}px` })),
      set.add(swatches({ label: t('cardStudio.text.color'), colors: palette(model.props.color), custom: t('cardStudio.color.custom'), read: design => read(design, 'color'), write: prop('color') })),
      set.add(choices({ label: t('cardStudio.text.align'), options: option('align', CARD_CHOICES.align), read: design => read(design, 'align'), write: prop('align', false) })),
      set.add(slider({ label: t('cardStudio.text.weight'), min: 300, max: 900, step: 100, read: design => read(design, 'weight') ?? 400, write: prop('weight') })),
      set.add(slider({ label: t('cardStudio.text.spacing'), min: -2, max: 20, step: .5, read: design => read(design, 'letterSpacing') ?? 0, write: prop('letterSpacing') })),
      set.add(slider({ label: t('cardStudio.text.lineHeight'), min: .8, max: 2.4, step: .05, read: design => read(design, 'lineHeight') ?? 1.25, write: prop('lineHeight'), format: value => value.toFixed(2) })),
      set.add(toggle({ label: t('cardStudio.text.italic'), read: design => read(design, 'italic'), write: prop('italic', false) })),
      set.add(toggle({ label: t('cardStudio.text.uppercase'), read: design => read(design, 'uppercase'), write: prop('uppercase', false) }))));
  } else if (model.type === 'image') {
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/webp';
    file.hidden = true;
    file.addEventListener('change', () => { const [chosen] = file.files; file.value = ''; if (chosen) void api.replacePhoto(model.id, chosen); });
    nodes.push(section(t('cardStudio.photo.title'),
      html('p', 'cs-panel__note', t('cardStudio.photo.hint')),
      html('div', 'cs-button-row', button(t(model.props.assetId ? 'cardStudio.photo.replace' : 'cardStudio.photo.upload'), () => file.click(), { icon: icon('upload', 16), className: 'is-primary' }),
        model.props.assetId ? button(t('cardStudio.photo.remove'), () => api.updateElement(model.id, item => { item.props.assetId = null; }, 'photo', false)) : null), file,
      set.add(choices({ label: t('cardStudio.photo.frame'), options: option('frame', CARD_CHOICES.frame), read: design => read(design, 'frame'), write: prop('frame', false) })),
      set.add(slider({ label: t('cardStudio.photo.focusX'), min: 0, max: 1, step: .01, read: design => read(design, 'focusX') ?? .5, write: prop('focusX'), format: value => `${Math.round(value * 100)}%` })),
      set.add(slider({ label: t('cardStudio.photo.focusY'), min: 0, max: 1, step: .01, read: design => read(design, 'focusY') ?? .5, write: prop('focusY'), format: value => `${Math.round(value * 100)}%` })),
      set.add(slider({ label: t('cardStudio.photo.zoom'), min: 1, max: 3, step: .05, read: design => read(design, 'zoom') ?? 1, write: prop('zoom'), format: value => `${value.toFixed(2)}×` })),
      set.add(swatches({ label: t('cardStudio.photo.frameColor'), colors: palette('#ffffff', model.props.frameColor), custom: t('cardStudio.color.custom'), read: design => read(design, 'frameColor') ?? '#ffffff', write: prop('frameColor') })),
      set.add(textInput({ label: t('cardStudio.photo.caption'), max: 240, read: design => read(design, 'caption') ?? '', write: prop('caption') }))));
  } else if (model.type === 'sticker') {
    const sticker = stickerById(model.props.sticker);
    if (!sticker?.src) nodes.push(section(t('cardStudio.sticker.title'),
      set.add(swatches({ label: t('cardStudio.sticker.color'), colors: palette(), custom: t('cardStudio.color.custom'), read: design => read(design, 'color') ?? STICKERS.find(item => item.id === model.props.sticker)?.color, write: prop('color') })),
      set.add(swatches({ label: t('cardStudio.sticker.accent'), colors: palette(), custom: t('cardStudio.color.custom'), read: design => read(design, 'accent') ?? STICKERS.find(item => item.id === model.props.sticker)?.accent, write: prop('accent') })),
      set.add(toggle({ label: t('cardStudio.sticker.animate'), read: design => read(design, 'animate'), write: prop('animate', false) }))));
    if (stickerById(model.props.sticker)?.motion) nodes.push(set.add(loopControl(api, model, 'card')));
    if (model.props.sticker === 'instant-print') nodes.push(set.add(printPhotoControl(api, model, 'card')));
    if (sticker?.photoWindow) nodes.push(set.add(framePhotoControl(api, model, 'card')));
    if (sticker?.src) nodes.push(set.add(toggle({ label: t('cardStudio.sticker.animate'), read: design => read(design, 'animate'), write: prop('animate', false) })));
  } else {
    nodes.push(section(t('cardStudio.shape.title'),
      set.add(choices({ label: t('cardStudio.shape.kind'), options: option('shapeKind', CARD_CHOICES.shape), read: design => read(design, 'shape'), write: prop('shape', false) })),
      set.add(swatches({ label: t('cardStudio.shape.stroke'), colors: palette(), custom: t('cardStudio.color.custom'), read: design => read(design, 'stroke') ?? '#2b2230', write: prop('stroke') })),
      set.add(swatches({ label: t('cardStudio.shape.fill'), colors: palette(), custom: t('cardStudio.color.custom'), read: design => read(design, 'fill') ?? '#ffffff', write: prop('fill') })),
      set.add(slider({ label: t('cardStudio.shape.width'), min: 0, max: 20, step: .5, read: design => read(design, 'strokeWidth') ?? 2, write: prop('strokeWidth') }))));
  }
  const at = design => design.card.elements.find(item => item.id === model.id);
  nodes.push(section(t('cardStudio.element.arrange'),
    set.add(slider({ label: t('cardStudio.element.rotation'), min: -180, max: 180, read: design => at(design)?.rotation ?? 0,
      write: value => api.updateElement(model.id, item => { item.rotation = value; }, 'rotation'), format: value => `${Math.round(value)}°` })),
    html('div', 'cs-button-row',
      button(t('cardStudio.element.forward'), () => api.reorder(model.id, 1), { icon: icon('up', 16) }),
      button(t('cardStudio.element.backward'), () => api.reorder(model.id, -1), { icon: icon('down', 16) }),
      button(t('cardStudio.element.duplicate'), () => api.duplicate(model.id), { icon: icon('copy', 16) }),
      button(t('cardStudio.element.delete'), () => api.removeElement(model.id), { icon: icon('trash', 16), className: 'is-danger' })),
    set.add(toggle({ label: t('cardStudio.element.lock'), read: design => at(design)?.locked, write: value => api.updateElement(model.id, item => { item.locked = value; }, 'lock', false) }))));
  return { nodes, set, title: layerName(model, api) };
}

function attachControl(api, set, key, accept, label, current) {
  const file = html('input');
  file.type = 'file';
  file.accept = accept;
  file.hidden = true;
  file.dataset.packetUpload = key;
  file.addEventListener('change', () => {
    const [selected] = file.files;
    file.value = '';
    if (selected) void api.attachItem(key, selected);
  });
  const status = html('p', 'cs-panel__note');
  status.setAttribute('role', 'status');
  const remove = button(t('cardStudio.packet.remove'), () => api.setItem(key, null), { icon: icon('trash', 16) });
  const node = html('div', 'cs-section',
    html('div', 'cs-button-row', button(t(label), () => file.click(), { icon: icon('upload', 16) }), remove),
    file, status);
  return set.add({ node, update(design) {
    remove.hidden = !design.items[key];
    status.textContent = current(design.items[key]);
  } });
}

function soundPanel(api, set) {
  return [section(t('cardStudio.packet.record'),
    html('p', 'cs-panel__lead', t('cardStudio.packet.audioHelp')),
    set.add(choices({ label: t('cardStudio.packet.music'), options: CARD_RECORD_TRACKS.map(id => [id, t(soundtrackById(id).titleKey)]),
      read: design => design.items.record?.trackId,
      write: trackId => api.setItem('record', { kind: 'record', trackId }) })),
    attachControl(api, set, 'record', 'audio/*,.mp3,.wav,.m4a,.ogg', 'cardStudio.packet.uploadAudio',
      item => item?.trackId ? t(soundtrackById(item.trackId).titleKey) : t(item ? 'cardStudio.packet.voiceReady' : 'cardStudio.packet.noAudio')))];
}

function photoPanel(api, set) {
  const caption = textInput({ label: t('cardStudio.packet.caption'), max: 120, read: design => design.items.photo?.caption ?? '',
    write: value => api.update(design => {
      if (design.items.photo) design.items.photo.caption = value;
    }, t('cardStudio.packet.history'), { merge: 'packet.photo.caption' }) });
  return [section(t('cardStudio.packet.photo'), html('p', 'cs-panel__lead', t('cardStudio.packet.photoHelp')),
    attachControl(api, set, 'photo', 'image/png,image/jpeg,image/webp', 'cardStudio.photo.upload',
      item => t(item ? 'cardStudio.packet.photoReady' : 'cardStudio.packet.noPhoto')),
    set.add({ node: caption.node, update(design) {
      caption.node.hidden = !design.items.photo;
      caption.update(design);
    } }))];
}

function stickersPanel(api, set) {
  const filters = ['all', 'animated', ...STICKER_THEMES];
  const grid = html('div', 'cs-sticker-grid');
  const themeChoice = choices({ label: t('cardStudio.sticker.theme'), options: filters.map(value => [value, t(`cardStudio.theme.${value}`)]),
    read: () => api.state.stickerTheme, write: value => { api.state.stickerTheme = value; api.refreshPanel(); } });
  const targetChoice = choices({ label: t('cardStudio.sticker.target'), options: [['card', t('cardStudio.sticker.toCard')], ['envelope', t('cardStudio.sticker.toEnvelope')]],
    read: () => api.state.stickerTarget, write: value => { api.state.stickerTarget = value; api.refreshPanel(); api.syncView(); } });
  const theme = api.state.stickerTheme;
  for (const sticker of STICKERS.filter(item => theme === 'animated' ? item.motion : theme === 'all' || item.themes.includes(theme))) {
    const node = html('button', 'cs-sticker-tile', renderSticker(sticker.id), html('span', 'cs-sticker-tile__name', t(`cardStudio.sticker.${sticker.id}`)));
    node.type = 'button';
    node.title = t(`cardStudio.sticker.${sticker.id}`);
    node.addEventListener('click', () => api.addSticker(sticker.id, api.state.stickerTarget));
    grid.append(node);
  }
  const inserts = [['none', t('cardStudio.packet.noSticker')], ...['pine', 'snowflake', 'gift', 'bow'].map(id => [id, t(`cardStudio.sticker.${id}`), renderSticker(id)])];
  return [section(t('cardStudio.packet.sticker'),
    set.add(choices({ label: t('cardStudio.packet.sticker'), options: inserts, columns: 3, read: design => design.items.sticker?.stickerId ?? 'none',
      write: id => api.setItem('sticker', id === 'none' ? null : { kind: 'sticker', stickerId: id }) }))),
    section(null, html('p', 'cs-panel__lead', t('cardStudio.sticker.lead')), set.add(targetChoice), set.add(themeChoice), grid),
    api.state.stickerTarget === 'envelope' ? section(t('cardStudio.envelope.stickers'), stickerList(api, set, 'envelope')) : null];
}

function backgroundPanel(api, set) {
  const label = t('cardStudio.history.background');
  const write = key => value => api.update(design => { design.background[key] = value; }, label, { merge: `background.${key}` });
  const template = cardTemplate(api.design().templateId);
  return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.background.lead')),
    set.add(choices({ label: t('cardStudio.background.kind'), columns: 3, options: CARD_CHOICES.background.map(value => [value, t(`cardStudio.option.background.${value}`), patternArt(value)]),
      read: design => design.background.kind, write: write('kind') })),
    set.add(swatches({ label: t('cardStudio.background.color'), colors: palette(template?.background.color), custom: t('cardStudio.color.custom'), read: design => design.background.color, write: write('color') })),
    set.add(swatches({ label: t('cardStudio.background.accent'), colors: palette(template?.background.accent), custom: t('cardStudio.color.custom'), read: design => design.background.accent, write: write('accent') })))];
}

function effectsPanel(api, set) {
  const label = t('cardStudio.history.effects');
  const write = key => value => api.update(design => { design.openEffect[key] = value; }, label, { merge: `effect.${key}` });
  return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.effects.lead')),
    set.add(choices({ label: t('cardStudio.effects.kind'), columns: 3, options: option('effect', CARD_CHOICES.openEffect), read: design => design.openEffect.kind, write: write('kind') })),
    set.add(slider({ label: t('cardStudio.effects.intensity'), min: 1, max: 3, read: design => design.openEffect.intensity, write: write('intensity'),
      format: value => t(`cardStudio.effects.level.${value}`) })),
    set.add(toggle({ label: t('cardStudio.effects.sound'), read: design => design.openEffect.sound, write: write('sound') })),
    button(t('cardStudio.effects.try'), () => api.playOpen(), { icon: icon('play', 16), className: 'is-primary' }))];
}

function eventPanel(api, set) {
  const label = t('cardStudio.history.event');
  const write = key => value => api.update(design => { design.event = { ...(design.event ?? {}), [key]: value }; }, label, { merge: `event.${key}` });
  const input = (key, options = {}) => set.add(textInput({ label: t(`cardStudio.event.${key}`), read: design => design.event?.[key] ?? '', write: write(key), ...options }));
  return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.event.lead')),
    input('title', { max: 300 }), input('date', { type: 'date' }), input('time', { type: 'time' }), input('place', { max: 300 }),
    input('mapQuery', { max: 300, placeholder: t('cardStudio.event.mapHint') }), input('dressCode', { max: 300 }),
    input('schedule', { max: 1000, multiline: true }), input('notes', { max: 1000, multiline: true }))];
}

function upcomingPanel(tab) {
  return [section(null,
    html('p', 'cs-panel__lead', t(`cardStudio.upcoming.${tab}`)),
    html('p', 'cs-panel__note', t('cardStudio.upcoming.note')))];
}

const BUILDERS = Object.freeze({ envelope: envelopePanel, liner: linerPanel, card: cardPanel, stickers: stickersPanel,
  background: backgroundPanel, effects: effectsPanel, event: eventPanel, sound: soundPanel, photos: photoPanel });

/** Bảng của một nhóm công cụ: { nodes, set }. */
export function buildPanel(tab, api) {
  const set = new ControlSet();
  const nodes = (UPCOMING.includes(tab) ? upcomingPanel(tab) : BUILDERS[tab](api, set)).filter(Boolean);
  return { nodes, set };
}

// Element mới đặt giữa thiệp, đúng kiểu dáng mẫu hiện tại.
export function newElement(kind, design) {
  const id = elementId();
  const ink = design.card.borderColor;
  if (kind === 'text') return { id, type: 'text', x: 100, y: 380, width: 400, height: 80, rotation: 0,
    props: { text: t('cardStudio.text.sample'), font: 'serif', size: 32, color: ink, align: 'center', lineHeight: 1.25 } };
  if (kind === 'image') return { id, type: 'image', x: 170, y: 290, width: 260, height: 260, rotation: 0,
    props: { assetId: null, frame: 'rect', frameColor: '#ffffff', focusX: .5, focusY: .5, zoom: 1, radius: 8 } };
  return { id, type: 'shape', x: 220, y: 412, width: 160, height: 16, rotation: 0, props: { shape: 'divider', stroke: ink, strokeWidth: 2 } };
}

export function newSticker(stickerId, target) {
  const size = target === 'envelope' ? 96 : 120;
  const area = target === 'envelope' ? ENVELOPE_SIZE : CARD_SIZE;
  const sticker = stickerById(stickerId);
  const scale = sticker?.src ? size / Math.max(sticker.width, sticker.height) : 1;
  const width = Math.round((sticker?.width ?? size) * scale);
  const height = Math.round((sticker?.height ?? size) * scale);
  return { id: elementId(), type: 'sticker', x: Math.round((area.width - width) / 2), y: Math.round(area.height * (target === 'envelope' ? .62 : .5) - height / 2),
    width, height, rotation: 0, props: { sticker: stickerId, ...(sticker?.motion ? { animate: true } : {}) } };
}
