// Thư viện sticker của Card Studio: hình vẽ tay dạng SVG (hệ toạ độ 100 × 100, nền trong suốt).
// Mỗi phần hình có vai trò màu: 'color' (màu chính, người dùng đổi được), 'accent' (màu nhấn), 'paper', 'ink' hoặc mã hex cố định.
// Viền giấy trắng kiểu sticker bế (die-cut) và nét mực được renderer thêm, nên mọi sticker đồng bộ một phong cách.
// Chỉ là dữ liệu: server dùng danh sách mã để kiểm tra, client dùng để vẽ.

import { managedSticker, UPLOADED_STICKER } from './stickers/managed-stickers.js';
import { animatedStickers, stationeryStickers } from './stickers/stationery-stickers.js';
import { vintageIllustrations } from './stickers/vintage-illustrations.js';
import { stationeryMotifs } from './stickers/stationery-motifs.js';
import { christmasIllustrations } from './stickers/christmas-illustrations.js';
import { referenceStickerAliases, referenceStickers, referenceStickerThemes, retiredReferenceStickers } from './reference-stickers.js';
import { REMOVED_STYLE_STICKER_IDS, styleIllustrations } from './stickers/style-illustrations.js';
import { keepsakeStickers } from './stickers/keepsake-stickers.js';
import { fieldNotesStickers } from './stickers/field-notes-stickers.js';
import { mediaFrames } from './media/media-frames.js';

const petals = (count, d, fill) => Array.from({ length: count }, (_, index) => ({ d, fill, transform: `rotate(${index * 360 / count} 50 50)` }));
const ring = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

export const STICKER_THEMES = Object.freeze([...new Set([
  ...referenceStickerThemes, 'birthday', 'christmas', 'graduation', 'meetup', 'vintage', 'y2k',
  'geometry', 'kawaii', 'doodle', 'clay', 'pop-art', 'media-frames', 'letters',
])]);

const geometryStickers = [
  ['square', 'M19 19H81V81H19Z'],
  ['rounded-square', 'M27 16H73Q84 16 84 27V73Q84 84 73 84H27Q16 84 16 73V27Q16 16 27 16Z'],
  ['circle', 'M50 14a36 36 0 1 0 0 72a36 36 0 1 0 0-72Z'],
  ['oval', 'M50 24a40 26 0 1 0 0 52a40 26 0 1 0 0-52Z'],
  ['triangle', 'M50 14L88 82H12Z'],
  ['diamond', 'M50 10L88 50L50 90L12 50Z'],
  ['hexagon', 'M29 16H71L91 50L71 84H29L9 50Z'],
  ['star', 'M50 9L61 37L91 39L68 58L76 88L50 71L24 88L32 58L9 39L39 37Z'],
].map(([id, d]) => ({
  id: 'geometry-' + id,
  themes: ['geometry'],
  color: '#e5b0ca',
  accent: '#754967',
  parts: [{ d, fill: 'color', stroke: 'accent', width: 2.4 }],
}));

