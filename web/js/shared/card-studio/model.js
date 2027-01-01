import { REPLY_APPEARANCE, REPLY_COPY } from './details/reply-card.js';
import { googleMapsEmbedUrl } from './details/map.js';
import { PACKAGING_IDS } from './packaging.js';
// Mô hình dữ liệu của Card Studio (Envelope Studio bản nâng cấp), lưu trong Canvas document tại `cardStudio`.
// Studio, Xem trước và trang người nhận đọc cùng dữ liệu này qua cùng bộ render (features/card-studio/render).
// Module dùng chung client/server: không chạm DOM, mọi giá trị đều được kiểm tra chặt trước khi lưu hoặc xuất bản.

import { letteringFonts, quickFontPresets } from './media/fonts.js';
import { countdownTarget } from './countdown.js';
import { detailLayers, detailPalettes, fontParts, mainCardStyle } from './details/detail-style.js';
import { occasionPhotoIds } from './media/occasion-photos.js';
import { keepsakeBlocks } from './details/keepsake-blocks.js';
import { stickerById } from './stickers.js';
import { enclosedStickerKeys, isEnclosedSticker, UPLOADED_STICKER } from './stickers/managed-stickers.js';
export { enclosedStickerKeys, isEnclosedSticker };
import { INK_LIMITS, INK_TOOLS } from './ink.js';
import { GIFT_MODES, GIFT_TOTAL } from './random-gift.js';
import { ANIMAL_SKINS, MEANDER_BORDERS, PRINTED_BORDERS, isRetiredPrint } from './media/paper-prints.js';

export const CARD_STUDIO_VERSION = 1;
export const CARD_RECORD_SECONDS = 10;
export const CARD_RECORD_TRACKS = Object.freeze([
  'music-wintery', 'music-merry-early-christmas', 'music-christmas-special-3',
  'music-happy', 'music-taking-you-to-the-circus', 'music-wild-jazz',
  'music-sunny-side-up', 'music-congratulations',
  'music-serenade', 'music-in-love', 'music-the-love-cycle-guitar',
  'music-you-and-me', 'music-hello-there',
]);
// Nhạc nền của cả tấm thiệp: bài trong thư viện hoặc tệp người gửi tải từ máy (mp3, m4a, wav).
// 5 MiB khớp giới hạn bộ chuyển tiếp API trên Hostinger.
export const CARD_MUSIC_LIMITS = Object.freeze({ bytes: 5 * 1024 * 1024, title: 80 });
export const CARD_MUSIC_TYPES = Object.freeze(['audio/mpeg', 'audio/mp4', 'audio/wav']);

export const CARD_LIMITS = Object.freeze({
  printPhotos: 3,
  pages: 8,
  elements: 40,
  envelopeStickers: 12,
  decor: 8,
  link: 500,
  text: 600,
  eventText: 300,
  eventLong: 1000,
  coordinate: 2000,
  initials: 3,
});

// Hệ toạ độ logic của thiệp chính; renderer co giãn theo khung hiển thị.
export const CARD_SIZE = Object.freeze({ width: 600, height: 840 });
// Mặt trước phong thư (tỉ lệ 3:2) dùng cho sticker dán trên phong thư.
export const ENVELOPE_SIZE = Object.freeze({ width: 600, height: 400 });
// Offsets from each enclosure's own anchor, in percent of the insert layer.
export const ITEM_OFFSET_LIMIT = Object.freeze({ x: 100, y: 200 });
export const STICKER_ITEM_LIMITS = Object.freeze({ minSize: 50, maxSize: 150, note: 400 });
export const PAPER_ITEM_ID = '@paper';
export const PAPER_SHAPES = ['rectangle', 'heart', 'square', 'triangle', 'circle', 'oval', 'star'];
export const PAPER_SIZE = Object.freeze({ min: 70, max: 120 });
export const PAGE_TRANSITIONS = ['none', 'stack', 'slide', 'vertical', 'flip', 'rotate', 'fade', 'zoom', 'curtain', 'cube'];
const ITEM_ANGLES = Object.freeze({ card: -2, paper: -9, record: -8, photo: 6, video: 2, sticker: -7, gift: 6, countdown: -5 });

export function itemRotation(items, kind) {
  return items[kind]?.rotation ?? (kind === 'card' && Object.keys(items).length > 1 ? 6 : ITEM_ANGLES[isEnclosedSticker(kind) ? 'sticker' : kind]);
}

export const CARD_RISE_SPIN = 'rise-spin';
export const CARD_PAPER_POPUP = 'paper-popup';
export const CARD_CHOICES = Object.freeze({
  mode: ['greeting', 'invitation'],
  envelopeShape: ['classic', 'pointed', 'square', 'wallet'],
  envelopeArtwork: ['none', 'burgundy', 'noel'],
  openingInteraction: ['envelope', 'gilt-letter', 'calendar', 'snapshot', 'focus'],
  material: ['cotton', 'linen', 'kraft', 'pearl', 'vellum'],
  texture: ['none', 'fiber', 'linen', 'speckle', 'grain'],
  pattern: ['none', 'gingham', 'stripe', 'dots', 'floral', 'stars', 'trellis', 'confetti', 'birthday-liner', 'ruled-paper', 'leopard', 'leopard-bold', 'leopard-wine', 'vertical-stripes', 'circus-checker', 'circus-diamonds', ...Object.keys(ANIMAL_SKINS)],
  sealKind: ['wax', 'ribbon', 'sticker', 'rose-relief', 'none'],
  sealMark: ['initials', 'heart', 'star', 'flower', 'bow'],
  openEffect: ['none', 'confetti', 'petals', 'petals-spiral', 'sparkles', 'snow', 'hearts', 'silk-ribbons', 'soap-bubbles', 'fireflies',
    'music-notes', 'star-fountains', 'cap-toss', 'wedding-rings', 'gilt-petal-burst', 'stars', 'gold-dust', 'bubbles', 'leaves',
    'butterfly-flock', 'butterfly-glide', 'boxing-glove', 'jack-in-the-box', 'gatefold', 'tear-strip', 'ink-reveal', CARD_PAPER_POPUP, 'leaf-shadows', CARD_RISE_SPIN],
  background: ['solid', 'gingham', 'stripe', 'dots', 'paper', 'confetti', 'argyle', 'circus-sunburst',
    'floral', 'stars', 'trellis', 'birthday-liner', 'ruled-paper', 'leopard', 'leopard-bold',
    'leopard-wine', 'vertical-stripes', 'circus-checker', 'circus-diamonds', ...Object.keys(ANIMAL_SKINS)],
  cardBorder: ['none', 'fine', 'double', 'deckle', 'scallop', 'ticket-corners', ...Object.keys(PRINTED_BORDERS), ...Object.keys(MEANDER_BORDERS)],
  elementType: ['text', 'image', 'sticker', 'shape', 'utility', 'randomGift'],
  font: [...new Set([...quickFontPresets, ...letteringFonts.map(([id]) => id)])],
  align: ['left', 'center', 'right'],
  binding: ['none', 'recipientName', 'senderName', 'message', 'eventDate', 'eventMonth', 'eventDay', 'eventTime', 'eventAddress'],
  frame: ['rect', 'arch', 'circle', 'polaroid', 'stamp'],
  shape: ['line', 'rect', 'ellipse', 'divider'],
  item: ['card', 'record', 'photo', 'video', 'sticker', 'gift', 'countdown', 'paper', 'decor'],
  utility: ['calendar', 'dateTime', 'save-date', 'map', 'countdown', 'schedule', 'album', 'rsvp', ...Object.keys(keepsakeBlocks)],
  // Bản đồ: khung Google Maps nhúng hình vuông hoặc nút mở liên kết Google Maps.
  utilityStyle: ['paper', 'editorial', 'ribbon', 'minimal'],
  mapDisplay: ['embed', 'button'],
  // Trang trí trong phong thư: chạm vào thì rung nhẹ hoặc phát sáng.
  decorEffect: ['shake', 'glow'],
});
// Lựa chọn còn mở trong Studio và danh mục Admin. CARD_CHOICES vẫn giữ các loại da đã gỡ
// để kiểm tra hợp lệ thiệp cũ; giao diện chọn chỉ dùng danh sách này.
const selectable = values => Object.freeze(values.filter(value => !isRetiredPrint(value)));
export const CARD_PICKS = Object.freeze({
  pattern: selectable(CARD_CHOICES.pattern),
  background: selectable(CARD_CHOICES.background),
  cardBorder: selectable(CARD_CHOICES.cardBorder),
});

// These effects stay in the background. Older cards may also store them in openEffect.
const ambientOnly = ['stars', 'gold-dust', 'bubbles', 'leaves', 'butterfly-glide', 'leaf-shadows'];
// Retired openings still occur in saved drafts and published snapshots.
const storedOpenings = CARD_CHOICES.openEffect.filter(kind => !ambientOnly.includes(kind));
export const OPENING_EFFECTS = storedOpenings.filter(kind => kind !== 'gatefold' && kind !== 'tear-strip');
export const AMBIENT_EFFECTS = ['confetti', 'petals', 'sparkles', 'snow', 'hearts', 'fireflies', ...ambientOnly];
export const cardOpeningEffects = design => {
  const kind = design.openEffect.kinds?.[0] ?? design.openEffect.kind;
  return OPENING_EFFECTS.includes(kind) && kind !== 'none' ? [kind] : [];
};

