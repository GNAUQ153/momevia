import { t } from '../../../core/i18n.js';
import { createTextControl } from '../../../ui/controls.js';
import { CARD_LIMITS, elementId } from '../../../shared/card-studio/model.js';
import { addPrize, GIFT_MODES, prizeGroups, removePrize, setPrizeWeight } from '../../../shared/card-studio/random-gift.js';
import { icon } from './icons.js';
import { html } from '../render/paint.js';
import { button, choices, section } from './controls.js';

const label = (key, params) => t('cardStudio.randomGift.' + key, params);

// Mã của Random Gift nằm trong Hộp quà (vật phẩm), phân biệt với mã phần tử trên thiệp.
export const GIFT_BOX_PRIZES = 'item:gift';
// Kiểu quay mặc định của Hộp quà: thẻ quà úp, đổi nhanh rồi lật ra món trúng.
export const GIFT_BOX_MODE = 'shuffle';
const EMPTY = Object.freeze({ mode: GIFT_BOX_MODE, prizes: Object.freeze([]) });

/** Random Gift của phần tử trên thiệp. */
export function elementPrizes(id, api) {
  return {
    id,
    read: design => design.card.elements.find(item => item.id === id)?.props,
    edit: (mutate, key) => api.updateElement(id, item => mutate(item.props), key, false),
  };
}

/** Random Gift bên trong Hộp quà của phong thư. */
export function giftBoxPrizes(api) {
  return { id: GIFT_BOX_PRIZES, read: design => design.items.gift, edit: mutate => api.editGift(mutate) };
}

