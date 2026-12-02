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

export function vinylLabel(design) {
  const label = html('span', 'cs-insert__label', 'M');
  label.style.setProperty('--insert-label', mix(design.seal.color, '#fbf2de', .68));
  label.setAttribute('aria-hidden', 'true');
  return label;
}

export function envelopeInserts(design, assetUrl, itemButton) {
  const { photo, record, sticker } = design.items;
  return [
    sticker && itemButton('sticker', 'cs-insert--sticker', html('span', 'cs-insert__art', renderSticker(sticker.stickerId))),
    record && itemButton('record', 'cs-insert--record', vinylLabel(design)),
    photo && itemButton('photo', 'cs-insert--print', html('span', 'cs-insert__window', memoryPhoto(photo, assetUrl, ''))),
  ].filter(Boolean);
}