export function cardBackgroundEffect(design) {
  if (design.backgroundEffect) return design.backgroundEffect;
  const { kind, intensity } = design.openEffect;
  const ambient = kind === 'petals-spiral' ? 'petals' : kind;
  return { kinds: AMBIENT_EFFECTS.includes(ambient) ? [ambient] : [], intensity };
}

const surfaceImageKeys = ['assetId', 'imageOpacity', 'imageZoom', 'focusX', 'focusY'];
const effectImageKeys = ['assetId', 'imageSize', 'motion', 'frameDelays', 'frameSpeed'];

export function clearSurfaceImage(surface) {
  for (const key of surfaceImageKeys) delete surface[key];
}

export function clearBackgroundImageEffect(effect) {
  if (effect) for (const key of effectImageKeys) delete effect[key];
}

const OBJECT_KEYS = Object.freeze({
  design: ['version', 'mode', 'templateId', 'envelope', 'liner', 'seal', 'openEffect', 'backgroundEffect', 'background', 'music', 'card', 'pages', 'items', 'event', 'details', 'replyCard'],
  music: ['trackId', 'assetId', 'title', 'startMuted'],
  envelope: ['delivery', 'packetTitle', 'packetShape', 'shape', 'artwork', 'opening', 'letter', 'packaging', 'packagingPalette', 'packagingColor', 'color', 'material', 'texture', 'pattern', 'patternColor', 'patternOpacity', 'stickers', 'gradient'],
  liner: ['color', 'pattern', 'patternColor', 'patternOpacity', 'gradient'],
  seal: ['kind', 'color', 'mark', 'text'],
  openEffect: ['kind', 'intensity', 'sound', 'kinds'],
  background: ['kind', 'color', 'accent', 'gradient'],
  card: ['paper', 'material', 'texture', 'pattern', 'patternColor', 'patternOpacity', 'skinOpacity', 'border', 'borderColor', 'borderOpacity', 'borderThickness', 'elements', 'ink', 'gradient', 'paperShape', 'paperSize', 'paperLayout'],
  page: ['id', 'title', 'card', 'patternOverride', 'borderOverride', 'detailTheme', 'transition'],
  paperItem: ['kind', 'card', 'x', 'y', 'rotation', 'layer'],
  cardItem: ['kind', 'enabled', 'title', 'intro', 'pageId', 'pageMode', 'x', 'y', 'rotation', 'layer'],
  recordItem: ['kind', 'trackId', 'assetId', 'fullTrack', 'empty', 'color', 'title', 'message', 'x', 'y', 'rotation', 'layer'],
  photoItem: ['kind', 'assetId', 'photoAssetIds', 'caption', 'frame', 'x', 'y', 'rotation', 'layer'],
  videoItem: ['kind', 'assetId', 'empty', 'posterId', 'x', 'y', 'rotation', 'layer'],
  stickerItem: ['kind', 'stickerId', 'assetId', 'animate', 'flipX', 'tint', 'opacity', 'size', 'note', 'x', 'y', 'rotation', 'layer'],
  giftItem: ['kind', 'color', 'ribbon', 'title', 'message', 'assetId', 'mode', 'prizes', 'x', 'y', 'rotation', 'layer'],
  decorItem: ['kind', 'stickers'],
  countdownItem: ['kind', 'dateTime', 'offset', 'font', 'color', 'paper', 'title', 'message', 'x', 'y', 'rotation', 'layer'],
  decor: ['id', 'stickerId', 'assetId', 'effect', 'tint', 'opacity', 'x', 'y', 'layer'],
  utility: ['kind', 'style', 'font', 'partFonts', 'color', 'text', 'dateTime', 'endTime', 'photoAssetIds', 'display', 'link', 'venue', 'pin', 'center', 'zoom', 'mapRadius', 'mapBorder', 'showVenue', 'showAddress', 'showDirections', 'correctAnswer', 'correctText', 'retryText'],
  event: ['reply', 'rsvp', 'title', 'date', 'time', 'place', 'mapQuery', 'dressCode', 'schedule', 'notes'],
  element: ['id', 'type', 'x', 'y', 'width', 'height', 'rotation', 'hidden', 'locked', 'group', 'layerName', 'followEvent', 'followFont', 'followColor', 'props'],
  text: ['text', 'font', 'size', 'color', 'align', 'weight', 'italic', 'emphasis', 'underline', 'strike', 'letterSpacing', 'lineHeight', 'uppercase', 'binding', 'suffix', 'curve', 'link'],
  image: ['assetId', 'occasionPhoto', 'frame', 'focusX', 'focusY', 'zoom', 'radius', 'frameColor', 'caption', 'opacity'],
  sticker: ['sticker', 'assetId', 'color', 'accent', 'animate', 'photoAssetIds', 'videoAssetId', 'loopCount', 'flipX', 'tint', 'opacity'],
  shape: ['shape', 'fill', 'stroke', 'strokeWidth'],
});

/**
 * Nội dung chi tiết của thiệp mời: các khối hiển thị trong vùng cuộn dọc bên dưới phong thư.
 * Khác hẳn vật phẩm tương tác (nằm trong phong thư). Thiệp chúc không có vùng này.
 */
export const DETAIL_BLOCKS = Object.freeze(['invitation', 'family', 'eventInfo', 'photos', 'video', 'music', 'saveDate', 'calendar', 'countdown',
  'schedule', 'location', 'map', 'dressCode', 'rules', 'story', 'rsvp', 'thanks']);
export const DETAIL_LIMITS = Object.freeze({ blocks: 20, title: 120, text: 1200, story: 2000, photos: 6, entries: 12,
  entryTime: 20, entryText: 200, colors: 6, query: 300, sides: 2, sideLabel: 40, sideNames: 240, sidePlace: 120,
  partners: 2, partner: 60, monogram: 4, cover: 120, sectionTitle: 60, sectionText: 120, signature: 200 });
// Trường của từng loại khối; Studio dựng ô nhập theo đúng bảng này.
export const DETAIL_FIELDS = Object.freeze({
  invitation: ['title', 'text'],
  // Gia đình hai bên (nhà trai/nhà gái…), lời báo tin, tên hai người và chữ lồng.
  family: ['title', 'sides', 'text', 'partners', 'monogram'],
  eventInfo: ['title'],
  photos: ['title', 'assetIds'],
  video: ['title', 'assetId'],
  // Bài hát của thiệp: nhạc có sẵn (trackId) hoặc tệp âm thanh tải lên (assetId), lời đề tặng ngắn.
  music: ['title', 'text', 'trackId', 'assetId'],
  saveDate: ['title'],
  // Lịch tháng của ngày sự kiện, đánh dấu ngày bằng hình tim.
  calendar: ['title'],
  countdown: ['title'],
  schedule: ['title', 'entries'],
  location: ['title', 'text'],
  map: ['title', 'query', 'display'],
  dressCode: ['title', 'text', 'colors'],
  rules: ['title', 'text'],
  // Mỗi khối câu chuyện là một chương; tone 'accent' là chương nền đậm màu con dấu.
  story: ['title', 'text', 'assetId', 'tone'],
  rsvp: ['title', 'text'],
  thanks: ['title', 'text'],
});
export const DETAIL_MAP_DISPLAY = Object.freeze(['link', 'embed']);
export const DETAIL_STORY_TONES = Object.freeze(['paper', 'accent']);
// Cách soạn phần thông tin dưới thiệp chính, người gửi chọn khi bắt đầu thiệp mời (chưa có giá trị = chưa chọn):
// 'scroll' dùng các phần có sẵn (lịch trình, lịch, địa điểm…), 'pages' tự thiết kế từng trang trắng.
// 'hub' là bố cục mục lục cũ, nay hiện như 'scroll'; vẫn hợp lệ để thiệp cũ mở lại được.
export const DETAIL_LAYOUTS = Object.freeze(['scroll', 'hub', 'pages']);
// Trang con của bố cục mục lục; mỗi loại khối thuộc đúng một trang.
export const DETAIL_SECTIONS = Object.freeze({
  info: Object.freeze(['invitation', 'family', 'eventInfo', 'saveDate', 'calendar', 'countdown', 'schedule', 'location', 'map', 'dressCode', 'rules']),
  music: Object.freeze(['music']),
  story: Object.freeze(['story', 'photos', 'video']),
  rsvp: Object.freeze(['rsvp', 'thanks']),
});
export const detailSection = type => Object.keys(DETAIL_SECTIONS).find(section => DETAIL_SECTIONS[section].includes(type)) ?? 'info';
// Bố cục gợi ý khi tạo thiệp mời mới. Khối Địa điểm đã kèm bản đồ Google nên không thêm khối Bản đồ riêng.
export const DEFAULT_DETAIL_BLOCKS = Object.freeze(['invitation', 'eventInfo', 'countdown', 'schedule', 'calendar', 'location', 'rsvp', 'thanks']);

const EVENT_LIMITS = Object.freeze({ title: CARD_LIMITS.eventText, date: 10, time: 5, place: CARD_LIMITS.eventText,
  mapQuery: CARD_LIMITS.eventText, dressCode: CARD_LIMITS.eventText, schedule: CARD_LIMITS.eventLong, notes: CARD_LIMITS.eventLong });

