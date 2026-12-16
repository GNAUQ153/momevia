import { REPLY_APPEARANCE, REPLY_COPY } from '../../../shared/card-studio/reply-card.js';
import { setCardEventField } from '../../../shared/card-studio/detail-pages.js';
import { COUNTDOWN_OFFSETS, countdownTarget, createCountdown } from '../../../shared/card-studio/countdown.js';
import { ANIMAL_SKINS, DEFAULT_SKIN_OPACITY, PRINTED_BORDERS } from '../../../shared/card-studio/paper-prints.js';
import { googleMapsEmbedUrl } from '../../../shared/card-studio/map.js';
import { isMapsLink } from '../../../shared/card-studio/model.js';
import { utilityDateTime } from '../render/utilities.js';
import { currentLocale, t } from '../../../core/i18n.js';
import { readRecipientFile } from '../../gifts/recipient-plan-import.js';
import { letteringFonts, quickFontPresets } from '../../../shared/card-studio/fonts.js';
import { keepsakeBlocks } from '../../../shared/card-studio/keepsake-blocks.js';
import { detailPalettes, fontParts } from '../../../shared/card-studio/detail-style.js';
import { soundtrackById } from '../../../shared/canvas/soundtracks.js';
import { AMBIENT_EFFECTS, OPENING_EFFECTS, cardBackgroundEffect, cardOpeningEffects, CARD_LIMITS, CARD_MUSIC_LIMITS, cardPages, cardRsvpEnabled, CARD_CHOICES, CARD_RECORD_TRACKS, CARD_SIZE, CARD_TEMPLATES, ENVELOPE_SIZE, STICKERS, STICKER_THEMES, cardTemplate,
  elementId, envelopeLayers, itemRotation, pageViewCard, setEnvelopeLayers, stickerById, STICKER_ITEM_LIMITS, studioStickerReference, UPLOADED_STICKER } from '../../../shared/card-studio/index.js';
import { CARD_FONTS } from '../render/card.js';
import { effectThumbnail } from '../render/ambience.js';
import { FLAPS } from '../render/envelope.js';
import { html, svg } from '../render/paint.js';
import { renderSticker } from '../render/sticker.js';
import { ControlSet, button, choiceMenu, choices, dropdown, field, section, selectField, slider, swatches, textInput, toggle } from './controls.js';
import { selectControl, setSelectOptions } from '../../../ui/select.js';
import { createButton, createTextControl } from '../../../ui/controls.js';
import { coverPanel, detailsPanel } from './details-panel.js';
import { elementPrizes, giftBoxPrizes, GIFT_BOX_MODE, randomGiftPanel } from './random-gift-panel.js';
import { canRecordVideo, captureMedia } from './camera.js';
import { icon } from './icons.js';
import { textToolbar } from './text-toolbar.js';
import { PAPER_ITEM_ID, PAPER_SHAPES, PAPER_SIZE, PAGE_TRANSITIONS } from '../../../shared/card-studio/model.js';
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

function envelopePanel(api, set) {
  const label = t('cardStudio.history.envelope');
  const write = key => value => api.update(design => { design.envelope[key] = value; }, label, { merge: `envelope.${key}` });
  const template = cardTemplate(api.design().templateId);
  const patternColor = swatches({ label: t('cardStudio.envelope.patternColor'), colors: palette(template?.envelope.patternColor), custom: t('cardStudio.color.custom'),
    read: design => design.envelope.patternColor, write: write('patternColor') });
  return [
    section(null,
      set.add(choices({ label: t('cardStudio.envelope.shape'), columns: 4, options: CARD_CHOICES.envelopeShape.map(value => [value, t(`cardStudio.option.shape.${value}`), shapeArt(value)]),
        read: design => design.envelope.shape, write: write('shape') })),
      set.add(swatches({ label: t('cardStudio.envelope.color'), colors: palette(template?.envelope.color), custom: t('cardStudio.color.custom'),
        read: design => design.envelope.color, write: write('color') })),
      set.add(gradientControls(design => design.envelope.gradient, write('gradient'))),
      set.add(choiceMenu({ label: t('cardStudio.envelope.pattern'), options: api.resourceOptions('pattern', CARD_CHOICES.pattern.map(value => [value, t(`cardStudio.option.pattern.${value}`), patternArt(value)])),
        read: design => design.envelope.pattern, write: write('pattern') })),
      // Màu họa tiết chỉ có nghĩa khi đã chọn họa tiết.
      set.add({ node: patternColor.node, update(design) {
        patternColor.node.hidden = design.envelope.pattern === 'none';
        patternColor.update(design);
      } })),
    section(null,
      ...paperMenus(set, design => design.envelope, write),
      folded('cardStudio.tf.section.liner', ...linerPanel(api, set))),
  ];
}

// Niêm phong: kiểu niêm, màu; biểu tượng (và chữ viết tắt) chỉ có ở kiểu sticker tròn.
function sealPanel(api, set) {
  const label = t('cardStudio.history.envelope');
  const seal = key => value => api.update(design => { design.seal[key] = value; }, label, { merge: `seal.${key}` });
  const template = cardTemplate(api.design().templateId);
  const when = (control, visible) => set.add({ node: control.node, update(design) {
    control.node.hidden = !visible(design);
    control.update(design);
  } });
  return [section(null,
    set.add(choices({ label: t('cardStudio.seal.kind'), columns: 4, options: option('seal', CARD_CHOICES.sealKind), read: design => design.seal.kind, write: seal('kind') })),
    when(swatches({ label: t('cardStudio.seal.color'), colors: palette(template?.seal.color, '#b3263c', '#3a3f73'), custom: t('cardStudio.color.custom'),
      read: design => design.seal.color, write: seal('color') }), design => design.seal.kind !== 'none'),
    when(choices({ label: t('cardStudio.seal.mark'), options: option('mark', CARD_CHOICES.sealMark), read: design => design.seal.mark, write: seal('mark') }),
      design => design.seal.kind === 'sticker'),
    when(textInput({ label: t('cardStudio.seal.text'), max: 3, placeholder: t('cardStudio.seal.textHint'),
      read: design => design.seal.text, write: value => api.update(design => { design.seal.text = value.slice(0, 3); }, label, { merge: 'seal.text' }) }),
    design => design.seal.kind === 'sticker' && design.seal.mark === 'initials'))];
}

