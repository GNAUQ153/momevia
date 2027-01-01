import { assetDownload, editUploadedSticker } from './surface-control.js';
import { googleMapsEmbedUrl } from '../../../../shared/card-studio/details/map.js';
import { cardTextLink, isMapsLink } from '../../../../shared/card-studio/model.js';
import { utilityDateTime } from '../../render/paper/utilities.js';
import { t } from '../../../../core/i18n.js';
import { keepsakeBlocks } from '../../../../shared/card-studio/details/keepsake-blocks.js';
import { CARD_LIMITS, CARD_CHOICES, STICKERS, stickerById, UPLOADED_STICKER } from '../../../../shared/card-studio/index.js';
import { html } from '../../render/paint.js';
import { ControlSet, button, canRefresh, choiceMenu, choices, dropdown, field, section, slider, swatches, textInput, toggle, transparencySlider } from '../controls.js';
import { elementPrizes, randomGiftPanel } from './random-gift-panel.js';
import { icon } from '../icons.js';
import { textToolbar } from '../editing/text-toolbar.js';
import { bindingInput, option, palette, folded, frameArt, iconButton } from './panel-controls.js';
import { fontPicker, partFontPanel } from './font-panel.js';
import { stickerTintControl, loopControl, printPhotoControl, framePhotoControl } from './sticker-panel.js';

