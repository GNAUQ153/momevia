import { REPLY_APPEARANCE, REPLY_COPY } from '../../../../shared/card-studio/details/reply-card.js';
import { ANIMAL_SKINS, DEFAULT_SKIN_OPACITY, MEANDER_BORDERS, PRINTED_BORDERS } from '../../../../shared/card-studio/media/paper-prints.js';
import { currentLocale, t } from '../../../../core/i18n.js';
import { readRecipientFile } from '../recipient-plan-import.js';
import { keepsakeBlocks } from '../../../../shared/card-studio/details/keepsake-blocks.js';
import { detailPalettes } from '../../../../shared/card-studio/details/detail-style.js';
import { CARD_LIMITS, cardPages, cardRsvpEnabled, CARD_CHOICES, CARD_PICKS, CARD_TEMPLATES, cardTemplate } from '../../../../shared/card-studio/index.js';
import { html } from '../../render/paint.js';
import { CARD_FONTS, cardPhotoUrl, cardResponseColors } from '../../render/card.js';
import { renderSticker } from '../../render/sticker.js';
import { bindListOrder } from '../editing/list-order.js';
import { meanderSwatch } from '../../../../shared/card-studio/render/meander-border.js';
import { button, choiceMenu, choices, colorRow, dropdown, section, selectField, slider, swatches, textInput, toggle, transparencySlider } from '../controls.js';
import { setSelectOptions } from '../../../../ui/select.js';
import { icon } from '../icons.js';
import { PAPER_ITEM_ID, PAPER_SHAPES, PAPER_SIZE, PAGE_TRANSITIONS } from '../../../../shared/card-studio/model.js';
import { folded, iconButton, imageUploadControls, bindingInput, palette, gradientControls, paperMenus, panelGroups, patternArt, option, planBadge } from './panel-controls.js';
import { layerName } from './element-panel.js';
import { partFontPanel } from './font-panel.js';
import { surfaceControl } from './surface-control.js';
import { stickerLibrary } from './sticker-panel.js';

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

