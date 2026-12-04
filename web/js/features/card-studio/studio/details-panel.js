import { t } from '../../../core/i18n.js';
import { CARD_LIMITS, CARD_RECORD_TRACKS, DETAIL_BLOCKS, DETAIL_FIELDS, DETAIL_LIMITS, cardPages, cardRsvpEnabled } from '../../../shared/card-studio/index.js';
import { customPageTitle, detailCustomPages, detailsMode } from '../render/details.js';
import { html } from '../render/paint.js';
import { soundtrackById } from '../../../shared/canvas/soundtracks.js';
import { ControlSet, button, choices, field, section, swatches, textInput, toggle } from './controls.js';
import { icon } from './icons.js';

// Bảng "Chi tiết" của thiệp mời: thông tin sự kiện điền một lần ở đầu, rồi nội dung bên dưới thiệp chính theo cách
// người gửi chọn từ đầu: các phần có sẵn (thêm, sắp xếp, ẩn, xoá) hoặc tự thiết kế từng trang trắng.
// Nội dung nằm ngay dưới thiệp chính (người nhận lướt xuống để đọc); không lẫn với vật phẩm trong phong thư.

const blockName = type => t(`cardStudio.details.block.${type}.title`);
// Khối Bản đồ cũ đã gộp vào Địa điểm (địa chỉ tự nhúng Google Maps): không thêm mới nhưng thiệp cũ vẫn sửa được.
const ADDABLE_BLOCKS = DETAIL_BLOCKS.filter(type => type !== 'map');
// Phần tự lấy nội dung từ Thông tin sự kiện (hoặc có sẵn như hai nút trả lời): người gửi không phải điền lại.
const AUTO_BLOCKS = new Set(['eventInfo', 'saveDate', 'calendar', 'countdown', 'location', 'map', 'rsvp']);
const clean = value => value?.trim().replace(/\s+/gu, ' ') ?? '';