export class CardStudioError extends Error {
  constructor(path, message) {
    super(`${path}: ${message}`);
    this.name = 'CardStudioError';
    this.path = path;
  }
}

const fail = (path, message) => { throw new CardStudioError(path, message); };
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Random Gift (phần tử trên thiệp hoặc trong Hộp quà): kiểu quay và danh sách món quà có tổng tỷ lệ 100%.
function randomGift(props, at, assetIds) {
  choice(props.mode, at + '.mode', GIFT_MODES);
  if (!Array.isArray(props.prizes)) fail(at + '.prizes', 'cần danh sách món quà.');
  const ids = new Set();
  let total = 0;
  for (const [index, prize] of props.prizes.entries()) {
    const key = at + '.prizes.' + index;
    object(prize, key, ['id', 'name', 'weight', 'assetId'], ['id', 'name', 'weight']);
    identifier(prize.id, key + '.id');
    if (ids.has(prize.id)) fail(key + '.id', 'trùng mã món quà.');
    ids.add(prize.id);
    text(prize.name, key + '.name', CARD_LIMITS.text);
    if (!prize.name.trim()) fail(key + '.name', 'cần tên món quà.');
    number(prize.weight, key + '.weight', 0, GIFT_TOTAL);
    if (!Number.isInteger(prize.weight)) fail(key + '.weight', 'tỷ lệ chỉ nhận hai chữ số thập phân.');
    if (Object.hasOwn(prize, 'assetId') && !assetIds.has(prize.assetId)) fail(key + '.assetId', 'ảnh chưa được khai báo.');
    total += prize.weight;
  }
  if (ids.size && total !== GIFT_TOTAL) fail(at + '.prizes', 'tổng tỷ lệ phải bằng 100%.');
}
function object(value, path, keys, required = keys) {
  if (!isObject(value)) fail(path, 'phải là object.');
  for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`${path}.${key}`, 'trường không được hỗ trợ.');
  for (const key of required) if (!Object.hasOwn(value, key)) fail(`${path}.${key}`, 'thiếu trường bắt buộc.');
}
function validateFonts(props, path, kind) {
  optional(props, 'font', value => choice(value, path + '.font', CARD_CHOICES.font));
  optional(props, 'partFonts', fonts => {
    object(fonts, path + '.partFonts', fontParts(kind), []);
    for (const [key, token] of Object.entries(fonts)) choice(token, path + '.partFonts.' + key, CARD_CHOICES.font);
  });
}
function choice(value, path, choices) {
  if (!choices.includes(value)) fail(path, `phải là một trong ${choices.join(', ')}.`);
}
function text(value, path, max) {
  if (typeof value !== 'string' || value.length > max) fail(path, `phải là chuỗi tối đa ${max} ký tự.`);
  // Không cho ký tự điều khiển (trừ xuống dòng, tab): tránh nội dung ẩn hoặc phá bố cục.
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) fail(path, 'chứa ký tự không hợp lệ.');
}
function number(value, path, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(path, `phải là số trong [${min}, ${max}].`);
}
function boolean(value, path) {
  if (typeof value !== 'boolean') fail(path, 'phải là true/false.');
}
function color(value, path) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) fail(path, 'phải là màu dạng #RRGGBB.');
}
function identifier(value, path) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(value)) fail(path, 'mã không hợp lệ.');
}
const optional = (value, key, check) => { if (Object.hasOwn(value, key)) check(value[key]); };
// Thứ tự lớp của vật phẩm trong phong thư: số nguyên, lớp lớn hơn nằm trên.
function itemLayer(value, path) {
  if (!Number.isInteger(value) || value < 1 || value > ITEM_LAYER_MAX) fail(path, `phải là số nguyên trong [1, ${ITEM_LAYER_MAX}].`);
}

// Tâm vật phẩm tính theo phần trăm vùng bên trong gói. x/y cũ là độ dịch từ miệng phong bì.
function validatePackagePosition(item, path) {
  optional(item, 'packagePosition', point => {
    const at = path + '.packagePosition';
    object(point, at, ['x', 'y']);
    for (const axis of ['x', 'y']) number(point[axis], at + '.' + axis, 0, 100);
  });
}

// Liên kết bản đồ người gửi dán vào: chỉ https và tên miền Google Maps, để nút trên thiệp không dẫn đi nơi khác.
export function isMapsLink(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname;
  if (host === 'maps.app.goo.gl') return true;
  if (host === 'goo.gl') return url.pathname.startsWith('/maps');
  if (/^maps\.google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(host)) return true;
  return /^(?:www\.)?google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(host) && url.pathname.startsWith('/maps');
}

function dateTimeStamp(value) {
  const at = Date.parse(value + '+07:00');
  const local = new Date(at + 7 * 3600000);
  return Number.isFinite(at) && local.toISOString().slice(0, 16) === value ? at : NaN;
}

