import { escapeHtml } from '../../shared/locale.js';
import { creatorCopy as c } from './copy.js';

export const avatarImages = {
  cat: '/assets/card-studio/reference-stickers/02-gold-eyed-kitten.webp',
  heart: '/assets/stationery-kit/stickers/heart-ribbon.webp',
  bloom: '/assets/stationery-kit/stickers/cherry-blossom.webp',
};

const savedPhoto = /^photo:[a-f0-9-]{36}$/i;
const preview = /^data:image\/(?:png|webp|jpeg);base64,/;

export function avatarKey(value) {
  if (savedPhoto.test(value) || preview.test(value)) return 'photo';
  return Object.hasOwn(avatarImages, value) ? value : 'cat';
}

export function image(value) {
  const src = savedPhoto.test(value) ? '/api/designs/creator/avatars/' + value.slice(6)
    : preview.test(value) ? value : avatarImages[avatarKey(value)];
  return `<img src="${escapeHtml(src)}" alt="" draggable="false">`;
}

export async function previewAvatar(file) {
  if (file.size > 2 * 1024 * 1024) throw new Error(c('avatarTooLarge'));
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error(c('avatarInvalid'));
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(c('avatarInvalid')));
    reader.readAsDataURL(file);
  });
  const img = new Image();
  img.src = data;
  await img.decode().catch(() => { throw new Error(c('avatarInvalid')); });
  if (img.naturalWidth > 8192 || img.naturalHeight > 8192 || img.naturalWidth * img.naturalHeight > 16000000)
    throw new Error(c('avatarTooLarge'));
  return data;
}
