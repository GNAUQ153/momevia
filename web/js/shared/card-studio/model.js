// Mô hình dữ liệu của Card Studio (Envelope Studio bản nâng cấp), lưu trong Canvas document tại `cardStudio`.
// Studio, Xem trước và trang người nhận đọc cùng dữ liệu này qua cùng bộ render (features/card-studio/render).
// Module dùng chung client/server: không chạm DOM, mọi giá trị đều được kiểm tra chặt trước khi lưu hoặc xuất bản.

import { stickerById } from './stickers.js';

export const CARD_STUDIO_VERSION = 1;
export const CARD_RECORD_SECONDS = 10;
export const CARD_RECORD_TRACKS = Object.freeze(['music-wintery', 'music-happy', 'music-serenade']);

export const CARD_LIMITS = Object.freeze({
  printPhotos: 3,
  elements: 40,
  envelopeStickers: 12,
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

export const CARD_CHOICES = Object.freeze({
  mode: ['greeting', 'invitation'],
  envelopeShape: ['classic', 'pointed', 'square', 'wallet'],
  material: ['cotton', 'linen', 'kraft', 'pearl', 'vellum'],
  texture: ['none', 'fiber', 'linen', 'speckle', 'grain'],
  pattern: ['none', 'gingham', 'stripe', 'dots', 'floral', 'stars', 'trellis', 'confetti'],
  sealKind: ['wax', 'ribbon', 'sticker', 'none'],
  sealMark: ['initials', 'heart', 'star', 'flower', 'bow'],
  openEffect: ['none', 'confetti', 'petals', 'sparkles', 'snow', 'hearts', 'silk-ribbons', 'soap-bubbles', 'fireflies', 'music-notes', 'star-fountains'],
  background: ['solid', 'gingham', 'stripe', 'dots', 'paper', 'confetti'],
  cardBorder: ['none', 'fine', 'double', 'deckle', 'scallop'],
  elementType: ['text', 'image', 'sticker', 'shape'],
  font: ['display', 'serif', 'italic', 'sans', 'grotesk'],
  align: ['left', 'center', 'right'],
  binding: ['none', 'recipientName', 'senderName', 'message'],
  frame: ['rect', 'arch', 'circle', 'polaroid', 'stamp'],
  shape: ['line', 'rect', 'ellipse', 'divider'],
  item: ['card', 'record', 'photo', 'sticker'],
});

const OBJECT_KEYS = Object.freeze({
  design: ['version', 'mode', 'templateId', 'envelope', 'liner', 'seal', 'openEffect', 'background', 'card', 'items', 'event'],
  envelope: ['shape', 'color', 'material', 'texture', 'pattern', 'patternColor', 'stickers'],
  liner: ['color', 'pattern', 'patternColor'],
  seal: ['kind', 'color', 'mark', 'text'],
  openEffect: ['kind', 'intensity', 'sound'],
  background: ['kind', 'color', 'accent'],
  card: ['paper', 'material', 'texture', 'pattern', 'patternColor', 'border', 'borderColor', 'elements'],
  cardItem: ['kind', 'enabled', 'title', 'intro'],
  recordItem: ['kind', 'trackId', 'assetId'],
  photoItem: ['kind', 'assetId', 'caption'],
  stickerItem: ['kind', 'stickerId'],
  event: ['title', 'date', 'time', 'place', 'mapQuery', 'dressCode', 'schedule', 'notes'],
  element: ['id', 'type', 'x', 'y', 'width', 'height', 'rotation', 'hidden', 'locked', 'props'],
  text: ['text', 'font', 'size', 'color', 'align', 'weight', 'italic', 'letterSpacing', 'lineHeight', 'uppercase', 'binding'],
  image: ['assetId', 'frame', 'focusX', 'focusY', 'zoom', 'radius', 'frameColor', 'caption'],
  sticker: ['sticker', 'color', 'accent', 'animate', 'photoAssetIds', 'loopCount'],
  shape: ['shape', 'fill', 'stroke', 'strokeWidth'],
});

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

function object(value, path, keys, required = keys) {
  if (!isObject(value)) fail(path, 'phải là object.');
  for (const key of Object.keys(value)) if (!keys.includes(key)) fail(`${path}.${key}`, 'trường không được hỗ trợ.');
  for (const key of required) if (!Object.hasOwn(value, key)) fail(`${path}.${key}`, 'thiếu trường bắt buộc.');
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

function validateElement(element, path, { stickerIds, assetIds }) {
  object(element, path, OBJECT_KEYS.element, ['id', 'type', 'x', 'y', 'width', 'height', 'rotation', 'props']);
  identifier(element.id, `${path}.id`);
  choice(element.type, `${path}.type`, CARD_CHOICES.elementType);
  for (const key of ['x', 'y']) number(element[key], `${path}.${key}`, -CARD_LIMITS.coordinate, CARD_LIMITS.coordinate);
  for (const key of ['width', 'height']) number(element[key], `${path}.${key}`, 4, CARD_LIMITS.coordinate);
  number(element.rotation, `${path}.rotation`, -180, 180);
  optional(element, 'hidden', value => boolean(value, `${path}.hidden`));
  optional(element, 'locked', value => boolean(value, `${path}.locked`));
  const props = element.props;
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
    optional(props, 'letterSpacing', value => number(value, `${at}.letterSpacing`, -5, 40));
    optional(props, 'lineHeight', value => number(value, `${at}.lineHeight`, .7, 3));
    optional(props, 'uppercase', value => boolean(value, `${at}.uppercase`));
    optional(props, 'binding', value => choice(value, `${at}.binding`, CARD_CHOICES.binding));
  } else if (element.type === 'image') {
    object(props, at, OBJECT_KEYS.image, ['assetId', 'frame']);
    if (props.assetId !== null) {
      identifier(props.assetId, `${at}.assetId`);
      if (!assetIds.has(props.assetId)) fail(`${at}.assetId`, 'ảnh chưa được khai báo trong assets.');
    }
    choice(props.frame, `${at}.frame`, CARD_CHOICES.frame);
    for (const key of ['focusX', 'focusY']) optional(props, key, value => number(value, `${at}.${key}`, 0, 1));
    optional(props, 'zoom', value => number(value, `${at}.zoom`, 1, 4));
    optional(props, 'radius', value => number(value, `${at}.radius`, 0, 300));
    optional(props, 'frameColor', value => color(value, `${at}.frameColor`));
    optional(props, 'caption', value => text(value, `${at}.caption`, 240));
  } else if (element.type === 'sticker') {
    object(props, at, OBJECT_KEYS.sticker, ['sticker']);
    if (!stickerIds.has(props.sticker)) fail(`${at}.sticker`, 'sticker không có trong thư viện.');
    optional(props, 'color', value => color(value, `${at}.color`));
    optional(props, 'accent', value => color(value, `${at}.accent`));
    optional(props, 'animate', value => boolean(value, `${at}.animate`));
    optional(props, 'loopCount', value => {
      if (!stickerById(props.sticker)?.motion || (value !== 'infinite' && !(Number.isSafeInteger(value) && value >= 1)))
        fail(`${at}.loopCount`, 'sticker động nhận số lượt nguyên dương hoặc infinite.');
    });
    optional(props, 'photoAssetIds', ids => {
      const field = `${at}.photoAssetIds`;
      const limit = props.sticker === 'instant-print' ? CARD_LIMITS.printPhotos : stickerById(props.sticker)?.photoWindow ? 1 : 0;
      if (!limit || !Array.isArray(ids) || ids.length > limit || new Set(ids).size !== ids.length)
        fail(field, 'số lượng ảnh không hợp lệ cho sticker này.');
      for (const id of ids) if (!assetIds.has(id)) fail(field, 'ảnh chưa được khai báo trong assets.');
    });
  } else {
    object(props, at, OBJECT_KEYS.shape, ['shape']);
    choice(props.shape, `${at}.shape`, CARD_CHOICES.shape);
    optional(props, 'fill', value => color(value, `${at}.fill`));
    optional(props, 'stroke', value => color(value, `${at}.stroke`));
    optional(props, 'strokeWidth', value => number(value, `${at}.strokeWidth`, 0, 40));
  }
}

function validateElements(list, path, max, context) {
  if (!Array.isArray(list) || list.length > max) fail(path, `phải là danh sách tối đa ${max} phần tử.`);
  const ids = new Set();
  list.forEach((element, index) => {
    validateElement(element, `${path}.${index}`, context);
    if (ids.has(element.id)) fail(`${path}.${index}.id`, 'trùng mã phần tử.');
    ids.add(element.id);
  });
}

/**
 * Kiểm tra cardStudio; ném CardStudioError với đường dẫn trường khi sai.
 * @param {object} value
 * @param {{ stickerIds: Set<string>, templateIds: Set<string>, assetIds?: Set<string>, path?: string }} context
 */
export function validateCardDesign(value, { stickerIds, templateIds, assetIds = new Set(), audioIds = new Set(), path = 'cardStudio' }) {
  object(value, path, OBJECT_KEYS.design, OBJECT_KEYS.design.filter(key => key !== 'event'));
  if (value.version !== CARD_STUDIO_VERSION) fail(`${path}.version`, `phải là ${CARD_STUDIO_VERSION}.`);
  choice(value.mode, `${path}.mode`, CARD_CHOICES.mode);
  if (value.templateId !== null && !templateIds.has(value.templateId)) fail(`${path}.templateId`, 'mẫu không tồn tại.');
  const context = { stickerIds, assetIds };

  const envelope = value.envelope;
  object(envelope, `${path}.envelope`, OBJECT_KEYS.envelope);
  choice(envelope.shape, `${path}.envelope.shape`, CARD_CHOICES.envelopeShape);
  color(envelope.color, `${path}.envelope.color`);
  choice(envelope.material, `${path}.envelope.material`, CARD_CHOICES.material);
  choice(envelope.texture, `${path}.envelope.texture`, CARD_CHOICES.texture);
  choice(envelope.pattern, `${path}.envelope.pattern`, CARD_CHOICES.pattern);
  color(envelope.patternColor, `${path}.envelope.patternColor`);
  validateElements(envelope.stickers, `${path}.envelope.stickers`, CARD_LIMITS.envelopeStickers, context);
  for (const [index, sticker] of envelope.stickers.entries())
    if (sticker.type !== 'sticker') fail(`${path}.envelope.stickers.${index}.type`, 'phong thư chỉ nhận sticker.');

  object(value.liner, `${path}.liner`, OBJECT_KEYS.liner);
  color(value.liner.color, `${path}.liner.color`);
  choice(value.liner.pattern, `${path}.liner.pattern`, CARD_CHOICES.pattern);
  color(value.liner.patternColor, `${path}.liner.patternColor`);

  const seal = value.seal;
  object(seal, `${path}.seal`, OBJECT_KEYS.seal);
  choice(seal.kind, `${path}.seal.kind`, CARD_CHOICES.sealKind);
  color(seal.color, `${path}.seal.color`);
  choice(seal.mark, `${path}.seal.mark`, CARD_CHOICES.sealMark);
  text(seal.text, `${path}.seal.text`, CARD_LIMITS.initials);

  object(value.openEffect, `${path}.openEffect`, OBJECT_KEYS.openEffect);
  choice(value.openEffect.kind, `${path}.openEffect.kind`, CARD_CHOICES.openEffect);
  number(value.openEffect.intensity, `${path}.openEffect.intensity`, 1, 3);
  boolean(value.openEffect.sound, `${path}.openEffect.sound`);

  object(value.background, `${path}.background`, OBJECT_KEYS.background);
  choice(value.background.kind, `${path}.background.kind`, CARD_CHOICES.background);
  color(value.background.color, `${path}.background.color`);
  color(value.background.accent, `${path}.background.accent`);

  const card = value.card;
  object(card, `${path}.card`, OBJECT_KEYS.card);
  color(card.paper, `${path}.card.paper`);
  choice(card.material, `${path}.card.material`, CARD_CHOICES.material);
  choice(card.texture, `${path}.card.texture`, CARD_CHOICES.texture);
  choice(card.pattern, `${path}.card.pattern`, CARD_CHOICES.pattern);
  color(card.patternColor, `${path}.card.patternColor`);
  choice(card.border, `${path}.card.border`, CARD_CHOICES.cardBorder);
  color(card.borderColor, `${path}.card.borderColor`);
  validateElements(card.elements, `${path}.card.elements`, CARD_LIMITS.elements, context);

  object(value.items, `${path}.items`, CARD_CHOICES.item, ['card']);
  for (const [key, item] of Object.entries(value.items)) {
    const itemPath = `${path}.items.${key}`;
    object(item, itemPath, OBJECT_KEYS[`${key}Item`], ['kind']);
    if (item.kind !== key) fail(`${itemPath}.kind`, 'không khớp tên vật phẩm.');
    if (key === 'card') {
      boolean(item.enabled, `${itemPath}.enabled`);
      optional(item, 'title', value => text(value, `${itemPath}.title`, 100));
      optional(item, 'intro', value => text(value, `${itemPath}.intro`, 400));
    } else if (key === 'record') {
      if (Object.hasOwn(item, 'trackId') === Object.hasOwn(item, 'assetId'))
        fail(itemPath, 'chỉ chọn một nguồn âm cho đĩa than.');
      optional(item, 'trackId', value => choice(value, `${itemPath}.trackId`, CARD_RECORD_TRACKS));
      if (Object.hasOwn(item, 'assetId') && !audioIds.has(item.assetId))
        fail(`${itemPath}.assetId`, 'âm thanh chưa được khai báo trong assets.');
    } else if (key === 'photo') {
      if (!assetIds.has(item.assetId)) fail(`${itemPath}.assetId`, 'ảnh chưa được khai báo trong assets.');
      optional(item, 'caption', value => text(value, `${itemPath}.caption`, 120));
    } else if (!stickerIds.has(item.stickerId)) {
      fail(`${itemPath}.stickerId`, 'sticker không có trong thư viện.');
    }
  }

  if (Object.hasOwn(value, 'event')) {
    object(value.event, `${path}.event`, OBJECT_KEYS.event, []);
    for (const [key, max] of Object.entries(EVENT_LIMITS)) optional(value.event, key, field => text(field, `${path}.event.${key}`, max));
    optional(value.event, 'date', field => { if (field && !/^\d{4}-\d{2}-\d{2}$/.test(field)) fail(`${path}.event.date`, 'phải có dạng YYYY-MM-DD.'); });
    optional(value.event, 'time', field => { if (field && !/^([01]\d|2[0-3]):[0-5]\d$/.test(field)) fail(`${path}.event.time`, 'phải có dạng HH:MM.'); });
  }
  return value;
}

// Chỉ chuyển các tệp thiết kế đang sử dụng vào bản đã gửi.
export function cardStudioAssetIds(design) {
  if (!design) return [];
  const images = design.card.elements.filter(element => element.type === 'image' && element.props.assetId)
    .map(element => element.props.assetId);
  const { photo, record } = design.items;
  const prints = [...design.card.elements, ...design.envelope.stickers].flatMap(element => element.props.photoAssetIds ?? []);
  return [...new Set([...images, ...prints, photo?.assetId, record?.assetId].filter(Boolean))];
}

// Mã phần tử mới, ngắn, không đoán được thứ tự.
export function elementId(random = globalThis.crypto) {
  const bytes = random.getRandomValues(new Uint8Array(9));
  return 'e' + Array.from(bytes, byte => byte.toString(36).padStart(2, '0')).join('').slice(0, 14);
}