export function cardTextLink(value) {
  if (typeof value !== 'string' || value.length > CARD_LIMITS.link || !/^https?:\/\/[^/\\\s]/i.test(value)
      || /[\s\\\u0000-\u001f\u007f]/u.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function validateStickerSource(value, key, path, stickerIds, assetIds) {
  if (value[key] === UPLOADED_STICKER) {
    if (!assetIds.has(value.assetId)) fail(path + '.assetId', 'Ảnh sticker chưa được khai báo.');
  } else {
    if (!stickerIds.has(value[key])) fail(path + '.' + key, 'Sticker không có trong thư viện.');
    if (Object.hasOwn(value, 'assetId')) fail(path + '.assetId', 'Sticker thư viện dùng hình ảnh của thư viện.');
  }
}

function validateElement(element, path, { stickerIds, assetIds, videoIds, envelope }) {
  const keys = envelope ? [...OBJECT_KEYS.element, 'surface'] : OBJECT_KEYS.element;
  object(element, path, keys, ['id', 'type', 'x', 'y', 'width', 'height', 'rotation', 'props']);
  if (envelope) optional(element, 'surface', value => choice(value, path + '.surface', ['inside']));
  identifier(element.id, `${path}.id`);
  choice(element.type, `${path}.type`, CARD_CHOICES.elementType);
  for (const key of ['x', 'y']) number(element[key], `${path}.${key}`, -CARD_LIMITS.coordinate, CARD_LIMITS.coordinate);
  for (const key of ['width', 'height']) number(element[key], `${path}.${key}`, 4, CARD_LIMITS.coordinate);
  number(element.rotation, `${path}.rotation`, -180, 180);
  optional(element, 'hidden', value => boolean(value, `${path}.hidden`));
  optional(element, 'locked', value => boolean(value, `${path}.locked`));
  optional(element, 'layerName', value => text(value, `${path}.layerName`, 80));
  // Nhóm: các phần tử cùng mã nhóm được chọn và di chuyển cùng nhau trong Studio.
  optional(element, 'group', value => identifier(value, `${path}.group`));
  for (const key of ['followFont', 'followColor']) optional(element, key, role => {
    const allowed = element.type === 'text' ? ['title', 'body', 'accent'] : element.type === 'shape' && key === 'followColor' ? ['accent'] : [];
    choice(role, path + '.' + key, allowed);
  });
  const props = element.props;
  optional(element, 'followEvent', value => {
    boolean(value, path + '.followEvent');
    if (element.type !== 'text' && !(element.type === 'utility' && ['calendar', 'countdown', 'dateTime', 'map'].includes(props?.kind)))
      fail(path + '.followEvent', 'Chỉ áp dụng cho địa điểm, bản đồ và thời gian sự kiện.');
  });
  const at = `${path}.props`;
  if (element.type === 'text') {
    object(props, at, OBJECT_KEYS.text, ['text', 'font', 'size', 'color', 'align']);
    text(props.text, `${at}.text`, CARD_LIMITS.text);
    choice(props.font, `${at}.font`, CARD_CHOICES.font);
    number(props.size, `${at}.size`, 8, 200);
    color(props.color, `${at}.color`);
    choice(props.align, `${at}.align`, CARD_CHOICES.align);
    optional(props, 'weight', value => number(value, `${at}.weight`, 300, 900));
    optional(props, 'italic', value => boolean(value, `${at}.italic`));
    optional(props, 'emphasis', value => text(value, at + '.emphasis', CARD_LIMITS.text));
    optional(props, 'suffix', value => text(value, at + '.suffix', 80));
    optional(props, 'underline', value => boolean(value, `${at}.underline`));
    optional(props, 'strike', value => boolean(value, `${at}.strike`));
    optional(props, 'curve', value => number(value, at + '.curve', -100, 100));
    optional(props, 'letterSpacing', value => number(value, `${at}.letterSpacing`, -5, 40));
    optional(props, 'lineHeight', value => number(value, `${at}.lineHeight`, .7, 3));
    optional(props, 'uppercase', value => boolean(value, `${at}.uppercase`));
    optional(props, 'binding', value => choice(value, `${at}.binding`, CARD_CHOICES.binding));
    optional(props, 'link', value => {
      if (!cardTextLink(value)) fail(`${at}.link`, 'Liên kết chữ phải là địa chỉ HTTP hoặc HTTPS hợp lệ.');
    });
  } else if (element.type === 'image') {
    object(props, at, OBJECT_KEYS.image, ['assetId', 'frame']);
    if (props.assetId !== null) {
      identifier(props.assetId, `${at}.assetId`);
      if (!assetIds.has(props.assetId)) fail(`${at}.assetId`, 'ảnh chưa được khai báo trong assets.');
    }
    choice(props.frame, `${at}.frame`, CARD_CHOICES.frame);
    optional(props, 'occasionPhoto', value => choice(value, `${at}.occasionPhoto`, occasionPhotoIds));
    for (const key of ['focusX', 'focusY']) optional(props, key, value => number(value, `${at}.${key}`, 0, 1));
    optional(props, 'zoom', value => number(value, `${at}.zoom`, 1, 4));
    optional(props, 'radius', value => number(value, `${at}.radius`, 0, 300));
    optional(props, 'frameColor', value => color(value, `${at}.frameColor`));
    optional(props, 'caption', value => text(value, `${at}.caption`, 240));
    // Độ đậm của cả khung ảnh (%): tối thiểu 10 để khung không biến mất hẳn trên thiệp.
    optional(props, 'opacity', value => number(value, `${at}.opacity`, 10, 100));
  } else if (element.type === 'sticker') {
    object(props, at, OBJECT_KEYS.sticker, ['sticker']);
    validateStickerSource(props, 'sticker', at, stickerIds, assetIds);
    optional(props, 'color', value => color(value, `${at}.color`));
    optional(props, 'accent', value => color(value, `${at}.accent`));
    optional(props, 'opacity', value => number(value, at + '.opacity', 0, 100));
    optional(props, 'tint', value => { if (value !== null) color(value, at + '.tint'); });
    optional(props, 'flipX', value => boolean(value, at + '.flipX'));
    optional(props, 'animate', value => boolean(value, `${at}.animate`));
    optional(props, 'loopCount', value => {
      if (!stickerById(props.sticker)?.motion || (value !== 'infinite' && !(Number.isSafeInteger(value) && value >= 1)))
        fail(`${at}.loopCount`, 'sticker động nhận số lượt nguyên dương hoặc infinite.');
    });
    optional(props, 'videoAssetId', id => {
      if (!stickerById(props.sticker)?.photoWindow || !videoIds?.has(id) || props.photoAssetIds?.length)
        fail(at + '.videoAssetId', 'Cần video đã khai báo và khung trống.');
    });
    optional(props, 'photoAssetIds', ids => {
      const field = `${at}.photoAssetIds`;
      const limit = props.sticker === 'instant-print' ? CARD_LIMITS.printPhotos : stickerById(props.sticker)?.photoWindow ? 1 : 0;
      if (!limit || !Array.isArray(ids) || ids.length > limit || new Set(ids).size !== ids.length)
        fail(field, 'số lượng ảnh không hợp lệ cho sticker này.');
      for (const id of ids) if (!assetIds.has(id)) fail(field, 'ảnh chưa được khai báo trong assets.');
    });
  } else if (element.type === 'randomGift') {
    object(props, at, ['mode', 'prizes', 'font', 'partFonts'], ['mode', 'prizes']);
    validateFonts(props, at, 'randomGift');
    randomGift(props, at, assetIds);
  } else if (element.type === 'utility') {
    object(props, at, OBJECT_KEYS.utility, ['kind']);
    choice(props.kind, at + '.kind', CARD_CHOICES.utility);
    optional(props, 'style', value => choice(value, at + '.style', CARD_CHOICES.utilityStyle));
    for (const key of ['correctAnswer', 'correctText', 'retryText']) {
      if (Object.hasOwn(props, key) && props.kind !== 'four-choice-quiz') fail(at + '.' + key, 'chỉ dùng cho câu hỏi trắc nghiệm.');
    }
    optional(props, 'correctAnswer', value => choice(value, at + '.correctAnswer', ['0', '1', '2', '3']));
    for (const key of ['correctText', 'retryText']) optional(props, key, value => text(value, at + '.' + key, CARD_LIMITS.eventText));
    if (Object.hasOwn(props, 'color') && !['calendar', 'countdown'].includes(props.kind)) fail(at + '.color', 'chỉ dùng cho lịch hoặc đếm ngược.');
    validateFonts(props, at, props.kind);
    optional(props, 'color', value => color(value, at + '.color'));
    optional(props, 'endTime', value => {
      if (props.kind !== 'save-date' || typeof value !== 'string' || (value && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)))
        fail(at + '.endTime', 'Giờ kết thúc không hợp lệ.');
    });
    optional(props, 'text', value => text(value, at + '.text', CARD_LIMITS.eventLong));
    optional(props, 'dateTime', value => {
      if (typeof value !== 'string' || (value && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || !Number.isFinite(dateTimeStamp(value)))))
        fail(at + '.dateTime', 'Ng\u00e0y gi\u1edd kh\u00f4ng h\u1ee3p l\u1ec7.');
    });
    optional(props, 'photoAssetIds', ids => {
      if (!['album', 'film-album'].includes(props.kind) || !Array.isArray(ids) || ids.length > CARD_LIMITS.printPhotos || new Set(ids).size !== ids.length)
        fail(at + '.photoAssetIds', 'Album nh\u1eadn t\u1ed1i \u0111a ba \u1ea3nh kh\u00e1c nhau.');
      for (const id of ids) if (!assetIds.has(id)) fail(at + '.photoAssetIds', '\u1ea2nh ch\u01b0a \u0111\u01b0\u1ee3c khai b\u00e1o.');
    });
    const mapFields = ['venue', 'pin', 'center', 'zoom', 'mapRadius', 'mapBorder', 'showVenue', 'showAddress', 'showDirections'];
    for (const key of ['display', 'link', ...mapFields]) if (Object.hasOwn(props, key) && props.kind !== 'map') fail(`${at}.${key}`, 'chỉ dùng cho bản đồ.');
    optional(props, 'venue', value => text(value, at + '.venue', 160));
    for (const key of ['pin', 'center']) optional(props, key, value => {
      object(value, at + '.' + key, ['lat', 'lng']);
      number(value.lat, at + '.' + key + '.lat', -90, 90);
      number(value.lng, at + '.' + key + '.lng', -180, 180);
    });
    optional(props, 'zoom', value => number(value, at + '.zoom', 3, 21));
    optional(props, 'mapRadius', value => number(value, at + '.mapRadius', 0, 48));
    optional(props, 'mapBorder', value => number(value, at + '.mapBorder', 0, 8));
    for (const key of ['showVenue', 'showAddress', 'showDirections']) optional(props, key, value => {
      if (typeof value !== 'boolean') fail(at + '.' + key, 'giá trị phải là boolean.');
    });
    optional(props, 'display', value => choice(value, at + '.display', CARD_CHOICES.mapDisplay));
    optional(props, 'link', value => {
      text(value, at + '.link', googleMapsEmbedUrl(value) ? 4096 : CARD_LIMITS.link);
      if (value && !isMapsLink(value)) fail(at + '.link', 'chỉ nhận liên kết Google Maps (https).');
    });
  } else {
    object(props, at, OBJECT_KEYS.shape, ['shape']);
    choice(props.shape, `${at}.shape`, CARD_CHOICES.shape);
    optional(props, 'fill', value => color(value, `${at}.fill`));
    optional(props, 'stroke', value => color(value, `${at}.stroke`));
    optional(props, 'strokeWidth', value => number(value, `${at}.strokeWidth`, 0, 40));
  }
}

function validateElements(list, path, max, context, ids = new Set()) {
  if (!Array.isArray(list) || list.length > max) fail(path, `phải là danh sách tối đa ${max} phần tử.`);
  list.forEach((element, index) => {
    validateElement(element, `${path}.${index}`, context);
    if (ids.has(element.id)) fail(`${path}.${index}.id`, 'trùng mã phần tử.');
    ids.add(element.id);
  });
}