function linerPanel(api, set) {
  const label = t('cardStudio.history.liner');
  const write = key => value => api.update(design => { design.liner[key] = value; }, label, { merge: `liner.${key}` });
  const template = cardTemplate(api.design().templateId);
  return [section(null,
    html('p', 'cs-panel__note', t('cardStudio.liner.lead')),
    set.add(swatches({ label: t('cardStudio.liner.color'), colors: palette(template?.liner.color), custom: t('cardStudio.color.custom'), read: design => design.liner.color, write: write('color') })),
    set.add(gradientControls(design => design.liner.gradient, write('gradient'))),
    set.add(choices({ label: t('cardStudio.liner.pattern'), columns: 4, options: api.resourceOptions('pattern', CARD_CHOICES.pattern.map(value => [value, t(`cardStudio.option.pattern.${value}`), patternArt(value)])),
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
  return { node: section(t(['album', 'film-album'].includes(model.props.kind) ? 'cardStudio.tf.utility.album' : 'cardStudio.print.title'), pick, input, list), update(design) {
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
  const video = html('input');
  video.type = 'file';
  video.accept = 'video/webm,.webm';
  video.hidden = true;
  video.dataset.frameVideoUpload = target;
  const pickVideo = button(t('cardStudio.frame.uploadVideo'), () => video.click(), { icon: icon('upload', 16) });
  let currentMedia;
  const clear = button(t('cardStudio.frame.transparent'), () => api.editPrint(target, model.id, currentMedia, false));
  for (const field of [input, video]) field.addEventListener('change', () => {
    const [file] = field.files;
    field.value = '';
    if (file) void api.uploadPrints(target, model.id, [file]);
  });
  // Thiệp chính nhận ảnh thả thẳng vào khung, nhấp đúp và Backspace; phong thư chỉ dùng các nút bên dưới.
  const hint = target === 'card' ? html('p', 'cs-field__hint', t('cardStudio.frame.hint')) : null;
  return { node: section(t('cardStudio.frame.title'), hint, clear,
    pick, input, ...(api.canUploadVideo ? [pickVideo, video] : [])), update(design) {
    const items = target === 'card' ? design.card.elements : design.envelope.stickers;
    const props = items.find(item => item.id === model.id)?.props;
    currentMedia = props?.videoAssetId ?? props?.photoAssetIds?.[0];
    clear.setAttribute('aria-pressed', String(!currentMedia));
    pick.querySelector('span').textContent = t(props?.photoAssetIds?.[0] ? 'cardStudio.photo.replace' : 'cardStudio.photo.upload');
    pickVideo.querySelector('span').textContent = t(props?.videoAssetId ? 'cardStudio.frame.replaceVideo' : 'cardStudio.frame.uploadVideo');
  } };
}

function loopControl(api, model, target) {
  const defaults = stickerById(model.props.sticker).defaultLoops;
  const label = t('cardStudio.loop.title');
  const { select, node: loopField } = selectField({ label, options: [['default', t('cardStudio.loop.default', { count: defaults })],
    ['count', t('cardStudio.loop.custom')], ['infinite', t('cardStudio.loop.infinite')]] });
  const count = createTextControl({ type: 'number' });
  count.min = count.step = '1';
  count.required = true;
  const countLabel = html('label', 'cs-field', html('span', 'cs-field__label', t('cardStudio.loop.count')), count);
  const node = html('div', 'cs-loop-settings', loopField, countLabel);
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

function stickerTintControl(read, write) {
  const color = swatches({ label: t('cardStudio.sticker.tint'), colors: palette(),
    custom: t('cardStudio.color.custom'), read, write });
  const reset = button(t('cardStudio.sticker.tintReset'), () => write(null));
  return {
    node: html('div', 'cs-sticker-tint', color.node, reset),
    update(design) {
      color.update(design);
      reset.disabled = !read(design);
    },
  };
}

function stickerList(api, set, target) {
  const list = html('ul', 'cs-layer-list');
  let rowKey;
  let loopControls = [];
  set.add({ node: list, update(design) {
    const items = target === 'envelope' ? design.envelope.stickers : [];
    const nextKey = JSON.stringify(items.map(item => [item.id, item.hidden, item.props.sticker, item.props.animate, item.props.flipX, item.props.photoAssetIds, item.props.videoAssetId]));
    if (rowKey === nextKey) {
      for (const control of loopControls) control.update(design);
      return;
    }
    rowKey = nextKey;
    loopControls = [];
    list.replaceChildren(...items.map(model => {
      const row = html('li', 'cs-layer');
      row.append(html('span', 'cs-layer__name', stickerName(api, model.props.sticker)),
        iconButton(model.hidden ? 'eye' : 'eye', t(model.hidden ? 'cardStudio.layer.show' : 'cardStudio.layer.hide'), () =>
          api.update(next => { const item = next.envelope.stickers.find(entry => entry.id === model.id); item.hidden = !item.hidden; }, t('cardStudio.history.sticker'))),
        iconButton('trash', t('cardStudio.layer.delete'), () => api.removeEnvelopeSticker(model.id)));
      row.classList.toggle('is-hidden', Boolean(model.hidden));
      const sticker = stickerById(model.props.sticker);
      if (target === 'envelope') {
        const flip = createButton({ class: 'cs-icon-button', title: t('cardStudio.sticker.flipX'),
          'aria-label': t('cardStudio.sticker.flipX'), 'aria-pressed': String(Boolean(model.props.flipX)) }, '\u2194');
        flip.addEventListener('click', () => api.update(next => {
          const item = next.envelope.stickers.find(entry => entry.id === model.id);
          if (item) item.props.flipX = !item.props.flipX;
        }, t('cardStudio.history.sticker')));
        row.insertBefore(flip, row.children[1]);
      }
      const settings = [];
      const tint = stickerTintControl(design => design.envelope.stickers.find(item => item.id === model.id)?.props.tint,
        value => api.update(design => {
          const item = design.envelope.stickers.find(entry => entry.id === model.id);
          if (item) item.props.tint = value;
        }, t('cardStudio.history.sticker'), { merge: model.id + '.tint' }));
      tint.update(design);
      loopControls.push(tint);
      settings.push(folded('cardStudio.sticker.tint', tint.node));
      if (sticker?.themes.includes('geometry')) {
        const colors = ['color', 'accent'].map(key => swatches({
          label: t('cardStudio.sticker.' + key), colors: palette(), custom: t('cardStudio.color.custom'),
          read: design => design.envelope.stickers.find(item => item.id === model.id)?.props[key] ?? sticker[key],
          write: value => api.update(design => {
            const item = design.envelope.stickers.find(entry => entry.id === model.id);
            if (item) item.props[key] = value;
          }, t('cardStudio.history.sticker'), { merge: model.id + '.' + key }),
        }));
        for (const control of colors) control.update(design);
        loopControls.push(...colors);
        settings.push(folded('cardStudio.sticker.color', ...colors.map(control => control.node)));
      }
      if (sticker?.photoWindow) {
        const frame = framePhotoControl(api, model, target);
        frame.update(design);
        settings.push(frame.node);
      }
      if (sticker?.motion) {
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
        settings.push(control.node);
        if (model.props.sticker === 'instant-print') {
          const photos = printPhotoControl(api, model, target);
          photos.update(design);
          settings.push(photos.node);
        }
      }
      const wrapper = html('li', 'cs-sticker-layer', html('div', row.className, ...row.children), ...settings);
      wrapper.classList.toggle('cs-camera-layer', model.props.sticker === 'instant-print');
      return wrapper;
    }));
    if (!items.length) list.append(html('li', 'cs-layer cs-layer--empty', t('cardStudio.envelope.noStickers')));
  } });
  return list;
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

function folded(labelKey, ...children) {
  const node = html('details', 'cs-settings-fold', html('summary', '', t(labelKey)), ...children);
  node.dataset.panelFold = labelKey;
  return node;
}

function paperControls(api, set) {
  return [
    set.add(dropdown({ label: t('cardStudio.paper.shape'),
      options: PAPER_SHAPES.map(id => [id, t('cardStudio.paper.shape.' + id)]),
      read: design => design.card.paperShape ?? 'rectangle', write: value => api.updatePaper('paperShape', value) })),
    set.add(slider({ label: t('cardStudio.paper.size'), ...PAPER_SIZE,
      read: design => design.card.paperSize ?? 100, format: value => value + '%',
      write: value => api.updatePaper('paperSize', value) })),
  ];
}

function transitionTools(api, set) {
  const current = design => cardPages(design).find(page => page.id === api.pageId())?.transition ?? 'none';
  const picker = dropdown({ label: t('cardStudio.turn.enter'),
    options: PAGE_TRANSITIONS.map(id => [id, t('cardStudio.turn.' + id)]),
    read: current, write: value => api.update(design => {
      design.pages ??= cardPages(design);
      design.pages.find(page => page.id === api.pageId()).transition = value;
    }, t('cardStudio.turn.title')) });
  const all = button(t('cardStudio.turn.all'), () => api.update(design => {
    const value = current(design);
    for (const page of cardPages(design)) page.transition = value;
  }, t('cardStudio.turn.all')));
  const mode = api.design().mode === 'invitation' ? set.add(dropdown({
    label: t('cardStudio.turn.mode'),
    options: [['scroll', t('cardStudio.turn.scroll')], ['paged', t('cardStudio.turn.paged')]],
    read: design => design.items.card.pageMode ?? 'scroll',
    write: pageMode => api.patchItem('card', { pageMode }),
  })) : null;
  const fold = folded('cardStudio.turn.title', ...[mode, set.add(picker), all].filter(Boolean));
  fold.dataset.pageTransition = '';
  return set.add({ node: fold, update(design) {
    fold.hidden = cardPages(design).length < 2;
    picker.node.hidden = all.hidden = Boolean(mode && design.items.card.pageMode !== 'paged');
  } });
}

function pageTools(api, set) {
  const list = selectField({ label: t('cardStudio.tf.pages'), onChange: api.selectPage });
  const title = textInput({ label: t('cardStudio.tf.pageTitle'), max: 80,
    read: design => cardPages(design).find(page => page.id === api.pageId())?.title ?? '',
    write: value => api.renamePage(api.pageId(), value) });
  const sets = api.catalogSets ?? CARD_TEMPLATES;
  const template = selectField({ label: t('cardStudio.tf.pageDesign'), options: sets.map(item =>
    [item.id, item.name?.[currentLocale()] ?? t('cardStudio.template.' + item.id + '.name')]) });
  if (sets.some(item => item.id === api.design().templateId)) template.select.value = api.design().templateId;
  const up = iconButton('up', t('cardStudio.tf.earlier'), () => api.changePageOrder(api.pageId(), -1));
  const down = iconButton('down', t('cardStudio.tf.later'), () => api.changePageOrder(api.pageId(), 1));
  const duplicate = iconButton('copy', t('cardStudio.tf.duplicate'), () => api.duplicatePage(api.pageId()));
  const remove = iconButton('trash', t('cardStudio.tf.delete'), () => api.removePage(api.pageId()));
  const addTemplate = button(t('cardStudio.tf.addTemplate'), () => api.addPage('template', template.select.value));
  const addBlank = button(t('cardStudio.tf.addBlank'), () => api.addPage('blank'));
  let signature;
  return set.add({ node: section(null, list.node, title.node, html('div', 'cs-button-row', up, down, duplicate, remove),
    folded('cardStudio.tf.addPage', template.node, html('div', 'cs-button-row', addTemplate, addBlank)),
    transitionTools(api, set)), update(design) {
    const pages = cardPages(design);
    const value = JSON.stringify(pages.map(({ id, title }) => [id, title]));
    if (value !== signature) {
      signature = value;
      setSelectOptions(list.select, pages.map(({ id, title }, index) =>
        [id, title || t('cardStudio.tf.pageNumber', { number: index + 1 })]));
    }
    list.select.value = api.pageId();
    title.update(design);
    const index = pages.findIndex(page => page.id === api.pageId());
    up.disabled = index <= 0;
    down.disabled = index >= pages.length - 1;
    remove.disabled = pages.length < 2;
    duplicate.disabled = addBlank.disabled = pages.length >= CARD_LIMITS.pages;
    addTemplate.disabled = addBlank.disabled || !sets.length;
  } });
}

function cardItemPanel(api, set) {
  const pages = selectField({ label: t('cardStudio.tf.pages'), onChange: pageId => api.patchItem('card', { pageId }) });
  let signature;
  return [section(t('cardStudio.card.item'),
    set.add(toggle({ label: t('cardStudio.card.enabled'), read: design => design.items.card.enabled,
      write: enabled => api.patchItem('card', { enabled }) })),
    set.add({ node: pages.node, update(design) {
      // Thiệp mời luôn mở thiệp chính. Các trang A4 được xếp bên dưới trong Chi tiết.
      pages.node.hidden = design.mode === 'invitation';
      if (pages.node.hidden) return;
      const choices = cardPages(design).map(({ id, title }, index) => [id, title || t('cardStudio.tf.pageNumber', { number: index + 1 })]);
      const next = JSON.stringify(choices);
      if (next !== signature) {
        signature = next;
        setSelectOptions(pages.select, choices);
      }
      pages.select.value = design.items.card.pageId ?? choices[0][0];
    } }),
    ...['intro', 'title'].map(key => set.add(textInput({ label: t('cardStudio.packet.' + key), max: key === 'intro' ? 400 : 100,
      multiline: key === 'intro', read: design => design.items.card[key] ?? '',
      write: value => api.patchItem('card', { [key]: value }, { merge: 'cover.' + key }) }))) )];
}

function layerList(api, set) {
  const layers = html('ul', 'cs-layer-list cs-content-layers');
  set.add({ node: layers, update(design) {
    layers.replaceChildren(...[...design.card.elements].reverse().map(model => {
      const name = html('button', 'cs-layer__name', layerName(model));
      name.type = 'button';
      name.addEventListener('click', () => {
        // Chọn lớp thay bảng ngay, có thể trước khi details phát sự kiện toggle.
        api.state.layersOpen = true;
        api.select(model.id);
      });
      const symbol = { text: 'content', image: 'photos', sticker: 'stickers', shape: 'line', utility: 'items', randomGift: 'gift' }[model.type];
      const row = html('li', 'cs-layer', icon(symbol, 16), name,
        iconButton(model.hidden ? 'eye-off' : 'eye', t(model.hidden ? 'cardStudio.layer.show' : 'cardStudio.layer.hide'), () => api.updateElement(model.id, item => { item.hidden = !item.hidden; }, 'visibility')),
        iconButton('trash', t('cardStudio.layer.delete'), () => api.removeElement(model.id)));
      row.classList.toggle('is-hidden', Boolean(model.hidden));
      row.classList.toggle('is-selected', model.id === api.selection());
      return row;
    }));
    if (!design.card.elements.length) layers.append(html('li', 'cs-layer cs-layer--empty', t('cardStudio.page.noLayers')));
  } });
  return layers;
}

function cardPanel(api, set) {
  const layers = layerList(api, set);
  const add = (kind) => () => api.addElement(kind);
  const layersFold = folded('cardStudio.card.layers', layers);
  layersFold.open = Boolean(api.state.layersOpen);
  layersFold.addEventListener('toggle', () => { api.state.layersOpen = layersFold.open; });
  const addUtility = selectField({ label: t('cardStudio.tf.utility'), options: [['', t('cardStudio.tf.choose')], ...CARD_CHOICES.utility.map(kind =>
    [kind, t('cardStudio.tf.utility.' + kind)])], onChange(kind, select) { if (kind) api.addElement(kind); select.value = ''; } });
  const invitation = api.document().cardStudio.mode === 'invitation';
  const insert = folded('cardStudio.card.add',
    html('div', 'cs-insert-tools',
      button(t('cardStudio.content.heading'), add('heading'), { icon: icon('heading', 18) }),
      button(t('cardStudio.card.addText'), add('text'), { icon: icon('content', 18) }),
      button(t('cardStudio.card.addPhoto'), add('image'), { icon: icon('photos', 18) }),
      button(t('cardStudio.card.addSticker'), () => api.showTab('card-stickers'), { icon: icon('stickers', 18) }),
      button(t('cardStudio.card.addShape'), add('shape'), { icon: icon('line', 18) }),
      button(t('cardStudio.element.randomGift'), add('randomGift'), { icon: icon('gift', 18) })),
    html('div', 'cs-insert-media', ...imageUploadControls(api, 'cardStudio.photo.upload', assetId => api.addElement('image', assetId)),
      addUtility.node));
  insert.open = !layersFold.open;
  // Giấy rời có nội dung độc lập, không thuộc dải trang.
  const loose = api.pageId() === PAPER_ITEM_ID;
  const showPages = !invitation && !loose;
  const details = folded('cardStudio.sendNotice.details',
    ...['recipientName', 'senderName', 'message'].map(key => set.add(bindingInput(key, api))),
    ...(api.publishedEdit ? [] : recipientModes(api, set)));
  const design = api.document().cardStudio;
  details.open = !design.templateId && !design.card.elements.length && !layersFold.open;
  return [
    loose ? button(t('cardStudio.paper.back'), () => api.showTab('loose-paper')) : details,
    insert,
    showPages ? pageTools(api, set) : invitation ? transitionTools(api, set) : null,
    layersFold,
  ];
}

// Thiệp chính: giấy, chất liệu, họa tiết và viền của tấm thiệp (nội dung trên thiệp soạn ở mục Nội dung).
function cardPaperPanel(api, set) {
  const write = key => value => api.updatePaper(key, value);
  const opacity = slider({
    label: t('cardStudio.card.skinOpacity'), min: 0, max: 100, step: 1,
    read: design => design.card.skinOpacity ?? DEFAULT_SKIN_OPACITY,
    write: write('skinOpacity'), format: value => value + '%',
  });
  const thickness = slider({
    label: t('cardStudio.card.borderThickness'),
    min: 2, max: 8, step: .5,
    read: design => design.card.borderThickness ?? 4,
    write: write('borderThickness'),
    format: value => value + '%',
  });
  const borderThickness = set.add({ node: thickness.node, update(design) {
    thickness.node.hidden = !Object.hasOwn(PRINTED_BORDERS, design.card.border);
    thickness.update(design);
  } });
  const template = cardTemplate(api.design().templateId);
  return [
    section(null,
      html('p', 'cs-panel__lead', t('cardStudio.card.paperLead')),
      ...paperControls(api, set),
      set.add(swatches({ label: t('cardStudio.card.paperColor'), colors: palette(template?.card.paper), custom: t('cardStudio.color.custom'), read: design => design.card.paper, write: write('paper') })),
      set.add(gradientControls(design => design.card.gradient, write('gradient'))),
      ...paperMenus(set, design => design.card, write),
      set.add(choiceMenu({ label: t('cardStudio.envelope.pattern'), options: api.resourceOptions('pattern', CARD_CHOICES.pattern.map(value => [value, t(`cardStudio.option.pattern.${value}`), patternArt(value)])),
        read: design => design.card.pattern, write: write('pattern') })),
      set.add({ node: opacity.node, update(design) {
        opacity.node.hidden = !Object.hasOwn(ANIMAL_SKINS, design.card.pattern);
        opacity.update(design);
      } }),
      set.add(swatches({ label: t('cardStudio.envelope.patternColor'), colors: palette(template?.card.patternColor), custom: t('cardStudio.color.custom'),
        read: design => design.card.patternColor, write: write('patternColor') })),
      set.add(choices({ label: t('cardStudio.card.border'), options: option('border', CARD_CHOICES.cardBorder), read: design => design.card.border, write: write('border') })),
      borderThickness,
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
      binding ? set.add(textInput({ label: t('cardStudio.text.suffix'), max: 80,
        read: design => read(design, 'suffix') ?? '', write: prop('suffix') })) : null,
      set.add(dropdown({ label: t('cardStudio.text.binding'), options: option('binding', CARD_CHOICES.binding), read: design => read(design, 'binding') ?? 'none',
        write: value => api.updateElement(model.id, item => { item.props.binding = value; }, 'binding', false) }))));
    // Định dạng (cỡ, độ đậm, màu, B/I/U/S/Aa, căn lề, giãn chữ/dòng) gom trong một thanh công cụ, không dùng thanh kéo.
    nodes.push(section(t('cardStudio.text.style'),
      set.add(textToolbar({ read, colors: palette(model.props.color),
        update: (patch, key, merge) => api.updateElement(model.id, item => Object.assign(item.props, patch), key, merge) })),
      set.add(fontPicker(api, model, read))));
    nodes.push(folded('cardStudio.content.lettering',
      set.add(slider({ label: t('cardStudio.text.curve'), min: -100, max: 100, step: 5,
        read: design => read(design, 'curve') ?? 0, write: prop('curve') })),
      set.add(textInput({ label: t('cardStudio.text.emphasis'), max: CARD_LIMITS.text,
        read: design => read(design, 'emphasis') ?? '', write: prop('emphasis') }))));
  } else if (model.type === 'randomGift') {
    nodes.push(...randomGiftPanel(elementPrizes(model.id, api), api, set));
  } else if (model.type === 'image') {
    const hasPhoto = Boolean(model.props.assetId || model.props.occasionPhoto);
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/webp';
    file.hidden = true;
    file.dataset.photoUpload = '';
    file.addEventListener('change', () => { const [chosen] = file.files; file.value = ''; if (chosen) void api.replacePhoto(model.id, chosen); });
    nodes.push(section(t('cardStudio.photo.title'),
      html('p', 'cs-panel__note', t('cardStudio.photo.hint')),
      // Khung ảnh trên thiệp nhận ảnh kéo thả, nhấp đúp và Backspace giống khung ảnh sticker.
      html('p', 'cs-field__hint', t('cardStudio.frame.hint')),
      html('div', 'cs-button-row', button(t(hasPhoto ? 'cardStudio.photo.replace' : 'cardStudio.photo.upload'), () => file.click(), { icon: icon('upload', 16), className: 'is-primary' }),
        hasPhoto ? button(t('cardStudio.photo.remove'), () => api.updateElement(model.id, item => {
          item.props.assetId = null;
          delete item.props.occasionPhoto;
        }, 'photo', false)) : null), file,
      set.add(choiceMenu({ label: t('cardStudio.photo.frame'), read: design => read(design, 'frame'), write: prop('frame', false),
        options: api.resourceOptions('frame', CARD_CHOICES.frame.map(value => [value, t(`cardStudio.option.frame.${value}`), frameArt(value)])) })),
      set.add(textInput({ label: t('cardStudio.photo.caption'), max: 240, read: design => read(design, 'caption') ?? '', write: prop('caption') }))));
    nodes.push(folded('cardStudio.content.crop',
      set.add(slider({ label: t('cardStudio.photo.focusX'), min: 0, max: 1, step: .01, read: design => read(design, 'focusX') ?? .5, write: prop('focusX'), format: value => `${Math.round(value * 100)}%` })),
      set.add(slider({ label: t('cardStudio.photo.focusY'), min: 0, max: 1, step: .01, read: design => read(design, 'focusY') ?? .5, write: prop('focusY'), format: value => `${Math.round(value * 100)}%` })),
      set.add(slider({ label: t('cardStudio.photo.zoom'), min: 1, max: 3, step: .05, read: design => read(design, 'zoom') ?? 1, write: prop('zoom'), format: value => `${value.toFixed(2)}×` })),
      set.add(swatches({ label: t('cardStudio.photo.frameColor'), colors: palette('#ffffff', model.props.frameColor), custom: t('cardStudio.color.custom'), read: design => read(design, 'frameColor') ?? '#ffffff', write: prop('frameColor') }))));
  } else if (model.type === 'sticker') {
    const sticker = stickerById(model.props.sticker);
    nodes.push(set.add(toggle({ label: t('cardStudio.sticker.flipX'), read: design => read(design, 'flipX') ?? false,
      write: prop('flipX', false) })));
    if (!sticker?.src && model.props.sticker !== UPLOADED_STICKER) nodes.push(section(t('cardStudio.sticker.title'),
      set.add(swatches({ label: t('cardStudio.sticker.color'), colors: palette(), custom: t('cardStudio.color.custom'), read: design => read(design, 'color') ?? STICKERS.find(item => item.id === model.props.sticker)?.color, write: prop('color') })),
      set.add(swatches({ label: t('cardStudio.sticker.accent'), colors: palette(), custom: t('cardStudio.color.custom'), read: design => read(design, 'accent') ?? STICKERS.find(item => item.id === model.props.sticker)?.accent, write: prop('accent') })),
      set.add(toggle({ label: t('cardStudio.sticker.animate'), read: design => read(design, 'animate'), write: prop('animate', false) }))));
    nodes.push(set.add(stickerTintControl(design => read(design, 'tint'), prop('tint'))));
    if (stickerById(model.props.sticker)?.motion) nodes.push(set.add(loopControl(api, model, 'card')));
    if (model.props.sticker === 'instant-print') nodes.push(set.add(printPhotoControl(api, model, 'card')));
    if (sticker?.photoWindow) nodes.push(set.add(framePhotoControl(api, model, 'card')));
    if (sticker?.src) nodes.push(set.add(toggle({ label: t('cardStudio.sticker.animate'), read: design => read(design, 'animate'), write: prop('animate', false) })));
  } else if (model.type === 'utility' && ['calendar', 'dateTime', 'save-date', 'countdown', 'map'].includes(model.props.kind)) {
    nodes.push(utilityEditor(api, set, model, read, prop));
  } else if (model.type === 'utility') {
    const kind = model.props.kind;
    if (['album', 'film-album'].includes(kind)) nodes.push(set.add(printPhotoControl(api, model, 'card')));
    if (Object.hasOwn(keepsakeBlocks, kind)) {
      nodes.push(keepsakeEditor(api, set, model, read));
    } else {
      const schedule = kind === 'schedule';
      const label = { schedule: 'scheduleRows', album: 'albumCaption', rsvp: 'buttonText' }[kind];
      nodes.push(section(kind === 'album' ? null : t('cardStudio.tf.utility.' + kind),
        set.add(textInput({ label: t('cardStudio.utility.' + label), max: CARD_LIMITS.eventLong, multiline: schedule,
          placeholder: schedule ? t('cardStudio.pageTemplate.schedule.text') : kind === 'rsvp' ? t('cardStudio.pageTemplate.rsvp.button') : '',
          read: design => read(design, 'text') ?? '', write: prop('text') })),
        kind === 'rsvp' ? button(t('cardStudio.tf.configureRsvp'), () => api.showTab('reply'), { icon: icon('reply', 16) }) : null));
    }
  } else {
    nodes.push(section(t('cardStudio.shape.title'),
      set.add(choices({ label: t('cardStudio.shape.kind'), options: option('shapeKind', CARD_CHOICES.shape), read: design => read(design, 'shape'), write: prop('shape', false) })),
      set.add(swatches({ label: t('cardStudio.shape.stroke'), colors: palette(), custom: t('cardStudio.color.custom'), read: design => read(design, 'stroke') ?? '#2b2230', write: prop('stroke') })),
      set.add(swatches({ label: t('cardStudio.shape.fill'), colors: palette(), custom: t('cardStudio.color.custom'), read: design => read(design, 'fill') ?? '#ffffff', write: prop('fill') })),
      set.add(slider({ label: t('cardStudio.shape.width'), min: 0, max: 20, step: .5, read: design => read(design, 'strokeWidth') ?? 2, write: prop('strokeWidth') }))));
  }
  const at = design => design.card.elements.find(item => item.id === model.id);
  if (model.type === 'utility' || model.type === 'randomGift') {
    const kind = model.type === 'randomGift' ? model.type : model.props.kind;
    const fonts = partFontPanel(api, set, kind, design => at(design)?.props,
      mutate => api.updateElement(model.id, item => mutate(item.props), 'font', false));
    nodes.splice(Object.hasOwn(keepsakeBlocks, kind) || model.type === 'randomGift' ? 0 : 1, 0, fonts);
  }
  if (model.type === 'utility' && model.props.kind !== 'calendar') {
    nodes.push(folded('cardStudio.utility.style', set.add(choices({
      label: t('cardStudio.utility.style'),
      options: CARD_CHOICES.utilityStyle.map(value => [value, t('cardStudio.utility.style.' + value)]),
      read: design => read(design, 'style') ?? 'paper',
      write: prop('style', false),
    }))));
  }
  const bounds = ['x', 'y', 'width', 'height'].map(key => {
    const label = t(`cardStudio.element.bounds.${key}`);
    const input = document.createElement('input');
    Object.assign(input, { type: 'number', step: 'any', min: ['x', 'y'].includes(key) ? -CARD_LIMITS.coordinate : 4, max: CARD_LIMITS.coordinate });
    input.setAttribute('aria-label', label);
    input.addEventListener('input', () => {
      if (input.value && input.validity.valid) {
        const value = input.valueAsNumber;
        api.updateElement(model.id, item => { item[key] = value; }, key);
      }
    });
    input.addEventListener('blur', () => {
      input.value = String(at(api.design())?.[key] ?? model[key]);
    });
    return set.add({ node: field(label, input), update(design) {
      const element = at(design);
      input.disabled = !element || Boolean(element.locked);
      if (element && document.activeElement !== input) input.value = String(element[key]);
    } });
  });
  nodes.push(folded('cardStudio.element.arrange',
    html('div', 'cs-element-bounds', ...bounds),
    set.add(slider({ label: t('cardStudio.element.rotation'), min: -180, max: 180, read: design => at(design)?.rotation ?? 0,
      write: value => api.updateElement(model.id, item => { item.rotation = value; }, 'rotation'), format: value => `${Math.round(value)}°` })),
    html('div', 'cs-button-row',
      button(t('cardStudio.element.forward'), () => api.reorder(model.id, 1), { icon: icon('up', 16) }),
      button(t('cardStudio.element.backward'), () => api.reorder(model.id, -1), { icon: icon('down', 16) }),
      button(t('cardStudio.element.duplicate'), () => api.duplicate(model.id), { icon: icon('copy', 16) }),
      button(t('cardStudio.element.delete'), () => api.removeElement(model.id), { icon: icon('trash', 16), className: 'is-danger' })),
    set.add(toggle({ label: t('cardStudio.element.lock'), read: design => at(design)?.locked, write: value => api.updateElement(model.id, item => { item.locked = value; }, 'lock', false) }))));
  // Đang chỉnh riêng một phần tử trong nhóm: chọn lại cả nhóm hoặc bỏ nhóm ngay tại đây.
  if (model.group) {
    const members = () => api.design().card.elements.filter(item => item.group === model.group).map(item => item.id);
    nodes.unshift(html('div', 'cs-group-note', icon('group', 18), html('span', '', t('cardStudio.selection.inGroup')),
      html('div', 'cs-group-note__actions',
        button(t('cardStudio.selection.selectGroup'), () => api.selectElements(members())),
        button(t('cardStudio.selection.ungroup'), () => api.ungroupElements(members()), { icon: icon('ungroup', 16) }))));
  }
  return { nodes, set, title: layerName(model) };
}

/**
 * Bảng khi chọn từ hai phần tử trở lên: gom nhóm hoặc bỏ nhóm, căn theo cả vùng chọn, dàn đều, nhân bản và xoá.
 * @param {object[]} models phần tử đang chọn (theo thứ tự lớp)
 */
export function selectionPanel(models, api) {
  const set = new ControlSet();
  const ids = models.map(model => model.id);
  const grouped = Boolean(models[0].group) && models.every(model => model.group === models[0].group);
  const locked = models.some(model => model.locked);
  const tool = (name, key, onClick, disabled) => {
    const node = iconButton(name, t(key), onClick);
    node.disabled = disabled;
    return node;
  };
  const edges = [['obj-left', 'left'], ['obj-center', 'center'], ['obj-right', 'right'], ['obj-top', 'top'], ['obj-middle', 'middle'], ['obj-bottom', 'bottom']];
  const nodes = [
    section(t('cardStudio.selection.group'),
      html('p', 'cs-panel__note', t(grouped ? 'cardStudio.selection.groupedNote' : 'cardStudio.selection.groupNote')),
      html('div', 'cs-button-row', grouped
        ? button(t('cardStudio.selection.ungroup'), () => api.ungroupElements(ids), { icon: icon('ungroup', 16) })
        : button(t('cardStudio.selection.groupAction'), () => api.groupElements(ids), { icon: icon('group', 16), className: 'is-primary' }))),
    section(t('cardStudio.selection.align'),
      locked ? html('p', 'cs-panel__note', t('cardStudio.selection.lockedNote')) : null,
      html('div', 'cs-align-tools',
        ...edges.map(([name, edge]) => tool(name, `cardStudio.selection.alignTo.${edge}`, () => api.alignElements(ids, edge), locked)),
        tool('distribute-x', 'cardStudio.selection.distributeX', () => api.distributeElements(ids, 'x'), locked || models.length < 3),
        tool('distribute-y', 'cardStudio.selection.distributeY', () => api.distributeElements(ids, 'y'), locked || models.length < 3))),
    section(null,
      html('div', 'cs-button-row',
        button(t('cardStudio.element.duplicate'), () => api.duplicateElements(ids), { icon: icon('copy', 16) }),
        button(t('cardStudio.element.delete'), () => api.removeElements(ids), { icon: icon('trash', 16), className: 'is-danger' }),
        button(t('cardStudio.selection.clear'), () => api.clearSelection())),
      html('p', 'cs-panel__note cs-selection-tips', t('cardStudio.selection.tips'))),
  ];
  return { nodes, set, title: t('cardStudio.selection.title', { count: models.length }) };
}

let fontPickerSequence = 0;

function partFontPanel(api, set, kind, settings, update) {
  const parts = fontParts(kind);
  const labels = Object.hasOwn(keepsakeBlocks, kind) ? t('cardStudio.keepsake.fields.' + kind).split('\n') : null;
  let target = 'all';
  const change = value => update(props => {
    if (target === 'all') {
      if (value) props.font = value;
      else delete props.font;
    } else if (value) {
      props.partFonts = { ...props.partFonts, [target]: value };
    } else if (props.partFonts) {
      delete props.partFonts[target];
      if (!Object.keys(props.partFonts).length) delete props.partFonts;
    }
  });
  const chosen = props => target === 'all' ? props?.font : props?.partFonts?.[target];
  const picker = fontControl(api, design => chosen(settings(design)) ?? settings(design)?.font ?? '', change);
  const reset = button(t('cardStudio.fontPart.reset'), () => change(null), { icon: icon('undo', 16) });
  const refresh = design => {
    picker.update(design);
    reset.hidden = !chosen(settings(design));
  };
  const selector = parts.length ? selectField({ label: t('cardStudio.fontPart.target'),
    options: [['all', t('cardStudio.fontPart.all')], ...parts.map((key, index) => [key, labels?.[index] ?? t('cardStudio.fontPart.' + key)])],
    onChange: value => { target = value; refresh(api.design()); } }).node : null;
  return set.add({ node: html('div', 'cs-part-fonts', selector, picker.node, reset), update: refresh });
}

// Font của đoạn chữ: nút thả xuống hiện tên font bằng chính font đó. Danh sách mở ngay bên dưới (không che bảng),
// có ô tìm tên (không phân biệt dấu, hoa thường), tên mỗi dòng viết bằng chính font đó và dấu ✓ ở font đang dùng.
// Bàn phím: ↑/↓ chọn dòng, Enter áp dụng, Esc đóng và trả focus về nút.
function fontPicker(api, model, read) {
  return fontControl(api, design => read(design, 'font'), value => api.updateElement(model.id, item => {
    if (item.type === 'text' && item.props.font === 'italic') item.props.italic = true;
    item.props.font = value;
  }, 'font', false));
}

function fontControl(api, readFont, writeFont) {
  const names = new Map(letteringFonts.map(([value, name]) => [value, quickFontPresets.includes(value) ? name : t('cardStudio.option.font.' + value)]));
  // Font bị quản trị viên tắt không hiện (font đang dùng trên thiệp vẫn giữ nguyên).
  const options = api.resourceOptions('font', letteringFonts.map(([value]) => [value, names.get(value)]));
  // Kiểu chữ cũ "Serif" và "Nghiêng" là Fraunces (nghiêng giữ bằng định dạng In nghiêng).
  const current = design => {
    const font = readFont(design);
    return font === 'italic' || font === 'serif' ? 'display' : font;
  };
  const base = `cs-font-${++fontPickerSequence}`;
  const label = html('span', 'cs-field__label', t('cardStudio.text.font'));
  label.id = base + '-label';
  const name = html('span', 'cs-font-sample cs-font-select__name');
  name.id = base + '-value';
  const trigger = html('button', 'cs-font-select__trigger', name, icon('collapse', 18));
  trigger.type = 'button';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', base + '-pop');
  trigger.setAttribute('aria-labelledby', `${label.id} ${name.id}`);

  const search = html('input', 'cs-input cs-font-search');
  search.type = 'search';
  search.autocomplete = 'off';
  search.placeholder = t('cardStudio.fonts.search');
  search.setAttribute('aria-label', t('cardStudio.fonts.search'));
  search.setAttribute('aria-controls', base + '-list');
  search.setAttribute('aria-autocomplete', 'list');
  const list = html('ul', 'cs-font-select__list');
  list.id = base + '-list';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-labelledby', label.id);
  const items = options.map(([value, text]) => {
    const sample = html('span', 'cs-font-option__sample', t('cardStudio.fonts.sample'));
    sample.setAttribute('aria-hidden', 'true');
    const face = html('span', 'cs-font-sample cs-font-option__text', html('span', 'cs-font-option__name', text), sample);
    face.dataset.font = value;
    lazyFontSample(face);
    const item = html('li', 'cs-font-option', face, html('span', 'cs-font-option__check', icon('check', 18)));
    item.id = `${base}-option-${value}`;
    item.dataset.value = value;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', 'false');
    return item;
  });
  list.append(...items);
  const empty = html('p', 'cs-panel__note', t('cardStudio.fonts.noMatch'));
  empty.hidden = true;
  const pop = html('div', 'cs-font-select__pop', search, list, empty);
  pop.id = base + '-pop';
  pop.hidden = true;
  const node = html('div', 'cs-field cs-font-select', label, trigger, pop);

  let active = null;
  const visible = () => items.filter(item => !item.hidden);
  const setActive = (item, scroll = true) => {
    active?.classList.remove('is-active');
    active = item ?? null;
    if (!active) return search.removeAttribute('aria-activedescendant');
    active.classList.add('is-active');
    search.setAttribute('aria-activedescendant', active.id);
    if (scroll) active.scrollIntoView({ block: 'nearest' });
  };
  const filter = () => {
    const query = searchable(search.value.trim());
    // Tìm theo đúng tên đang hiện (quản trị viên có thể đặt tên riêng cho font).
    for (const item of items) item.hidden = Boolean(query) && !searchable(item.querySelector('.cs-font-option__name').textContent).includes(query);
    const shown = visible();
    empty.hidden = shown.length > 0;
    if (!shown.includes(active)) setActive(shown[0]);
  };
  const outside = event => {
    if (!node.isConnected) return globalThis.document.removeEventListener('pointerdown', outside, true);
    if (!node.contains(event.target)) close(false);
  };
  function open() {
    pop.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    search.value = '';
    filter();
    const selected = items.find(item => item.getAttribute('aria-selected') === 'true' && !item.hidden);
    setActive(selected ?? visible()[0], false);
    // Bảng trên điện thoại thấp: danh sách co theo chiều cao bảng (tối thiểu 3 dòng, tối đa 320px) để nằm gọn.
    const scroller = node.closest('.cs-panel__body');
    if (scroller) {
      list.style.removeProperty('max-height');
      const room = scroller.clientHeight - (pop.offsetHeight - list.offsetHeight) - 16;
      list.style.setProperty('max-height', Math.round(Math.max(140, Math.min(320, room))) + 'px');
    }
    // Đưa font đang dùng vào giữa danh sách (danh sách là position: relative nên offsetTop tính theo danh sách).
    if (selected) list.scrollTop = selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2;
    pop.scrollIntoView({ block: 'nearest' });
    search.focus({ preventScroll: true });
    globalThis.document.addEventListener('pointerdown', outside, true);
  }
  function close(focus = true) {
    if (pop.hidden) return;
    pop.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    globalThis.document.removeEventListener('pointerdown', outside, true);
    if (focus) trigger.focus();
  }
  const choose = value => {
    if (value !== current(api.design())) writeFont(value);
    close();
  };

  trigger.addEventListener('click', () => (pop.hidden ? open() : close()));
  trigger.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' || !pop.hidden) return;
    event.preventDefault();
    open();
  });
  search.addEventListener('input', filter);
  search.addEventListener('keydown', event => {
    const shown = visible();
    const index = shown.indexOf(active);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive(shown[Math.min(shown.length - 1, Math.max(0, index + step))]);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (active) choose(active.dataset.value);
    } else if (event.key === 'Escape') {
      // Chặn Esc lan lên Studio (Esc ở đó rời ô nhập và bỏ chọn đoạn chữ).
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') close(false);
  });
  list.addEventListener('click', event => {
    const item = event.target.closest('.cs-font-option');
    if (item) choose(item.dataset.value);
  });
  list.addEventListener('pointermove', event => {
    const item = event.target.closest('.cs-font-option');
    if (item && item !== active) setActive(item, false);
  });

  let shownFont;
  return {
    node,
    update(design) {
      const value = current(design);
      for (const item of items) item.setAttribute('aria-selected', String(item.dataset.value === value));
      if (value === shownFont) return;
      shownFont = value;
      name.textContent = value ? names.get(value) ?? value : t('cardStudio.fontPart.default');
      name.classList.remove('is-ready');
      if (CARD_FONTS[value]) {
        name.dataset.font = value;
        showFontSample(name);
      } else {
        delete name.dataset.font;
        name.style.removeProperty('font-family');
      }
    },
  };
}

// Mỗi dòng kỷ vật tương ứng đúng một vị trí trong mẫu đã lưu.
function keepsakeEditor(api, set, model, read) {
  const kind = model.props.kind;
  const labels = t('cardStudio.keepsake.fields.' + kind).split('\n');
  const defaults = keepsakeBlocks[kind].copy;
  const values = design => read(design, 'text')?.split('\n') ?? [...defaults];
  const fields = labels.map((label, index) => {
    const control = textInput({ label, read: design => values(design)[index] ?? defaults[index],
      write: value => api.updateElement(model.id, item => {
        const lines = item.props.text?.split('\n') ?? [...defaults];
        while (lines.length <= index) lines.push(defaults[lines.length]);
        lines[index] = value;
        item.props.text = lines.join('\n');
      }, 'line-' + index) });
    return set.add({ node: control.node, update(design) {
      const lines = values(design);
      while (lines.length <= index) lines.push(defaults[lines.length]);
      lines[index] = '';
      control.input.maxLength = Math.max(0, CARD_LIMITS.eventLong - lines.join('\n').length);
      control.update(design);
    } });
  });
  if (kind === 'four-choice-quiz') {
    fields.push(set.add(dropdown({ label: t('cardStudio.quiz.correct'), options: ['A', 'B', 'C', 'D'].map((letter, i) => [String(i), letter]),
      read: design => read(design, 'correctAnswer') ?? '3',
      write: value => api.updateElement(model.id, item => { item.props.correctAnswer = value; }, 'correctAnswer', false) })));
    for (const key of ['correctText', 'retryText']) fields.push(set.add(textInput({
      label: t('cardStudio.quiz.' + key), max: CARD_LIMITS.eventText,
      placeholder: t(key === 'correctText' ? 'cardStudio.quiz.all' : 'cardStudio.quiz.other'),
      read: design => read(design, key) ?? '',
      write: value => api.updateElement(model.id, item => { item.props[key] = value; }, key),
    })));
  }
  return section(t('cardStudio.tf.utility.' + kind), ...fields);
}

function utilityEditor(api, set, model, read, prop) {
  const kind = model.props.kind;
  const controls = [];
  const field = options => controls.push(set.add(textInput(options)));
  const time = design => utilityDateTime(read(design, 'dateTime'), design.event);
  const map = kind === 'map';
  if (map) {
    field({ label: t('cardStudio.utility.address'), max: CARD_LIMITS.eventText,
      read: design => read(design, 'text') || design.event?.mapQuery || design.event?.place || '',
      write: value => api.updateElement(model.id, item => {
        item.props.text = value;
        delete item.props.pin;
      }, 'address') });
    controls.push(set.add(dropdown({ label: t('cardStudio.utility.mapDisplay'),
      options: CARD_CHOICES.mapDisplay.map(value => [value, t('cardStudio.utility.display.' + value)]),
      read: design => read(design, 'display') ?? 'button', write: prop('display', false) })));
    const hint = html('p', 'cs-field__hint is-error', t('cardStudio.utility.linkInvalid'));
    hint.hidden = true;
    const link = textInput({ label: t('cardStudio.utility.link'), max: 4096, placeholder: 'https://www.google.com/maps/…',
      read: design => read(design, 'link') ?? '', write: value => {
        const entered = value.trim();
        const embed = googleMapsEmbedUrl(entered);
        hint.hidden = !entered || (embed ? embed.length <= 4096 : entered.length <= CARD_LIMITS.link && isMapsLink(entered));
        if (!hint.hidden) return;
        api.updateElement(model.id, item => {
          item.props.link = embed || entered;
          if (entered) item.props.display = embed ? 'embed' : 'button';
        }, 'map-link');
      } });
    link.input.addEventListener('blur', () => { hint.hidden = true; link.update(api.design()); });
    controls.push(set.add(link), hint, html('p', 'cs-panel__note', t('cardStudio.utility.mapLinkHelp')));
  } else {
    if (kind === 'calendar') {
      field({ label: t('cardStudio.utility.day'), type: 'date', read: design => time(design).slice(0, 10),
        write: value => prop('dateTime', false)(value ? value + 'T' + (time(api.design()).slice(11) || '00:00') : '') });
    } else {
      field({ label: t(kind === 'countdown' ? 'cardStudio.timer.target' : 'cardStudio.utility.when'), type: 'datetime-local',
        read: time, write: prop('dateTime') });
    }
    if (kind === 'save-date') field({ label: t('cardStudio.utility.endTime'), type: 'time',
      read: design => read(design, 'endTime') ?? '', write: prop('endTime') });
    const label = { countdown: 'countdownLabel', 'save-date': 'buttonText' }[kind] ?? 'note';
    field({ label: t('cardStudio.utility.' + label), max: 300, read: design => read(design, 'text') ?? '', write: prop('text') });
    controls.push(html('p', 'cs-panel__note', t('cardStudio.utility.' + (kind === 'save-date' ? 'saveHint' : kind + 'Hint'))));
  }
  if (api.design().mode === 'invitation') {
    const reset = button(t(map ? 'cardStudio.utility.usePlace' : 'cardStudio.utility.useTime'), () => {
      api.updateElement(model.id, item => {
        for (const key of map ? ['text', 'pin', 'link'] : ['dateTime']) delete item.props[key];
      }, 'event-default', false);
    }, { icon: icon('undo', 16) });
    controls.push(set.add({ node: reset, update(design) {
      reset.hidden = map ? !(design.event?.place || design.event?.mapQuery) : !design.event?.date;
    } }));
  }
  if (kind === 'calendar' || kind === 'countdown') {
    controls.push(set.add(swatches({ label: t('cardStudio.text.color'), colors: palette(model.props.color), custom: t('cardStudio.color.custom'),
        read: design => read(design, 'color') ?? '#3d2945', write: prop('color') })));
  }
  return section(t('cardStudio.tf.utility.' + kind), ...controls);
}

function attachControl(api, set, key, accept, label, current, extra = []) {
  const file = html('input');
  file.type = 'file';
  file.accept = accept;
  file.hidden = true;
  file.dataset.packetUpload = key;
  file.multiple = key === 'photo';
  file.addEventListener('change', () => {
    const selected = Array.from(file.files);
    file.value = '';
    if (selected.length) void api.attachItem(key, selected);
  });
  const status = html('p', 'cs-panel__note');
  status.setAttribute('role', 'status');
  const remove = button(t('cardStudio.packet.remove'), () => api.setItem(key, null), { icon: icon('trash', 16) });
  const node = html('div', 'cs-section',
    html('div', 'cs-button-row', button(t(label), () => file.click(), { icon: icon('upload', 16) }), ...extra.filter(Boolean), remove),
    file, status);
  return set.add({ node, update(design) {
    remove.hidden = !design.items[key];
    status.textContent = current(design.items[key]);
  } });
}

// Đĩa than: giao diện cố định; người gửi chỉ đổi nhạc, tiêu đề và lời nhắn.
function soundPanel(api, set) {
  const full = html('input');
  full.type = 'file';
  full.accept = 'audio/mpeg,audio/mp4,audio/aac,audio/wav,.mp3,.m4a,.wav';
  full.hidden = true;
  full.addEventListener('change', () => {
    const file = full.files[0];
    full.value = '';
    if (file) void api.attachItem('record', file, { fullTrack: true });
  });
  return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.record.lead')),
    api.planLocked('music') ? planNote(api, 'cardStudio.plan.musicNote') : null,
    set.add(choices({ label: t('cardStudio.packet.music'), options: api.resourceOptions('music', CARD_RECORD_TRACKS.map(id => [id, t(soundtrackById(id).titleKey)])),
      read: design => design.items.record?.trackId,
      write: trackId => api.setItem('record', { kind: 'record', trackId }) })),
    button(t('cardStudio.record.blank'), () => api.setItem('record', { kind: 'record', empty: true })),
    full, button(t('cardStudio.record.uploadFull'), () => full.click(), { icon: icon('upload', 16) }),
    attachControl(api, set, 'record', 'audio/*,.mp3,.wav,.m4a,.ogg', 'cardStudio.packet.uploadAudio',
      item => item?.trackId ? t(soundtrackById(item.trackId).titleKey) : t(item?.assetId ? 'cardStudio.packet.voiceReady' : 'cardStudio.packet.noAudio')),
    itemSetting(set, 'record', textInput({ label: t('cardStudio.record.title'), max: 100,
      read: design => design.items.record?.title ?? '',
      write: title => api.patchItem('record', { title }, { merge: 'record.title' }) })),
    itemSetting(set, 'record', textInput({ label: t('cardStudio.tf.recordMessage'), max: 400, multiline: true,
      read: design => design.items.record?.message ?? '',
      write: message => api.patchItem('record', { message }, { merge: 'record.message' }) })))];
}

// Nhạc nền: phát lặp từ lúc người nhận mở phong thư, cho cả thiệp chúc và thiệp mời.
// Người gửi chọn bài có sẵn hoặc tải nhạc từ máy (mp3, m4a, wav, tối đa 5 MB); nghe thử bằng Mở thử phong thư.
function musicPanel(api, set) {
  const file = html('input');
  file.type = 'file';
  file.accept = 'audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav,.mp3,.m4a,.wav';
  file.hidden = true;
  file.dataset.musicUpload = '';
  file.addEventListener('change', () => {
    const [selected] = file.files;
    file.value = '';
    if (selected) void api.uploadMusic(selected);
  });
  const upload = button(t('cardStudio.music.upload'), () => file.click(), { icon: icon('upload', 16) });
  const listen = button(t('cardStudio.music.listen'), () => api.playOpen(), { icon: icon('play', 16) });
  const remove = button(t('cardStudio.music.remove'), () => api.removeMusic(), { icon: icon('trash', 16) });
  const status = html('p', 'cs-panel__note');
  status.setAttribute('role', 'status');
  const name = textInput({ label: t('cardStudio.music.title'), max: CARD_MUSIC_LIMITS.title,
    read: design => design.music?.title ?? '', write: title => api.renameMusic(title) });
  const tracks = api.resourceOptions('music', CARD_RECORD_TRACKS.map(id => [id, t(soundtrackById(id).titleKey)]));
  const startMuted = toggle({ label: t('cardStudio.music.startMuted'), read: design => design.music?.startMuted === true,
    write: value => api.update(design => { if (design.music) design.music.startMuted = value; }, t('cardStudio.music.history')) });
  return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.music.lead')),
    api.planLocked('music') ? planNote(api, 'cardStudio.plan.musicNote') : null,
    set.add(choiceMenu({ label: t('cardStudio.music.library'), options: tracks, placeholder: t('cardStudio.music.pick'),
      read: design => design.music?.trackId, write: trackId => api.setMusicTrack(trackId) })),
    set.add({ node: html('div', 'cs-section', html('div', 'cs-button-row', upload, listen, remove), file, status), update(design) {
      const music = design.music;
      const pending = api.musicPending();
      upload.disabled = pending;
      listen.hidden = remove.hidden = !music;
      status.classList.toggle('visually-hidden', !pending && Boolean(music?.trackId));
      status.textContent = pending ? t('cardStudio.music.pending')
        : music?.trackId ? t('cardStudio.music.current', { name: tracks.find(([id]) => id === music.trackId)?.[1] ?? t(soundtrackById(music.trackId).titleKey) })
          : music ? t('cardStudio.music.currentUpload', { name: music.title || t('cardStudio.music.untitled') })
            : t('cardStudio.music.none');
    } }),
    set.add({ node: startMuted.node, update(design) {
      startMuted.node.hidden = !design.music;
      startMuted.update(design);
    } }),
    set.add({ node: name.node, update(design) {
      name.node.hidden = !design.music?.assetId;
      name.update(design);
    } }),
    html('p', 'cs-panel__note', t('cardStudio.music.note')))];
}

// Nút mở camera (chụp selfie hoặc quay video) rồi gắn tệp vào vật phẩm.
function cameraButton(api, key, kind, label, iconName) {
  const node = button(t(label), async () => {
    node.disabled = true;
    try {
      const file = await captureMedia(kind);
      if (file) await api.attachItem(key, file);
    } catch (error) {
      api.reportError(error);
    } finally {
      node.disabled = false;
    }
  }, { icon: icon(iconName, 16) });
  return node;
}

// Ảnh: tải lên hoặc chụp selfie; hiện đơn giản, không khung, chạm vào chỉ phóng to.
function photoPanel(api, set) {
  return [section(null, html('p', 'cs-panel__lead', t('cardStudio.photoItem.lead')),
    attachControl(api, set, 'photo', 'image/png,image/jpeg,image/webp', 'cardStudio.photo.upload',
      item => t(item ? 'cardStudio.photoItem.ready' : 'cardStudio.packet.noPhoto'), [cameraButton(api, 'photo', 'photo', 'cardStudio.camera.selfie', 'camera')]),
    itemSetting(set, 'photo', textInput({ label: t('cardStudio.photoItem.captions'), multiline: true, max: 120,
      read: design => design.items.photo?.caption ?? '', write: caption => api.patchItem('photo', { caption }) })))];
}

// Trang trí: hình dán/họa tiết trong phong thư khi mở; chạm vào thì rung nhẹ hoặc phát sáng.
function decorPanel(api, set) {
  const list = html('ul', 'cs-layer-list');
  let signature;
  let tintControls = [];
  set.add({ node: list, update(design) {
    const entries = design.items.decor?.stickers ?? [];
    const next = JSON.stringify(entries.map(entry => [entry.id, entry.stickerId, entry.effect]));
    if (next === signature) {
      for (const control of tintControls) control.update(design);
      return;
    }
    tintControls = [];
    signature = next;
    list.replaceChildren(...entries.map(entry => {
      const name = stickerName(api, entry.stickerId);
      const effect = selectControl({ label: t('cardStudio.decor.effectFor', { name }), value: entry.effect,
        options: CARD_CHOICES.decorEffect.map(value => [value, t('cardStudio.decor.effect.' + value)]),
        onChange: effect => api.patchDecor(entry.id, { effect }) });
      const find = design => design.items.decor?.stickers.find(item => item.id === entry.id);
      const tint = stickerTintControl(design => find(design)?.tint,
        value => api.patchDecor(entry.id, { tint: value }, { merge: entry.id + '.tint' }));
      const art = html('span', 'cs-decor-row__art');
      let previousTint;
      const control = { update(design) {
        const item = find(design);
        tint.update(design);
        if (art.hasChildNodes() && previousTint === item.tint) return;
        previousTint = item.tint;
        art.replaceChildren(...[renderSticker(item.stickerId, item, api.assetUrl)].filter(Boolean));
      } };
      control.update(design);
      tintControls.push(control);
      return html('li', 'cs-sticker-layer',
        html('div', 'cs-layer cs-decor-row', art, html('span', 'cs-layer__name', name), effect,
          iconButton('trash', t('cardStudio.decor.remove', { name }), () => api.removeDecor(entry.id))),
        folded('cardStudio.sticker.tint', tint.node));
    }));
    if (!entries.length) list.append(html('li', 'cs-layer cs-layer--empty', t('cardStudio.decor.empty')));
  } });
  return [section(null, html('p', 'cs-panel__lead', t('cardStudio.decor.lead', { count: CARD_LIMITS.decor })), list),
    ...stickerLibrary(api, set, 'decor', (id, assetId) => api.addDecor(id, assetId))];
}

export function stickerName(api, id) {
  const stableId = studioStickerReference(id)?.id ?? stickerById(id)?.id ?? id;
  const entry = api.catalogStickers?.find(item => item.id === stableId);
  if (entry) return entry.name[currentLocale()];
  return studioStickerReference(id) ? stableId.replaceAll('-', ' ') : t('cardStudio.sticker.' + stableId);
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

const recentStickerKey = 'momevia:card-studio:recent-stickers';
const recentStickerLimit = 24;
const recentStickerPreviewCount = 5;
const stickerCategoryCovers = Object.freeze({
  geometry: 'geometry-rounded-square',
  'media-frames': 'camera-blue-portrait',
  vintage: 'heart-stamp',
  meetup: 'coffee',
  christmas: 'pine',
  birthday: 'cake',
  graduation: 'grad-cap',
  y2k: 'disco',
  'cutout-flowers': 'cutout-sheet-77-daisy-kraft-bouquet',
  'cutout-party': 'cutout-54-pink-balloon-bunch',
  'cutout-romance': 'cutout-40-pink-metallic-heart',
  'cutout-summer': 'cutout-sheet-75-golden-sun-face',
  kawaii: 'sushi-bento-cat',
  pixel: 'pixel-burger',
  doodle: 'ink-cat-face',
  clay: 'clay-cupcake-keyring',
});

function recentStickerIds(state) {
  if (state.recentStickerIds) return state.recentStickerIds;
  try {
    const stored = JSON.parse(globalThis.localStorage.getItem(recentStickerKey) ?? '[]');
    if (Array.isArray(stored)) return [...new Set(stored.filter(id => typeof id === 'string'))].slice(0, recentStickerLimit);
  } catch { /* Dùng bộ nhớ Studio khi trình duyệt chặn lưu. */ }
  return [];
}

function stickerPicker(api, target, onPick, selected) {
  const actions = html('div', 'cs-sticker-picker__actions', ...imageUploadControls(api, 'cardStudio.stickerUpload.card',
    assetId => onPick(UPLOADED_STICKER, assetId), api.canUploadDesignMedia || target === 'insert' || target === 'decor', { iconOnly: true }),
    api.openStickerLibraryUpload ? iconButton('plus', t('cardStudio.stickerUpload.library'), api.openStickerLibraryUpload) : null);
  const available = api.catalogStickers
    ? api.catalogStickers.filter(item => item.placements.includes(target)).map(item => ({
      id: item.id, ref: item.definition.ref ?? item.id, name: item.name[currentLocale()],
      themes: item.topics, motion: item.definition.animated,
    }))
    : STICKERS.filter(item => !item.placements || item.placements.includes(target))
      .map(item => ({ ...item, ref: item.id, name: t('cardStudio.sticker.' + item.id) }));
  const topicNames = api.catalogTopics ? new Map(api.catalogTopics.map(item => [item.id, item.name[currentLocale()]])) : null;
  const themes = (api.catalogStickers ? [...new Set(available.flatMap(item => item.themes))] : STICKER_THEMES)
    .filter(theme => !topicNames || topicNames.has(theme));
  const order = ['geometry', 'media-frames', 'animated'].filter(theme => theme === 'animated' || themes.includes(theme));
  const topics = new Map([...new Set([...order, ...themes])].map(theme =>
    [theme, available.filter(item => theme === 'animated' ? item.motion : item.themes.includes(theme))])
    .filter(([, stickers]) => stickers.length));
  const filters = ['browse', 'all', ...topics.keys()];
  const themeName = theme => theme === 'browse' ? t('cardStudio.sticker.categories')
    : topicNames?.get(theme) ?? t(`cardStudio.theme.${theme}`);
  const byId = new Map(available.map(item => [item.id, item]));
  const recentStickers = () => recentStickerIds(api.state).map(id => byId.get(id)).filter(Boolean);
  let theme = filters.includes(api.state.stickerTheme) || api.state.stickerTheme === 'recent' ? api.state.stickerTheme : 'browse';
  let lastTopic = theme;
  const grid = html('div', 'cs-sticker-grid');
  const categories = html('div', 'cs-sticker-categories');
  const recentGrid = html('div', 'cs-sticker-recent__grid');
  const search = createTextControl({ type: 'search', class: 'cs-input cs-sticker-search__input' });
  search.placeholder = t('cardStudio.sticker.search');
  search.setAttribute('aria-label', t('cardStudio.sticker.search'));
  search.value = api.state.stickerQuery ?? '';
  search.addEventListener('input', () => {
    api.state.stickerQuery = search.value;
    renderGrid();
  });
  const themeChoice = selectControl({ label: t('cardStudio.sticker.theme'),
    options: filters.map(value => [value, themeName(value)]),
    value: theme,
    onChange: setTheme });
  const back = iconButton('back', t('cardStudio.sticker.backToCategories'), () => {
    search.value = api.state.stickerQuery = '';
    setTheme('browse');
    const previous = [...categories.children].find(node => node.dataset.stickerCategory === lastTopic);
    const shelfLink = lastTopic === 'all' ? allTopics : lastTopic === 'recent' && !allRecent.hidden ? allRecent : null;
    (previous ?? shelfLink ?? search).focus();
  });
  const heading = key => html('h3', 'cs-sticker-shelf__title', t(key));
  const recentTitle = heading('cardStudio.sticker.recent');
  const toolbar = html('div', 'cs-sticker-results', back, themeChoice, recentTitle);
  const openView = view => {
    setTheme(view);
    back.focus();
  };
  const allTopics = button(t('cardStudio.theme.all'), () => openView('all'), { className: 'cs-sticker-shelf__link' });
  const allRecent = button(t('cardStudio.sticker.recentAll'), () => openView('recent'), { className: 'cs-sticker-shelf__link' });
  const recent = html('div', 'cs-sticker-shelf',
    html('div', 'cs-sticker-shelf__header', heading('cardStudio.sticker.recent'), allRecent), recentGrid);
  const browse = html('div', 'cs-sticker-shelf',
    html('div', 'cs-sticker-shelf__header', heading('cardStudio.sticker.categories'), allTopics), categories);
  const empty = html('p', 'cs-panel__note cs-sticker-empty', t('cardStudio.sticker.noResult'));
  function setTheme(view) {
    if (view !== 'browse') lastTopic = view;
    theme = api.state.stickerTheme = view;
    themeChoice.value = view;
    renderGrid();
  }
  function pick({ id, ref, name }) {
    const before = api.document();
    onPick(ref);
    if (before !== api.document() || selected?.() === ref) {
      const next = [id, ...recentStickerIds(api.state).filter(item => item !== id)].slice(0, recentStickerLimit);
      api.state.recentStickerIds = next;
      try { globalThis.localStorage.setItem(recentStickerKey, JSON.stringify(next)); }
      catch { /* Studio vẫn giữ danh sách trong phiên này. */ }
      if (!browse.hidden) renderRecent();
    }
    api.planNudge?.('sticker', id, name);
  }
  function renderRecent() {
    const stickers = recentStickers();
    const active = recentGrid.contains(document.activeElement) ? document.activeElement.dataset.recentSticker : null;
    recent.hidden = stickers.length === 0;
    allRecent.hidden = stickers.length <= recentStickerPreviewCount;
    recentGrid.replaceChildren(...stickers.slice(0, recentStickerPreviewCount).map(item => {
      const tile = createButton({ class: 'cs-sticker-recent__item', title: item.name, 'aria-label': item.name,
        'data-recent-sticker': item.id, 'data-sticker-ref': item.ref }, renderSticker(item.ref, { animate: false }));
      if (selected) tile.setAttribute('aria-pressed', String(selected() === item.ref));
      tile.addEventListener('click', () => pick(item));
      if (active === item.id) queueMicrotask(() => { if (tile.isConnected) tile.focus({ preventScroll: true }); });
      return tile;
    }));
  }
  function renderGrid() {
    const query = searchable(search.value.trim());
    const browsing = theme === 'browse' && !query;
    toolbar.hidden = theme === 'browse';
    themeChoice.hidden = theme === 'recent';
    recentTitle.hidden = theme !== 'recent';
    browse.hidden = !browsing || !available.length;
    recent.hidden = true;
    grid.hidden = browsing && available.length > 0;
    if (browsing && available.length) {
      renderRecent();
      if (!categories.childElementCount) categories.append(...[...topics].map(([id, items]) => {
        const cover = items.find(item => item.id === stickerCategoryCovers[id]) ?? items[0];
        const preview = html('span', 'cs-sticker-category__preview',
          renderSticker(cover.ref, { animate: false, framePlaceholder: id === 'media-frames' }));
        const tile = createButton({ class: 'cs-sticker-category', 'data-sticker-category': id },
          preview, html('span', 'cs-sticker-category__name', themeName(id)));
        tile.addEventListener('click', () => openView(id));
        return tile;
      }));
      grid.replaceChildren();
      empty.hidden = true;
      return;
    }
    const stickers = (theme === 'recent' ? recentStickers() : topics.get(theme) ?? available)
      .filter(item => !query || searchable(item.name).includes(query) || item.id.includes(query));
    empty.hidden = stickers.length > 0;
    const selectedId = selected?.();
    grid.replaceChildren(...stickers.map(sticker => {
      const { ref, id, name } = sticker;
      const node = html('button', 'cs-sticker-tile', renderSticker(ref), html('span', 'cs-sticker-tile__name', name));
      node.type = 'button';
      node.dataset.sticker = id;
      node.dataset.stickerRef = ref;
      if (selected) node.setAttribute('aria-pressed', String(selectedId === ref));
      node.title = name;
      if (api.planLocked('sticker', id)) {
        node.classList.add('is-plan-locked');
        node.append(planBadge());
      }
      node.addEventListener('click', () => pick(sticker));
      return node;
    }));
  }
  renderGrid();
  const node = section(null, html('div', 'cs-sticker-picker__toolbar',
    html('div', 'cs-sticker-search', icon('search', 17), search), actions.childElementCount ? actions : null),
    api.cardPlan()?.settings.lockedStickers.length ? planNote(api, 'cardStudio.plan.stickersNote') : null,
    toolbar, recent, browse, grid, empty);
  node.classList.add('cs-section--sticker-picker');
  return { node, update() {
    if (!selected) return;
    const id = selected();
    for (const list of [grid, recentGrid]) {
      list.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
      if (id) list.querySelector(`[data-sticker-ref="${CSS.escape(id)}"]`)?.setAttribute('aria-pressed', 'true');
    }
  } };
}

function stickerLibrary(api, set, target, onPick = (id, assetId) => api.addSticker(id, target, assetId)) {
  return [stickerPicker(api, target, onPick).node,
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
      const key = JSON.stringify([id, design.items.sticker?.assetId, design.items.sticker?.tint]);
      if (key === previous) return;
      previous = key;
      current.replaceChildren(...(id ? [renderSticker(id, design.items.sticker, api.assetUrl), html('span', '', stickerName(api, id)), remove].filter(Boolean)
        : [html('span', '', t('cardStudio.packet.noSticker'))]));
    } }),
    itemSetting(set, 'sticker', stickerTintControl(design => design.items.sticker?.tint,
      value => api.patchItem('sticker', { tint: value }, { merge: 'sticker.tint' }))),
    itemSetting(set, 'sticker', slider({ label: t('cardStudio.packet.stickerSize'),
      min: STICKER_ITEM_LIMITS.minSize, max: STICKER_ITEM_LIMITS.maxSize,
      read: design => design.items.sticker?.size ?? 100, format: size => size + '%',
      write: size => api.patchItem('sticker', { size }, { merge: 'sticker.size' }) })),
    itemSetting(set, 'sticker', textInput({ label: t('cardStudio.packet.stickerNote'),
      max: STICKER_ITEM_LIMITS.note, multiline: true, read: design => design.items.sticker?.note ?? '',
      write: note => api.patchItem('sticker', { note }, { merge: 'sticker.note' }) })),
    itemSetting(set, 'sticker', toggle({ label: t('cardStudio.sticker.animate'), read: design => design.items.sticker?.animate ?? Boolean(stickerById(design.items.sticker?.stickerId)?.motion),
      write: animate => api.patchItem('sticker', { animate }) })),
    itemSetting(set, 'sticker', toggle({ label: t('cardStudio.sticker.flipX'),
      read: design => design.items.sticker?.flipX ?? false, write: flipX => api.patchItem('sticker', { flipX }) }))),
    set.add(stickerPicker(api, 'insert', (stickerId, assetId) => api.setItem('sticker', { kind: 'sticker', stickerId, ...(assetId ? { assetId } : {}) }), () => stickerIdOf(api.design())))];
}

