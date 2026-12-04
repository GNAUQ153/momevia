import { t } from '../../../core/i18n.js';
import { letteringFonts, quickFontPresets } from '../../../shared/card-studio/fonts.js';
import { soundtrackById } from '../../../shared/canvas/soundtracks.js';
import { CARD_LIMITS, cardPages, cardRsvpEnabled, CARD_CHOICES, CARD_RECORD_TRACKS, CARD_SIZE, CARD_TEMPLATES, ENVELOPE_SIZE, STICKERS, STICKER_THEMES, cardTemplate,
  elementId, itemRotation, stickerById } from '../../../shared/card-studio/index.js';
import { CARD_FONTS } from '../render/card.js';
import { effectIcon } from '../render/ambience.js';
import { FLAPS } from '../render/envelope.js';
import { vinylLabelColor } from '../render/inserts.js';
import { html, svg } from '../render/paint.js';
import { renderSticker } from '../render/sticker.js';
import { ControlSet, button, choices, field, section, slider, swatches, textInput, toggle } from './controls.js';
import { coverPanel, detailsPanel } from './details-panel.js';
import { randomGiftPanel } from './random-gift-panel.js';
import { icon } from './icons.js';
import { itemSections } from './section-picker.js';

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
  const customMark = control => set.add({
    node: control.node,
    update(design) {
      control.node.hidden = design.seal.kind === 'wax';
      control.update(design);
    },
  });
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
      customMark(choices({ label: t('cardStudio.seal.mark'), options: option('mark', CARD_CHOICES.sealMark), read: design => design.seal.mark, write: seal('mark', label) })),
      customMark(textInput({ label: t('cardStudio.seal.text'), max: 3, placeholder: t('cardStudio.seal.textHint'),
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
  return { node: section(t(model.props.kind === 'album' ? 'cardStudio.tf.utility.album' : 'cardStudio.print.title'), pick, input, list), update(design) {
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

function folded(label, ...children) {
  return html('details', 'cs-settings-fold', html('summary', '', label), ...children);
}

function menu(label, options, onChange) {
  const select = html('select', 'cs-select', ...options.map(([value, name]) => {
    const node = html('option', '', name);
    node.value = value;
    return node;
  }));
  select.addEventListener('change', () => onChange(select.value, select));
  select.setAttribute('aria-label', label);
  return { select, node: field(label, select) };
}

function pageTools(api, set) {
  const list = menu(t('cardStudio.tf.pages'), [], api.selectPage);
  const title = textInput({ label: t('cardStudio.tf.pageTitle'), max: 80,
    read: design => cardPages(design).find(page => page.id === api.pageId())?.title ?? '',
    write: value => api.renamePage(api.pageId(), value) });
  const template = menu(t('cardStudio.tf.pageDesign'), CARD_TEMPLATES.map(item => [item.id, t('cardStudio.template.' + item.id + '.name')]), () => {});
  template.select.value = api.design().templateId;
  const up = iconButton('up', t('cardStudio.tf.earlier'), () => api.changePageOrder(api.pageId(), -1));
  const down = iconButton('down', t('cardStudio.tf.later'), () => api.changePageOrder(api.pageId(), 1));
  const duplicate = iconButton('copy', t('cardStudio.tf.duplicate'), () => api.duplicatePage(api.pageId()));
  const remove = iconButton('trash', t('cardStudio.tf.delete'), () => api.removePage(api.pageId()));
  const addTemplate = button(t('cardStudio.tf.addTemplate'), () => api.addPage('template', template.select.value));
  const addBlank = button(t('cardStudio.tf.addBlank'), () => api.addPage('blank'));
  let signature;
  return set.add({ node: section(null, list.node, title.node, html('div', 'cs-button-row', up, down, duplicate, remove),
    folded(t('cardStudio.tf.addPage'), template.node, html('div', 'cs-button-row', addTemplate, addBlank))), update(design) {
    const pages = cardPages(design);
    const value = JSON.stringify(pages.map(({ id, title }) => [id, title]));
    if (value !== signature) {
      signature = value;
      list.select.replaceChildren(...pages.map(({ id, title }, index) => {
        const node = html('option', '', title || t('cardStudio.tf.pageNumber', { number: index + 1 }));
        node.value = id;
        return node;
      }));
    }
    list.select.value = api.pageId();
    title.update(design);
    const index = pages.findIndex(page => page.id === api.pageId());
    up.disabled = index <= 0;
    down.disabled = index >= pages.length - 1;
    remove.disabled = pages.length < 2;
    duplicate.disabled = addTemplate.disabled = addBlank.disabled = pages.length >= CARD_LIMITS.pages;
  } });
}

function cardItemPanel(api, set) {
  const pages = menu(t('cardStudio.tf.pages'), [], pageId => api.patchItem('card', { pageId }));
  let signature;
  return [section(t('cardStudio.card.item'),
    set.add(toggle({ label: t('cardStudio.card.enabled'), read: design => design.items.card.enabled,
      write: enabled => api.patchItem('card', { enabled }) })),
    set.add({ node: pages.node, update(design) {
      const choices = cardPages(design).map(({ id, title }, index) => [id, title || t('cardStudio.tf.pageNumber', { number: index + 1 })]);
      const next = JSON.stringify(choices);
      if (next !== signature) {
        signature = next;
        pages.select.replaceChildren(...choices.map(([id, name]) => {
          const node = html('option', '', name);
          node.value = id;
          return node;
        }));
      }
      pages.select.value = design.items.card.pageId ?? choices[0][0];
    } }),
    ...['intro', 'title'].map(key => set.add(textInput({ label: t('cardStudio.packet.' + key), max: key === 'intro' ? 400 : 100,
      multiline: key === 'intro', read: design => design.items.card[key] ?? '',
      write: value => api.patchItem('card', { [key]: value }, { merge: 'cover.' + key }) }))) )];
}

function cardPanel(api, set) {
  const write = key => value => api.updatePaper(key, value);
  const template = cardTemplate(api.design().templateId);
  const layers = html('ul', 'cs-layer-list');
  set.add({ node: layers, update(design) {
    layers.replaceChildren(...[...design.card.elements].reverse().map(model => {
      const name = html('button', 'cs-layer__name', layerName(model));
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
  const layersFold = folded(t('cardStudio.card.layers'), layers);
  layersFold.open = Boolean(api.state.layersOpen);
  layersFold.addEventListener('toggle', () => { api.state.layersOpen = layersFold.open; });
  const addUtility = menu(t('cardStudio.tf.utility'), [['', t('cardStudio.tf.choose')], ...CARD_CHOICES.utility.map(kind =>
    [kind, t('cardStudio.tf.utility.' + kind)])], (kind, select) => { if (kind) api.addElement(kind); select.value = ''; });
  return [
    pageTools(api, set),
    folded(t('cardStudio.sendNotice.details'),
      ...['recipientName', 'senderName', 'message'].map(key => set.add(bindingInput(key, api)))),
    folded(t('cardStudio.card.add'),
      html('div', 'cs-button-row',
        button(t('cardStudio.tf.heading'), add('heading'), { icon: icon('plus', 16) }),
        button(t('cardStudio.card.addText'), add('text'), { icon: icon('plus', 16) }),
        button(t('cardStudio.card.addPhoto'), add('image'), { icon: icon('photos', 16) }),
        button(t('cardStudio.element.randomGift'), add('randomGift'), { icon: icon('gift', 16) }),
        button(t('cardStudio.card.addShape'), add('shape'), { icon: icon('plus', 16) }),
        button(t('cardStudio.card.addSticker'), () => api.showTab('card-stickers'), { icon: icon('stickers', 16) })), addUtility.node),
    layersFold,
    folded(t('cardStudio.card.paper'),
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

function layerName(model) {
  if (model.type === 'text') {
    if (model.props.binding && model.props.binding !== 'none') return t(`cardStudio.binding.${model.props.binding}`);
    return model.props.text.trim().slice(0, 32) || t('cardStudio.element.text');
  }
  if (model.type === 'sticker') return t(`cardStudio.sticker.${model.props.sticker}`);
  if (model.type === 'utility') return t('cardStudio.tf.utility.' + model.props.kind);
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
      set.add(choices({ label: t('cardStudio.text.font'), columns: 3, options: quickFontPresets.map(value => {
        const sample = html('span', `cs-font-sample cs-font-sample--${value}`, 'Aa');
        return [value, t(`cardStudio.option.font.${value}`), sample];
      }), read: design => read(design, 'font'), write: prop('font', false) })),
      button(t('cardStudio.tf.section.card-fonts'), () => api.showTab('card-fonts')),
      set.add(slider({ label: t('cardStudio.text.size'), min: 8, max: 160, read: design => read(design, 'size'), write: prop('size'), format: value => `${value}px` })),
      set.add(swatches({ label: t('cardStudio.text.color'), colors: palette(model.props.color), custom: t('cardStudio.color.custom'), read: design => read(design, 'color'), write: prop('color') })),
      set.add(choices({ label: t('cardStudio.text.align'), options: option('align', CARD_CHOICES.align), read: design => read(design, 'align'), write: prop('align', false) })),
      set.add(slider({ label: t('cardStudio.text.weight'), min: 300, max: 900, step: 100, read: design => read(design, 'weight') ?? 400, write: prop('weight') })),
      set.add(slider({ label: t('cardStudio.text.spacing'), min: -2, max: 20, step: .5, read: design => read(design, 'letterSpacing') ?? 0, write: prop('letterSpacing') })),
      set.add(slider({ label: t('cardStudio.text.lineHeight'), min: .8, max: 2.4, step: .05, read: design => read(design, 'lineHeight') ?? 1.25, write: prop('lineHeight'), format: value => value.toFixed(2) })),
      set.add(toggle({ label: t('cardStudio.text.italic'), read: design => read(design, 'italic'), write: prop('italic', false) })),
      set.add(toggle({ label: t('cardStudio.text.uppercase'), read: design => read(design, 'uppercase'), write: prop('uppercase', false) }))));
  } else if (model.type === 'randomGift') {
    nodes.push(...randomGiftPanel(model.id, api, set));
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
  } else if (model.type === 'utility') {
    const kind = model.props.kind;
    const date = ['calendar', 'dateTime', 'countdown'].includes(kind);
    nodes.push(section(t('cardStudio.tf.utility.' + kind),
      set.add(textInput({ label: t(kind === 'map' ? 'cardStudio.event.place' : 'cardStudio.text.content'), max: 1000,
        multiline: kind === 'schedule', read: design => read(design, 'text') ?? '', write: prop('text') })),
      date ? set.add(textInput({ label: t('cardStudio.tf.utility.dateTime'), type: 'datetime-local',
        read: design => read(design, 'dateTime') ?? '', write: prop('dateTime') })) : null,
      kind === 'album' ? set.add(printPhotoControl(api, model, 'card')) : null,
      kind === 'rsvp' ? button(t('cardStudio.tf.configureRsvp'), () => api.showTab('reply')) : null));
  } else {
    nodes.push(section(t('cardStudio.shape.title'),
      set.add(choices({ label: t('cardStudio.shape.kind'), options: option('shapeKind', CARD_CHOICES.shape), read: design => read(design, 'shape'), write: prop('shape', false) })),
      set.add(swatches({ label: t('cardStudio.shape.stroke'), colors: palette(), custom: t('cardStudio.color.custom'), read: design => read(design, 'stroke') ?? '#2b2230', write: prop('stroke') })),
      set.add(swatches({ label: t('cardStudio.shape.fill'), colors: palette(), custom: t('cardStudio.color.custom'), read: design => read(design, 'fill') ?? '#ffffff', write: prop('fill') })),
      set.add(slider({ label: t('cardStudio.shape.width'), min: 0, max: 20, step: .5, read: design => read(design, 'strokeWidth') ?? 2, write: prop('strokeWidth') }))));
  }
  const at = design => design.card.elements.find(item => item.id === model.id);
  nodes.push(folded(t('cardStudio.element.arrange'),
    set.add(slider({ label: t('cardStudio.element.rotation'), min: -180, max: 180, read: design => at(design)?.rotation ?? 0,
      write: value => api.updateElement(model.id, item => { item.rotation = value; }, 'rotation'), format: value => `${Math.round(value)}°` })),
    html('div', 'cs-button-row',
      button(t('cardStudio.element.forward'), () => api.reorder(model.id, 1), { icon: icon('up', 16) }),
      button(t('cardStudio.element.backward'), () => api.reorder(model.id, -1), { icon: icon('down', 16) }),
      button(t('cardStudio.element.duplicate'), () => api.duplicate(model.id), { icon: icon('copy', 16) }),
      button(t('cardStudio.element.delete'), () => api.removeElement(model.id), { icon: icon('trash', 16), className: 'is-danger' })),
    set.add(toggle({ label: t('cardStudio.element.lock'), read: design => at(design)?.locked, write: value => api.updateElement(model.id, item => { item.locked = value; }, 'lock', false) }))));
  return { nodes, set, title: layerName(model) };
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
      item => item?.trackId ? t(soundtrackById(item.trackId).titleKey) : t(item ? 'cardStudio.packet.voiceReady' : 'cardStudio.packet.noAudio')),
    itemSetting(set, 'record', swatches({ label: t('cardStudio.tf.recordColor'), colors: palette(vinylLabelColor(api.design())), custom: t('cardStudio.color.custom'),
      read: vinylLabelColor, write: color => api.patchItem('record', { color }) })),
    itemSetting(set, 'record', textInput({ label: t('cardStudio.tf.recordMessage'), max: 400, multiline: true,
      read: design => design.items.record?.message ?? '',
      write: message => api.patchItem('record', { message }, { merge: 'record.message' }) })))];
}

function photoPanel(api, set) {
  const caption = textInput({ label: t('cardStudio.packet.caption'), max: 120, read: design => design.items.photo?.caption ?? '',
    write: value => api.update(design => {
      if (design.items.photo) design.items.photo.caption = value;
    }, t('cardStudio.packet.history'), { merge: 'packet.photo.caption' }) });
  return [section(t('cardStudio.packet.photo'), html('p', 'cs-panel__lead', t('cardStudio.packet.photoHelp')),
    attachControl(api, set, 'photo', 'image/png,image/jpeg,image/webp', 'cardStudio.photo.upload',
      item => t(item ? 'cardStudio.packet.photoReady' : 'cardStudio.packet.noPhoto')),
    itemSetting(set, 'photo', caption),
    itemSetting(set, 'photo', choices({ label: t('cardStudio.photo.frame'), options: option('frame', CARD_CHOICES.frame),
      read: design => design.items.photo?.frame ?? 'polaroid', write: frame => api.patchItem('photo', { frame }) })))];
}

function stickerPicker(api, onPick, selected) {
  const filters = ['all', 'animated', ...STICKER_THEMES];
  const grid = html('div', 'cs-sticker-grid');
  const themeChoice = menu(t('cardStudio.sticker.theme'), filters.map(value => [value, t(`cardStudio.theme.${value}`)]), theme => {
    api.state.stickerTheme = theme;
    renderGrid(theme);
  });
  themeChoice.node.classList.add('cs-sticker-filter');
  function renderGrid(theme) {
    const stickers = STICKERS.filter(item => theme === 'animated' ? item.motion : theme === 'all' || item.themes.includes(theme));
    const selectedId = selected?.();
    grid.replaceChildren(...stickers.map(sticker => {
      const name = t(`cardStudio.sticker.${sticker.id}`);
      const node = html('button', 'cs-sticker-tile', renderSticker(sticker.id), html('span', 'cs-sticker-tile__name', name));
      node.type = 'button';
      node.dataset.sticker = sticker.id;
      if (selected) node.setAttribute('aria-pressed', String(selectedId === sticker.id));
      node.title = name;
      node.addEventListener('click', () => onPick(sticker.id));
      return node;
    }));
  }
  themeChoice.select.value = api.state.stickerTheme;
  renderGrid(themeChoice.select.value);
  return { node: section(null, themeChoice.node, grid), update() {
    const previous = grid.querySelector('[aria-pressed="true"]');
    previous?.setAttribute('aria-pressed', 'false');
    const id = selected?.();
    if (id) grid.querySelector(`[data-sticker="${CSS.escape(id)}"]`)?.setAttribute('aria-pressed', 'true');
  } };
}

function stickerLibrary(api, set, target) {
  return [stickerPicker(api, id => api.addSticker(id, target)).node,
    target === 'envelope' ? section(t('cardStudio.envelope.stickers'), stickerList(api, set, 'envelope')) : null];
}

function stickersPanel(api, set) {
  const stickerIdOf = design => stickerById(design.items.sticker?.stickerId)?.id ?? null;
  const current = html('div', 'cs-enclosed-sticker');
  const remove = iconButton('trash', t('cardStudio.packet.remove'), () => api.setItem('sticker', null));
  let previous;
  return [section(t('cardStudio.packet.sticker'),
    set.add({ node: current, update(design) {
      const id = stickerIdOf(design);
      if (id === previous) return;
      previous = id;
      current.replaceChildren(...(id ? [renderSticker(id), html('span', '', t('cardStudio.sticker.' + id)), remove].filter(Boolean)
        : [html('span', '', t('cardStudio.packet.noSticker'))]));
    } }),
    itemSetting(set, 'sticker', toggle({ label: t('cardStudio.sticker.animate'), read: design => design.items.sticker?.animate ?? Boolean(stickerById(design.items.sticker?.stickerId)?.motion),
      write: animate => api.patchItem('sticker', { animate }) }))),
    set.add(stickerPicker(api, stickerId => api.setItem('sticker', { kind: 'sticker', stickerId }), () => stickerIdOf(api.design())))];
}

function itemSetting(set, kind, control) {
  return set.add({ node: control.node, update(design) {
    control.node.hidden = !design.items[kind];
    control.update(design);
  } });
}

function videoPanel(api, set) {
  if (!api.canUploadVideo) return [section(null, html('p', 'cs-panel__lead', t('cardStudio.tf.videoUnavailable')),
    api.design().items.video ? button(t('cardStudio.packet.remove'), () => { api.setItem('video', null); api.refreshPanel(); }) : null)];
  const input = html('input');
  input.type = 'file';
  input.accept = 'image/png,image/jpeg,image/webp';
  input.hidden = true;
  input.addEventListener('change', () => {
    const [file] = input.files;
    input.value = '';
    if (file) void api.attachPoster(file);
  });
  const poster = html('img', 'cs-poster-thumb');
  poster.alt = '';
  const cover = button(t('cardStudio.tf.poster'), () => input.click(), { icon: icon('upload', 16) });
  return [section(null, attachControl(api, set, 'video', 'video/webm,.webm', 'cardStudio.tf.uploadVideo',
    item => t(item ? 'cardStudio.tf.videoReady' : 'cardStudio.tf.videoEmpty')),
  set.add({ node: html('div', 'cs-section', cover, input, poster), update(design) {
    cover.hidden = !design.items.video;
    const id = design.items.video?.posterId;
    poster.hidden = !id;
    if (id) poster.src = api.assetUrl(id);
    else poster.removeAttribute('src');
  } }))];
}

function itemsPanel(api, set) {
  const list = html('ul', 'cs-layer-list');
  let signature;
  return [section(null,
    set.add({ node: list, update(design) {
      const present = Object.keys(itemSections).filter(key => key === 'card' ? design.items.card.enabled : design.items[key]);
      const next = present.join(',');
      if (signature === next) return;
      signature = next;
      list.replaceChildren(...present.map(key => html('li', 'cs-layer',
        button(t('cardStudio.tf.section.' + itemSections[key]), () => api.showTab(itemSections[key])),
        iconButton('trash', t('cardStudio.packet.remove'), () => api.setItem(key, null)))));
    } }))];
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
    set.add(choices({ label: t('cardStudio.effects.kind'), columns: 3, options: option('effect', CARD_CHOICES.openEffect).map(([kind, name]) => [kind, name, effectIcon(kind)]),
      read: design => design.openEffect.kind, write: write('kind') })),
    set.add(slider({ label: t('cardStudio.effects.intensity'), min: 1, max: 3, read: design => design.openEffect.intensity, write: write('intensity'),
      format: value => t(`cardStudio.effects.level.${value}`) })),
    set.add(toggle({ label: t('cardStudio.effects.sound'), read: design => design.openEffect.sound, write: write('sound') })),
    button(t('cardStudio.effects.try'), () => api.playOpen(), { icon: icon('play', 16), className: 'is-primary' }))];
}

function eventPanel(api, set) {
  const label = t('cardStudio.history.event');
  const write = key => value => api.update(design => { design.event = { ...(design.event ?? {}), [key]: value }; }, label, { merge: `event.${key}` });
  const input = (key, options = {}) => set.add(textInput({ label: t(`cardStudio.event.${key}`), read: design => design.event?.[key] ?? '', write: write(key), ...options }));
  // Thông tin chung của sự kiện: các khối Thông tin, Save the Date, Đếm ngược, Địa điểm, Bản đồ và RSVP dùng lại.
  return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.event.lead')),
    input('title', { max: 300 }), input('date', { type: 'date' }), input('time', { type: 'time' }), input('place', { max: 300 }),
    input('mapQuery', { max: 300, placeholder: t('cardStudio.event.mapHint') }))];
}

function giftPanel(api, set) {
  const gift = design => design.items.gift;
  const photo = html('input');
  photo.type = 'file';
  photo.accept = 'image/png,image/jpeg,image/webp';
  photo.hidden = true;
  photo.addEventListener('change', () => {
    const [file] = photo.files;
    photo.value = '';
    if (file) void api.setGiftPhoto(file);
  });
  const pick = button(t('cardStudio.gift.photo'), () => photo.click(), { icon: icon('upload', 16) });
  const clear = button(t('cardStudio.packet.remove'), () => api.clearGiftPhoto(), { icon: icon('trash', 16) });
  return [section(t('cardStudio.packet.gift'), html('p', 'cs-panel__lead', t('cardStudio.gift.lead')),
    set.add(toggle({ label: t('cardStudio.gift.enable'), read: gift,
      write: value => api.setItem('gift', value ? { kind: 'gift', color: '#c8243f', ribbon: '#f6d56b' } : null) })),
    itemSetting(set, 'gift', swatches({ label: t('cardStudio.gift.color'), colors: palette('#c8243f'), custom: t('cardStudio.color.custom'),
      read: design => gift(design)?.color ?? '#c8243f', write: color => api.patchItem('gift', { color }) })),
    itemSetting(set, 'gift', swatches({ label: t('cardStudio.gift.ribbon'), colors: palette('#f6d56b'), custom: t('cardStudio.color.custom'),
      read: design => gift(design)?.ribbon ?? '#f6d56b', write: ribbon => api.patchItem('gift', { ribbon }) })),
    itemSetting(set, 'gift', textInput({ label: t('cardStudio.gift.title'), max: 100, read: design => gift(design)?.title ?? '',
      write: title => api.patchItem('gift', { title }, { merge: 'gift.title' }) })),
    itemSetting(set, 'gift', textInput({ label: t('cardStudio.gift.message'), max: 600, multiline: true, read: design => gift(design)?.message ?? '',
      write: message => api.patchItem('gift', { message }, { merge: 'gift.message' }) })),
    set.add({ node: html('div', 'cs-button-row', pick, clear, photo), update(design) {
      pick.parentElement.hidden = !gift(design);
      clear.hidden = !gift(design)?.assetId;
      pick.querySelector('span').textContent = t(gift(design)?.assetId ? 'cardStudio.photo.replace' : 'cardStudio.gift.photo');
    } }))];
}

// Phản hồi theo loại thiệp: thiệp chúc nhận tên và lời nhắn; thiệp mời thêm xác nhận tham dự (RSVP).
function replyPanel(api, set) {
  const update = (key, value) => api.update(design => { design.event = { ...design.event, [key]: value }; },
    t('cardStudio.history.event'), { merge: 'event.' + key });
  const reply = section(null, html('p', 'cs-panel__lead', t(api.design().mode === 'invitation' ? 'cardStudio.reply.leadInvitation' : 'cardStudio.reply.leadGreeting')),
    set.add(toggle({ label: t('cardStudio.tf.enableReply'), read: design => design.event?.reply,
      write: value => update('reply', value) })),
    // Khách tự nhập tên khi mở thiệp: dùng được cho cả hai loại (RSVP của thiệp mời cũng cần tên này).
    set.add(toggle({ label: t('cardStudio.tf.confirmRecipient'), read: () => api.document().personalization?.mode === 'self',
      write: api.setSelfRecipient })));
  if (api.design().mode !== 'invitation') return [reply];
  return [reply,
  section(t('cardStudio.tf.utility.rsvp'), html('p', 'cs-panel__lead', t('cardStudio.tf.rsvpHint')),
    set.add(toggle({ label: t('cardStudio.tf.enableRsvp'), read: cardRsvpEnabled, write: value => update('rsvp', value) })),
    ...[['date', 'date'], ['time', 'time']].map(([key, type]) => set.add(textInput({
      label: t('cardStudio.event.' + key), type, read: design => design.event?.[key] ?? '', write: value => update(key, value),
    }))))];
}

function cardFontsPanel(api, set) {
  const texts = api.design().card.elements.filter(element => element.type === 'text');
  const current = () => texts.find(element => element.id === api.selectedTextId())?.id ?? texts[0]?.id;
  if (!texts.length) return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.fonts.empty')),
    button(t('cardStudio.card.addText'), () => api.addElement('text')))];

  const targets = texts.map((item, index) => {
    const binding = item.props.binding;
    const label = binding && binding !== 'none' ? t('cardStudio.option.binding.' + binding)
      : item.props.text?.trim().slice(0, 42) || t('cardStudio.fonts.unnamed', { number: index + 1 });
    return [item.id, label];
  });
  const select = menu(t('cardStudio.fonts.target'), targets, api.selectFontTarget);
  const picker = choices({
    label: t('cardStudio.text.font'),
    columns: 2,
    options: letteringFonts.map(([value, name]) => {
      const sample = html('span', 'cs-font-sample', t('cardStudio.fonts.sample'));
      sample.style.fontFamily = CARD_FONTS[value].family;
      sample.style.fontStyle = CARD_FONTS[value].style;
      sample.setAttribute('aria-hidden', 'true');
      return [value, quickFontPresets.includes(value) ? name : t('cardStudio.option.font.' + value), sample];
    }),
    read: design => {
      const font = design.card.elements.find(item => item.id === current())?.props.font;
      return font === 'italic' || font === 'serif' ? 'display' : font;
    },
    write: value => api.updateElement(current(), item => {
      if (item.props.font === 'italic') item.props.italic = true;
      item.props.font = value;
    }, 'font', false),
  });
  return [section(null, set.add({ node: select.node, update() { select.select.value = current(); } }), set.add(picker))];
}

const BUILDERS = Object.freeze({ envelope: envelopePanel, liner: linerPanel, card: cardPanel, details: detailsPanel, cover: coverPanel, gift: giftPanel,
  'card-fonts': cardFontsPanel,
  'card-stickers': (api, set) => stickerLibrary(api, set, 'card'),
  'envelope-stickers': (api, set) => stickerLibrary(api, set, 'envelope'),
  items: itemsPanel, 'card-item': cardItemPanel, stickers: stickersPanel, video: videoPanel,
  background: backgroundPanel, effects: effectsPanel, event: eventPanel, reply: replyPanel, sound: soundPanel, photos: photoPanel });

/** Bảng của một nhóm công cụ: { nodes, set }. */
export function buildPanel(tab, api) {
  const set = new ControlSet();
  const nodes = BUILDERS[tab](api, set).filter(Boolean);
  const kind = Object.keys(itemSections).find(key => itemSections[key] === tab);
  if (kind) {
    const angle = slider({ label: t('cardStudio.element.rotation'), min: -180, max: 180, read: design => itemRotation(design.items, kind),
      write: value => api.rotateItem(kind, value), format: value => value + '°' });
    nodes[0].append(set.add({ node: angle.node, update(design) {
      angle.node.hidden = kind === 'card' ? !design.items.card.enabled : !design.items[kind];
      angle.update(design);
    } }));
  }
  return { nodes, set };
}

// Element mới đặt giữa thiệp, đúng kiểu dáng mẫu hiện tại.
export function newElement(kind, design) {
  const id = elementId();
  const ink = design.card.borderColor;
  if (kind === 'randomGift') return { id, type: kind, x: 120, y: 225, width: 360, height: 390, rotation: 0,
    props: { mode: 'wheel', prizes: [] } };
  if (CARD_CHOICES.utility.includes(kind)) return { id, type: 'utility', x: 80, y: 325, width: 440, height: kind === 'calendar' ? 230 : 190, rotation: 0, props: { kind } };
  if (kind === 'text' || kind === 'heading') return { id, type: 'text', x: 100, y: 380, width: 400, height: 80, rotation: 0,
    props: { text: t('cardStudio.text.sample'), font: kind === 'heading' ? 'display' : 'serif', size: kind === 'heading' ? 48 : 32, color: ink, align: 'center', lineHeight: 1.25 } };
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