function validateDetails(details, path, { assetIds, videoIds, audioIds }) {
  object(details, path, ['blocks', 'layout', 'cover', 'sections', 'signature'], ['blocks']);
  optional(details, 'layout', value => choice(value, path + '.layout', DETAIL_LAYOUTS));
  optional(details, 'signature', value => text(value, path + '.signature', DETAIL_LIMITS.signature));
  optional(details, 'cover', cover => {
    object(cover, path + '.cover', ['kicker', 'title', 'date'], []);
    for (const key of ['kicker', 'title', 'date']) optional(cover, key, value => text(value, `${path}.cover.${key}`, DETAIL_LIMITS.cover));
  });
  optional(details, 'sections', sections => {
    object(sections, path + '.sections', Object.keys(DETAIL_SECTIONS), []);
    for (const [key, section] of Object.entries(sections)) {
      const where = `${path}.sections.${key}`;
      object(section, where, ['title', 'text'], []);
      optional(section, 'title', value => text(value, where + '.title', DETAIL_LIMITS.sectionTitle));
      optional(section, 'text', value => text(value, where + '.text', DETAIL_LIMITS.sectionText));
    }
  });
  const blocks = details.blocks;
  if (!Array.isArray(blocks) || blocks.length > DETAIL_LIMITS.blocks) fail(path + '.blocks', `tối đa ${DETAIL_LIMITS.blocks} khối.`);
  const ids = new Set();
  blocks.forEach((block, index) => {
    const at = `${path}.blocks.${index}`;
    if (!isObject(block)) fail(at, 'phải là object.');
    choice(block.type, at + '.type', DETAIL_BLOCKS);
    object(block, at, ['id', 'type', 'hidden', ...DETAIL_FIELDS[block.type]], ['id', 'type']);
    identifier(block.id, at + '.id');
    if (ids.has(block.id)) fail(at + '.id', 'trùng mã khối.');
    ids.add(block.id);
    optional(block, 'hidden', value => boolean(value, at + '.hidden'));
    optional(block, 'title', value => text(value, at + '.title', DETAIL_LIMITS.title));
    optional(block, 'text', value => text(value, at + '.text', block.type === 'story' ? DETAIL_LIMITS.story : DETAIL_LIMITS.text));
    optional(block, 'query', value => text(value, at + '.query', DETAIL_LIMITS.query));
    optional(block, 'display', value => choice(value, at + '.display', DETAIL_MAP_DISPLAY));
    optional(block, 'assetId', value => {
      if (value === null) return;
      identifier(value, at + '.assetId');
      const declared = { video: videoIds, music: audioIds }[block.type] ?? assetIds;
      if (!declared.has(value)) fail(at + '.assetId', 'tệp chưa được khai báo trong assets.');
    });
    optional(block, 'assetIds', list => {
      if (!Array.isArray(list) || list.length > DETAIL_LIMITS.photos || new Set(list).size !== list.length)
        fail(at + '.assetIds', `tối đa ${DETAIL_LIMITS.photos} ảnh khác nhau.`);
      for (const id of list) if (!assetIds.has(id)) fail(at + '.assetIds', 'ảnh chưa được khai báo trong assets.');
    });
    optional(block, 'colors', list => {
      if (!Array.isArray(list) || list.length > DETAIL_LIMITS.colors) fail(at + '.colors', `tối đa ${DETAIL_LIMITS.colors} màu.`);
      list.forEach((value, position) => color(value, `${at}.colors.${position}`));
    });
    optional(block, 'sides', list => {
      if (!Array.isArray(list) || list.length > DETAIL_LIMITS.sides) fail(at + '.sides', `tối đa ${DETAIL_LIMITS.sides} bên.`);
      list.forEach((side, position) => {
        const where = `${at}.sides.${position}`;
        object(side, where, ['label', 'names', 'place']);
        text(side.label, where + '.label', DETAIL_LIMITS.sideLabel);
        text(side.names, where + '.names', DETAIL_LIMITS.sideNames);
        text(side.place, where + '.place', DETAIL_LIMITS.sidePlace);
      });
    });
    optional(block, 'partners', list => {
      if (!Array.isArray(list) || list.length > DETAIL_LIMITS.partners) fail(at + '.partners', `tối đa ${DETAIL_LIMITS.partners} tên.`);
      list.forEach((name, position) => text(name, `${at}.partners.${position}`, DETAIL_LIMITS.partner));
    });
    optional(block, 'trackId', value => { if (value !== null) choice(value, at + '.trackId', CARD_RECORD_TRACKS); });
    optional(block, 'tone', value => choice(value, at + '.tone', DETAIL_STORY_TONES));
    optional(block, 'monogram', value => text(value, at + '.monogram', DETAIL_LIMITS.monogram));
    optional(block, 'entries', list => {
      if (!Array.isArray(list) || list.length > DETAIL_LIMITS.entries) fail(at + '.entries', `tối đa ${DETAIL_LIMITS.entries} mốc.`);
      list.forEach((entry, position) => {
        const where = `${at}.entries.${position}`;
        object(entry, where, ['time', 'text']);
        text(entry.time, where + '.time', DETAIL_LIMITS.entryTime);
        text(entry.text, where + '.text', DETAIL_LIMITS.entryText);
      });
    });
  });
}

function validateInk(ink, path) {
  if (!Array.isArray(ink) || ink.length > INK_LIMITS.strokes) fail(path, 'số nét vẽ vượt giới hạn.');
  let remaining = INK_LIMITS.points;
  for (const [index, stroke] of ink.entries()) {
    const at = `${path}.${index}`;
    object(stroke, at, ['tool', 'color', 'width', 'opacity', 'points']);
    if (typeof stroke.tool !== 'string' || !Object.hasOwn(INK_TOOLS, stroke.tool)) fail(`${at}.tool`, 'loại bút không hợp lệ.');
    color(stroke.color, `${at}.color`);
    number(stroke.width, `${at}.width`, 1, INK_LIMITS.width);
    number(stroke.opacity, `${at}.opacity`, 5, 100);
    const points = stroke.points;
    if (!Array.isArray(points) || !points.length || points.length % 2 || points.length > remaining * 2) {
      fail(`${at}.points`, 'cần các cặp tọa độ và số điểm trong giới hạn.');
    }
    remaining -= points.length / 2;
    for (let i = 0; i < points.length; i += 2) {
      number(points[i], `${at}.points.${i}`, 0, CARD_SIZE.width);
      number(points[i + 1], `${at}.points.${i + 1}`, 0, CARD_SIZE.height);
    }
  }
}

function validateGradient(paper, path) {
  optional(paper, 'gradient', value => {
    if (value === null) return;
    const at = path + '.gradient';
    object(value, at, ['end', 'angle']);
    color(value.end, at + '.end');
    number(value.angle, at + '.angle', 0, 360);
  });
}

function validateImageReference(surface, path, keys, assetIds) {
  if (!keys.some(key => Object.hasOwn(surface, key))) return;
  identifier(surface.assetId, path + '.assetId');
  if (!assetIds.has(surface.assetId)) fail(path + '.assetId', 'ảnh chưa được khai báo trong assets.');
}

function validateSurface(surface, path, keys, optionalKeys, assetIds) {
  object(surface, path, [...keys, ...surfaceImageKeys], keys.filter(key => !optionalKeys.includes(key)));
  validateImageReference(surface, path, surfaceImageKeys, assetIds);
  optional(surface, 'imageOpacity', value => number(value, path + '.imageOpacity', 0, 100));
  optional(surface, 'imageZoom', value => number(value, path + '.imageZoom', 1, 3));
  for (const key of ['focusX', 'focusY']) optional(surface, key, value => number(value, path + '.' + key, 0, 1));
}

function validatePageCard(card, path, context, ids) {
  validateSurface(card, path, OBJECT_KEYS.card, ['borderThickness', 'borderOpacity', 'patternOpacity', 'skinOpacity', 'ink', 'gradient', 'paperShape', 'paperSize', 'paperLayout'], context.assetIds);
  optional(card, 'paperLayout', value => choice(value, path + '.paperLayout', ['contour']));
  optional(card, 'paperShape', shape => choice(shape, path + '.paperShape', PAPER_SHAPES));
  optional(card, 'paperSize', size => number(size, path + '.paperSize', PAPER_SIZE.min, PAPER_SIZE.max));
  validateGradient(card, path);
  color(card.paper, `${path}.paper`);
  choice(card.material, `${path}.material`, CARD_CHOICES.material);
  choice(card.texture, `${path}.texture`, CARD_CHOICES.texture);
  choice(card.pattern, `${path}.pattern`, CARD_CHOICES.pattern);
  optional(card, 'patternOpacity', value => number(value, path + '.patternOpacity', 0, 100));
  optional(card, 'borderOpacity', value => number(value, path + '.borderOpacity', 0, 100));
  color(card.patternColor, `${path}.patternColor`);
  choice(card.border, `${path}.border`, CARD_CHOICES.cardBorder);
  color(card.borderColor, `${path}.borderColor`);
  optional(card, 'borderThickness', value => number(value, `${path}.borderThickness`, 2, 8));
  optional(card, 'skinOpacity', value => number(value, `${path}.skinOpacity`, 0, 100));
  optional(card, 'ink', value => validateInk(value, `${path}.ink`));
  validateElements(card.elements, `${path}.elements`, CARD_LIMITS.elements, context, ids);
}

/**
 * Kiểm tra cardStudio; ném CardStudioError với đường dẫn trường khi sai.
 * @param {object} value
 * @param {{ stickerIds: Set<string>, templateIds: Set<string>, assetIds?: Set<string>, path?: string }} context
 */