export const STICKERS = Object.freeze([
  ...geometryStickers,
  { id: 'cherry', themes: ['vintage', 'meetup'], color: '#c8243f', accent: '#5f8f4e', parts: [
    { d: 'M48 18C44 34 37 46 31 58M48 18C54 33 61 43 68 54', fill: 'none', width: 3 },
    { d: 'M48 18C57 7 73 9 81 15C71 24 57 26 48 18Z', fill: 'accent' },
    { d: ring(30, 70, 15), fill: 'color' },
    { d: ring(68, 66, 14), fill: 'color' },
    { d: 'M23 63C25 59 29 57 33 57', fill: 'none', stroke: 'paper', width: 3, cut: false },
    { d: 'M62 59C64 56 67 54 71 54', fill: 'none', stroke: 'paper', width: 3, cut: false },
  ] },
  { id: 'bow', themes: ['christmas', 'birthday', 'vintage'], color: '#b3263c', accent: '#7d1a2c', parts: [
    { d: 'M48 51L33 85L42 80L47 89L54 56Z', fill: 'accent' },
    { d: 'M52 51L67 85L58 80L53 89L46 56Z', fill: 'accent' },
    { d: 'M50 46C34 25 11 27 13 44C15 59 36 58 50 50Z', fill: 'color' },
    { d: 'M50 46C66 25 89 27 87 44C85 59 64 58 50 50Z', fill: 'color' },
    { d: 'M48 46C38 38 26 36 21 41M52 46C62 38 74 36 79 41', fill: 'none', width: 1.6, cut: false },
    { d: 'M44 41h12a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H44a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3Z', fill: 'accent' },
  ] },
  { id: 'heart-stamp', themes: ['vintage', 'meetup'], color: '#e7b6b5', accent: '#c13552', parts: [
    { d: 'M14 14h72v72H14Z', fill: 'paper' },
    { d: 'M14 14h72v72H14Z', fill: 'none', stroke: 'ink', width: 1.4, dash: '2 3', cut: false },
    { d: 'M22 22h56v56H22Z', fill: 'color' },
    { d: 'M50 66C38 58 31 50 33 43C35 36 45 35 50 42C55 35 65 36 67 43C69 50 62 58 50 66Z', fill: 'accent' },
    { d: 'M27 72h22', fill: 'none', width: 1.4, cut: false },
  ] },
  { id: 'daisy', themes: ['vintage', 'graduation', 'meetup'], color: '#fffaf0', accent: '#f2b632', parts: [
    { d: 'M50 58C48 70 46 82 40 92', fill: 'none', stroke: '#5f8f4e', width: 3 },
    ...petals(10, 'M50 50C45 39 45 22 50 15C55 22 55 39 50 50Z', 'color'),
    { d: ring(50, 50, 9), fill: 'accent' },
  ] },
  { id: 'sparkle', themes: ['y2k', 'birthday', 'graduation'], color: '#f6d56b', accent: '#ffffff', parts: [
    { d: 'M48 10C51 38 60 47 88 50C60 53 51 62 48 90C45 62 36 53 8 50C36 47 45 38 48 10Z', fill: 'color' },
    { d: 'M79 13C80 21 82 23 90 24C82 25 80 27 79 35C78 27 76 25 68 24C76 23 78 21 79 13Z', fill: 'accent' },
  ] },
  { id: 'cake', themes: ['birthday'], color: '#f4a6b8', accent: '#fbe3a5', parts: [
    { d: 'M14 84h72a3 3 0 0 1 0 6H14a3 3 0 0 1 0-6Z', fill: 'paper' },
    { d: 'M22 58h56v26H22Z', fill: 'color' },
    { d: 'M22 61C28 70 32 61 36 67C40 73 44 61 50 67C56 73 60 61 64 67C68 72 72 61 78 64V58H22Z', fill: 'paper' },
    { d: 'M30 40h40v18H30Z', fill: 'accent' },
    { d: 'M30 44C35 50 38 43 43 48C48 53 52 43 57 48C62 52 66 44 70 46V40H30Z', fill: 'paper' },
    { d: 'M40 26h4v14h-4ZM56 26h4v14h-4Z', fill: 'color' },
    { d: 'M42 16C46 21 45 25 42 25C39 25 38 21 42 16ZM58 16C62 21 61 25 58 25C55 25 54 21 58 16Z', fill: '#f4b740' },
  ] },
  { id: 'balloon', themes: ['birthday', 'y2k'], color: '#7c6cf2', accent: '#ffffff', parts: [
    { d: 'M50 75C44 82 56 88 50 96', fill: 'none', width: 1.8 },
    { d: 'M50 11C68 11 76 27 74 42C72 58 58 68 50 70C42 68 28 58 26 42C24 27 32 11 50 11Z', fill: 'color' },
    { d: 'M47 70h6l-3 5Z', fill: 'color' },
    { d: 'M37 25C33 31 33 39 35 44', fill: 'none', stroke: 'accent', width: 3.4, cut: false },
  ] },
  { id: 'coupe', themes: ['birthday', 'meetup'], color: '#f3d58a', accent: '#fff6dc', parts: [
    { d: 'M48 52h4v26h-4Z', fill: 'paper' },
    { d: 'M33 82C40 77 60 77 67 82C60 87 40 87 33 82Z', fill: 'paper' },
    { d: 'M24 30C24 46 39 53 50 53C61 53 76 46 76 30Z', fill: 'color' },
    { d: 'M27 34C34 38 66 38 73 34', fill: 'none', stroke: 'accent', width: 2, cut: false },
    { d: `${ring(44, 42, 1.8)}${ring(56, 44, 1.4)}${ring(50, 38, 1.2)}`, fill: 'accent', stroke: 'none', cut: false },
  ] },
  { id: 'disco', themes: ['birthday', 'y2k'], color: '#cfd5df', accent: '#9aa3b5', parts: [
    { d: 'M50 8V24', fill: 'none', width: 1.8 },
    { d: ring(50, 54, 30), fill: 'color' },
    { d: 'M20 54h60M24 39h52M24 69h52M50 24v60M35 27C29 44 29 64 35 81M65 27C71 44 71 64 65 81', fill: 'none', stroke: 'accent', width: 1.6, cut: false },
    { d: 'M33 36h9v7h-9ZM58 60h9v7h-9Z', fill: '#ffffff', stroke: 'none', cut: false },
    { d: 'M80 16C81 21 82 22 87 23C82 24 81 25 80 30C79 25 78 24 73 23C78 22 79 21 80 16Z', fill: '#f6d56b' },
  ] },
  { id: 'ornament', themes: ['christmas'], color: '#2f6f52', accent: '#d9b25f', parts: [
    { d: 'M50 9a5 5 0 1 1 0 10a5 5 0 1 1 0-10Z', fill: 'none', width: 2 },
    { d: 'M43 18h14v10H43Z', fill: 'accent' },
    { d: ring(50, 58, 29), fill: 'color' },
    { d: 'M22 52C40 58 60 58 78 52V63C60 69 40 69 22 63Z', fill: 'accent', cut: false },
    { d: 'M34 41C30 46 29 51 30 55', fill: 'none', stroke: '#ffffff', width: 3.4, cut: false },
  ] },
  { id: 'pine', themes: ['christmas'], color: '#2f6f52', accent: '#e9c46a', parts: [
    { d: 'M45 84h10v10H45Z', fill: '#7a4b2a' },
    { d: 'M50 10L70 40H61L77 62H65L83 86H17L35 62H23L39 40H30Z', fill: 'color' },
    { d: `${ring(42, 52, 2.4)}${ring(58, 66, 2.4)}${ring(40, 74, 2.4)}${ring(62, 46, 2.4)}`, fill: 'accent', stroke: 'none', cut: false },
  ] },
  { id: 'bell', themes: ['christmas'], color: '#d9b25f', accent: '#b3263c', parts: [
    { d: ring(50, 79, 6), fill: 'color' },
    { d: 'M50 17C64 17 70 30 70 44C70 58 74 66 82 72H18C26 66 30 58 30 44C30 30 36 17 50 17Z', fill: 'color' },
    { d: 'M36 18C31 11 39 7 50 15C61 7 69 11 64 18C58 21 54 19 50 16C46 19 42 21 36 18Z', fill: 'accent' },
  ] },
  { id: 'snowflake', themes: ['christmas'], color: '#9cc3e6', accent: '#ffffff', parts: [
    ...Array.from({ length: 6 }, (_, index) => ({ d: 'M50 50V12M50 24L42 17M50 24L58 17M50 36L44 31M50 36L56 31', fill: 'none', stroke: 'color', width: 4,
      transform: `rotate(${index * 60} 50 50)` })),
  ] },
  { id: 'grad-cap', themes: ['graduation'], color: '#1f2a44', accent: '#e9c46a', parts: [
    { d: 'M28 48V66C36 74 64 74 72 66V48L50 58Z', fill: 'color' },
    { d: 'M50 22L90 40L50 58L10 40Z', fill: 'color' },
    { d: 'M50 40L79 48V68', fill: 'none', stroke: 'accent', width: 2.4, cut: false },
    { d: 'M76 68h6v10h-6Z', fill: 'accent' },
  ] },
  { id: 'diploma', themes: ['graduation'], color: '#fbf3df', accent: '#b3263c', parts: [
    { d: 'M18 36h64a8 8 0 0 1 0 16H18a8 8 0 0 1 0-16Z', fill: 'color' },
    { d: 'M18 36a8 8 0 0 0 0 16a4 4 0 0 0 0-16Z', fill: '#e6d8b8', cut: false },
    { d: 'M44 34h8v20h-8Z', fill: 'accent' },
    { d: 'M46 54L40 72L46 68L49 74L52 54Z', fill: 'accent' },
  ] },
  { id: 'coffee', themes: ['meetup'], color: '#f2e6d6', accent: '#8a5a3c', parts: [
    { d: 'M14 82C24 76 70 76 82 82C70 88 24 88 14 82Z', fill: 'paper' },
    { d: 'M69 46C84 46 84 66 69 64', fill: 'none', width: 4 },
    { d: 'M24 40H70V58C70 72 60 80 47 80C34 80 24 72 24 58Z', fill: 'color' },
    { d: 'M24 40H70V46H24Z', fill: 'accent', cut: false },
    { d: 'M38 14C34 20 42 24 38 32M50 12C46 18 54 22 50 30', fill: 'none', width: 1.8, cut: false },
  ] },
  { id: 'washi', themes: ['vintage', 'y2k', 'meetup'], color: '#f3c7c1', accent: '#ffffff', parts: [
    { d: 'M8 40L13 37L10 33L92 26L95 31L91 34L94 39L96 52L12 60L15 55L11 52Z', fill: 'color' },
    { d: 'M22 34L26 56M38 33L42 55M54 31L58 54M70 30L74 52M86 28L89 50', fill: 'none', stroke: 'accent', width: 3, cut: false },
  ] },
  { id: 'postmark', themes: ['vintage'], color: '#3a3f73', accent: '#3a3f73', parts: [
    { d: `${ring(36, 50, 22)}${ring(36, 50, 16)}`, fill: 'none', stroke: 'color', width: 2, cut: false },
    { d: 'M58 38C66 34 74 42 82 38S96 36 98 38M58 50C66 46 74 54 82 50S96 48 98 50M58 62C66 58 74 66 82 62S96 60 98 62', fill: 'none', stroke: 'color', width: 2, cut: false },
    { d: 'M27 46h18M27 54h18', fill: 'none', stroke: 'color', width: 1.6, cut: false },
  ] },
  { id: 'wax-seal', themes: ['vintage', 'christmas'], color: '#9e1b32', accent: '#6e1022', parts: [
    { d: 'M50 13C64 11 75 19 81 29C91 40 89 56 83 66C77 80 63 88 48 86C34 86 22 78 16 66C10 52 12 36 22 26C30 16 40 13 50 13Z', fill: 'color' },
    { d: ring(50, 50, 23), fill: 'none', stroke: 'accent', width: 2.4, cut: false },
    { d: 'M50 61C42 55 37 50 39 45C40 40 47 39 50 44C53 39 60 40 61 45C63 50 58 55 50 61Z', fill: 'accent', cut: false },
  ] },
  { id: 'fern', themes: ['vintage', 'graduation'], color: '#6f8f5b', accent: '#4f6d40', parts: [
    { d: 'M50 92C50 60 52 34 58 10', fill: 'none', stroke: 'accent', width: 2.6 },
    ...[80, 68, 56, 44, 32, 20].flatMap((y, index) => {
      const size = 16 - index * 1.6;
      return [
        { d: `M${51 + index * .8} ${y}C${42 - size} ${y - 6} ${40 - size} ${y - 14} ${46 - size} ${y - 16}C${48} ${y - 12} ${50} ${y - 6} ${51 + index * .8} ${y}Z`, fill: 'color' },
        { d: `M${51 + index * .8} ${y}C${60 + size} ${y - 6} ${62 + size} ${y - 14} ${56 + size} ${y - 16}C${54} ${y - 12} ${52} ${y - 6} ${51 + index * .8} ${y}Z`, fill: 'color' },
      ];
    }),
  ] },
  { id: 'star', themes: ['y2k', 'graduation', 'christmas'], color: '#f6d56b', accent: '#ffffff', parts: [
    { d: 'M50 9L61 37L91 38L67 57L76 87L50 70L24 87L33 57L9 38L39 37Z', fill: 'color' },
    { d: 'M44 30L48 22', fill: 'none', stroke: 'accent', width: 3, cut: false },
  ] },
  { id: 'gift', themes: ['birthday', 'christmas'], color: '#e9a2b5', accent: '#b3263c', parts: [
    { d: 'M20 44h60v40H20Z', fill: 'color' },
    { d: 'M16 34h68v12H16Z', fill: 'color' },
    { d: 'M45 34h10v50H45Z', fill: 'accent', cut: false },
    { d: 'M50 34C40 20 26 22 30 30C33 36 44 35 50 34ZM50 34C60 20 74 22 70 30C67 36 56 35 50 34Z', fill: 'accent' },
  ] },
  ...stationeryStickers,
  ...animatedStickers,
  ...vintageIllustrations,
  ...stationeryMotifs,
  ...[
    ['gilt-corner', 347, 346, .43], ['gilt-corner-right', 347, 346, .43, 'translate(347 0) scale(-1 1)'],
    ['gilt-corner-bottom', 347, 346, .43, 'translate(0 346) scale(1 -1)'],
    ['gilt-corner-bottom-right', 347, 346, .43, 'translate(347 346) scale(-1 -1)'],
    ['gilt-crest', 534, 243, 1], ['gilt-divider', 632, 88, .86],
  ].map(([id, width, height, opacity, transform]) => ({
    id, width, height, themes: ['vintage'], opacity, transform,
    src: `/assets/card-studio/gilt-ornaments/${id.startsWith('gilt-corner') ? 'gilt-corner' : id}.png`,
  })),
  ...christmasIllustrations,
  ...referenceStickers,
  ...styleIllustrations,
  ...keepsakeStickers,
  ...fieldNotesStickers,
  ...mediaFrames,
]);