function itemSetting(set, kind, control) {
  return set.add({ node: control.node, update(design) {
    control.node.hidden = !design.items[kind];
    control.update(design);
  } });
}

// Video: cùng bố cục với Ảnh: tải từ máy hoặc quay bằng camera. Máy chủ chưa nhận video thì nút hiện nhưng khoá, kèm thông báo sắp có.
function videoPanel(api, set) {
  const lead = html('p', 'cs-panel__lead', t('cardStudio.videoItem.lead'));
  const blank = button(t('cardStudio.videoItem.blank'), () => api.setItem('video', { kind: 'video', empty: true }));
  if (!api.canUploadVideo) {
    const locked = (label, iconName) => {
      const node = button(t(label), () => {}, { icon: icon(iconName, 16) });
      node.disabled = true;
      return node;
    };
    const remove = api.design().items.video ? button(t('cardStudio.packet.remove'), () => { api.setItem('video', null); api.refreshPanel(); }, { icon: icon('trash', 16) }) : null;
    return [section(null, lead, blank,
      html('div', 'cs-button-row', locked('cardStudio.videoItem.upload', 'upload'), locked('cardStudio.camera.recordVideo', 'video'), remove),
      html('p', 'cs-soon', html('strong', '', t('cardStudio.videoItem.soonTitle')), ' ', t('cardStudio.videoItem.soon')))];
  }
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
  return [section(null, lead, blank,
    attachControl(api, set, 'video', 'video/webm,.webm', 'cardStudio.videoItem.upload',
      item => t(item?.empty ? 'cardStudio.videoItem.noClip' : item ? 'cardStudio.tf.videoReady' : 'cardStudio.tf.videoEmpty'),
      [canRecordVideo() ? cameraButton(api, 'video', 'video', 'cardStudio.camera.recordVideo', 'video') : null]),
    set.add({ node: html('div', 'cs-section', cover, input, poster), update(design) {
      cover.hidden = !design.items.video;
      const id = design.items.video?.posterId;
      poster.hidden = !id;
      if (id) poster.src = api.assetUrl(id);
      else poster.removeAttribute('src');
    } }))];
}