export function validateCardDesign(value, { stickerIds, templateIds, assetIds = new Set(), audioIds = new Set(), videoIds = new Set(), musicIds = new Set(), path = 'cardStudio' }) {
  object(value, path, OBJECT_KEYS.design, OBJECT_KEYS.design.filter(key => !['event', 'pages', 'details', 'music', 'backgroundEffect', 'replyCard'].includes(key)));
  if (value.version !== CARD_STUDIO_VERSION) fail(`${path}.version`, `phải là ${CARD_STUDIO_VERSION}.`);
  choice(value.mode, `${path}.mode`, CARD_CHOICES.mode);
  if (value.templateId !== null && !templateIds.has(value.templateId)) fail(`${path}.templateId`, 'mẫu không tồn tại.');
  const context = { stickerIds, assetIds, videoIds };

  const envelope = value.envelope;
  validateSurface(envelope, path + '.envelope', OBJECT_KEYS.envelope, ['delivery', 'packetTitle', 'packetShape', 'artwork', 'opening', 'letter', 'packaging', 'packagingPalette', 'packagingColor', 'gradient', 'patternOpacity'], assetIds);
  validateGradient(envelope, path + '.envelope');
  optional(envelope, 'delivery', value => choice(value, `${path}.envelope.delivery`, ['envelope', 'red-packet']));
  optional(envelope, 'packetShape', value => choice(value, `${path}.envelope.packetShape`, ['classic', 'straight']));
  optional(envelope, 'packetTitle', value => text(value, `${path}.envelope.packetTitle`, 60));
  optional(envelope, 'packaging', value => choice(value, `${path}.envelope.packaging`, PACKAGING_IDS));
  optional(envelope, 'packagingPalette', value => choice(value, `${path}.envelope.packagingPalette`, ['card']));
  optional(envelope, 'packagingColor', value => color(value, `${path}.envelope.packagingColor`));
  optional(envelope, 'letter', letter => {
    const keys = ['kicker', 'title', 'note'];
    object(letter, path + '.envelope.letter', keys, []);
    for (const key of keys) optional(letter, key, value => text(value, path + '.envelope.letter.' + key, DETAIL_LIMITS.cover));
  });
  if (envelope.opening !== undefined) choice(envelope.opening, `${path}.envelope.opening`, CARD_CHOICES.openingInteraction);
  choice(envelope.shape, `${path}.envelope.shape`, CARD_CHOICES.envelopeShape);
  if (envelope.artwork !== undefined) choice(envelope.artwork, `${path}.envelope.artwork`, CARD_CHOICES.envelopeArtwork);
  color(envelope.color, `${path}.envelope.color`);
  choice(envelope.material, `${path}.envelope.material`, CARD_CHOICES.material);
  choice(envelope.texture, `${path}.envelope.texture`, CARD_CHOICES.texture);
  choice(envelope.pattern, `${path}.envelope.pattern`, CARD_CHOICES.pattern);
  optional(envelope, 'patternOpacity', value => number(value, path + '.envelope.patternOpacity', 0, 100));
  color(envelope.patternColor, `${path}.envelope.patternColor`);
  validateElements(envelope.stickers, `${path}.envelope.stickers`, CARD_LIMITS.envelopeStickers, { ...context, envelope: true });
  for (const [index, sticker] of envelope.stickers.entries())
    if (sticker.type !== 'sticker') fail(`${path}.envelope.stickers.${index}.type`, 'phong thư chỉ nhận sticker.');

  validateSurface(value.liner, path + '.liner', OBJECT_KEYS.liner, ['gradient', 'patternOpacity'], assetIds);
  validateGradient(value.liner, path + '.liner');
  color(value.liner.color, `${path}.liner.color`);
  choice(value.liner.pattern, `${path}.liner.pattern`, CARD_CHOICES.pattern);
  optional(value.liner, 'patternOpacity', value => number(value, path + '.liner.patternOpacity', 0, 100));
  color(value.liner.patternColor, `${path}.liner.patternColor`);

  const seal = value.seal;
  object(seal, `${path}.seal`, OBJECT_KEYS.seal);
  choice(seal.kind, `${path}.seal.kind`, CARD_CHOICES.sealKind);
  color(seal.color, `${path}.seal.color`);
  choice(seal.mark, `${path}.seal.mark`, CARD_CHOICES.sealMark);
  text(seal.text, `${path}.seal.text`, CARD_LIMITS.initials);

  object(value.openEffect, `${path}.openEffect`, OBJECT_KEYS.openEffect, ['kind', 'intensity', 'sound']);
  choice(value.openEffect.kind, `${path}.openEffect.kind`, CARD_CHOICES.openEffect);
  number(value.openEffect.intensity, `${path}.openEffect.intensity`, 1, 3);
  boolean(value.openEffect.sound, `${path}.openEffect.sound`);
  optional(value.openEffect, 'kinds', kinds => {
    const at = path + '.openEffect.kinds';
    if (!Array.isArray(kinds) || kinds.length > storedOpenings.length - 1 || new Set(kinds).size !== kinds.length) fail(at, 'cần danh sách hiệu ứng không trùng nhau.');
    for (const kind of kinds) choice(kind, at, storedOpenings.filter(item => item !== 'none'));
    if (value.openEffect.kind !== (kinds[0] ?? 'none')) fail(path + '.openEffect.kind', 'phải khớp với hiệu ứng đầu tiên.');
  });
  optional(value, 'backgroundEffect', effect => {
    const at = path + '.backgroundEffect';
    object(effect, at, ['kinds', 'intensity', ...effectImageKeys], ['kinds', 'intensity']);
    validateImageReference(effect, at, effectImageKeys, assetIds);
    optional(effect, 'frameDelays', delays => {
      if (!Array.isArray(delays) || delays.length < 2 || delays.length > 80 ||
          delays.some(ms => !Number.isInteger(ms) || ms < 30 || ms > 5000))
        fail(at + '.frameDelays', 'cần 2 đến 80 khung hình có thời lượng hợp lệ.');
    });
    optional(effect, 'frameSpeed', speed => {
      if (!effect.frameDelays) fail(at + '.frameSpeed', 'thiếu khung hình.');
      number(speed, at + '.frameSpeed', .5, 2);
    });
    optional(effect, 'imageSize', value => number(value, at + '.imageSize', 12, 96));
    optional(effect, 'motion', value => choice(value, at + '.motion', ['fall', 'float', 'spin']));
    if (!Array.isArray(effect.kinds) || effect.kinds.length > AMBIENT_EFFECTS.length || new Set(effect.kinds).size !== effect.kinds.length)
      fail(at + '.kinds', 'cần danh sách hiệu ứng nền không trùng nhau.');
    for (const kind of effect.kinds) choice(kind, at + '.kinds', AMBIENT_EFFECTS);
    number(effect.intensity, at + '.intensity', 1, 3);
    choice(value.openEffect.kind, path + '.openEffect.kind', storedOpenings);
  });

  validateSurface(value.background, path + '.background', OBJECT_KEYS.background, ['gradient'], assetIds);
  validateGradient(value.background, path + '.background');
  choice(value.background.kind, `${path}.background.kind`, CARD_CHOICES.background);
  color(value.background.color, `${path}.background.color`);
  color(value.background.accent, `${path}.background.accent`);

  optional(value, 'music', music => {
    object(music, `${path}.music`, OBJECT_KEYS.music, []);
    if (Object.hasOwn(music, 'trackId') === Object.hasOwn(music, 'assetId')) fail(`${path}.music`, 'chỉ chọn một nguồn nhạc nền.');
    optional(music, 'trackId', id => choice(id, `${path}.music.trackId`, CARD_RECORD_TRACKS));
    optional(music, 'assetId', id => { if (!musicIds.has(id)) fail(`${path}.music.assetId`, 'nhạc nền chưa được khai báo trong assets.'); });
    optional(music, 'title', title => text(title, `${path}.music.title`, CARD_MUSIC_LIMITS.title));
    optional(music, 'startMuted', value => boolean(value, path + '.music.startMuted'));
  });

  const elementIds = new Set();
  validatePageCard(value.card, path + '.card', context, elementIds);
  const pageIds = new Set();
  if (Object.hasOwn(value, 'pages')) {
    if (!Array.isArray(value.pages) || !value.pages.length || value.pages.length > CARD_LIMITS.pages)
      fail(path + '.pages', 'Số trang không hợp lệ.');
    for (const [index, page] of value.pages.entries()) {
      const at = path + '.pages.' + index;
      object(page, at, OBJECT_KEYS.page, ['id', 'title']);
      identifier(page.id, at + '.id');
      if (pageIds.has(page.id)) fail(at + '.id', 'Trùng mã trang.');
      pageIds.add(page.id);
      text(page.title, at + '.title', 80);
      optional(page, 'transition', effect => choice(effect, at + '.transition', PAGE_TRANSITIONS));
      optional(page, 'detailTheme', theme => {
        if (page.id === 'main' || value.mode !== 'invitation') fail(at + '.detailTheme', 'chỉ dùng cho trang chi tiết thiệp mời.');
        choice(theme, at + '.detailTheme', ['main', ...Object.keys(detailPalettes)]);
      });
      optional(page, 'borderOverride', border => {
        if (page.id === 'main') fail(at + '.borderOverride', 'Use the main card border.');
        choice(border, at + '.borderOverride', CARD_CHOICES.cardBorder);
      });
      optional(page, 'patternOverride', pattern => {
        if (page.id === 'main') fail(at + '.patternOverride', 'chỉ dùng cho trang chi tiết thiệp mời.');
        choice(pattern, at + '.patternOverride', CARD_CHOICES.pattern);
      });
      if (page.id === 'main') {
        if (Object.hasOwn(page, 'card')) fail(at + '.card', 'Trang chính dùng dữ liệu thiệp chính.');
      } else validatePageCard(page.card, at + '.card', context, elementIds);
    }
    if (!pageIds.has('main')) fail(path + '.pages', 'Thiếu trang chính.');
  } else pageIds.add('main');

  const stickers = isObject(value.items) ? enclosedStickerKeys(value.items) : [];
  if (stickers.length > ITEM_LAYER_MAX) fail(path + '.items', 'Vượt số lớp vật phẩm.');
  object(value.items, `${path}.items`, [...CARD_CHOICES.item, ...stickers], ['card']);
  for (const [itemKey, item] of Object.entries(value.items)) {
    const key = isEnclosedSticker(itemKey) ? 'sticker' : itemKey;
    const itemPath = `${path}.items.${itemKey}`;
    const allowed = OBJECT_KEYS[`${key}Item`];
    object(item, itemPath, key === 'decor' ? allowed : [...allowed, 'packagePosition'], ['kind']);
    validatePackagePosition(item, itemPath);
    if (item.kind !== key) fail(`${itemPath}.kind`, 'không khớp tên vật phẩm.');
    optional(item, 'rotation', angle => number(angle, itemPath + '.rotation', -180, 180));
    for (const [axis, limit] of Object.entries(ITEM_OFFSET_LIMIT)) optional(item, axis, offset => number(offset, itemPath + '.' + axis, -limit, limit));
    optional(item, 'layer', layer => itemLayer(layer, itemPath + '.layer'));
    if (key === 'card') {
      optional(item, 'pageMode', mode => choice(mode, itemPath + '.pageMode', ['scroll', 'paged']));
      optional(item, 'pageId', id => { if (!pageIds.has(id)) fail(itemPath + '.pageId', 'Trang không tồn tại.'); });
      boolean(item.enabled, `${itemPath}.enabled`);
      optional(item, 'title', value => text(value, `${itemPath}.title`, 100));
      optional(item, 'intro', value => text(value, `${itemPath}.intro`, 400));
    } else if (key === 'paper') {
      validatePageCard(item.card, itemPath + '.card', context, elementIds);
    } else if (key === 'record') {
      optional(item, 'color', value => color(value, itemPath + '.color'));
      optional(item, 'title', value => text(value, itemPath + '.title', 100));
      optional(item, 'message', value => text(value, itemPath + '.message', 400));
      optional(item, 'empty', value => boolean(value, itemPath + '.empty'));
      if ([Object.hasOwn(item, 'trackId'), Object.hasOwn(item, 'assetId'), item.empty].filter(Boolean).length !== 1)
        fail(itemPath, 'chỉ chọn một nguồn âm cho đĩa than.');
      optional(item, 'trackId', value => choice(value, `${itemPath}.trackId`, CARD_RECORD_TRACKS));
      optional(item, 'fullTrack', value => {
        boolean(value, itemPath + '.fullTrack');
        if (value && !musicIds.has(item.assetId)) fail(itemPath + '.assetId', 'bản nhạc chưa được khai báo.');
      });
      if (Object.hasOwn(item, 'assetId') && !(item.fullTrack ? musicIds : audioIds).has(item.assetId))
        fail(`${itemPath}.assetId`, 'âm thanh chưa được khai báo trong assets.');
    } else if (key === 'photo') {
      if (!assetIds.has(item.assetId)) fail(`${itemPath}.assetId`, 'ảnh chưa được khai báo trong assets.');
      optional(item, 'photoAssetIds', ids => {
        if (!Array.isArray(ids) || ids[0] !== item.assetId || ids.length > CARD_LIMITS.printPhotos ||
            new Set(ids).size !== ids.length || ids.some(id => !assetIds.has(id))) fail(itemPath + '.photoAssetIds', 'Bộ ảnh không hợp lệ.');
      });
      optional(item, 'caption', value => text(value, itemPath + '.caption', 120));
      optional(item, 'frame', value => choice(value, itemPath + '.frame', CARD_CHOICES.frame));
    } else if (key === 'video') {
      optional(item, 'empty', value => boolean(value, itemPath + '.empty'));
      if (item.empty ? Object.hasOwn(item, 'assetId') : !videoIds.has(item.assetId)) fail(itemPath + '.assetId', 'Video chưa được khai báo.');
      optional(item, 'posterId', id => { if (!assetIds.has(id)) fail(itemPath + '.posterId', 'Ảnh bìa chưa được khai báo.'); });
    } else if (key === 'countdown') {
      if (!Number.isFinite(countdownTarget(item))) fail(itemPath + '.dateTime', 'Ngày giờ hoặc múi giờ không hợp lệ.');
      optional(item, 'font', value => choice(value, itemPath + '.font', CARD_CHOICES.font));
      for (const field of ['color', 'paper']) optional(item, field, value => color(value, itemPath + '.' + field));
      optional(item, 'title', value => text(value, itemPath + '.title', 100));
      optional(item, 'message', value => text(value, itemPath + '.message', 400));
    } else if (key === 'gift') {
      for (const field of ['color', 'ribbon']) optional(item, field, value => color(value, `${itemPath}.${field}`));
      optional(item, 'title', value => text(value, itemPath + '.title', 100));
      optional(item, 'message', value => text(value, itemPath + '.message', 600));
      optional(item, 'assetId', id => { if (!assetIds.has(id)) fail(itemPath + '.assetId', 'ảnh chưa được khai báo trong assets.'); });
      // Random Gift trong hộp: người nhận mở hộp rồi quay để nhận một món quà bất ngờ. Kiểu quay và danh sách đi cùng nhau.
      if (Object.hasOwn(item, 'mode') || Object.hasOwn(item, 'prizes')) randomGift(item, itemPath, assetIds);
    } else if (key === 'decor') {
      // Hình trang trí trong phong thư khi mở: mỗi hình có vị trí và hiệu ứng khi chạm riêng.
      if (!Array.isArray(item.stickers) || item.stickers.length > CARD_LIMITS.decor) fail(itemPath + '.stickers', `tối đa ${CARD_LIMITS.decor} hình trang trí.`);
      const ids = new Set();
      for (const [index, entry] of item.stickers.entries()) {
        const at = `${itemPath}.stickers.${index}`;
        object(entry, at, [...OBJECT_KEYS.decor, 'packagePosition'], ['id', 'stickerId', 'effect']);
        validatePackagePosition(entry, at);
        identifier(entry.id, at + '.id');
        if (ids.has(entry.id)) fail(at + '.id', 'trùng mã hình trang trí.');
        ids.add(entry.id);
        validateStickerSource(entry, 'stickerId', at, stickerIds, assetIds);
        choice(entry.effect, at + '.effect', CARD_CHOICES.decorEffect);
        optional(entry, 'opacity', value => number(value, at + '.opacity', 0, 100));
        optional(entry, 'tint', value => { if (value !== null) color(value, at + '.tint'); });
        for (const [axis, limit] of Object.entries(ITEM_OFFSET_LIMIT)) optional(entry, axis, offset => number(offset, at + '.' + axis, -limit, limit));
        optional(entry, 'layer', layer => itemLayer(layer, at + '.layer'));
      }
    } else {
      validateStickerSource(item, 'stickerId', itemPath, stickerIds, assetIds);
      optional(item, 'flipX', value => boolean(value, itemPath + '.flipX'));
      optional(item, 'opacity', value => number(value, itemPath + '.opacity', 0, 100));
      optional(item, 'tint', value => { if (value !== null) color(value, itemPath + '.tint'); });
      optional(item, 'animate', value => boolean(value, itemPath + '.animate'));
      optional(item, 'size', value => number(value, itemPath + '.size', STICKER_ITEM_LIMITS.minSize, STICKER_ITEM_LIMITS.maxSize));
      optional(item, 'note', value => text(value, itemPath + '.note', STICKER_ITEM_LIMITS.note));
    }
  }

  if (envelopeLayers(value).length > ITEM_LAYER_MAX) fail(path + '.items', 'Vượt số lớp vật phẩm.');

  if (Object.hasOwn(value, 'event')) {
    object(value.event, `${path}.event`, OBJECT_KEYS.event, []);
    for (const key of ['reply', 'rsvp']) optional(value.event, key, enabled => boolean(enabled, path + '.event.' + key));
    for (const [key, max] of Object.entries(EVENT_LIMITS)) optional(value.event, key, field => text(field, `${path}.event.${key}`, max));
    optional(value.event, 'date', field => { if (field && !/^\d{4}-\d{2}-\d{2}$/.test(field)) fail(`${path}.event.date`, 'phải có dạng YYYY-MM-DD.'); });
    optional(value.event, 'time', field => { if (field && !/^([01]\d|2[0-3]):[0-5]\d$/.test(field)) fail(`${path}.event.time`, 'phải có dạng HH:MM.'); });
  }
  if (Object.hasOwn(value, 'details')) {
    // Nội dung chi tiết chỉ thuộc thiệp mời: không để dữ liệu lẫn sang thiệp chúc.
    if (value.mode !== 'invitation') fail(path + '.details', 'chỉ thiệp mời có nội dung chi tiết.');
    validateDetails(value.details, path + '.details', { assetIds, videoIds, audioIds });
  }
  if (value.replyCard !== undefined) {
    const reply = value.replyCard;
    const at = path + '.replyCard';
    object(reply, at, [...REPLY_COPY, 'enabled', 'font', 'partFonts', 'paper', 'ink', 'accent', ...Object.keys(REPLY_APPEARANCE)], []);
    optional(reply, 'enabled', value => boolean(value, at + '.enabled'));
    for (const key of REPLY_COPY) optional(reply, key, value => text(value, at + '.' + key, key === 'intro' ? 300 : 80));
    for (const key of ['paper', 'ink', 'accent']) optional(reply, key, value => color(value, at + '.' + key));
    validateFonts(reply, at, 'reply');
    for (const [key, values] of Object.entries(REPLY_APPEARANCE)) optional(reply, key, value => choice(value, at + '.' + key, values));
  }
  return value;
}

