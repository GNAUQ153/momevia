import { COUNTDOWN_OFFSETS, countdownTarget, createCountdown } from '../../../../shared/card-studio/countdown.js';
import { creatorEnclosures } from './surface-control.js';
import { t } from '../../../../core/i18n.js';
import { enclosedStickerKeys, envelopeLayers, setEnvelopeLayers } from '../../../../shared/card-studio/index.js';
import { html } from '../../render/paint.js';
import { renderSticker } from '../../render/sticker.js';
import { button, dropdown, section, swatches, textInput, toggle } from '../controls.js';
import { createButton } from '../../../../ui/controls.js';
import { giftBoxPrizes, GIFT_BOX_MODE, randomGiftPanel } from './random-gift-panel.js';
import { icon } from '../icons.js';
import { clearSurfaceImage, PAPER_ITEM_ID } from '../../../../shared/card-studio/model.js';
import { itemSections } from './section-picker.js';
import { iconButton, itemSetting, palette } from './panel-controls.js';
import { fontControl } from './font-panel.js';
import { enclosedStickerName } from './sticker-panel.js';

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
  const remove = entry => (entry.kind === 'decor' ? api.removeDecor(entry.item.id) : api.setItem(entry.key, null));
  const render = design => {
    // Danh sách hiển thị từ trên cùng xuống dưới cùng; "lên trước" = lên một lớp.
    const layers = envelopeLayers(design).reverse();
    const stickers = enclosedStickerKeys(design.items);
    const sortable = layers.length > 1;
    empty.hidden = layers.length > 0;
    lead.hidden = !sortable;
    list.hidden = !layers.length;
    list.classList.toggle('is-sortable', sortable);
    list.replaceChildren(...layers.map((entry, index) => {
      const enclosed = entry.kind === 'sticker';
      const name = enclosed && stickers.length > 1
        ? enclosedStickerName(api, design.items, entry.key, stickers) : itemOrderName(entry);
      const art = enclosed || entry.kind === 'decor'
        ? renderSticker(entry.item.stickerId, entry.item, api.assetUrl) : icon(ORDER_ICONS[entry.kind], 18);
      const badge = !sortable ? '' : index === 0 ? t('cardStudio.itemOrder.top') : index === layers.length - 1 ? t('cardStudio.itemOrder.bottom') : '';
      const grip = sortable ? html('span', 'cs-item-order__grip', icon('grip', 18)) : null;
      if (grip) {
        grip.title = t('cardStudio.itemOrder.drag');
        grip.setAttribute('aria-hidden', 'true');
      }
      const open = createButton({ class: 'cs-item-order__open' }, html('span', 'cs-layer__name', name),
        badge ? html('small', 'cs-item-order__badge', badge) : null);
      open.addEventListener('click', () => {
        if (enclosed) api.showTab('stickers', entry.key);
        else api.showTab(entry.kind === 'decor' ? 'decor' : itemSections[entry.kind]);
      });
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
  return [section(null, creatorEnclosures(api), lead, list, empty)];
}

function loosePaperPanel(api, set) {
  const edit = button(t('cardStudio.paper.edit'), () => api.selectPage(PAPER_ITEM_ID), { icon: icon('content', 18) });
  const add = button(t('cardStudio.paper.add'), () => {
    const style = structuredClone(api.document().cardStudio.card);
    delete style.ink;
    clearSurfaceImage(style);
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

export { itemsPanel, giftPanel, countdownPanel, loosePaperPanel };