// Thứ tự lớp của các vật phẩm khi mở phong thư. Danh sách đọc từ trên xuống: dòng đầu nằm trên cùng.
const ORDER_ICONS = { paper: 'card', card: 'card', record: 'sound', photo: 'photos', video: 'video', sticker: 'stickers', gift: 'gift', countdown: 'countdown' };

function itemOrderName({ kind, item }) {
  if (kind === 'decor') return t('cardStudio.sticker.' + item.stickerId);
  // Thẻ nội dung mang đúng tên ô chọn mục phía trên để người gửi nhận ra ngay.
  return t({ paper: 'cardStudio.tf.section.loose-paper', card: 'cardStudio.tf.section.card-item', record: 'cardStudio.packet.record', photo: 'cardStudio.itemOrder.photo',
    video: 'cardStudio.tab.video', sticker: 'cardStudio.packet.sticker', gift: 'cardStudio.packet.gift', countdown: 'cardStudio.tf.section.countdown' }[kind]);
}

// Kéo-thả trong danh sách: dòng đang kéo đi theo con trỏ, các dòng khác trượt nhường chỗ; thả ra mới lưu.
// Chuột kéo được cả dòng (kể cả tên vật phẩm); cảm ứng kéo bằng tay nắm để vẫn cuộn bảng được. Nút mũi tên giữ cho bàn phím.
function sortableRows(list, onDrop) {
  let drag = null;
  // Vừa kéo xong thì bỏ cú click đi kèm, để thả lên tên vật phẩm không mở bảng sửa.
  let swallowClick = false;
  list.addEventListener('click', event => {
    if (!swallowClick) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  const slide = mutate => {
    const rows = [...list.children].filter(row => row !== drag.row);
    const before = new Map(rows.map(row => [row, row.getBoundingClientRect().top]));
    mutate();
    for (const row of rows) {
      const delta = before.get(row) - row.getBoundingClientRect().top;
      if (delta && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
        row.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
    }
  };
  const finish = commit => {
    if (!drag) return;
    const { row, moved, order } = drag;
    drag = null;
    row.style.removeProperty('transform');
    row.classList.remove('is-dragging');
    list.classList.remove('is-sorting');
    const next = [...list.children].map(node => node.dataset.itemKey);
    if (moved) {
      swallowClick = true;
      setTimeout(() => { swallowClick = false; });
    }
    if (moved && commit && next.join() !== order.join()) onDrop(next);
    else if (moved) onDrop(null);
  };
  list.addEventListener('pointerdown', event => {
    const row = event.target.closest('.cs-item-order__row');
    if (!row || drag?.moved || event.button !== 0 || event.target.closest('.cs-icon-button')) return;
    if (!list.classList.contains('is-sortable')) return;
    if (event.pointerType !== 'mouse' && !event.target.closest('.cs-item-order__grip')) return;
    event.preventDefault();
    const box = row.getBoundingClientRect();
    drag = { row, id: event.pointerId, startY: event.clientY, grab: event.clientY - box.top, moved: false,
      order: [...list.children].map(node => node.dataset.itemKey) };
  });
  list.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved && Math.abs(event.clientY - drag.startY) < 4) return;
    if (!drag.moved) {
      drag.moved = true;
      // Chỉ giữ con trỏ khi đã thật sự kéo, để một cú bấm thường vẫn tới nút tên vật phẩm.
      // Giữ ở cả danh sách: dòng được chuyển chỗ trong DOM khi kéo sẽ làm mất capture nếu giữ ở dòng.
      list.setPointerCapture(event.pointerId);
      drag.row.classList.add('is-dragging');
      list.classList.add('is-sorting');
    }
    // So theo vị trí bố cục (offsetTop), không theo hình đang trượt, để thứ tự không nhảy qua lại.
    const pointer = event.clientY - list.getBoundingClientRect().top;
    const after = [...list.children].filter(row => row !== drag.row)
      .find(row => pointer < row.offsetTop + row.offsetHeight / 2) ?? null;
    if (after !== drag.row.nextElementSibling) slide(() => list.insertBefore(drag.row, after));
    const top = pointer - drag.grab;
    drag.row.style.transform = `translateY(${top - drag.row.offsetTop}px)`;
  });
  list.addEventListener('pointerup', event => { if (drag?.id === event.pointerId) finish(true); });
  list.addEventListener('pointercancel', event => { if (drag?.id === event.pointerId) finish(false); });
  list.addEventListener('lostpointercapture', () => finish(true));
}