const stickersById = new Map([...STICKERS, ...retiredReferenceStickers].map(sticker => [sticker.id, sticker]));
const uploadedSticker = Object.freeze({ id: UPLOADED_STICKER });
export const STICKER_IDS = Object.freeze([...stickersById.keys(), ...referenceStickerAliases.keys()]);
export function stickerById(id) {
  if (id === UPLOADED_STICKER) return uploadedSticker;
  const canonicalId = referenceStickerAliases.get(id) ?? id;
  return stickersById.get(canonicalId) ?? managedSticker(id);
}

// Sticker đã gỡ hẳn khỏi thư viện (chủ đề Pixel art). Bản nháp khách còn trong trình duyệt (sống tối đa 24 giờ)
// có thể vẫn chứa chúng: bỏ các sticker đó để bản nháp mở lại và lưu được thay vì báo lỗi.
export const REMOVED_STICKER_IDS = REMOVED_STYLE_STICKER_IDS;
const removedStickers = new Set(REMOVED_STICKER_IDS);
const removedSticker = value => value && typeof value === 'object' &&
  (value.type === 'sticker' && removedStickers.has(value.props?.sticker) || removedStickers.has(value.stickerId));
export function forgetRemovedStickers(value) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (let index = value.length - 1; index >= 0; index -= 1) {
      if (removedSticker(value[index])) value.splice(index, 1);
      else forgetRemovedStickers(value[index]);
    }
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (removedSticker(entry)) delete value[key];
    else forgetRemovedStickers(entry);
  }
}