// Chỉ dùng trên bản sao gửi cho người khác. Tên lớp là ghi chú riêng của người soạn.
export function stripLayerNames(design) {
  const cards = [design.card, design.items.paper?.card, ...(design.pages ?? []).map(page => page.card)];
  for (const card of cards) for (const element of card?.elements ?? []) delete element.layerName;
  for (const sticker of design.envelope.stickers) delete sticker.layerName;
}

export function cardPages(design) {
  return design.pages ?? [{ id: 'main', title: '' }];
}

export function pageCard(design, id) {
  if (id === PAPER_ITEM_ID && design.items.paper) return design.items.paper.card;
  return cardPages(design).find(page => page.id === id)?.card ?? design.card;
}

// Các trang thiệp mời dùng chung giấy với thiệp chính và giữ nội dung riêng.
export function pageViewCard(design, id) {
  const card = pageCard(design, id);
  if (id === PAPER_ITEM_ID || design.mode !== 'invitation' || card === design.card) return card;
  const page = cardPages(design).find(entry => entry.id === id);
  const view = { ...design.card, pattern: page?.patternOverride ?? design.card.pattern,
    border: page?.borderOverride ?? design.card.border, elements: card.elements };
  // Page colors can inherit from the invitation. A private photo belongs only to its selected page.
  clearSurfaceImage(view);
  for (const key of surfaceImageKeys) if (Object.hasOwn(card, key)) view[key] = card[key];
  for (const key of ['paperShape', 'paperSize']) if (card[key] != null) view[key] = card[key];
  // Mỗi trang có hệ tọa độ riêng, kể cả khi kế thừa dáng giấy của trang chính.
  if (card.paperLayout) view.paperLayout = card.paperLayout;
  else delete view.paperLayout;
  if (page?.detailTheme) {
    view.detailTheme = page.detailTheme;
    const style = mainCardStyle(design.card);
    if (page.detailTheme === 'main') view.mainStyle = style;
    view.elements = detailLayers(card.elements, style, page.detailTheme);
  }
  if (page?.detailTheme && page.detailTheme !== 'main') {
    const tone = detailPalettes[page.detailTheme];
    Object.assign(view, { paper: tone.paper, gradient: null, material: 'cotton', texture: 'none',
      pattern: page.patternOverride ?? 'none', patternColor: tone.soft, border: page.borderOverride ?? 'none', borderColor: tone.accent });
  }
  if (card.ink) view.ink = card.ink;
  else delete view.ink;
  return view;
}