// Đang kèm: liệt kê vật phẩm trong phong thư và sắp thứ tự lớp ngay tại đây.
// Bấm tên để mở bảng sửa vật phẩm; kéo thả hoặc bấm mũi tên để đổi lớp; thùng rác để bỏ vật phẩm.
function itemsPanel(api, set) {
  const list = html('ol', 'cs-layer-list cs-item-order');
  const lead = html('p', 'cs-panel__lead', t('cardStudio.itemOrder.lead'));
  const empty = html('p', 'cs-panel__note', t('cardStudio.itemOrder.empty'));
  let refocus = null;
  // keys: thứ tự từ dưới cùng lên trên cùng.
  const commit = keys => api.update(design => setEnvelopeLayers(design, keys), t('cardStudio.itemOrder.history'));
  const move = (key, step) => {
    const keys = envelopeLayers(api.design()).map(entry => entry.key);
    const index = keys.indexOf(key);
    const target = index + step;
    if (index < 0 || target < 0 || target >= keys.length) return;
    [keys[index], keys[target]] = [keys[target], keys[index]];
    commit(keys);
  };
  const arrow = (name, label, onClick, disabled) => {
    const node = iconButton(name, label, onClick);
    node.classList.add('cs-item-order__move');
    node.disabled = disabled;
    return node;
  };
  const remove = entry => (entry.kind === 'decor' ? api.removeDecor(entry.item.id) : api.setItem(entry.kind, null));
  const render = design => {
    // Danh sách hiển thị từ trên cùng xuống dưới cùng; "lên trước" = lên một lớp.
    const layers = envelopeLayers(design).reverse();
    const sortable = layers.length > 1;
    empty.hidden = layers.length > 0;
    lead.hidden = !sortable;
    list.hidden = !layers.length;
    list.classList.toggle('is-sortable', sortable);
    list.replaceChildren(...layers.map((entry, index) => {
      const name = itemOrderName(entry);
      const art = entry.kind === 'decor' ? renderSticker(entry.item.stickerId, entry.item, api.assetUrl) : icon(ORDER_ICONS[entry.kind], 18);
      const badge = !sortable ? '' : index === 0 ? t('cardStudio.itemOrder.top') : index === layers.length - 1 ? t('cardStudio.itemOrder.bottom') : '';
      const grip = sortable ? html('span', 'cs-item-order__grip', icon('grip', 18)) : null;
      if (grip) {
        grip.title = t('cardStudio.itemOrder.drag');
        grip.setAttribute('aria-hidden', 'true');
      }
      const open = createButton({ class: 'cs-item-order__open' }, html('span', 'cs-layer__name', name),
        badge ? html('small', 'cs-item-order__badge', badge) : null);
      open.addEventListener('click', () => api.showTab(entry.kind === 'decor' ? 'decor' : itemSections[entry.kind]));
      const row = html('li', 'cs-layer cs-item-order__row', grip,
        html('span', 'cs-item-order__art', art), open,
        sortable ? arrow('up', t('cardStudio.itemOrder.forward', { name }), () => {
          refocus = [entry.key, 'up'];
          move(entry.key, 1);
        }, index === 0) : null,
        sortable ? arrow('down', t('cardStudio.itemOrder.backward', { name }), () => {
          refocus = [entry.key, 'down'];
          move(entry.key, -1);
        }, index === layers.length - 1) : null,
        iconButton('trash', t('cardStudio.itemOrder.remove', { name }), () => remove(entry)));
      row.dataset.itemKey = entry.key;
      return row;
    }));
    if (refocus) {
      const [key, direction] = refocus;
      refocus = null;
      const buttons = [...list.querySelectorAll(`[data-item-key="${key}"] .cs-item-order__move`)];
      // Đã lên trên cùng (hoặc xuống dưới cùng): chuyển focus sang nút còn bấm được.
      (direction === 'up' ? [buttons[0], buttons[1]] : [buttons[1], buttons[0]]).find(button => button && !button.disabled)?.focus();
    }
  };
  // Thả ra: lưu thứ tự mới; thả về chỗ cũ hoặc huỷ kéo thì dựng lại danh sách như trước.
  sortableRows(list, keys => (keys ? commit([...keys].reverse()) : render(api.design())));
  set.add({ node: list, update: render });
  return [section(null, lead, list, empty)];
}