export function randomGiftPanel(target, api, set) {
  const id = target.id;
  const canUpload = id === GIFT_BOX_PRIZES || api.canUploadDesignMedia;
  // Hộp quà cũ (chỉ có lời nhắn) chưa có danh sách quà: coi như danh sách rỗng.
  const read = design => {
    const props = target.read(design);
    return props?.prizes ? props : { ...EMPTY, ...(props?.mode ? { mode: props.mode } : {}) };
  };
  const edit = mutate => target.edit(props => mutate(props.prizes), 'prizes');
  const mode = choices({ label: label('mode'), options: GIFT_MODES.map(key => [key, label(key)]),
    read: design => read(design).mode, write: value => target.edit(props => { props.mode = value; }, 'mode') });
  const input = createTextControl({ class: 'cs-input', maxlength: CARD_LIMITS.text,
    placeholder: label('name'), 'aria-label': label('name') });
  const photo = html('input');
  Object.assign(photo, { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true });
  const pick = button(label('addPhoto'), () => photo.click(), { icon: icon('photos', 15) });
  pick.hidden = !canUpload;
  const resetPhoto = button(t('cardStudio.photo.remove'), () => { photo.value = ''; showPhoto(); });
  function showPhoto() {
    pick.querySelector('span').textContent = photo.files[0]?.name ?? label('addPhoto');
    resetPhoto.hidden = !photo.files.length;
  }
  photo.addEventListener('change', showPhoto);
  showPhoto();
  const add = button(label('add'), async () => {
    const name = input.value.trim();
    if (!name) return;
    input.disabled = pick.disabled = resetPhoto.disabled = add.disabled = true;
    try {
      if (await api.addGiftPrize(id, name, photo.files[0])) {
        input.value = photo.value = '';
        showPhoto();
      }
    } finally {
      input.disabled = pick.disabled = resetPhoto.disabled = false;
      add.disabled = !input.value.trim();
      if (input.isConnected) input.focus();
    }
  }, { className: 'is-primary', icon: icon('plus', 15) });
  add.disabled = true;
  input.addEventListener('input', () => { add.disabled = !input.value.trim(); });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); add.click(); }
  });
  const list = html('div', 'cs-prizes');
  const odds = section(label('odds'));
  const rows = new Map();

  function createRow(key) {
    const name = html('input', 'cs-input');
    name.maxLength = CARD_LIMITS.text;
    name.addEventListener('change', () => {
      const value = name.value.trim();
      if (value) edit(prizes => {
        const group = prizeGroups(prizes).find(prize => prize.id === key);
        for (const entry of group.entries) entry.name = value;
      });
      name.value = read(api.design()).prizes.find(prize => prize.id === key)?.name ?? '';
    });
    const image = html('img', 'cs-prize-thumb');
    image.alt = '';
    const file = html('input');
    Object.assign(file, { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true });
    file.onchange = () => {
      const [chosen] = file.files;
      file.value = '';
      if (chosen) void api.setPrizePhoto(id, key, chosen);
    };
    const upload = html('button', 'cs-prize-photo', icon('photos', 19), image);
    upload.type = 'button';
    upload.onclick = () => file.click();
    upload.hidden = !canUpload;
    const clear = button(t('cardStudio.photo.remove'), () => api.setPrizePhoto(id, key, null));
    const remove = html('button', 'cs-icon-button', icon('trash', 16));
    remove.type = 'button';
    remove.onclick = () => edit(prizes => removePrize(prizes, key));
    const quantity = button('', () => edit(prizes => {
      const prize = prizes.find(prize => prize.id === key);
      addPrize(prizes, elementId(), prize.name, prize.assetId);
    }), { icon: icon('plus', 12) });
    const entry = html('div', 'cs-prize-entry', upload, name, quantity, remove, clear, file);
    const weight = html('input', 'cs-input');
    Object.assign(weight, { type: 'number', min: '0', max: '100', step: '0.01' });
    weight.addEventListener('change', () => {
      if (weight.validity.valid && Number.isFinite(weight.valueAsNumber))
        edit(prizes => setPrizeWeight(prizes, key, Math.round(weight.valueAsNumber * 100)));
      weight.value = String(prizeGroups(read(api.design()).prizes).find(prize => prize.id === key).weight / 100);
    });
    const title = html('span');
    const thumb = html('img', 'cs-prize-rate-photo');
    thumb.alt = '';
    const chance = html('label', 'cs-prize-chance', thumb, title, weight, '%');
    list.append(entry);
    odds.append(chance);
    return { entry, chance, update(prize, index, count) {
      if (document.activeElement !== name) name.value = prize.name;
      name.setAttribute('aria-label', label('number', { number: index + 1 }));
      quantity.querySelector('span').textContent = '×' + prize.entries.length;
      quantity.title = label('another', { name: prize.name });
      quantity.setAttribute('aria-label', quantity.title);
      remove.title = label('remove') + ' · ' + prize.name;
      remove.setAttribute('aria-label', remove.title);
      upload.title = t(prize.assetId ? 'cardStudio.photo.replace' : 'cardStudio.photo.upload') + ' · ' + prize.name;
      upload.setAttribute('aria-label', upload.title);
      title.textContent = prize.name;
      if (document.activeElement !== weight) weight.value = String(prize.weight / 100);
      weight.disabled = count === 1;
      clear.hidden = image.hidden = thumb.hidden = !prize.assetId;
      for (const node of [image, thumb]) {
        if (prize.assetId && node.getAttribute('src') !== api.assetUrl(prize.assetId)) node.src = api.assetUrl(prize.assetId);
        if (!prize.assetId) node.removeAttribute('src');
      }
    } };
  }
  set.add({ node: list, update(design) {
    const prizes = prizeGroups(read(design).prizes);
    const ids = new Set(prizes.map(prize => prize.id));
    for (const [key, row] of rows) if (!ids.has(key)) {
      row.entry.remove();
      row.chance.remove();
      rows.delete(key);
    }
    prizes.forEach((prize, index) => {
      if (!rows.has(prize.id)) rows.set(prize.id, createRow(prize.id));
      const row = rows.get(prize.id);
      // Undoing a deletion may restore a row in the middle.
      if (list.children[index] !== row.entry) list.insertBefore(row.entry, list.children[index] ?? null);
      if (odds.children[index + 1] !== row.chance) odds.insertBefore(row.chance, odds.children[index + 1] ?? null);
      row.update(prize, index, prizes.length);
    });
    odds.hidden = !prizes.length;
  } });
  return [set.add(mode), section(label('prizes'), html('div', 'cs-prize-add', input,
    html('div', 'cs-button-row', pick, resetPhoto, add), photo), list,
    html('p', 'cs-panel__note', label('addHint'))), odds];
}