/**
 * Thiệp có nhận xác nhận tham dự không. Thiệp mời dùng các phần có sẵn: phần "Xác nhận tham dự" đang hiện là đủ
 * (một chỗ bật/tắt duy nhất, không lệch với công tắc riêng). Tự thiết kế từng trang hoặc thiệp cũ: theo event.rsvp,
 * chưa đặt thì theo ô RSVP trên thiệp.
 */
// Lớp mặc định của từng loại vật phẩm (khớp z-index trong CSS cũ): thiệp dưới cùng, hình trang trí trên cùng.
export const ITEM_LAYER_MAX = 32;
const DEFAULT_ITEM_LAYER = Object.freeze({ card: 1, paper: 2, sticker: 2, record: 3, photo: 4, video: 5, gift: 4, countdown: 5, decor: 6 });
const ITEM_LAYER_KINDS = ['card', 'paper', 'sticker', 'record', 'photo', 'video', 'gift', 'countdown'];

/**
 * Các vật phẩm đang có trong phong thư, xếp từ lớp dưới cùng lên trên cùng.
 * Mỗi mục: { key: 'card' | 'record' | … | 'decor:<id>', kind, item }. Cùng lớp thì giữ thứ tự mặc định.
 */
export function envelopeLayers(design) {
  const { items } = design;
  const entries = ITEM_LAYER_KINDS
    .flatMap(kind => kind === 'sticker' ? enclosedStickerKeys(items) : [kind])
    .filter(key => items[key] && (key !== 'card' || items.card.enabled))
    .map(key => ({ key, kind: items[key].kind, item: items[key] }));
  for (const entry of items.decor?.stickers ?? []) entries.push({ key: 'decor:' + entry.id, kind: 'decor', item: entry });
  return entries
    .map((entry, index) => ({ entry, index, layer: entry.item.layer ?? DEFAULT_ITEM_LAYER[entry.kind] }))
    .sort((a, b) => a.layer - b.layer || a.index - b.index)
    .map(({ entry }) => entry);
}

/** Ghi thứ tự lớp mới (mảng key từ dưới lên trên) vào thiết kế: đánh số lại 1..n cho mọi vật phẩm. */
export function setEnvelopeLayers(design, keys) {
  const byKey = new Map(envelopeLayers(design).map(entry => [entry.key, entry]));
  keys.forEach((key, index) => { const entry = byKey.get(key); if (entry) entry.item.layer = Math.min(index + 1, ITEM_LAYER_MAX); });
}

export function cardRsvpEnabled(design) {
  if (design.mode === 'invitation' && design.replyCard?.enabled != null) return design.replyCard.enabled;
  const onCard = () => cardPages(design).some(page => pageCard(design, page.id).elements
    .some(element => !element.hidden && element.type === 'utility' && element.props.kind === 'rsvp'));
  if (design.mode === 'invitation' && design.details && design.details.layout !== 'pages')
    return design.details.blocks.some(block => block.type === 'rsvp' && !block.hidden) || onCard();
  return design.event?.rsvp ?? onCard();
}

export function cardRsvpSchedule(design) {
  const { mode, event } = design ?? {};
  if (mode !== 'invitation' || !event?.date || !event.time || !cardRsvpEnabled(design)) return null;
  const instant = new Date(dateTimeStamp(event.date + 'T' + event.time));
  return Number.isFinite(instant.getTime())
    ? { eventAt: instant.toISOString(), timeZone: 'Asia/Ho_Chi_Minh' } : null;
}

export function cardStudioAssetIds(design) {
  if (!design) return [];
  const cards = cardPages(design).map(page => pageCard(design, page.id));
  if (design.items.paper) cards.push(design.items.paper.card);
  const surfaces = [...cards, design.envelope, design.liner, design.background, design.backgroundEffect].map(item => item?.assetId);
  const elements = [...cards.flatMap(card => card.elements), ...design.envelope.stickers];
  const media = elements.flatMap(({ props }) => [props.assetId, props.videoAssetId, ...(props.photoAssetIds ?? []), ...(props.prizes ?? []).map(prize => prize.assetId)]);
  const inserts = Object.values(design.items).flatMap(item => [item.assetId, item.posterId, ...(item.photoAssetIds ?? []), ...(item.prizes ?? []).map(prize => prize.assetId)]);
  const details = (design.details?.blocks ?? []).flatMap(block => [block.assetId, ...(block.assetIds ?? [])]);
  const decor = (design.items.decor?.stickers ?? []).map(item => item.assetId);
  return [...new Set([...media, ...inserts, ...decor, ...details, design.music?.assetId, ...surfaces].filter(Boolean))];
}

// Card Studio uses the same media fields in card pages, inserts and detail blocks.
// Only rewrite references, since authored text may itself contain a UUID.
export function remapCardMedia(object, mapping) {
  for (const [key, value] of Object.entries(object)) {
    if ((key === 'assetId' || key === 'posterId' || key === 'videoAssetId') && mapping.has(value)) object[key] = mapping.get(value);
    else if (key === 'photoAssetIds' || key === 'assetIds') object[key] = value.map(id => mapping.get(id) ?? id);
    else if (value && typeof value === 'object') remapCardMedia(value, mapping);
  }
}

/** Khối nội dung chi tiết mới với các trường rỗng theo DETAIL_FIELDS. */
export function createDetailBlock(type, newId = () => elementId()) {
  if (!DETAIL_BLOCKS.includes(type)) throw new RangeError(`Không có khối ${type}.`);
  const side = () => ({ label: '', names: '', place: '' });
  const empty = { assetIds: [], entries: [], colors: [], display: 'link', assetId: null, sides: [side(), side()], partners: ['', ''],
    trackId: 'music-serenade', tone: 'paper' };
  return Object.fromEntries([['id', newId()], ['type', type],
    ...DETAIL_FIELDS[type].map(field => [field, structuredClone(Object.hasOwn(empty, field) ? empty[field] : '')])]);
}

/**
 * Nội dung chi tiết mới; mỗi mục là loại khối hoặc { type, ...trường mặc định } (bộ mẫu dùng để gợi ý bố cục).
 * Chưa đặt cách soạn: Studio hỏi người gửi ngay khi mở thiệp mời.
 */
export function createDetails(newId = () => elementId(), types = DEFAULT_DETAIL_BLOCKS) {
  return { blocks: types.map(entry => {
    const { type, ...fields } = typeof entry === 'string' ? { type: entry } : entry;
    return { ...createDetailBlock(type, newId), ...structuredClone(fields) };
  }) };
}

/** Các khối đang hiện của thiệp mời; thiệp chúc luôn trả về danh sách rỗng. */
export function visibleDetailBlocks(design) {
  if (design?.mode !== 'invitation') return [];
  return (design.details?.blocks ?? []).filter(block => !block.hidden);
}

// Mã phần tử mới, ngắn, không đoán được thứ tự.
export function elementId(random = globalThis.crypto) {
  const bytes = random.getRandomValues(new Uint8Array(9));
  return 'e' + Array.from(bytes, byte => byte.toString(36).padStart(2, '0')).join('').slice(0, 14);
}