function backgroundPanel(api, set) {
  const label = t('cardStudio.history.background');
  const write = key => value => api.update(design => { design.background[key] = value; }, label, { merge: `background.${key}` });
  const template = cardTemplate(api.design().templateId);
  return [section(null,
    html('p', 'cs-panel__lead', t('cardStudio.background.lead')),
    set.add(choices({ label: t('cardStudio.background.kind'), columns: 3, options: api.resourceOptions('background', CARD_CHOICES.background.map(value => [value, t(`cardStudio.option.background.${value}`), patternArt(value)])),
      read: design => design.background.kind, write: write('kind') })),
    set.add(swatches({ label: t('cardStudio.background.color'), colors: palette(template?.background.color), custom: t('cardStudio.color.custom'), read: design => design.background.color, write: write('color') })),
    set.add(gradientControls(design => design.background.gradient, write('gradient'))),
    set.add(swatches({ label: t('cardStudio.background.accent'), colors: palette(template?.background.accent), custom: t('cardStudio.color.custom'), read: design => design.background.accent, write: write('accent') })))];
}

function effectsPanel(api, set) {
  const label = t('cardStudio.history.effects');
  const write = (field, key) => value => api.update(design => {
    design.backgroundEffect ??= cardBackgroundEffect(design);
    const opening = cardOpeningEffects(design);
    design.openEffect.kind = opening[0] ?? 'none';
    if (field === 'openEffect' && key === 'kind') {
      design.openEffect.kind = value;
      delete design.openEffect.kinds;
    } else if (key === 'kinds') {
      const kinds = design.backgroundEffect.kinds;
      design.backgroundEffect.kinds = kinds.includes(value) ? kinds.filter(kind => kind !== value) : [...kinds, value];
    } else design[field][key] = value;
  }, label, key === 'intensity' ? { merge: field + '.intensity' } : {});
  const options = (kinds, ambient = false) => api.resourceOptions('effect', option('effect', kinds).map(([kind, name]) =>
    [kind, ambient && kind === 'petals' ? t('cardStudio.effects.fallingPetals') : name, effectThumbnail(kind, ambient)]));
  // Cường độ lưu trong khoảng [1, 3] (thiệp cũ: 1, 2, 3); thanh kéo hiện liên tục 0–100%.
  const toPercent = value => Math.round((value - 1) * 50);
  const opening = design => cardOpeningEffects(design)[0] ?? 'none';
  const intensity = (field, read) => {
    const format = percent => percent ? `${percent}%` : t('cardStudio.effects.lightest');
    const control = slider({ label: t('cardStudio.effects.intensity'), min: 0, max: 100,
      read: design => toPercent(read(design)), write: percent => write(field, 'intensity')(1 + percent / 50), format });
    const input = control.node.querySelector('input');
    const isOpening = field === 'openEffect';
    if (isOpening) input.addEventListener('change', api.previewOpening);
    return set.add({ node: control.node, update(design) {
      control.update(design);
      control.node.hidden = isOpening && ['none', 'tear-strip'].includes(opening(design));
      input.setAttribute('aria-valuetext', format(toPercent(read(design))));
    } });
  };
  const entryPage = design => design.mode === 'invitation' ? 'main' : design.items.card.pageId ?? cardPages(design)[0].id;
  const addText = createButton({ class: 'cs-effect-help__action' }, t('cardStudio.effects.addText'));
  addText.addEventListener('click', () => api.selectPage(entryPage(api.design())));
  const help = html('div', 'cs-effect-help', html('span', '', t('cardStudio.effects.inkHint')), addText);
  const riseHint = html('div', 'cs-effect-help', t('cardStudio.effects.riseHint'));
  const selectOpening = write('openEffect', 'kind');
  const background = choices({ label: t('cardStudio.effects.background'), multiple: true, columns: 2,
    options: options(AMBIENT_EFFECTS, true), read: design => cardBackgroundEffect(design).kinds,
    write: write('backgroundEffect', 'kinds') });
  background.node.classList.add('cs-ambient-options');
  const count = html('span', 'cs-ambient-options__count');
  const clear = createButton({ class: 'cs-ambient-options__clear' }, t('cardStudio.effects.clear'));
  clear.addEventListener('click', () => api.update(design => {
    design.backgroundEffect = { ...cardBackgroundEffect(design), kinds: [] };
  }, label));
  const heading = background.node.querySelector('.cs-field__label');
  heading.append(count);
  heading.after(set.add({ node: clear, update(design) {
    const total = cardBackgroundEffect(design).kinds.length;
    count.textContent = String(total);
    clear.disabled = !total;
  } }));
  return [html('div', 'cs-effects',
    api.cardPlan()?.settings.lockedEffects.length ? planNote(api, 'cardStudio.plan.effectsNote') : null,
    section(null,
      set.add(markPlanChoices(choiceMenu({ label: t('cardStudio.effects.opening'), options: options(OPENING_EFFECTS),
        read: opening, write: value => { if (opening(api.design()) !== value) selectOpening(value); } }), api, 'effect')),
      set.add({ node: help, update(design) {
        help.hidden = opening(design) !== 'ink-reveal' || pageViewCard(design, entryPage(design)).elements
          .some(item => item.type === 'text' && !item.hidden && api.text(item)?.trim());
      } }),
      set.add({ node: riseHint, update(design) { riseHint.hidden = opening(design) !== 'rise-spin'; } }),
      intensity('openEffect', design => design.openEffect.intensity),
      set.add(toggle({ label: t('cardStudio.effects.sound'), read: design => design.openEffect.sound, write: write('openEffect', 'sound') }))),
    section(null,
      set.add(background),
      intensity('backgroundEffect', design => cardBackgroundEffect(design).intensity)))];
}

