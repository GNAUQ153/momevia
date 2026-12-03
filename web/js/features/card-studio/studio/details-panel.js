import { t } from '../../../core/i18n.js';
import { DETAIL_BLOCKS, DETAIL_FIELDS, DETAIL_LIMITS } from '../../../shared/card-studio/index.js';
import { html } from '../render/paint.js';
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
    if (key === 'assetIds') controls.push(photoList(api, set, block));
    if (key === 'assetId') controls.push(singleMedia(api, set, block));
  }
  if (['eventInfo', 'saveDate', 'countdown', 'location', 'map'].includes(block.type)) {
    const edit = html('button', 'cs-link-button', t('cardStudio.details.editEvent'));
    edit.type = 'button';
    edit.addEventListener('click', () => api.showTab('event'));
    controls.push(html('p', 'cs-panel__note', t('cardStudio.details.usesEvent'), ' ', edit));
  }
  return html('div', 'cs-detail-editor', ...controls);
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
  if (video && !api.canUploadVideo) return html('p', 'cs-panel__note', t('cardStudio.tf.videoUnavailable'));
  const input = fileInput(video ? 'video/webm,.webm' : 'image/png,image/jpeg,image/webp', false, files => void api.uploadDetailMedia(block.id, files));
  const status = html('p', 'cs-panel__note');
  status.setAttribute('role', 'status');
  const pick = button(t(video ? 'cardStudio.tf.uploadVideo' : 'cardStudio.photo.upload'), () => input.click(), { icon: icon('upload', 16) });
  const remove = button(t('cardStudio.packet.remove'), () => {
    const current = api.detailBlocks().find(item => item.id === block.id)?.assetId;
    if (current) api.removeDetailMedia(block.id, current);
  }, { icon: icon('trash', 16) });
  set.add({ node: status, update(design) {
    const current = design.details?.blocks.find(item => item.id === block.id)?.assetId;
    remove.hidden = !current;
    status.textContent = t(current ? (video ? 'cardStudio.tf.videoReady' : 'cardStudio.packet.photoReady')
      : (video ? 'cardStudio.tf.videoEmpty' : 'cardStudio.packet.noPhoto'));
  } });
  return field(t(video ? 'cardStudio.details.field.video' : 'cardStudio.details.field.image'),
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

export function detailsPanel(api, set) {
  const design = api.design();
  if (design.mode !== 'invitation') return [section(null, html('p', 'cs-panel__lead', t('cardStudio.details.greetingOnly')))];
  if (!design.details) return [section(null, html('p', 'cs-panel__lead', t('cardStudio.details.lead')),
    button(t('cardStudio.details.seed'), () => api.seedDetails(), { icon: icon('plus', 16), className: 'is-primary' }))];
  const list = html('ol', 'cs-detail-list');
  let rows = new ControlSet();
  let signature;
  set.add({ node: list, update(next) {
    const blocks = next.details?.blocks ?? [];
    const shape = JSON.stringify([api.state.detailBlock, blocks.map(block => [block.id, block.type, Boolean(block.hidden)])]);
    if (shape !== signature) {
      signature = shape;
      rows = new ControlSet();
      list.replaceChildren(...blocks.map((block, index) => blockRow(api, rows, block, index, blocks.length)));
    }
    rows.update(next);
  } });
  const type = html('select', 'cs-select', ...DETAIL_BLOCKS.map(value => {
    const node = html('option', '', blockName(value));
    node.value = value;
    return node;
  }));
  type.setAttribute('aria-label', t('cardStudio.details.addType'));
  const add = button(t('cardStudio.details.add'), () => api.addDetailBlock(type.value), { icon: icon('plus', 16), className: 'is-primary' });
  return [section(null, html('p', 'cs-panel__lead', t('cardStudio.details.lead')), list),
    section(t('cardStudio.details.addTitle'), field(t('cardStudio.details.addType'), type), add)];
}
