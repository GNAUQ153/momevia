import { t } from '../../../core/i18n.js';
import { CARD_RECORD_TRACKS, DETAIL_BLOCKS, DETAIL_FIELDS, DETAIL_LIMITS, DETAIL_SECTIONS, detailSection } from '../../../shared/card-studio/index.js';
import { detailSectionIds, detailsLayout } from '../render/details.js';
import { html } from '../render/paint.js';
import { soundtrackById } from '../../../shared/canvas/soundtracks.js';
import { ControlSet, button, choices, field, section, swatches, textInput } from './controls.js';
import { icon } from './icons.js';

// Bảng "Nội dung chi tiết" của thiệp mời: danh sách khối (thêm, sắp xếp, ẩn, xoá) và ô soạn của khối đang mở.
// Khối nằm ở vùng cuộn dưới phong thư; không lẫn với vật phẩm tương tác trong phong thư.

const blockName = type => t(`cardStudio.details.block.${type}.title`);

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
  const controls = [];
  for (const key of DETAIL_FIELDS[block.type]) {
    if (key === 'title') controls.push(set.add(textInput({ label: t('cardStudio.details.field.title'), max: DETAIL_LIMITS.title,
      placeholder: blockName(block.type), read: read('title'), write: write('title') })));
    if (key === 'text') controls.push(set.add(textInput({ label: t(`cardStudio.details.field.text.${block.type}`), multiline: true,
      max: block.type === 'story' ? DETAIL_LIMITS.story : DETAIL_LIMITS.text, read: read('text'), write: write('text') })));
    if (key === 'query') controls.push(set.add(textInput({ label: t('cardStudio.details.field.query'), max: DETAIL_LIMITS.query,
      placeholder: t('cardStudio.event.mapHint'), read: read('query'), write: write('query') })));
    if (key === 'display') controls.push(set.add(choices({ label: t('cardStudio.details.field.display'),
      options: [['link', t('cardStudio.details.map.link')], ['embed', t('cardStudio.details.map.embed')]],
      read: design => read('display')(design) ?? 'link', write: write('display', false) })));
    if (key === 'colors') controls.push(colorList(api, set, block));
    if (key === 'entries') controls.push(scheduleEditor(api, set, block));
    if (key === 'sides') controls.push(familySides(api, set, block));
    if (key === 'partners') controls.push(partnerNames(api, set, block));
    if (key === 'monogram') controls.push(set.add(textInput({ label: t('cardStudio.details.field.monogram'), max: DETAIL_LIMITS.monogram,
      placeholder: 'B&D', read: read('monogram'), write: write('monogram') })));
    if (key === 'assetIds') controls.push(photoList(api, set, block));
    if (key === 'assetId') controls.push(singleMedia(api, set, block));
    if (key === 'trackId') controls.push(set.add(choices({ label: t('cardStudio.packet.music'),
      options: CARD_RECORD_TRACKS.map(id => [id, t(soundtrackById(id).titleKey)]),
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
  if (['eventInfo', 'saveDate', 'calendar', 'countdown', 'location', 'map'].includes(block.type)) {
    const edit = html('button', 'cs-link-button', t('cardStudio.details.editEvent'));
    edit.type = 'button';
    edit.addEventListener('click', () => api.showTab('event'));
    controls.push(html('p', 'cs-panel__note', t('cardStudio.details.usesEvent'), ' ', edit));
  }
  return html('div', 'cs-detail-editor', ...controls);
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
  const toggle = html('button', 'cs-detail-row__name',
    html('span', 'cs-detail-row__index', String(index + 1).padStart(2, '0')), name, kind);
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', String(open));
  toggle.addEventListener('click', () => {
    api.state.detailBlock = open ? null : block.id;
    api.refreshPanel();
    api.syncView();
  });
  const actions = html('div', 'cs-detail-row__actions',
    iconButton('up', t('cardStudio.details.moveUp'), () => api.moveDetailBlock(block.id, -1), { disabled: index === 0 }),
    iconButton('down', t('cardStudio.details.moveDown'), () => api.moveDetailBlock(block.id, 1), { disabled: index === total - 1 }),
    iconButton(block.hidden ? 'eye-off' : 'eye', t(block.hidden ? 'cardStudio.details.show' : 'cardStudio.details.hide'),
      () => api.patchDetailBlock(block.id, { hidden: !block.hidden })),
    iconButton('trash', t('cardStudio.details.remove'), () => api.removeDetailBlock(block.id)));
  const row = html('li', 'cs-detail-row' + (block.hidden ? ' is-hidden' : '') + (open ? ' is-open' : ''),
    html('div', 'cs-detail-row__head', toggle, actions), open ? blockEditor(api, set, block) : null);
  row.dataset.blockId = block.id;
  return row;
}

// Cách trình bày: cuộn dọc hoặc mục lục + trang con.
function layoutChoice(api, set) {
  return set.add(choices({ label: t('cardStudio.details.layout.label'),
    options: [['hub', t('cardStudio.details.layout.hub')], ['scroll', t('cardStudio.details.layout.scroll')]],
    read: design => detailsLayout(design), write: value => {
      api.updateDetails(details => { details.layout = value; });
      api.showDetailsPage('hub');
    } }));
}

function signatureInput(api, set) {
  return set.add(textInput({ label: t('cardStudio.details.signature'), max: DETAIL_LIMITS.signature,
    placeholder: t('cardStudio.details.signatureHint'), read: design => design.details?.signature ?? '',
    write: value => api.updateDetails(details => { details.signature = value; }, { merge: 'details.signature' }) }));
}

// Tiêu đề và dòng gợi ý trên từng khung của trang mục lục.
function sectionCopy(api, set) {
  return detailSectionIds().map(id => {
    const write = key => value => api.updateDetails(details => {
      details.sections ??= {};
      details.sections[id] = { ...details.sections[id], [key]: value };
    }, { merge: `details.sections.${id}.${key}` });
    const open = button(t('cardStudio.details.hub.edit'), () => api.showDetailsPage(id), { icon: icon('details', 16) });
    return section(t(`cardStudio.step.${id}`),
      set.add(textInput({ label: t('cardStudio.details.hub.title'), max: DETAIL_LIMITS.sectionTitle,
        placeholder: t(`cardStudio.details.section.${id}.title`), read: design => design.details?.sections?.[id]?.title ?? '', write: write('title') })),
      // Trang Nhạc mở từ huy hiệu đĩa than nên không có dòng gợi ý trên khung.
      id === 'music' ? null : set.add(textInput({ label: t('cardStudio.details.hub.text'), max: DETAIL_LIMITS.sectionText,
        placeholder: t(`cardStudio.details.section.${id}.text`), read: design => design.details?.sections?.[id]?.text ?? '', write: write('text') })),
      open);
  });
}

// Danh sách khối (chỉ các khối thuộc trang con đang soạn khi dùng bố cục mục lục) và ô thêm khối.
function blockList(api, set, page) {
  const inPage = block => !page || detailSection(block.type) === page;
  const list = html('ol', 'cs-detail-list');
  let rows = new ControlSet();
  let signature;
  set.add({ node: list, update(next) {
    const all = next.details?.blocks ?? [];
    const blocks = all.filter(inPage);
    const shape = JSON.stringify([api.state.detailBlock, blocks.map(block => [block.id, block.type, Boolean(block.hidden)])]);
    if (shape !== signature) {
      signature = shape;
      rows = new ControlSet();
      list.replaceChildren(...(blocks.length ? blocks.map((block, index) => blockRow(api, rows, block, index, blocks.length))
        : [html('li', 'cs-panel__note', t('cardStudio.details.section.empty'))]));
    }
    rows.update(next);
  } });
  const types = page ? DETAIL_SECTIONS[page] : DETAIL_BLOCKS;
  const type = html('select', 'cs-select', ...types.map(value => {
    const node = html('option', '', blockName(value));
    node.value = value;
    return node;
  }));
  type.setAttribute('aria-label', t('cardStudio.details.addType'));
  const add = button(t('cardStudio.details.add'), () => api.addDetailBlock(type.value), { icon: icon('plus', 16), className: 'is-primary' });
  return [list, section(t('cardStudio.details.addTitle'), field(t('cardStudio.details.addType'), type), add)];
}

export function detailsPanel(api, set) {
  const design = api.design();
  if (design.mode !== 'invitation') return [section(null, html('p', 'cs-panel__lead', t('cardStudio.details.greetingOnly')))];
  if (!design.details) return [section(null, html('p', 'cs-panel__lead', t('cardStudio.details.lead')),
    button(t('cardStudio.details.seed'), () => api.seedDetails(), { icon: icon('plus', 16), className: 'is-primary' }))];
  if (detailsLayout(design) === 'scroll') {
    const [list, add] = blockList(api, set, null);
    return [section(null, html('p', 'cs-panel__lead', t('cardStudio.details.lead')), layoutChoice(api, set), list), add,
      section(null, signatureInput(api, set))];
  }
  const page = api.detailsPage();
  if (page === 'hub' || !DETAIL_SECTIONS[page]) {
    return [section(null, html('p', 'cs-panel__lead', t('cardStudio.details.hub.lead')), layoutChoice(api, set)),
      ...sectionCopy(api, set), section(null, signatureInput(api, set))];
  }
  const [list, add] = blockList(api, set, page);
  const back = button(t('cardStudio.details.hub.back'), () => api.showDetailsPage('hub'), { icon: icon('back', 16) });
  return [section(t(`cardStudio.step.${page}`), html('p', 'cs-panel__lead', t(`cardStudio.details.section.${page}.lead`)), back, list), add];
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