function loosePaperPanel(api, set) {
  const edit = button(t('cardStudio.paper.edit'), () => api.selectPage(PAPER_ITEM_ID), { icon: icon('content', 18) });
  const add = button(t('cardStudio.paper.add'), () => {
    const style = structuredClone(api.document().cardStudio.card);
    delete style.ink;
    api.setItem('paper', { kind: 'paper', card: { ...style, elements: [] } });
    if (api.document().cardStudio.items.paper) api.selectPage(PAPER_ITEM_ID);
  }, { icon: icon('plus', 18) });
  const remove = button(t('cardStudio.paper.remove'), () => api.setItem('paper', null), { icon: icon('trash', 18) });
  return [set.add({ node: section(t('cardStudio.tf.section.loose-paper'), add, edit, remove), update(design) {
    add.hidden = Boolean(design.items.paper);
    edit.hidden = remove.hidden = !design.items.paper;
  } })];
}

function countdownPanel(api, set) {
  const timer = design => design.items.countdown;
  const setting = control => itemSetting(set, 'countdown', control);
  const write = key => value => api.patchItem('countdown', { [key]: value }, { merge: 'countdown.' + key });
  const when = textInput({ label: t('cardStudio.timer.target'), type: 'datetime-local', read: design => timer(design)?.dateTime,
    write: dateTime => {
      const valid = Number.isFinite(countdownTarget({ ...timer(api.design()), dateTime }));
      invalid.hidden = valid;
      when.input.setAttribute('aria-invalid', String(!valid));
      if (valid) write('dateTime')(dateTime);
    } });
  const invalid = html('span', 'cs-field__hint is-error', t('cardStudio.timer.invalid'));
  invalid.hidden = true;
  invalid.setAttribute('role', 'alert');
  when.node.append(invalid);
  when.input.required = true;
  when.input.addEventListener('blur', () => {
    when.update(api.design());
    invalid.hidden = true;
    when.input.removeAttribute('aria-invalid');
  });
  const colors = (key, label, fallback) => setting(swatches({ label, colors: palette(fallback), custom: t('cardStudio.color.custom'),
    read: design => timer(design)?.[key] ?? fallback, write: write(key) }));
  return [section(t('cardStudio.tf.section.countdown'),
    set.add(toggle({ label: t('cardStudio.timer.enable'), read: timer,
      write: enabled => api.setItem('countdown', enabled ? createCountdown() : null) })),
    setting(when),
    setting(dropdown({ label: t('cardStudio.timer.offset'), options: COUNTDOWN_OFFSETS.map(value => [value, 'UTC' + value]),
      read: design => timer(design)?.offset ?? '+07:00', write: write('offset') })),
    setting(textInput({ label: t('cardStudio.timer.title'), max: 100, placeholder: t('cardStudio.timer.defaultTitle'),
      read: design => timer(design)?.title, write: write('title') })),
    setting(textInput({ label: t('cardStudio.timer.message'), max: 400, multiline: true, placeholder: t('cardStudio.timer.arrived'),
      read: design => timer(design)?.message, write: write('message') })),
    setting(fontControl(api, design => timer(design)?.font ?? 'sans', font => api.patchItem('countdown', { font }))),
    colors('color', t('cardStudio.text.color'), '#582137'),
    colors('paper', t('cardStudio.timer.paper'), '#fff3e3'))];
}

// Hộp quà: người nhận chạm để mở nắp, bên trong là Random Gift (cùng cách soạn với Random Gift trên thiệp)
// để quay nhận một món quà bất ngờ; lời nhắn hiện sau khi trúng quà.
function giftPanel(api, set) {
  const gift = design => design.items.gift;
  const draw = html('div', 'cs-gift-draw', ...randomGiftPanel(giftBoxPrizes(api), api, set));
  // Hộp quà cũ có ảnh bên trong: vẫn gỡ được ảnh đó.
  const clear = button(t('cardStudio.gift.removePhoto'), () => api.clearGiftPhoto(), { icon: icon('trash', 16) });
  return [section(t('cardStudio.packet.gift'), html('p', 'cs-panel__lead', t('cardStudio.gift.lead')),
    set.add(toggle({ label: t('cardStudio.gift.enable'), read: gift,
      write: value => api.setItem('gift', value ? { kind: 'gift', color: '#c8243f', ribbon: '#f6d56b', mode: GIFT_BOX_MODE, prizes: [] } : null) })),
    itemSetting(set, 'gift', swatches({ label: t('cardStudio.gift.color'), colors: palette('#c8243f'), custom: t('cardStudio.color.custom'),
      read: design => gift(design)?.color ?? '#c8243f', write: color => api.patchItem('gift', { color }) })),
    itemSetting(set, 'gift', swatches({ label: t('cardStudio.gift.ribbon'), colors: palette('#f6d56b'), custom: t('cardStudio.color.custom'),
      read: design => gift(design)?.ribbon ?? '#f6d56b', write: ribbon => api.patchItem('gift', { ribbon }) })),
    itemSetting(set, 'gift', textInput({ label: t('cardStudio.gift.title'), max: 100, read: design => gift(design)?.title ?? '',
      write: title => api.patchItem('gift', { title }, { merge: 'gift.title' }) }))),
    set.add({ node: draw, update(design) { draw.hidden = !gift(design); } }),
    section(null,
      itemSetting(set, 'gift', textInput({ label: t('cardStudio.gift.message'), max: 600, multiline: true, read: design => gift(design)?.message ?? '',
        write: message => api.patchItem('gift', { message }, { merge: 'gift.message' }) })),
      set.add({ node: clear, update(design) { clear.hidden = !gift(design)?.assetId; } }))];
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

// Ba cách ghi tên người nhận. Danh sách đọc file XLSX/CSV ngay trên máy, chỉ gửi số dòng và tên lên máy chủ.
function recipientModes(api, set) {
  const mode = () => api.document().personalization?.mode ?? 'manual';
  const file = html('input', '');
  file.type = 'file';
  file.hidden = true;
  file.accept = '.xlsx,.csv';
  const control = choices({ label: t('cardStudio.recipients.label'), columns: 3, read: mode,
    options: ['manual', 'self', 'list'].map(value => [value, t('cardStudio.recipients.' + value)]),
    write(value) {
      if (value !== 'list') api.setRecipientMode(value);
      else if (mode() !== 'list') file.click();
    } });
  if (api.cardPlan()) control.node.querySelector('.cs-choice[data-value="list"]')?.append(planBadge());
  const hint = html('p', 'cs-panel__note cs-recipient-hint');
  const errors = html('ul', 'cs-recipient-errors');
  errors.setAttribute('role', 'alert');
  const preview = html('ol', 'cs-recipient-preview');
  const upload = button(t('cardStudio.recipients.upload'), () => file.click(), { icon: icon('upload', 16) });
  const sample = html('a', 'cs-button cs-recipient-sample', t('cardStudio.recipients.sample'));
  sample.href = '/assets/recipient-plan-template.csv';
  sample.download = 'momevia-nguoi-nhan.csv';
  const tools = html('div', 'cs-button-row cs-recipient-tools', upload, sample);
  file.addEventListener('change', async () => {
    const chosen = file.files[0];
    file.value = '';
    if (!chosen) return;
    errors.replaceChildren();
    upload.disabled = true;
    try {
      const result = await readRecipientFile(chosen);
      if (result.errors.length) {
        errors.replaceChildren(...result.errors.slice(0, 5).map(item => html('li', '', t('cardStudio.recipients.rowError', { row: item.row, message: t(item.key) }))));
        return;
      }
      api.setRecipientMode('list', result.names);
    } catch (error) {
      errors.replaceChildren(html('li', '', t(/^recipient\./.test(error.message) ? error.message : 'recipient.error.file')));
    } finally { upload.disabled = false; }
  });
  return [file, set.add(control), set.add({ node: html('div', 'cs-recipient-mode', hint, tools, preview, errors), update() {
    const current = mode();
    const plan = api.cardPlan();
    const names = current === 'list' ? api.document().personalization.names ?? [] : [];
    tools.hidden = current !== 'list';
    hint.hidden = current === 'manual';
    hint.textContent = current === 'list' ? t('cardStudio.recipients.listCount', { count: names.length })
      : current === 'self' ? t('cardStudio.recipients.selfPreview') : '';
    if (current === 'self' && plan) hint.textContent += ' ' + t('cardStudio.recipients.selfFree', { count: plan.settings.freeSelfRecipients });
    if (current === 'list' && plan) hint.textContent += ' ' + t('cardStudio.recipients.listPlan', {
      count: plan.settings.baseRecipients, price: { format: 'currency', value: plan.settings.basePriceVnd } });
    preview.replaceChildren(...names.slice(0, 8).map(item => html('li', '', item.name)));
    preview.hidden = !names.length;
    if (names.length > 8) preview.append(html('li', 'cs-recipient-preview__more', t('cardStudio.recipients.more', { count: names.length - 8 })));
  } })];
}

// Phản hồi theo loại thiệp: thiệp chúc nhận tên và lời nhắn; thiệp mời thêm xác nhận tham dự (RSVP).
function replyPanel(api, set) {
  const invitation = api.design().mode === 'invitation';
  const enabled = design => api.publishedReply ?? (invitation ? cardRsvpEnabled(design) : Boolean(design.event?.reply));
  const reply = section(null, api.publishedReply != null
    ? html('p', 'cs-panel__note', t(api.publishedReply ? 'editor.access.replyOn' : 'editor.access.replyOff'))
    : set.add(toggle({
    label: t('cardStudio.replyCard.enable'),
    read: enabled,
    write: value => api.update(design => {
      if (invitation) design.replyCard = { ...design.replyCard, enabled: value };
      else design.event = { ...design.event, reply: value };
    }, t('cardStudio.history.event')),
  })));
  const changeReply = key => value => api.update(design => {
    design.replyCard ??= {};
    if (value) design.replyCard[key] = value;
    else delete design.replyCard[key];
  }, t('cardStudio.history.event'), { merge: 'replyCard.' + key });
  const fields = REPLY_COPY.filter(key => invitation || !['attending', 'declined', 'tentative'].includes(key));
  const copy = folded('cardStudio.replyCard.copy', ...fields.map(key => set.add(textInput({
    label: t('cardStudio.replyCard.' + key), max: key === 'intro' ? 300 : 80, multiline: key === 'intro',
    read: design => design.replyCard?.[key] ?? '', write: changeReply(key),
  }))));
  const appearance = folded('cardStudio.replyCard.appearance',
    partFontPanel(api, set, 'reply', design => design.replyCard,
      mutate => api.update(design => mutate(design.replyCard ??= {}), t('cardStudio.history.event'))),
    ...['paper', 'ink', 'accent'].map(key => set.add(swatches({
      label: t('cardStudio.replyCard.' + key), colors: palette(), custom: t('cardStudio.color.custom'),
      read: design => design.replyCard?.[key], write: changeReply(key),
    }))),
    ...Object.entries(REPLY_APPEARANCE).map(([key, values]) => set.add(dropdown({
      label: t('cardStudio.replyCard.' + key),
      options: [
        ...(key === 'icon' ? [] : [['', t('cardStudio.replyCard.inherit')]]),
        ...values.map(value => [value, t('cardStudio.replyCard.option.' + value)]),
      ],
      read: design => design.replyCard?.[key] ?? (key === 'icon' ? values[0] : ''), write: changeReply(key),
    }))),
    button(t('cardStudio.replyCard.inherit'), () => api.update(design => {
      if (!design.replyCard) return;
      for (const key of ['font', 'partFonts', 'paper', 'ink', 'accent', ...Object.keys(REPLY_APPEARANCE)]) delete design.replyCard[key];
    }, t('cardStudio.history.event'))));
  const note = html('p', 'cs-panel__note', t('cardStudio.replyCard.dateRequired'));
  const customization = html('div', '', copy, appearance);
  return [reply, set.add({ node: note, update(design) {
    note.hidden = !invitation || !enabled(design) || Boolean(design.event?.date && design.event?.time);
  } }), set.add({ node: customization, update(design) {
    customization.hidden = !enabled(design);
  } })];
}

// Chữ mẫu chỉ gắn font khi dòng hiện ra trong bảng: mở tab Font chữ không tải cùng lúc cả 62 font (khoảng 2,8MB).
// Chữ mẫu ẩn tới khi font tải xong để không nháy từ font mặc định sang font thật.
function showFontSample(node) {
  const font = CARD_FONTS[node.dataset.font];
  node.style.fontFamily = font.family;
  node.style.fontStyle = font.style;
  const ready = () => node.classList.add('is-ready');
  const fonts = node.ownerDocument.fonts;
  if (!fonts) return ready();
  fonts.load(`${font.style} 22px ${font.family}`, node.textContent).then(ready, ready);
}
let fontSampleObserver = null;
function lazyFontSample(node) {
  if (typeof IntersectionObserver !== 'function') return showFontSample(node);
  fontSampleObserver ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      fontSampleObserver.unobserve(entry.target);
      showFontSample(entry.target);
    }
  }, { rootMargin: '120px 0px' });
  fontSampleObserver.observe(node);
}

