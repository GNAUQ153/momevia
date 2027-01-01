import { html, mix } from './paint.js';
import { renderSticker } from './sticker.js';
import { t } from '../../../core/i18n.js';
import { countdownTarget } from '../../../shared/card-studio/countdown.js';
import { enclosedStickerKeys } from '../../../shared/card-studio/model.js';
import { CARD_FONTS } from './card.js';
import { countdownFrame } from './paper/utilities.js';

export function countdownTicket(timer, compact = false) {
  const date = new Date(countdownTarget(timer));
  const [title, clock] = countdownFrame(date, timer.title?.trim() || t('cardStudio.timer.defaultTitle'));
  if (!timer.title?.trim()) title.className = 'cs-timer__default';
  const message = html('span', 'cs-timer__message', timer.message?.trim() || t('cardStudio.timer.arrived'));
  if (!compact) message.setAttribute('role', 'status');
  const ticket = html(compact ? 'span' : 'div', 'cs-timer ' + (compact ? 'cs-timer--mini' : 'cs-viewer__sheet'), title, clock, message);
  const font = CARD_FONTS[timer.font] ?? CARD_FONTS.sans;
  Object.assign(ticket.style, { fontFamily: font.family, fontStyle: font.style, color: timer.color ?? '#582137',
    backgroundColor: timer.paper ?? '#fff3e3' });
  if (!compact) {
    const local = new Date(timer.dateTime + 'Z').toLocaleString(document.documentElement.lang || 'vi',
      { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
    const target = html('time', 'cs-timer__target', local + ' · UTC' + timer.offset);
    target.dateTime = date.toISOString();
    ticket.append(target);
  }
  return ticket;
}

export function memoryPhoto(photo, assetUrl, label) {
  const image = html('img');
  image.alt = label;
  image.draggable = false;
  image.decoding = 'async';
  image.src = assetUrl(photo.assetId);
  return image;
}

export const vinylLabelColor = design => design.items.record?.color ?? mix(design.seal.color, '#fbf2de', .68);

export function enclosureSticker(sticker, assetUrl) {
  const art = renderSticker(sticker.stickerId, sticker, assetUrl);
  if (sticker.animate && !art?.dataset.motion) art?.classList.add('is-animated');
  return art;
}

export function vinylLabel(design) {
  const label = html('span', 'cs-insert__label');
  label.style.setProperty('--insert-label', vinylLabelColor(design));
  label.setAttribute('aria-hidden', 'true');
  return label;
}

// Hộp quà vẽ bằng CSS: thân hộp, nắp và nơ theo màu người gửi chọn.
export function giftBox(gift) {
  const box = html('span', 'cs-gift',
    html('span', 'cs-gift__lid', html('span', 'cs-gift__bow')),
    html('span', 'cs-gift__body'));
  box.style.setProperty('--gift-color', gift.color ?? '#c8243f');
  box.style.setProperty('--gift-ribbon', gift.ribbon ?? '#f6d56b');
  box.setAttribute('aria-hidden', 'true');
  return box;
}

function stickerInserts(design, assetUrl, itemButton, keys) {
  if (!keys.length) return [];
  const columns = Math.min(keys.length, Math.ceil(Math.sqrt(keys.length * 1.4)));
  const rows = Math.ceil(keys.length / columns);
  const packet = design.envelope.delivery === 'red-packet';
  const cell = Math.min(55, 100 / columns, 72 / rows);
  // % bề rộng lớp vật phẩm, từ đáy qua miệng túi (69 hoặc 184), rồi
  // chừa phần thiệp chính nhô ra. Hàng cuối nằm sát thiệp nhất.
  const baseline = packet ? 184 + 85 : 69 + 32;
  return keys.map((key, index) => {
    const sticker = design.items[key];
    const art = html('span', 'cs-insert__art', enclosureSticker(sticker, assetUrl));
    const button = itemButton(key, 'cs-insert--sticker', art);
    const scale = (sticker.size ?? 100) / 100;
    if (keys.length === 1 && !packet) {
      const rise = design.items.card.enabled ? 192 : 172;
      button.style.width = (38 * scale) + '%';
      button.style.setProperty('--item-rise', ((rise + 50) / scale - 50) + '%');
      return button;
    }
    // Tâm ô tính theo chiều rộng túi, độc lập cỡ từng sticker. Chừa khoảng giữa
    // cho thiệp chính và căn giữa hàng cuối khi hàng đó ít sticker hơn.
    const row = Math.floor(index / columns);
    const count = Math.min(columns, keys.length - row * columns);
    const width = cell * .68 * scale;
    const left = 50 + (index % columns - (count - 1) / 2) * cell;
    const center = baseline + (rows - row - .5) * cell;
    button.style.width = width + '%';
    button.style.setProperty('--item-left', left + '%');
    button.style.setProperty('--item-rise', (center / width * 100 - 50) + '%');
    art.style.height = '100%';
    return button;
  });
}

export function envelopeInserts(design, assetUrl, itemButton, stickerKeys = enclosedStickerKeys(design.items)) {
  const { countdown, decor, gift, photo, record, video } = design.items;
  const cover = video?.posterId ? memoryPhoto({ assetId: video.posterId }, assetUrl, '') : null;
  return [
    ...stickerInserts(design, assetUrl, itemButton, stickerKeys),
    record && itemButton('record', 'cs-insert--record', vinylLabel(design)),
    // Ảnh hiện đơn giản, không khung.
    photo && itemButton('photo', 'cs-insert--photo', memoryPhoto(photo, assetUrl, '')),
    video && itemButton('video', 'cs-insert--video', html('span', 'cs-insert__window', cover, html('span', 'cs-insert__play', '\u25b6'))),
    gift && itemButton('gift', 'cs-insert--gift', giftBox(gift)),
    countdown && itemButton('countdown', 'cs-insert--countdown', countdownTicket(countdown, true)),
    ...(decor?.stickers ?? []).map(entry => itemButton('decor:' + entry.id, 'cs-insert--decor',
      html('span', 'cs-insert__art', enclosureSticker(entry, assetUrl)), entry)),
  ].filter(Boolean);
}