function layerName(model) {
  if (model.layerName?.trim()) return model.layerName;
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
  if (model.locked) {
    const unlock = button(t('cardStudio.selection.unlock'), () => api.updateElement(model.id, item => {
      item.locked = false;
    }, 'lock', false), { icon: icon('unlock', 16), className: 'is-primary' });
    const duplicate = button(t('cardStudio.element.duplicate'), () => api.duplicate(model.id), { icon: icon('copy', 16) });
    return { nodes: [section(null, html('div', 'cs-button-row', unlock, duplicate))], set, title: layerName(model) };
  }
  const read = (design, key) => design.card.elements.find(item => item.id === model.id)?.props[key];
  const prop = (key, merge = true) => value => api.updateElement(model.id, item => { item.props[key] = value; }, key, merge);
  const nodes = [];
  if (model.type === 'text') {
    const binding = model.props.binding && model.props.binding !== 'none' ? model.props.binding : null;
    const content = binding ? bindingInput(binding, api, true) : textInput({ label: t('cardStudio.text.content'), multiline: true,
      max: CARD_LIMITS.text, read: design => read(design, 'text'), write: prop('text') });
    content.input.addEventListener('paste', event => {
      const { value, selectionStart, selectionEnd, maxLength } = content.input;
      const pasted = event.clipboardData?.getData('text/plain')?.replace(/\r\n?/g, '\n');
      if (!pasted || maxLength < 0 || value.length - (selectionEnd - selectionStart) + pasted.length <= maxLength) return;
      event.preventDefault();
      api.onTextLimit?.(maxLength);
    });
    const invalidLink = html('p', 'cs-field__hint is-error', t('cardStudio.text.linkInvalid'));
    invalidLink.hidden = true;
    invalidLink.setAttribute('role', 'status');
    const link = textInput({ label: t('cardStudio.text.link'), type: 'url', max: CARD_LIMITS.link,
      placeholder: 'https://example.com', commitOnChange: true, read: design => read(design, 'link'), write: value => {
        const url = value.trim();
        const invalid = Boolean(url && !cardTextLink(url));
        invalidLink.hidden = !invalid;
        link.input.setAttribute('aria-invalid', String(invalid));
        if (invalid) return;
        link.input.value = url;
        api.updateElement(model.id, item => {
          if (url) item.props.link = url;
          else delete item.props.link;
        }, 'link', false);
      } });
    nodes.push(section(t('cardStudio.text.title'), set.add(content),
      html('div', 'cs-text-fit-hint', html('p', 'cs-field__hint', t('cardStudio.text.autoFit')),
        button(t('cardStudio.text.expand'), () => api.expandText(model.id))),
      binding ? set.add(textInput({ label: t('cardStudio.text.suffix'), max: 80,
        read: design => read(design, 'suffix') ?? '', write: prop('suffix') })) : null,
      set.add(dropdown({ label: t('cardStudio.text.binding'), options: option('binding', CARD_CHOICES.binding), read: design => read(design, 'binding') ?? 'none',
        write: value => api.updateElement(model.id, item => { item.props.binding = value; }, 'binding', false) })),
      set.add(link), invalidLink));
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
    const download = set.add(assetDownload(api, design => read(design, 'assetId'), { saveImage: true }));
    nodes.push(section(t('cardStudio.photo.title'),
      !hasPhoto ? html('p', 'cs-panel__note', t('cardStudio.photo.hint')) : null,
      html('div', 'cs-button-row', button(t(hasPhoto ? 'cardStudio.photo.replace' : 'cardStudio.photo.upload'), () => file.click(), { icon: icon('upload', 16), className: 'is-primary' }),
        hasPhoto ? button(t('cardStudio.photo.remove'), () => api.updateElement(model.id, item => {
          item.props.assetId = null;
          delete item.props.occasionPhoto;
        }, 'photo', false)) : null, download), file,
      set.add(choiceMenu({ label: t('cardStudio.photo.frame'), read: design => read(design, 'frame'), write: prop('frame', false),
        options: api.resourceOptions('frame', CARD_CHOICES.frame.map(value => [value, t(`cardStudio.option.frame.${value}`), frameArt(value)])) })),
      // Thanh hiển thị độ trong suốt (0–90%), lưu thành độ đậm opacity (100–10%).
      set.add(slider({ label: t('cardStudio.photo.transparency'), min: 0, max: 90, step: 5,
        read: design => 100 - (read(design, 'opacity') ?? 100),
        write: value => api.updateElement(model.id, item => {
          if (value) item.props.opacity = 100 - value;
          else delete item.props.opacity;
        }, 'opacity', true),
        format: value => `${value}%` })),
      set.add(textInput({ label: t('cardStudio.photo.caption'), max: 240, read: design => read(design, 'caption') ?? '', write: prop('caption') }))));
    nodes.push(folded('cardStudio.photo.help',
      html('p', 'cs-field__hint', t('cardStudio.frame.hint')),
      hasPhoto ? html('p', 'cs-field__hint', t('cardStudio.photo.hint')) : null));
    if (hasPhoto) nodes.push(folded('cardStudio.content.crop',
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
    nodes.push(set.add(transparencySlider(design => read(design, 'opacity'), prop('opacity'))));
    nodes.push(set.add(stickerTintControl(design => read(design, 'tint'), prop('tint'))));
    if (stickerById(model.props.sticker)?.motion) nodes.push(set.add(loopControl(api, model, 'card')));
    if (model.props.sticker === 'instant-print') nodes.push(set.add(printPhotoControl(api, model, 'card')));
    if (sticker?.photoWindow) nodes.push(set.add(framePhotoControl(api, model, 'card')));
    if (model.props.sticker === UPLOADED_STICKER && api.creatorLibrary) nodes.push(editUploadedSticker(api, model, 'card'));
    if (sticker?.src || model.props.sticker === UPLOADED_STICKER) nodes.push(set.add(toggle({ label: t('cardStudio.sticker.animate'), read: design => read(design, 'animate'), write: prop('animate', false) })));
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
      if (element && canRefresh(input)) input.value = String(element[key]);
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
  const group = grouped
    ? button(t('cardStudio.selection.ungroup'), () => api.ungroupElements(ids), { icon: icon('ungroup', 16) })
    : button(t('cardStudio.selection.groupAction'), () => api.groupElements(ids), { icon: icon('group', 16), className: 'is-primary' });
  group.disabled = locked;
  const remove = button(t('cardStudio.element.delete'), () => api.removeElements(ids), { icon: icon('trash', 16), className: 'is-danger' });
  remove.disabled = locked;
  const nodes = [
    section(t('cardStudio.selection.group'),
      html('p', 'cs-panel__note', t(grouped ? 'cardStudio.selection.groupedNote' : 'cardStudio.selection.groupNote')),
      html('div', 'cs-button-row', group)),
    section(t('cardStudio.selection.align'),
      locked ? html('p', 'cs-panel__note', t('cardStudio.selection.lockedNote')) : null,
      html('div', 'cs-align-tools',
        ...edges.map(([name, edge]) => tool(name, `cardStudio.selection.alignTo.${edge}`, () => api.alignElements(ids, edge), locked)),
        tool('distribute-x', 'cardStudio.selection.distributeX', () => api.distributeElements(ids, 'x'), locked || models.length < 3),
        tool('distribute-y', 'cardStudio.selection.distributeY', () => api.distributeElements(ids, 'y'), locked || models.length < 3))),
    section(null,
      html('div', 'cs-button-row',
        button(t('cardStudio.element.duplicate'), () => api.duplicateElements(ids), { icon: icon('copy', 16) }),
        remove,
        button(t('cardStudio.selection.clear'), () => api.clearSelection())),
      html('p', 'cs-panel__note cs-selection-tips', t('cardStudio.selection.tips'))),
  ];
  return { nodes, set, title: t('cardStudio.selection.title', { count: models.length }) };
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

export { layerName };