// Trang trắng của Nội dung chi tiết: giấy, chữ, hình dán và các phần tử cố định (lịch, ngày giờ, đếm ngược, bản đồ).
function customPagePanel(api, set) {
  const id = api.pageId();
  const add = kind => () => api.addElement(kind);
  const custom = design => cardPages(design).filter(page => page.id !== 'main');
  const title = textInput({ label: t('cardStudio.tf.pageTitle'), max: 80, placeholder: t('cardStudio.page.titleHint'),
    read: design => cardPages(design).find(page => page.id === id)?.title ?? '', write: value => api.renamePage(id, value) });
  const up = iconButton('up', t('cardStudio.tf.earlier'), () => api.moveDetailPage(id, -1));
  const down = iconButton('down', t('cardStudio.tf.later'), () => api.moveDetailPage(id, 1));
  const duplicate = iconButton('copy', t('cardStudio.tf.duplicate'), () => api.duplicateDetailPage(id));
  const remove = iconButton('trash', t('cardStudio.page.remove'), () => api.removeDetailPage(id));
  const back = html('div', 'cs-button-row cs-page-jump',
    button(t('cardStudio.page.all'), () => api.showDetailPages(), { icon: icon('back', 16) }),
    button(t('cardStudio.page.main'), () => api.showTab('card'), { icon: icon('card', 16) }));
  const theme = choiceMenu({ label: t('cardStudio.page.palette'),
    options: [['main', t('cardStudio.page.original'), icon('card', 18)], ...Object.entries(detailPalettes).map(([key, tone]) => {
      const sample = html('span', 'cs-detail-sample');
      sample.style.background = `linear-gradient(120deg, ${tone.petal} 38%, ${tone.gold} 38% 62%, ${tone.leaf} 62%)`;
      return [key, t('cardStudio.page.palette.' + key), sample];
    })],
    read: design => cardPages(design).find(page => page.id === id)?.detailTheme ?? 'main',
    write: value => api.update(design => {
      const page = cardPages(design).find(entry => entry.id === id);
      page.detailTheme = value;
      if (value === 'main') {
        delete page.patternOverride;
        delete page.borderOverride;
      }
    }, t('cardStudio.history.card')),
  });
  theme.node.classList.add('cs-detail-palette');
  const utilities = ['calendar', 'countdown', 'dateTime', 'save-date', 'map', 'schedule', 'album', 'rsvp'];
  const symbols = { calendar: 'event', countdown: 'countdown', dateTime: 'clock', map: 'map', schedule: 'details',
    album: 'photos', rsvp: 'reply', 'save-date': 'save', randomGift: 'gift', 'grade-stamp': 'stamp',
    'ribbon-diploma': 'diploma', 'four-choice-quiz': 'question', 'peel-letter': 'envelope',
    'tear-ticket': 'ticket', 'university-diary': 'book', 'film-album': 'camera' };
  const utilityButtons = kinds => html('div', 'cs-page-tools', ...kinds.map(kind => {
    const label = kind === 'randomGift' ? t('cardStudio.element.randomGift') : t('cardStudio.tf.utility.' + kind);
    const node = button(label, add(kind), { icon: icon(symbols[kind], 18) });
    node.dataset.addUtility = kind;
    return node;
  }));
  function pageFold(symbol, key, ...children) {
    const fold = folded(key, ...children);
    const summary = fold.querySelector('summary');
    summary.prepend(icon(symbol, 18));
    if (key === 'cardStudio.card.layers') {
      const count = html('span', 'cs-page-layer-count');
      summary.append(set.add({ node: count, update(design) {
        count.textContent = String(design.card.elements.length);
      } }));
    }
    // Chỉ cuộn khi người dùng mở mục, giữ vị trí cũ khi trở về từ bảng thuộc tính.
    summary.addEventListener('click', () => requestAnimationFrame(() => {
      const body = fold.closest('.cs-panel__body');
      if (!fold.open || !body?.isConnected) return;
      const bounds = body.getBoundingClientRect();
      const box = fold.getBoundingClientRect();
      const scroll = Math.min(box.top - bounds.top, box.bottom - bounds.bottom);
      if (scroll > 0) body.scrollTop += scroll;
    }));
    return fold;
  }
  const settings = pageFold('sliders', 'cardStudio.content.pageSettings', set.add(title), ...paperControls(api, set),
    set.add({ node: html('div', 'cs-button-row', up, down, duplicate, remove), update(design) {
      const pages = custom(design);
      const index = pages.findIndex(page => page.id === id);
      up.disabled = index <= 0;
      down.disabled = index >= pages.length - 1;
      duplicate.disabled = cardPages(design).length >= CARD_LIMITS.pages;
    } }),
    html('p', 'cs-panel__note', t('cardStudio.page.paper')),
    set.add(dropdown({
      label: t('cardStudio.envelope.pattern'),
      options: [['', t('cardStudio.replyCard.inherit')], ...api.resourceOptions('pattern',
        CARD_CHOICES.pattern.map(value => [value, t('cardStudio.option.pattern.' + value)]))],
      read: design => cardPages(design).find(page => page.id === id)?.patternOverride ?? '',
      write: value => api.update(design => {
        const page = cardPages(design).find(entry => entry.id === id);
        if (!page) return;
        if (value) page.patternOverride = value;
        else delete page.patternOverride;
      }, t('cardStudio.history.card')),
    })),
    set.add(dropdown({
      label: t('cardStudio.card.border'),
      options: [['', t('cardStudio.replyCard.inherit')], ...option('border', CARD_CHOICES.cardBorder)],
      read: design => cardPages(design).find(page => page.id === id)?.borderOverride ?? '',
      write: value => api.update(design => {
        const page = cardPages(design).find(entry => entry.id === id);
        if (!page) return;
        if (value) page.borderOverride = value;
        else delete page.borderOverride;
      }, t('cardStudio.history.card')),
    })),
  );
  return [
    back,
    transitionTools(api, set),
    set.add(theme),
    section(t('cardStudio.page.content'),
      html('div', 'cs-insert-tools',
        ...imageUploadControls(api, 'cardStudio.photo.upload', assetId => api.addElement('image', assetId)),
        button(t('cardStudio.content.heading'), add('heading'), { icon: icon('heading', 16) }),
        button(t('cardStudio.card.addText'), add('text'), { icon: icon('content', 16) }))),
    section(t('cardStudio.page.elements'), utilityButtons(utilities)),
    pageFold('gift', 'cardStudio.utility.keepsakes', utilityButtons(['randomGift', ...Object.keys(keepsakeBlocks)])),
    pageFold('stickers', 'cardStudio.page.stickers', ...stickerLibrary(api, set, 'card')),
    settings,
    pageFold('items', 'cardStudio.card.layers', layerList(api, set)),
  ];
}

const BUILDERS = Object.freeze({ envelope: envelopePanel, seal: sealPanel, liner: linerPanel, card: cardPanel,
  items: itemsPanel, details: (api, set) => (api.customPage() ? customPagePanel(api, set) : detailsPanel(api, set)), cover: coverPanel, gift: giftPanel, decor: decorPanel,
  countdown: countdownPanel, 'loose-paper': loosePaperPanel,
  'card-paper': cardPaperPanel,
  'card-stickers': (api, set) => stickerLibrary(api, set, 'card'),
  'envelope-stickers': (api, set) => stickerLibrary(api, set, 'envelope'),
  'card-item': cardItemPanel, stickers: stickersPanel, video: videoPanel,
  background: backgroundPanel, effects: effectsPanel, music: musicPanel, reply: replyPanel, sound: soundPanel, photos: photoPanel });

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
  if (CARD_CHOICES.utility.includes(kind)) {
    if (Object.hasOwn(keepsakeBlocks, kind)) {
      const height = { 'grade-stamp': 490, 'four-choice-quiz': 490, 'tear-ticket': 680, 'university-diary': 590, 'film-album': 540 }[kind] ?? 360;
      return { id, type: 'utility', x: 22, y: 80, width: 556, height, rotation: 0,
        props: { kind, text: t('cardStudio.keepsake.sample.' + kind),
          ...(kind === 'four-choice-quiz' ? { correctText: t('cardStudio.quiz.right'), retryText: t('cardStudio.quiz.retry') } : {}) } };
    }
    // Khung cố định theo loại: lịch đủ chỗ cho cả tháng, bản đồ nhúng là hình vuông.
    const [width, height] = { calendar: [440, 340], map: [400, 400], countdown: [460, 210], dateTime: [400, 220],
      schedule: [460, 320], album: [460, 360] }[kind] ?? [440, 190];
    return { id, type: 'utility', x: Math.round((CARD_SIZE.width - width) / 2), y: 325, width, height, rotation: 0,
      props: kind === 'map' ? { kind, display: 'embed' } : kind === 'schedule' ? { kind, text: design.event?.schedule || t('cardStudio.pageTemplate.schedule.text') } : { kind } };
  }
  if (kind === 'text' || kind === 'heading') return { id, type: 'text', x: 100, y: 380, width: 400, height: 80, rotation: 0,
    props: { text: t('cardStudio.text.sample'), font: kind === 'heading' ? 'display' : 'serif', size: kind === 'heading' ? 48 : 32, color: ink, align: 'center', lineHeight: 1.25 } };
  if (kind === 'image') return { id, type: 'image', x: 170, y: 290, width: 260, height: 260, rotation: 0,
    props: { assetId: null, frame: 'rect', frameColor: '#ffffff', focusX: .5, focusY: .5, zoom: 1, radius: 8 } };
  return { id, type: 'shape', x: 220, y: 412, width: 160, height: 16, rotation: 0, props: { shape: 'divider', stroke: ink, strokeWidth: 2 } };
}

export function newSticker(stickerId, target) {
  const area = target === 'envelope' ? ENVELOPE_SIZE : CARD_SIZE;
  const sticker = stickerById(stickerId);
  const size = sticker?.placements ? (target === 'envelope' ? 180 : 290) : (target === 'envelope' ? 96 : 120);
  const scale = sticker?.src ? size / Math.max(sticker.width, sticker.height) : 1;
  const width = Math.round((sticker?.width ?? size) * scale);
  const height = Math.round((sticker?.height ?? size) * scale);
  return { id: elementId(), type: 'sticker', x: Math.round((area.width - width) / 2), y: Math.round(area.height * (target === 'envelope' ? .62 : .5) - height / 2),
    width, height, rotation: 0, props: { sticker: stickerId, ...(sticker?.motion ? { animate: true } : {}) } };
}