// Ngày giờ sự kiện dạng ngắn "24/12/2026 · 18:00" theo giờ Việt Nam; rỗng khi chưa có ngày.
function eventWhen(event) {
  if (!event?.date) return '';
  const at = new Date(`${event.date}T${event.time || '00:00'}:00+07:00`);
  if (!Number.isFinite(at.getTime())) return '';
  const date = new Intl.DateTimeFormat(globalThis.document.documentElement.lang || 'vi',
    { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(at);
  return [date, event.time].filter(Boolean).join(' · ');
}

const eventLine = event => [clean(event?.title), eventWhen(event), clean(event?.place)].filter(Boolean).join(' · ');

/**
 * Trạng thái một phần trong danh sách để người gửi biết việc cần làm:
 * 'auto' tự lấy từ Thông tin sự kiện, 'missing' thiếu thông tin sự kiện, 'done' đã có nội dung, 'todo' chưa điền
 * (phần chưa có nội dung không hiện với khách). `summary` là một dòng tóm tắt nội dung khách sẽ thấy.
 */
function blockStatus(block, design) {
  const event = design.event ?? {};
  const when = eventWhen(event);
  const auto = (ready, summary, need) => (ready ? { kind: 'auto', summary } : { kind: 'missing', summary: t(`cardStudio.details.status.${need}`) });
  const filled = (summary, kind = 'done') => (summary ? { kind, summary } : { kind: 'todo', summary: t(`cardStudio.details.block.${block.type}.empty`) });
  switch (block.type) {
    case 'eventInfo':
      return auto(Boolean(eventLine(event)), eventLine(event), 'needEvent');
    case 'saveDate':
    case 'calendar':
      return auto(Boolean(when), when, 'needDate');
    case 'countdown':
      return auto(Boolean(when), t('cardStudio.details.status.countdown', { when }), 'needDate');
    case 'location':
    case 'map': {
      const own = clean(block.type === 'map' ? block.query : block.text);
      if (own) return { kind: 'done', summary: own };
      const address = clean(event.mapQuery) || clean(event.place);
      return auto(Boolean(address), address, 'needPlace');
    }
    case 'rsvp':
      // Hạn trả lời là giờ diễn ra sự kiện: thiếu ngày hoặc giờ thì khách chưa xác nhận được.
      return auto(Boolean(event.date && event.time), t('cardStudio.details.status.rsvp'), 'needDateTime');
    case 'schedule': {
      const entries = (block.entries ?? []).filter(entry => entry.time.trim() || entry.text.trim());
      return filled(entries.map(entry => clean(`${entry.time} ${entry.text}`)).join(' · ') || clean(event.schedule));
    }
    case 'dressCode':
      return filled(clean(block.text) || (block.colors?.length ? t('cardStudio.details.status.colors', { count: block.colors.length }) : clean(event.dressCode)));
    case 'family':
      return filled((block.partners ?? []).map(clean).filter(Boolean).join(' & ')
        || (block.sides ?? []).map(side => clean(side.label) || clean(side.names)).filter(Boolean).join(' · ') || clean(block.text));
    case 'music':
      return filled(block.assetId ? t('cardStudio.details.field.audio') : block.trackId ? t(soundtrackById(block.trackId).titleKey) : '');
    case 'photos':
      return filled(block.assetIds?.length ? t('cardStudio.details.status.photos', { count: block.assetIds.length }) : '');
    case 'video':
      return filled(block.assetId ? t('cardStudio.tf.videoReady') : '');
    case 'story':
      return filled(clean(block.text) || (block.assetId ? t('cardStudio.packet.photoReady') : ''));
    default:
      return filled(clean(block.text));
  }
}

// Ô nhãn trạng thái và dòng tóm tắt của một phần; cập nhật theo nội dung đang gõ mà không dựng lại hàng.
function statusLine(set, block) {
  const chip = html('span', 'cs-detail-status');
  const summary = html('span', 'cs-detail-row__summary');
  set.add({ node: chip, update(design) {
    const current = design.details?.blocks.find(item => item.id === block.id) ?? block;
    const status = blockStatus(current, design);
    const kind = current.hidden ? 'hidden' : status.kind;
    chip.className = 'cs-detail-status is-' + kind;
    chip.textContent = t(`cardStudio.details.status.chip.${kind}`);
    summary.textContent = status.summary;
  } });
  return { chip, summary };
}

// Phần tự động: cho thấy đang lấy nội dung gì từ Thông tin sự kiện và đường tắt để sửa ở đó, thay vì bắt điền lại.
function autoNote(set, block) {
  const value = html('strong', 'cs-detail-auto__value');
  set.add({ node: value, update(design) {
    const current = design.details?.blocks.find(item => item.id === block.id) ?? block;
    const status = blockStatus(current, design);
    value.textContent = status.summary;
    value.classList.toggle('is-missing', status.kind === 'missing');
  } });
  const edit = html('button', 'cs-link-button', t('cardStudio.details.editEvent'));
  edit.type = 'button';
  // Thông tin chung nằm ở đầu bảng: mở khung đó và đưa con trỏ vào ô đầu tiên.
  edit.addEventListener('click', () => {
    const event = edit.closest('.cs-panel')?.querySelector('.cs-event-section');
    if (!event) return;
    event.open = true;
    event.scrollIntoView({ block: 'start', behavior: 'smooth' });
    event.querySelector('input')?.focus({ preventScroll: true });
  });
  const note = block.type === 'rsvp' ? html('span', 'cs-detail-auto__note', t('cardStudio.details.status.rsvpNote')) : null;
  return html('div', 'cs-detail-auto', html('span', 'cs-detail-auto__label', t('cardStudio.details.usesEvent')), value, note, edit);
}

function iconButton(name, label, onClick, { disabled = false } = {}) {
  const node = html('button', 'cs-icon-button', icon(name, 16));
  node.type = 'button';
  node.setAttribute('aria-label', label);
  node.title = label;
  node.disabled = disabled;
  node.addEventListener('click', event => {
    event.stopPropagation();
    onClick();
  });
  return node;
}

function fileInput(accept, multiple, onFiles) {
  const input = html('input');
  input.type = 'file';
  input.accept = accept;
  input.multiple = multiple;
  input.hidden = true;
  input.addEventListener('change', () => {
    const files = [...input.files];
    input.value = '';
    if (files.length) onFiles(files);
  });
  return input;
}

// Ô soạn cho từng trường của khối; các control đọc/ghi qua api.patchDetailBlock.
function blockEditor(api, set, block) {
  const read = key => design => design.details?.blocks.find(item => item.id === block.id)?.[key];
  const write = (key, merge = true) => value => api.patchDetailBlock(block.id, { [key]: value },
    merge ? { merge: `details.${block.id}.${key}` } : undefined);
  const auto = AUTO_BLOCKS.has(block.type);
  const controls = auto ? [autoNote(set, block)] : [];
  // Địa chỉ riêng chỉ dùng khi phần này ở nơi khác (ví dụ lễ và tiệc hai nơi): gập lại để không giống ô phải điền.
  const override = node => {
    const fold = html('details', 'cs-detail-override', html('summary', '', t('cardStudio.details.override')), node);
    fold.open = Boolean(clean(block.type === 'map' ? block.query : block.text));
    return fold;
  };
  for (const key of DETAIL_FIELDS[block.type]) {
    if (key === 'title') controls.push(set.add(textInput({ label: t('cardStudio.details.field.title'), max: DETAIL_LIMITS.title,
      placeholder: blockName(block.type), read: read('title'), write: write('title') })));
    if (key === 'text' && block.type === 'location') controls.push(override(set.add(textInput({ label: t('cardStudio.details.field.text.location'),
      max: DETAIL_LIMITS.text, placeholder: t('cardStudio.event.mapHint'), read: read('text'), write: write('text') }))));
    else if (key === 'text') controls.push(set.add(textInput({ label: t(`cardStudio.details.field.text.${block.type}`), multiline: true,
      max: block.type === 'story' ? DETAIL_LIMITS.story : DETAIL_LIMITS.text, read: read('text'), write: write('text') })));
    if (key === 'query') controls.push(override(set.add(textInput({ label: t('cardStudio.details.field.query'), max: DETAIL_LIMITS.query,
      placeholder: t('cardStudio.event.mapHint'), read: read('query'), write: write('query') }))));
    if (key === 'colors') controls.push(colorList(api, set, block));
    if (key === 'entries') controls.push(scheduleEditor(api, set, block));
    if (key === 'sides') controls.push(familySides(api, set, block));
    if (key === 'partners') controls.push(partnerNames(api, set, block));
    if (key === 'monogram') controls.push(set.add(textInput({ label: t('cardStudio.details.field.monogram'), max: DETAIL_LIMITS.monogram,
      placeholder: 'B&D', read: read('monogram'), write: write('monogram') })));
    if (key === 'assetIds') controls.push(photoList(api, set, block));
    if (key === 'assetId') controls.push(singleMedia(api, set, block));
    if (key === 'trackId') controls.push(set.add(choices({ label: t('cardStudio.packet.music'),
      options: api.resourceOptions('music', CARD_RECORD_TRACKS.map(id => [id, t(soundtrackById(id).titleKey)])),
      // Tệp tải lên được ưu tiên; chọn bài có sẵn thì bỏ tệp đó.
      read: design => { const current = design.details?.blocks.find(item => item.id === block.id); return current?.assetId ? null : current?.trackId; },
      write: trackId => {
        const current = api.detailBlocks().find(item => item.id === block.id);
        if (current?.assetId) api.removeDetailMedia(block.id, current.assetId);
        api.patchDetailBlock(block.id, { trackId });
      } })));
    if (key === 'tone') controls.push(set.add(choices({ label: t('cardStudio.details.field.tone'),
      options: [['paper', t('cardStudio.details.tone.paper')], ['accent', t('cardStudio.details.tone.accent')]],
      read: design => read('tone')(design) ?? 'paper', write: write('tone', false) })));
  }
  // Ẩn/Xoá nằm trong phần đang mở (kèm chữ) để hàng thu gọn đủ chỗ cho tên và tóm tắt.
  const manage = html('div', 'cs-button-row cs-detail-editor__manage',
    button(t(block.hidden ? 'cardStudio.details.show' : 'cardStudio.details.hide'), () => api.patchDetailBlock(block.id, { hidden: !block.hidden }),
      { icon: icon(block.hidden ? 'eye' : 'eye-off', 16) }),
    button(t('cardStudio.details.remove'), () => api.removeDetailBlock(block.id), { icon: icon('trash', 16) }));
  return html('div', 'cs-detail-editor', ...controls, manage);
}

// Hai bên gia đình: nhãn (Nhà trai/Nhà gái), tên người đại diện (mỗi dòng một người), nơi ở.
function familySides(api, set, block) {
  const current = () => api.detailBlocks().find(item => item.id === block.id)?.sides ?? [];
  const sideField = (index, key, max, label, multiline = false, placeholder = '') => set.add(textInput({ label, max, multiline, placeholder,
    read: design => design.details?.blocks.find(item => item.id === block.id)?.sides?.[index]?.[key] ?? '',
    write: value => api.patchDetailBlock(block.id, {
      sides: [0, 1].map(position => ({ label: '', names: '', place: '', ...current()[position], ...(position === index ? { [key]: value } : {}) })),
    }, { merge: `details.${block.id}.sides.${index}.${key}` }) }));
  return html('div', 'cs-detail-family', ...[0, 1].map(index => field(t('cardStudio.details.field.side', { number: index + 1 }), html('div', 'cs-detail-family__side',
    sideField(index, 'label', DETAIL_LIMITS.sideLabel, t('cardStudio.details.field.sideLabel'), false, t(`cardStudio.details.field.sideLabelHint${index + 1}`)),
    sideField(index, 'names', DETAIL_LIMITS.sideNames, t('cardStudio.details.field.sideNames'), true),
    sideField(index, 'place', DETAIL_LIMITS.sidePlace, t('cardStudio.details.field.sidePlace'))))));
}

function partnerNames(api, set, block) {
  const current = () => api.detailBlocks().find(item => item.id === block.id)?.partners ?? [];
  return field(t('cardStudio.details.field.partners'), html('div', 'cs-detail-family__partners', ...[0, 1].map(index => set.add(textInput({
    label: t('cardStudio.details.field.partner', { number: index + 1 }), max: DETAIL_LIMITS.partner,
    read: design => design.details?.blocks.find(item => item.id === block.id)?.partners?.[index] ?? '',
    write: value => api.patchDetailBlock(block.id, { partners: [0, 1].map(position => (position === index ? value : current()[position] ?? '')) },
      { merge: `details.${block.id}.partners.${index}` }) })))));
}

function colorList(api, set, block) {
  const list = html('div', 'cs-detail-colors');
  let signature;
  const picker = swatches({ label: t('cardStudio.details.field.addColor'),
    colors: ['#ffffff', '#f4d6d0', '#c8243f', '#f6d56b', '#2f6f52', '#2d3bbf', '#1f2a44', '#2b2230'],
    custom: t('cardStudio.color.custom'), read: () => '', write: value => {
      const current = api.detailBlocks().find(item => item.id === block.id)?.colors ?? [];
      if (current.length < DETAIL_LIMITS.colors && !current.includes(value)) api.patchDetailBlock(block.id, { colors: [...current, value] });
    } });
  set.add({ node: list, update(design) {
    const colors = design.details?.blocks.find(item => item.id === block.id)?.colors ?? [];
    if (signature === colors.join()) return;
    signature = colors.join();
    list.replaceChildren(...colors.map(value => {
      const chip = html('span', 'cs-detail-colors__chip');
      chip.style.setProperty('--swatch', value);
      return html('span', 'cs-detail-colors__item', chip,
        iconButton('close', t('cardStudio.details.removeColor', { color: value }),
          () => api.patchDetailBlock(block.id, { colors: colors.filter(item => item !== value) })));
    }));
  } });
  return field(t('cardStudio.details.field.colors'), html('div', '', list, set.add(picker)));
}

function scheduleEditor(api, set, block) {
  const list = html('ol', 'cs-detail-schedule');
  let signature;
  const entries = () => api.detailBlocks().find(item => item.id === block.id)?.entries ?? [];
  const save = (next, merge) => api.patchDetailBlock(block.id, { entries: next }, merge ? { merge: `details.${block.id}.entries` } : undefined);
  set.add({ node: list, update(design) {
    const current = design.details?.blocks.find(item => item.id === block.id)?.entries ?? [];
    if (signature === current.length) {
      // Giữ con trỏ khi đang gõ; chỉ đồng bộ ô không được focus.
      list.querySelectorAll('input').forEach(input => {
        const value = current[Number(input.dataset.index)]?.[input.dataset.key] ?? '';
        if (document.activeElement !== input && input.value !== value) input.value = value;
      });
      return;
    }
    signature = current.length;
    list.replaceChildren(...current.map((entry, index) => {
      const input = (key, max, label) => {
        const node = html('input', 'cs-input cs-detail-schedule__' + key);
        Object.assign(node, { value: entry[key], maxLength: max });
        node.dataset.index = String(index);
        node.dataset.key = key;
        node.setAttribute('aria-label', label);
        node.addEventListener('input', () => save(entries().map((item, position) => position === index ? { ...item, [key]: node.value } : item), true));
        return node;
      };
      return html('li', '', input('time', DETAIL_LIMITS.entryTime, t('cardStudio.details.field.entryTime', { number: index + 1 })),
        input('text', DETAIL_LIMITS.entryText, t('cardStudio.details.field.entryText', { number: index + 1 })),
        iconButton('trash', t('cardStudio.details.removeEntry', { number: index + 1 }), () => save(entries().filter((_, position) => position !== index))));
    }));
  } });
  const add = button(t('cardStudio.details.addEntry'), () => {
    const current = entries();
    if (current.length < DETAIL_LIMITS.entries) save([...current, { time: '', text: '' }]);
  }, { icon: icon('plus', 16) });
  return field(t('cardStudio.details.field.entries'), html('div', '', list, add));
}

function photoList(api, set, block) {
  const grid = html('div', 'cs-detail-photos');
  const input = fileInput('image/png,image/jpeg,image/webp', true, files => void api.uploadDetailMedia(block.id, files));
  const add = button(t('cardStudio.details.addPhotos', { count: DETAIL_LIMITS.photos }), () => input.click(), { icon: icon('upload', 16) });
  let signature;
  set.add({ node: grid, update(design) {
    const ids = design.details?.blocks.find(item => item.id === block.id)?.assetIds ?? [];
    add.disabled = ids.length >= DETAIL_LIMITS.photos;
    if (signature === ids.join()) return;
    signature = ids.join();
    grid.replaceChildren(...ids.map((id, index) => {
      const image = html('img');
      image.src = api.assetUrl(id);
      image.alt = t('cardStudio.details.photoNumber', { number: index + 1 });
      return html('span', 'cs-detail-photos__item', image,
        iconButton('trash', t('cardStudio.details.removePhoto', { number: index + 1 }), () => api.removeDetailMedia(block.id, id)));
    }));
  } });
  return field(t('cardStudio.details.field.photos'), html('div', '', grid, add, input));
}

function singleMedia(api, set, block) {
  const video = block.type === 'video';
  const audio = block.type === 'music';
  if (video && !api.canUploadVideo) return html('p', 'cs-panel__note', t('cardStudio.tf.videoUnavailable'));
  const accept = video ? 'video/webm,.webm' : audio ? 'audio/*,.mp3,.wav,.m4a,.ogg' : 'image/png,image/jpeg,image/webp';
  const input = fileInput(accept, false, files => void api.uploadDetailMedia(block.id, files));
  const status = html('p', 'cs-panel__note');
  status.setAttribute('role', 'status');
  const pick = button(t(video ? 'cardStudio.tf.uploadVideo' : audio ? 'cardStudio.packet.uploadAudio' : 'cardStudio.photo.upload'), () => input.click(), { icon: icon('upload', 16) });
  const remove = button(t('cardStudio.packet.remove'), () => {
    const current = api.detailBlocks().find(item => item.id === block.id)?.assetId;
    if (current) api.removeDetailMedia(block.id, current);
  }, { icon: icon('trash', 16) });
  set.add({ node: status, update(design) {
    const current = design.details?.blocks.find(item => item.id === block.id)?.assetId;
    remove.hidden = !current;
    status.textContent = t(current ? (video ? 'cardStudio.tf.videoReady' : audio ? 'cardStudio.packet.voiceReady' : 'cardStudio.packet.photoReady')
      : (video ? 'cardStudio.tf.videoEmpty' : audio ? 'cardStudio.details.music.libraryInUse' : 'cardStudio.packet.noPhoto'));
  } });
  return field(t(video ? 'cardStudio.details.field.video' : audio ? 'cardStudio.details.field.audio' : 'cardStudio.details.field.image'),
    html('div', '', html('div', 'cs-button-row', pick, remove), input, status));
}

function blockRow(api, set, block, index, total) {
  const open = api.state.detailBlock === block.id;
  const name = html('span', 'cs-detail-row__label');
  const kind = html('small', '', blockName(block.type));
  // Tên hàng cập nhật theo tiêu đề đang gõ mà không dựng lại hàng (giữ con trỏ trong ô soạn).
  set.add({ node: name, update(design) {
    const title = design.details?.blocks.find(item => item.id === block.id)?.title?.trim();
    name.textContent = title || blockName(block.type);
    kind.hidden = !title;
  } });
  const { chip, summary } = statusLine(set, block);
  const toggle = html('button', 'cs-detail-row__name',
    html('span', 'cs-detail-row__index', String(index + 1).padStart(2, '0')),
    html('span', 'cs-detail-row__main', html('span', 'cs-detail-row__top', name, kind), html('span', 'cs-detail-row__line', chip, summary)));
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', String(open));
  toggle.addEventListener('click', () => {
    api.state.detailBlock = open ? null : block.id;
    api.refreshPanel();
    api.syncView();
  });
  const actions = html('div', 'cs-detail-row__actions',
    iconButton('up', t('cardStudio.details.moveUp'), () => api.moveDetailBlock(block.id, -1), { disabled: index === 0 }),
    iconButton('down', t('cardStudio.details.moveDown'), () => api.moveDetailBlock(block.id, 1), { disabled: index === total - 1 }));
  const row = html('li', 'cs-detail-row' + (block.hidden ? ' is-hidden' : '') + (open ? ' is-open' : ''),
    html('div', 'cs-detail-row__head', toggle, actions), open ? blockEditor(api, set, block) : null);
  row.dataset.blockId = block.id;
  return row;
}

function signatureInput(api, set) {
  return set.add(textInput({ label: t('cardStudio.details.signature'), max: DETAIL_LIMITS.signature,
    placeholder: t('cardStudio.details.signatureHint'), read: design => design.details?.signature ?? '',
    write: value => api.updateDetails(details => { details.signature = value; }, { merge: 'details.signature' }) }));
}

// Danh sách khối theo thứ tự hiện dưới thiệp chính và ô thêm khối.
function blockList(api, set) {
  const list = html('ol', 'cs-detail-list');
  let rows = new ControlSet();
  let signature;
  set.add({ node: list, update(next) {
    const blocks = next.details?.blocks ?? [];
    const shape = JSON.stringify([api.state.detailBlock, blocks.map(block => [block.id, block.type, Boolean(block.hidden)])]);
    if (shape !== signature) {
      signature = shape;
      rows = new ControlSet();
      list.replaceChildren(...(blocks.length ? blocks.map((block, index) => blockRow(api, rows, block, index, blocks.length))
        : [html('li', 'cs-panel__note', t('cardStudio.details.section.empty'))]));
    }
    rows.update(next);
  } });
  const type = html('select', 'cs-select', ...ADDABLE_BLOCKS.map(value => {
    const node = html('option', '', blockName(value));
    node.value = value;
    return node;
  }));
  type.setAttribute('aria-label', t('cardStudio.details.addType'));
  const add = button(t('cardStudio.details.add'), () => api.addDetailBlock(type.value), { icon: icon('plus', 16), className: 'is-primary' });
  return [list, section(t('cardStudio.details.addTitle'), field(t('cardStudio.details.addType'), type), add)];
}

/**
 * Hai cách soạn phần thông tin dưới thiệp chính, hỏi người gửi ngay khi mở thiệp mời (hộp thoại, bảng Chi tiết, canvas).
 * `onPick` nhận 'sections' hoặc 'pages'; `current` đánh dấu cách đang dùng.
 */
export function modeChoices(onPick, current = null) {
  const choice = (mode, art) => {
    const node = html('button', 'cs-mode-choice', html('span', 'cs-mode-choice__art cs-mode-choice__art--' + mode, ...art),
      html('strong', 'cs-mode-choice__title', t(`cardStudio.details.mode.${mode}.title`)),
      html('span', 'cs-mode-choice__text', t(`cardStudio.details.mode.${mode}.text`)),
      html('span', 'cs-mode-choice__hint', t(`cardStudio.details.mode.${mode}.hint`)));
    node.type = 'button';
    node.dataset.mode = mode;
    node.setAttribute('aria-pressed', String(current === mode));
    node.addEventListener('click', () => onPick(mode));
    return node;
  };
  const bar = () => html('span', 'cs-mode-choice__bar');
  const sheet = () => html('span', 'cs-mode-choice__sheet');
  return html('div', 'cs-mode-choices', choice('sections', [bar(), bar(), bar()]), choice('pages', [sheet(), sheet()]));
}

// Thông tin sự kiện điền một lần: các phần Lịch, Đếm ngược, Địa điểm và xác nhận tham dự cùng dùng.
function eventSection(api, set) {
  const label = t('cardStudio.history.event');
  const write = key => value => api.update(design => { design.event = { ...(design.event ?? {}), [key]: value }; }, label, { merge: `event.${key}` });
  const input = (key, options = {}) => set.add(textInput({ label: t(`cardStudio.event.${key}`), read: design => design.event?.[key] ?? '', write: write(key), ...options }));
  const event = api.design().event ?? {};
  // Khung gập lại vẫn cho thấy đã điền gì: tên · ngày giờ · địa điểm.
  const meta = html('small', 'cs-event-section__meta');
  const fold = html('details', 'cs-settings-fold cs-event-section',
    html('summary', '', html('span', 'cs-step', '1'), html('span', 'cs-event-section__head', html('strong', '', t('cardStudio.event.heading')), meta)),
    html('p', 'cs-panel__note', t('cardStudio.event.lead')),
    input('title', { max: 300 }), input('date', { type: 'date' }), input('time', { type: 'time' }), input('place', { max: 300 }),
    input('mapQuery', { max: 300, placeholder: t('cardStudio.event.mapHint') }));
  set.add({ node: meta, update(design) {
    meta.textContent = eventLine(design.event) || t('cardStudio.event.summaryEmpty');
    fold.classList.toggle('is-filled', Boolean(design.event?.date && design.event?.place?.trim()));
  } });
  // Chưa có ngày hoặc địa điểm: mở sẵn để người gửi điền trước.
  fold.open = !event.date || !event.place?.trim();
  return fold;
}

// Đổi cách soạn: nội dung của cách kia vẫn được giữ để quay lại.
function switchMode(api, mode) {
  const other = mode === 'pages' ? 'sections' : 'pages';
  const swap = html('button', 'cs-link-button', t(`cardStudio.details.mode.switchTo.${other}`));
  swap.type = 'button';
  swap.addEventListener('click', () => api.setDetailsMode(other));
  return section(t('cardStudio.details.mode.label'), html('p', 'cs-panel__note', t(`cardStudio.details.mode.current.${mode}`), ' ', swap),
    html('p', 'cs-panel__note', t('cardStudio.details.mode.kept')));
}

// Tự thiết kế: danh sách trang trắng theo thứ tự khách lướt xem; nhấn tên trang để mở soạn như một tấm thiệp.
function pageList(api, set) {
  const list = html('ol', 'cs-detail-list');
  let signature;
  const add = button(t('cardStudio.page.addFull'), () => api.addDetailPage(), { icon: icon('plus', 16), className: 'is-primary' });
  set.add({ node: list, update(design) {
    const pages = detailCustomPages(design);
    add.disabled = cardPages(design).length >= CARD_LIMITS.pages;
    const shape = JSON.stringify(pages.map((page, index) => [page.id, customPageTitle(page, index)]));
    if (shape === signature) return;
    signature = shape;
    list.replaceChildren(...(pages.length ? pages.map((page, index) => {
      const open = html('button', 'cs-detail-row__name',
        html('span', 'cs-detail-row__index', String(index + 1).padStart(2, '0')),
        html('span', 'cs-detail-row__label', customPageTitle(page, index)));
      open.type = 'button';
      open.addEventListener('click', () => api.openDetailPage(page.id));
      const actions = html('div', 'cs-detail-row__actions',
        iconButton('up', t('cardStudio.tf.earlier'), () => api.moveDetailPage(page.id, -1), { disabled: index === 0 }),
        iconButton('down', t('cardStudio.tf.later'), () => api.moveDetailPage(page.id, 1), { disabled: index === pages.length - 1 }),
        iconButton('copy', t('cardStudio.tf.duplicate'), () => api.duplicateDetailPage(page.id), { disabled: add.disabled }),
        iconButton('trash', t('cardStudio.page.remove'), () => api.removeDetailPage(page.id)));
      const row = html('li', 'cs-detail-row', html('div', 'cs-detail-row__head', open, actions));
      row.dataset.pageId = page.id;
      return row;
    }) : [html('li', 'cs-panel__note', t('cardStudio.page.none'))]));
  } });
  return [list, add];
}

export function detailsPanel(api, set) {
  const design = api.design();
  if (design.mode !== 'invitation') return [section(null, html('p', 'cs-panel__lead', t('cardStudio.details.greetingOnly')))];
  const mode = detailsMode(design);
  if (!mode) return [section(null, html('p', 'cs-panel__lead', t('cardStudio.details.mode.ask')),
    html('p', 'cs-panel__note', t('cardStudio.details.mode.askNote')), modeChoices(api.setDetailsMode))];
  const event = section(null, eventSection(api, set));
  if (mode === 'pages') {
    const [list, add] = pageList(api, set);
    // Tự thiết kế không có phần Xác nhận tham dự trong danh sách: công tắc này thêm hai nút ở cuối thiệp.
    const rsvp = set.add(toggle({ label: t('cardStudio.details.rsvpPages'), read: cardRsvpEnabled,
      write: value => api.update(next => { next.event = { ...(next.event ?? {}), rsvp: value }; }, t('cardStudio.history.event')) }));
    return [event, section(t('cardStudio.details.mode.pages.title'), html('p', 'cs-panel__lead', t('cardStudio.page.listLead')), list, add),
      section(null, rsvp, html('p', 'cs-panel__note', t('cardStudio.rsvpSummary.note'))),
      section(null, signatureInput(api, set)), switchMode(api, mode)];
  }
  const [list, add] = blockList(api, set);
  // Bước 2: các phần hiện dưới thiệp chính; nhãn Tự động/Cần điền cho biết phần nào còn việc phải làm.
  const heading = html('h3', 'cs-section__title cs-step-title', html('span', 'cs-step', '2'), t('cardStudio.details.listTitle'));
  return [event, section(null, heading, html('p', 'cs-panel__lead', t('cardStudio.details.lead')), list), add,
    section(null, signatureInput(api, set)), switchMode(api, mode)];
}

// Bìa thiệp mời: chữ phía trên phong thư khi còn đóng.
export function coverPanel(api, set) {
  const design = api.design();
  if (design.mode !== 'invitation') return [section(null, html('p', 'cs-panel__lead', t('cardStudio.details.greetingOnly')))];
  const input = (key, placeholder) => set.add(textInput({ label: t(`cardStudio.cover.field.${key}`), max: DETAIL_LIMITS.cover, placeholder,
    read: next => next.details?.cover?.[key] ?? '',
    write: value => api.updateDetails(details => { details.cover = { ...details.cover, [key]: value }; }, { merge: `details.cover.${key}` }) }));
  const envelope = button(t('cardStudio.cover.envelope'), () => api.showTab('envelope'), { icon: icon('envelope', 16) });
  return [section(null, html('p', 'cs-panel__lead', t('cardStudio.cover.lead')),
    input('kicker', t('cardStudio.cover.kicker')), input('title', t('cardStudio.cover.titleHint')), input('date', t('cardStudio.cover.dateHint')),
    html('p', 'cs-panel__note', t('cardStudio.cover.note')), envelope)];
}
