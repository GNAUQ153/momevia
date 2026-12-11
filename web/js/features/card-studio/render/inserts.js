import { html, mix } from './paint.js';
import { renderSticker } from './sticker.js';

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

export function envelopeInserts(design, assetUrl, itemButton) {
  const { decor, gift, photo, record, sticker, video } = design.items;
  const cover = video?.posterId ? memoryPhoto({ assetId: video.posterId }, assetUrl, '') : null;
  const stickerButton = sticker && itemButton('sticker', 'cs-insert--sticker', html('span', 'cs-insert__art', enclosureSticker(sticker, assetUrl)));
  if (stickerButton) {
    const scale = (sticker.size ?? 100) / 100;
    const rise = design.items.card.enabled ? 192 : 172;
    stickerButton.style.width = (38 * scale) + '%';
    // Giữ tâm sticker tại cùng một vị trí khi thay đổi kích thước.
    stickerButton.style.setProperty('--item-rise', ((rise + 50) / scale - 50) + '%');
  }
  return [
    stickerButton,
    record && itemButton('record', 'cs-insert--record', vinylLabel(design)),
    // Ảnh hiện đơn giản, không khung.
    photo && itemButton('photo', 'cs-insert--photo', memoryPhoto(photo, assetUrl, '')),
    video && itemButton('video', 'cs-insert--video', html('span', 'cs-insert__window', cover, html('span', 'cs-insert__play', '\u25b6'))),
    gift && itemButton('gift', 'cs-insert--gift', giftBox(gift)),
    ...(decor?.stickers ?? []).map(entry => itemButton('decor:' + entry.id, 'cs-insert--decor',
      html('span', 'cs-insert__art', enclosureSticker(entry, assetUrl)), entry)),
  ].filter(Boolean);
}
