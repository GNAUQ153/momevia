import { t } from '../../core/i18n.js';

export function renderFlipAlbum(props, { mode, signal, motion, renderPhoto }) {
  const live = ['preview', 'public'].includes(mode);
  const album = document.createElement('section');
  album.className = 'gift-runtime-interaction gift-flip-album';
  album.setAttribute('aria-label', t('stationery.album'));
  const photos = props.photos.filter(photo => photo.assetId || photo.sourceArtwork);
  if (!photos.length) {
    album.textContent = t('stationery.albumEmpty');
    return album;
  }
  for (const [index, photo] of photos.entries()) {
    const tile = document.createElement(live ? 'button' : 'div');
    tile.className = 'gift-flip-album-tile';
    tile.style.setProperty('--album-turn', [-6, 3, 6][index] + 'deg');
    const front = document.createElement('span');
    front.className = 'gift-flip-album-side gift-flip-album-front';
    const caption = document.createElement('span');
    caption.className = 'gift-flip-album-caption';
    caption.textContent = photo.caption;
    front.append(renderPhoto(photo), caption);
    const back = document.createElement('span');
    back.className = 'gift-flip-album-side gift-flip-album-back';
    back.textContent = photo.caption || t('stationery.photoBack');
    back.setAttribute('aria-hidden', 'true');
    tile.append(front, back);
    if (live) {
      tile.type = 'button';
      tile.setAttribute('aria-label', t('stationery.flipPhoto', { index: index + 1 }));
      tile.setAttribute('aria-pressed', 'false');
      tile.addEventListener('click', () => {
        const flipped = tile.getAttribute('aria-pressed') !== 'true';
        tile.classList.toggle('gift-flip-album-instant', motion?.enabled() === false);
        tile.setAttribute('aria-pressed', String(flipped));
        front.setAttribute('aria-hidden', String(flipped));
        back.setAttribute('aria-hidden', String(!flipped));
        if (flipped) tile.setAttribute('aria-label', t('stationery.flipPhoto', { index: index + 1 }) + ' · ' + back.textContent);
        else tile.setAttribute('aria-label', t('stationery.flipPhoto', { index: index + 1 }));
      }, { signal });
    }
    album.append(tile);
  }
  return album;
}