// Tùy chọn trang (bảng nổi của dải trang dưới canvas): tên, thứ tự, nhân bản, xoá, thêm trang và hiệu ứng chuyển trang.
// Chọn trang làm ngay trên dải ảnh thu nhỏ nên không còn ô chọn trang ở đây.
function pageSettings(api, set) {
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
  const order = html('div', 'cs-button-row', up, down, duplicate, remove);
  order.setAttribute('role', 'group');
  order.setAttribute('aria-label', t('cardStudio.pages.thisPage'));
  return set.add({ node: html('div', 'cs-page-settings', title.node, order,
    section(t('cardStudio.tf.addPage'), template.node, html('div', 'cs-button-row', addTemplate, addBlank)),
    transitionTools(api, set)), update(design) {
    const pages = cardPages(design);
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

function layerPreview(api, model) {
  const { props, type } = model;
  if (type === 'sticker') {
    const { videoAssetId, ...still } = props;
    return renderSticker(props.sticker, { ...still, animate: false }, api.assetUrl);
  }
  if (type === 'image' && (props.assetId || props.occasionPhoto)) {
    const image = html('img');
    image.alt = '';
    image.draggable = false;
    image.src = cardPhotoUrl(props, api.assetUrl);
    return image;
  }
  if (type === 'text') {
    const sample = html('span', '', 'Aa');
    sample.style.fontFamily = CARD_FONTS[props.font]?.family ?? '';
    sample.style.fontWeight = props.weight ?? 500;
    if (props.italic) sample.style.fontStyle = 'italic';
    return sample;
  }
  return icon({ image: 'photos', shape: 'line', utility: 'items', randomGift: 'gift' }[type], 17);
}

function renameLayer(api, model, name) {
  const input = html('input', 'cs-layer-rename');
  input.maxLength = 80;
  input.value = model.layerName ?? '';
  input.placeholder = layerName(model);
  input.setAttribute('aria-label', t('cardStudio.layer.rename'));
  const finish = save => {
    if (!input.isConnected) return;
    input.removeEventListener('blur', saveOnBlur);
    const value = input.value.trim();
    input.replaceWith(name);
    if (!save || value === (model.layerName ?? '')) return;
    api.updateElement(model.id, item => {
      if (value) item.layerName = value;
      else delete item.layerName;
    }, 'layerName', false);
  };
  input.addEventListener('keydown', event => {
    if (event.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const row = input.closest('.cs-content-layers');
    finish(event.key === 'Enter');
    [...row.children].find(node => node.dataset.layerId === model.id)?.querySelector('.cs-layer__name')?.focus();
  });
  const saveOnBlur = () => finish(true);
  input.addEventListener('blur', saveOnBlur);
  name.replaceWith(input);
  input.focus();
  input.select();
}

function layerList(api, set) {
  const layers = html('ul', 'cs-layer-list cs-content-layers');
  bindListOrder(layers, {
    selector: '[data-layer-id]', vertical: true,
    move(row, target) {
      api.moveLayerTo(row.dataset.layerId, target.dataset.layerId);
      [...layers.children].find(node => node.dataset.layerId === row.dataset.layerId)?.querySelector('.cs-layer__name')?.focus();
    },
  });
  set.add({ node: layers, update(design) {
    layers.replaceChildren(...[...design.card.elements].reverse().map(model => {
      const grip = html('span', 'cs-layer-grip', icon(model.locked ? 'lock' : 'grip', 16));
      grip.setAttribute('aria-hidden', 'true');
      const preview = html('span', 'cs-layer-preview', layerPreview(api, model));
      preview.inert = true;
      const name = html('button', 'cs-layer__name', preview, html('span', 'cs-layer-caption', layerName(model)));
      name.type = 'button';
      name.title = layerName(model);
      if (!model.locked) {
        grip.title = t('cardStudio.layer.move');
        name.setAttribute('aria-description', grip.title);
        name.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown');
      }
      name.addEventListener('click', () => api.select(model.id));
      const row = html('li', 'cs-layer', grip, name,
        iconButton('pencil', t('cardStudio.layer.rename'), () => renameLayer(api, model, name)),
        iconButton(model.hidden ? 'eye-off' : 'eye', t(model.hidden ? 'cardStudio.layer.show' : 'cardStudio.layer.hide'), () => api.updateElement(model.id, item => { item.hidden = !item.hidden; }, 'visibility')),
        model.locked
          ? iconButton('lock', t('cardStudio.selection.unlock'), () => api.updateElement(model.id, item => { item.locked = false; }, 'lock', false))
          : iconButton('trash', t('cardStudio.layer.delete'), () => api.removeElement(model.id)));
      row.dataset.layerId = model.id;
      row.toggleAttribute('data-fixed', Boolean(model.locked));
      row.classList.toggle('is-hidden', Boolean(model.hidden));
      row.classList.toggle('is-selected', model.id === api.selection());
      return row;
    }));
    if (!design.card.elements.length) layers.append(html('li', 'cs-layer cs-layer--empty', t('cardStudio.page.noLayers')));
  } });
  return layers;
}

// Nội dung: lời gửi (người nhận, người gửi, lời nhắn) và chữ trên thiệp. Ảnh, đường kẻ, sticker ở Thành phần;
// Random Gift và tiện ích ở Tiện ích; danh sách lớp ở Các lớp.
function cardPanel(api, set) {
  const add = (kind) => () => api.addElement(kind);
  const invitation = api.document().cardStudio.mode === 'invitation';
  const insert = section(t('cardStudio.card.addWords'),
    html('div', 'cs-insert-tools cs-insert-tools--pair',
      button(t('cardStudio.content.heading'), add('heading'), { icon: icon('heading', 18) }),
      button(t('cardStudio.card.addText'), add('text'), { icon: icon('content', 18) })));
  // Giấy rời có nội dung độc lập, không thuộc dải trang. Trang của thiệp chúc quản lý ở dải trang dưới canvas.
  const loose = api.pageId() === PAPER_ITEM_ID;
  // Người nhận, người gửi và lời nhắn là việc chính của người dùng phổ thông: luôn mở sẵn ở đầu bảng.
  const details = section(t('cardStudio.sendNotice.details'),
    ...['recipientName', 'senderName', 'message'].map(key => set.add(bindingInput(key, api))),
    ...(api.publishedEdit ? [] : recipientModes(api, set)));
  details.dataset.sendDetails = '';
  return [
    loose ? button(t('cardStudio.paper.back'), () => api.showTab('loose-paper')) : details,
    insert,
    invitation && !loose ? transitionTools(api, set) : null,
  ];
}

// Thành phần › Ảnh và đường kẻ: khung ảnh, ảnh tải từ máy và đường kẻ trên thiệp đang soạn.
function shapesPanel(api) {
  const add = (kind) => () => api.addElement(kind);
  return [
    section(null, html('p', 'cs-panel__lead', t('cardStudio.shapes.lead')),
      html('div', 'cs-insert-tools cs-insert-tools--pair',
        button(t('cardStudio.card.addPhoto'), add('image'), { icon: icon('photos', 18) }),
        button(t('cardStudio.card.addShape'), add('shape'), { icon: icon('line', 18) })),
      html('div', 'cs-insert-media', ...imageUploadControls(api, 'cardStudio.photo.upload', assetId => api.addElement('image', assetId)))),
  ];
}

// Tiện ích › Khối tương tác: Random Gift và các khối (ngày giờ, bản đồ, đếm ngược, xác nhận tham dự…) đặt lên thiệp.
// Mỗi khối có một dòng mô tả để phân biệt với đồ kèm trong phong thư (Hộp quà, Bộ đếm giờ).
const DATE_KINDS = Object.freeze(['calendar', 'dateTime', 'save-date']);
function cardUtilitiesPanel(api) {
  const describe = (node, hint) => {
    node.querySelector('span')?.append(html('small', 'cs-insert-tools__hint', hint));
    return node;
  };
  const tool = (kind, label, symbol) => {
    const node = button(label, () => api.addElement(kind), { icon: icon(symbol, 18) });
    node.dataset.utility = kind;
    return describe(node, t('cardStudio.utilities.hint.' + kind));
  };
  const symbols = { map: 'map', countdown: 'countdown', schedule: 'details', album: 'photos', rsvp: 'reply' };
  // Ba khối ngày gộp vào một mục "Ngày giờ"; mở ra mới chọn kiểu.
  const dateList = html('div', 'cs-insert-dates', ...DATE_KINDS.map(kind => tool(kind, t('cardStudio.tf.utility.' + kind), 'event')));
  dateList.id = 'cs-utility-dates';
  dateList.hidden = true;
  const dates = describe(button(t('cardStudio.utilities.dates'), () => {
    dateList.hidden = !dateList.hidden;
    dates.setAttribute('aria-expanded', String(!dateList.hidden));
  }, { icon: icon('event', 18) }), t('cardStudio.utilities.datesHint'));
  dates.setAttribute('aria-expanded', 'false');
  dates.setAttribute('aria-controls', dateList.id);
  // Khối kỷ niệm (học bạ, bằng tốt nghiệp, trắc nghiệm…) gập riêng để danh sách chính ngắn gọn.
  const common = CARD_CHOICES.utility.filter(kind => !(kind in keepsakeBlocks) && !DATE_KINDS.includes(kind));
  const keepsakes = folded('cardStudio.utilities.keepsakes', html('div', 'cs-insert-tools cs-insert-tools--pair',
    ...CARD_CHOICES.utility.filter(kind => kind in keepsakeBlocks).map(kind => {
      const node = button(t('cardStudio.tf.utility.' + kind), () => api.addElement(kind), { icon: icon('items', 18) });
      node.dataset.utility = kind;
      return node;
    })));
  return [
    section(null, html('p', 'cs-panel__lead', t('cardStudio.utilities.lead')),
      html('div', 'cs-insert-tools cs-insert-tools--list',
        tool('randomGift', t('cardStudio.element.randomGift'), 'gift'),
        dates, dateList,
        ...common.map(kind => tool(kind, t('cardStudio.tf.utility.' + kind), symbols[kind] ?? 'items')))),
    keepsakes,
  ];
}

// Các lớp › Trên thiệp: thứ tự, ẩn/hiện và xoá phần tử của trang đang soạn; chọn tên lớp để sửa thuộc tính.
function layersPanel(api, set) {
  return [section(null, html('p', 'cs-panel__lead', t('cardStudio.layers.lead')), layerList(api, set))];
}

// Thiệp chính: giấy, chất liệu, họa tiết và viền của tấm thiệp (nội dung trên thiệp soạn ở mục Nội dung).
function cardPaperPanel(api, set) {
  const write = key => value => api.updatePaper(key, value);
  const patternOpacity = transparencySlider(
    design => design.card.patternOpacity ?? (Object.hasOwn(ANIMAL_SKINS, design.card.pattern)
      ? design.card.skinOpacity ?? DEFAULT_SKIN_OPACITY : 100),
    write('patternOpacity'), design => design.card.pattern !== 'none');
  const borderOpacity = transparencySlider(design => design.card.borderOpacity, write('borderOpacity'),
    design => design.card.border !== 'none');
  const thickness = slider({
    label: t('cardStudio.card.borderThickness'),
    min: 2, max: 8, step: .5,
    read: design => design.card.borderThickness ?? 4,
    write: write('borderThickness'),
    format: value => value + '%',
  });
  const borderThickness = set.add({ node: thickness.node, update(design) {
    thickness.node.hidden = !Object.hasOwn(PRINTED_BORDERS, design.card.border) && !Object.hasOwn(MEANDER_BORDERS, design.card.border);
    thickness.update(design);
  } });
  const template = cardTemplate(api.design().templateId);
  // Bốn nhóm nhỏ thay cho một cột dài: Giấy, Chất liệu, Họa tiết, Viền.
  return [
    html('p', 'cs-panel__lead', t('cardStudio.card.paperLead')),
    panelGroups('card-paper', {
      paper: () => [section(null,
        surfaceControl(api, set, 'card'),
        ...paperControls(api, set),
        set.add(swatches({ label: t('cardStudio.card.paperColor'), colors: palette(template?.card.paper), custom: t('cardStudio.color.custom'), read: design => design.card.paper, write: write('paper') })),
        set.add(gradientControls(design => design.card.gradient, write('gradient'))))],
      material: () => [section(null, ...paperMenus(set, design => design.card, write))],
      pattern: () => [section(null,
      set.add(choiceMenu({ label: t('cardStudio.envelope.pattern'), options: api.resourceOptions('pattern', CARD_PICKS.pattern.map(value => [value, t(`cardStudio.option.pattern.${value}`), patternArt(value)])),
        read: design => design.card.pattern, write: write('pattern') })),
      set.add(patternOpacity),
      set.add(swatches({ label: t('cardStudio.envelope.patternColor'), colors: palette(template?.card.patternColor), custom: t('cardStudio.color.custom'),
        read: design => design.card.patternColor, write: write('patternColor') })))],
      border: () => [section(null,
        set.add(choices({ label: t('cardStudio.card.border'), options: option('border', CARD_PICKS.cardBorder).map(([value, label]) => [value, label, meanderSwatch(value)]), read: design => design.card.border, write: write('border') })),
        borderThickness, set.add(borderOpacity),
        set.add(swatches({ label: t('cardStudio.card.borderColor'), colors: palette(template?.card.borderColor), custom: t('cardStudio.color.custom'),
          read: design => design.card.borderColor, write: write('borderColor') })))],
    }),
  ];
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

const APPEARANCE_KEYS = ['font', 'partFonts', 'paper', 'ink', 'accent', ...Object.keys(REPLY_APPEARANCE)];
// Chữ người nhận thấy khi ô để trống (khớp card-reply.js và rsvp.js); thiệp chúc không có lời dẫn mặc định.
const REPLY_DEFAULTS = {
  greeting: { title: 'gift.reply.title', name: 'gift.reply.name', note: 'gift.reply.body', send: 'gift.reply.send' },
  invitation: { title: 'gift.reply.title', intro: 'cardStudio.replyCard.inviteIntro', name: 'gift.reply.name', note: 'rsvp.note',
    attending: 'rsvp.answer.attending', declined: 'rsvp.answer.declined', tentative: 'rsvp.answer.tentative', send: 'cardStudio.replyCard.sendRsvp' },
};
const replyDefault = (key, invitation) => REPLY_DEFAULTS[invitation ? 'invitation' : 'greeting'][key] ?? null;
// Tab đang mở giữ nguyên khi bảng vẽ lại (đổi mục rồi quay về, hoàn tác...).
let replyTab = 'content';

// Ô chữ của thiệp phản hồi: để trống thì hiện mờ đúng chữ mặc định trên thiệp kèm nhãn "Mặc định";
// đã sửa thì có nút khôi phục. Không điền sẵn chữ mặc định để người nhận tiếng Anh vẫn thấy bản tiếng Anh.
function defaultedInput({ label, max, multiline, fallback, read, write }) {
  const control = textInput({ label, max, multiline, read, write,
    placeholder: fallback ? t(fallback) : t('cardStudio.replyCard.introHint') });
  const badge = html('span', 'cs-field__default', t('cardStudio.replyCard.default'));
  const reset = button(t('cardStudio.replyCard.reset'), () => {
    control.input.value = '';
    write('');
    control.input.focus();
  }, { className: 'cs-field__reset', icon: icon('undo', 14) });
  reset.setAttribute('aria-label', t('cardStudio.replyCard.resetFor', { field: label }));
  const title = control.node.querySelector('.cs-field__label');
  const head = html('div', 'cs-field__head');
  title.replaceWith(head);
  head.append(title, badge, reset);
  return { node: control.node, update(design) {
    control.update(design);
    const custom = Boolean(read(design)?.trim());
    badge.hidden = custom || !fallback;
    reset.hidden = !custom;
  } };
}

// Hai tab Nội dung / Giao diện thay cho hai mục gập dài; ← → chuyển tab như tablist chuẩn.
function replyTabs(tabs) {
  const list = html('div', 'cs-reply-tabs');
  list.setAttribute('role', 'tablist');
  const panes = [];
  const buttons = tabs.map(([id, label, content]) => {
    const tab = html('button', 'cs-reply-tabs__tab', label);
    tab.type = 'button';
    tab.id = 'cs-reply-tab-' + id;
    tab.dataset.replyTab = id;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', 'cs-reply-pane-' + id);
    const pane = html('div', 'cs-reply-pane', content);
    pane.id = 'cs-reply-pane-' + id;
    pane.setAttribute('role', 'tabpanel');
    pane.setAttribute('aria-labelledby', tab.id);
    panes.push(pane);
    return tab;
  });
  const show = id => {
    replyTab = id;
    buttons.forEach((tab, index) => {
      const active = tab.dataset.replyTab === id;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panes[index].hidden = !active;
    });
  };
  for (const tab of buttons) {
    tab.addEventListener('click', () => show(tab.dataset.replyTab));
    tab.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = buttons[(buttons.indexOf(tab) + step + buttons.length) % buttons.length];
      show(next.dataset.replyTab);
      next.focus();
    });
  }
  list.append(...buttons);
  show(tabs.some(([id]) => id === replyTab) ? replyTab : tabs[0][0]);
  return html('div', 'cs-reply-tabs__wrap', list, ...panes);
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
  const choiceKeys = ['attending', 'declined', 'tentative'];
  const input = key => set.add(defaultedInput({
    label: t('cardStudio.replyCard.' + key), max: key === 'intro' ? 300 : 80, multiline: key === 'intro',
    fallback: replyDefault(key, invitation), read: design => design.replyCard?.[key] ?? '', write: changeReply(key),
  }));
  // Thiệp mời: ba nhãn lựa chọn tham dự ít khi sửa nên gập lại, tự mở khi đã có nhãn riêng.
  const choiceFold = invitation ? folded('cardStudio.replyCard.choices', html('div', 'cs-reply-fields', ...choiceKeys.map(input))) : null;
  if (choiceFold) choiceFold.open = choiceKeys.some(key => api.design().replyCard?.[key]?.trim());
  const copy = html('div', 'cs-reply-fields', ...REPLY_COPY.flatMap(key => choiceKeys.includes(key)
    ? (key === choiceKeys[0] && choiceFold ? [choiceFold] : [])
    : [input(key)]));
  const customized = design => APPEARANCE_KEYS.some(key => design.replyCard?.[key] != null);
  const inheritNote = html('p', 'cs-reply-inherit__note');
  const inheritReset = button(t('cardStudio.replyCard.inheritAll'), () => api.update(design => {
    if (!design.replyCard) return;
    for (const key of APPEARANCE_KEYS) delete design.replyCard[key];
  }, t('cardStudio.history.event')), { className: 'cs-reply-inherit__reset', icon: icon('undo', 16) });
  const inherit = set.add({ node: html('div', 'cs-reply-inherit', inheritNote, inheritReset), update(design) {
    const own = customized(design);
    inheritNote.textContent = t(own ? 'cardStudio.replyCard.customized' : 'cardStudio.replyCard.inheriting');
    inheritNote.parentElement.classList.toggle('is-custom', own);
    inheritReset.hidden = !own;
  } });
  const colors = set.add(colorRow({
    label: t('cardStudio.replyCard.colors'), colors: palette(), custom: t('cardStudio.color.custom'),
    inherit: t('cardStudio.replyCard.inherit'), auto: t('cardStudio.replyCard.auto'),
    items: ['paper', 'ink', 'accent'].map(key => ({ key, label: t('cardStudio.replyCard.' + key),
      read: design => design.replyCard?.[key], write: changeReply(key),
      effective: design => cardResponseColors(design.card, design.replyCard)[key] })),
  }));
  const appearance = html('div', 'cs-reply-appearance', inherit,
    partFontPanel(api, set, 'reply', design => design.replyCard,
      mutate => api.update(design => mutate(design.replyCard ??= {}), t('cardStudio.history.event'))),
    colors,
    ...Object.entries(REPLY_APPEARANCE).map(([key, values]) => set.add(dropdown({
      label: t('cardStudio.replyCard.' + key),
      options: [
        ...(key === 'icon' ? [] : [['', t('cardStudio.replyCard.inherit')]]),
        ...values.map(value => [value, t('cardStudio.replyCard.option.' + value)]),
      ],
      read: design => design.replyCard?.[key] ?? (key === 'icon' ? values[0] : ''), write: changeReply(key),
    }))));
  const note = html('p', 'cs-panel__note', t('cardStudio.replyCard.dateRequired'));
  const customization = html('div', 'cs-reply-editor', replyTabs([
    ['content', t('cardStudio.replyCard.tab.content'), copy],
    ['appearance', t('cardStudio.replyCard.tab.appearance'), appearance],
  ]));
  return [reply, set.add({ node: note, update(design) {
    note.hidden = !invitation || !enabled(design) || Boolean(design.event?.date && design.event?.time);
  } }), set.add({ node: customization, update(design) {
    customization.hidden = !enabled(design);
  } })];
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
        CARD_PICKS.pattern.map(value => [value, t('cardStudio.option.pattern.' + value)]))],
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
      options: [['', t('cardStudio.replyCard.inherit')], ...option('border', CARD_PICKS.cardBorder)],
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
    surfaceControl(api, set, 'card'),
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

export { pageSettings, cardPanel, shapesPanel, cardUtilitiesPanel, layersPanel, customPagePanel, cardPaperPanel, cardItemPanel, replyPanel };
