import { CARD_STUDIO_VERSION, createDetails, elementId } from './model.js';
import { yearTemplates } from './templates/year-templates.js';
import { graduationTemplates } from './templates/graduation-templates.js';
import { weddingTemplates } from './templates/wedding-templates.js';
import { letterTemplates } from './templates/letter-templates.js';
import { text, image, shape, sticker } from './templates/template-elements.js';

// Bộ template hoàn chỉnh: mỗi mẫu là một hệ thống thiết kế đồng bộ (phong thư, lót, dấu niêm, thiệp chính,
// phông nền, sticker, hiệu ứng) với bảng màu, typography và chuyển động riêng.
// Chữ mẫu lấy qua copy(key) để server/client dịch theo ngôn ngữ; chữ gắn binding lấy từ document.bindings.

export const CARD_TEMPLATES = Object.freeze([
  {
    // Văn phòng phẩm cổ điển: kem, đỏ anh đào, khăn caro, dấu sáp đỏ rượu.
    id: 'cherry-post', mode: 'greeting', themes: ['vintage', 'meetup'],
    envelope: { shape: 'classic', color: '#efe2cc', material: 'cotton', texture: 'fiber', pattern: 'none', patternColor: '#c8243f',
      stickers: [sticker(474, 286, 92, 'heart-stamp', 6), sticker(36, 300, 110, 'postmark', -8)] },
    liner: { color: '#f8ecea', pattern: 'gingham', patternColor: '#d23a52' },
    seal: { kind: 'wax', color: '#9e1b32', mark: 'initials', text: '' },
    openEffect: { kind: 'petals', intensity: 2, sound: true },
    background: { kind: 'gingham', color: '#fdf2f1', accent: '#ecb4bf' },
    card: { paper: '#fbf5ea', material: 'cotton', texture: 'fiber', pattern: 'none', patternColor: '#c8243f', border: 'fine', borderColor: '#c8243f',
      elements: copy => [
        text(60, 78, 480, 36, { text: copy('kicker'), font: 'sans', size: 17, color: '#c8243f', align: 'center', weight: 600, letterSpacing: 6, uppercase: true }),
        text(50, 122, 500, 120, { text: '', font: 'italic', size: 74, color: '#9e1b32', align: 'center', weight: 500, lineHeight: 1.05, binding: 'recipientName' }),
        shape(240, 254, 120, 12, { shape: 'divider', stroke: '#c8243f', strokeWidth: 2 }),
        image(150, 290, 300, 330, 'arch', '#fbf5ea', { occasionPhoto: 'meetupPicnic' }),
        sticker(418, 520, 118, 'cherry', 12),
        sticker(54, 300, 84, 'daisy', -14),
        text(70, 640, 460, 120, { text: '', font: 'serif', size: 22, color: '#4a3530', align: 'center', lineHeight: 1.5, binding: 'message' }),
        text(70, 768, 460, 44, { text: '', font: 'italic', size: 28, color: '#9e1b32', align: 'center', binding: 'senderName' }),
      ] },
  },
  {
    // Y2K / digital scrapbook: tím oải hương ánh ngọc trai, xanh cobalt, sao và đĩa disco.
    id: 'y2k-starlight', mode: 'greeting', themes: ['y2k', 'birthday'],
    envelope: { shape: 'pointed', color: '#cbc3f3', material: 'pearl', texture: 'speckle', pattern: 'stars', patternColor: '#f6f3ff',
      stickers: [sticker(470, 40, 80, 'sparkle', 8), sticker(60, 300, 70, 'star', -12)] },
    liner: { color: '#2d3bbf', pattern: 'stars', patternColor: '#f6d56b' },
    seal: { kind: 'sticker', color: '#f6d56b', mark: 'star', text: '' },
    openEffect: { kind: 'sparkles', intensity: 3, sound: true },
    background: { kind: 'stripe', color: '#efebff', accent: '#ddd5ff' },
    card: { paper: '#f5f2ff', material: 'pearl', texture: 'none', pattern: 'dots', patternColor: '#ddd6ff', border: 'scallop', borderColor: '#7c6cf2',
      elements: copy => [
        text(60, 70, 480, 40, { text: copy('kicker'), font: 'grotesk', size: 20, color: '#7c6cf2', align: 'center', weight: 700, letterSpacing: 4, uppercase: true }),
        text(40, 110, 520, 190, { text: '', font: 'grotesk', size: 82, color: '#2d3bbf', align: 'center', weight: 800, lineHeight: .95, uppercase: true, binding: 'recipientName' }),
        image(170, 300, 260, 260, 'circle', '#ffffff', { occasionPhoto: 'birthdayAlbum' }),
        sticker(408, 268, 120, 'disco', 10),
        sticker(66, 470, 110, 'balloon', -10),
        sticker(430, 520, 70, 'sparkle', 0),
        text(70, 600, 460, 140, { text: '', font: 'sans', size: 21, color: '#3a3570', align: 'center', lineHeight: 1.5, binding: 'message' }),
        text(70, 756, 460, 44, { text: '', font: 'grotesk', size: 26, color: '#7c6cf2', align: 'center', weight: 700, binding: 'senderName' }),
      ] },
  },
  ...letterTemplates,
  {
    // Editorial tối giản cho thiệp mời: xanh mực, ngà, nhũ vàng; chữ lớn kiểu tạp chí.
    id: 'editorial-noir', mode: 'invitation', themes: ['graduation', 'meetup'],
    envelope: { shape: 'square', color: '#1f2a44', material: 'linen', texture: 'linen', pattern: 'none', patternColor: '#c9a45c', stickers: [] },
    liner: { color: '#f4efe6', pattern: 'stripe', patternColor: '#c9a45c' },
    seal: { kind: 'wax', color: '#c9a45c', mark: 'initials', text: '' },
    openEffect: { kind: 'confetti', intensity: 1, sound: true },
    background: { kind: 'paper', color: '#ebe6dd', accent: '#c9a45c' },
    card: { paper: '#f8f4ec', material: 'linen', texture: 'grain', pattern: 'none', patternColor: '#c9a45c', border: 'double', borderColor: '#1f2a44',
      elements: copy => [
        text(60, 74, 480, 30, { text: copy('kicker'), font: 'sans', size: 15, color: '#8a7444', align: 'center', weight: 600, letterSpacing: 8, uppercase: true }),
        text(50, 118, 500, 96, { text: '', font: 'display', size: 64, color: '#1f2a44', align: 'center', weight: 500, lineHeight: 1, binding: 'recipientName' }),
        text(60, 222, 480, 40, { text: copy('headline'), font: 'italic', size: 30, color: '#8a7444', align: 'center' }),
        shape(270, 276, 60, 10, { shape: 'line', stroke: '#c9a45c', strokeWidth: 2 }),
        image(120, 306, 360, 300, 'polaroid', '#ffffff', { occasionPhoto: 'meetupDinner' }),
        sticker(440, 560, 96, 'fern', 16),
        text(70, 636, 460, 120, { text: '', font: 'serif', size: 21, color: '#33384a', align: 'center', lineHeight: 1.55, binding: 'message' }),
        text(70, 764, 460, 40, { text: '', font: 'sans', size: 16, color: '#1f2a44', align: 'center', weight: 600, letterSpacing: 4, uppercase: true, binding: 'senderName' }),
      ] },
  },
  {
    // Thiệp cưới ngà và đỏ rượu: phong thư ngà ánh ngọc, dấu sáp đỏ rượu, hoa dâm bụt, thiên nga, chữ nghiêng thanh lịch.
    id: 'ivory-romance', mode: 'invitation', themes: ['wedding', 'vintage'],
    envelope: { shape: 'classic', color: '#f4efe6', material: 'pearl', texture: 'none', pattern: 'none', patternColor: '#d9c3a5',
      stickers: [sticker(18, 246, 132, 'burgundy-hibiscus', -10), sticker(112, 262, 104, 'ivory-hibiscus', 14)] },
    liner: { color: '#f8f3ea', pattern: 'none', patternColor: '#d9c3a5' },
    seal: { kind: 'wax', color: '#7b2d3b', mark: 'flower', text: '' },
    openEffect: { kind: 'gold-dust', intensity: 1, sound: true },
    background: { kind: 'solid', color: '#f3ece3', accent: '#d9c3a5' },
    card: { paper: '#fbf7f0', material: 'pearl', texture: 'grain', pattern: 'none', patternColor: '#d9c3a5', border: 'fine', borderColor: '#b8955a',
      elements: copy => [
        text(60, 86, 480, 30, { text: copy('kicker'), font: 'serif', size: 17, color: '#7a5a45', align: 'center', weight: 600, letterSpacing: 5, uppercase: true }),
        text(40, 126, 520, 110, { text: '', font: 'italic', size: 70, color: '#7b2d3b', align: 'center', lineHeight: 1.05, binding: 'recipientName' }),
        shape(230, 250, 140, 12, { shape: 'divider', stroke: '#b8955a', strokeWidth: 2 }),
        text(60, 280, 480, 40, { text: copy('headline'), font: 'serif', size: 26, color: '#4a3a36', align: 'center' }),
        image(165, 336, 270, 290, 'arch', '#fbf7f0', { occasionPhoto: 'weddingPortrait', focusY: 0 }),
        sticker(50, 540, 120, 'burgundy-hibiscus', -12),
        sticker(428, 318, 112, 'vintage-swan', 6),
        text(70, 646, 460, 110, { text: '', font: 'serif', size: 21, color: '#4a3a36', align: 'center', lineHeight: 1.5, binding: 'message' }),
        text(70, 760, 460, 44, { text: '', font: 'italic', size: 30, color: '#7b2d3b', align: 'center', binding: 'senderName' }),
      ] },
    // Bố cục nội dung gợi ý cho thiệp cưới: gia đình, lịch, nhạc và hai chương câu chuyện (chương sau nền đậm).
    detailBlocks: ['invitation', 'family', 'eventInfo', 'schedule', 'calendar', 'location', 'music',
      'story', { type: 'story', tone: 'accent' }, 'rsvp', 'thanks'],
  },
  {
    id: 'christmas-classic', mode: 'greeting', themes: ['christmas', 'vintage'],
    envelope: { shape: 'pointed', color: '#790e20', material: 'cotton', texture: 'fiber', pattern: 'none', patternColor: '#9b2639', stickers: [] },
    liner: { color: '#f5eedb', pattern: 'gingham', patternColor: '#47755e' },
    seal: { kind: 'wax', color: '#9c2031', mark: 'star', text: '' },
    openEffect: { kind: 'snow', intensity: 1, sound: true },
    background: { kind: 'argyle', color: '#214737', accent: '#64917a' },
    card: { paper: '#f8efda', material: 'cotton', texture: 'fiber', pattern: 'none', patternColor: '#43715a', border: 'christmas-plaid', borderColor: '#263e2c',
      elements: copy => [
        text(60, 92, 480, 84, { text: copy('kicker'), font: 'italic', size: 60, color: '#90192b', align: 'center' }),
        text(40, 176, 520, 84, { text: copy('headline'), font: 'display', size: 66, color: '#90192b', align: 'center', uppercase: true }),
        shape(226, 291, 148, 10, { shape: 'line', stroke: '#aa8441', strokeWidth: 2 }),
        text(64, 326, 472, 100, { text: '', font: 'serif', size: 40, color: '#214737', align: 'center', binding: 'recipientName' }),
        image(205, 424, 190, 148, 'rect', '#fcf5e7', { occasionPhoto: 'christmas' }),
        sticker(382, 470, 72, 'ornament', 12),
        text(72, 588, 456, 121, { text: '', font: 'serif', size: 23, color: '#483930', align: 'center', lineHeight: 1.45, binding: 'message' }),
        text(72, 720, 456, 55, { text: '', font: 'italic', size: 34, color: '#90192b', align: 'center', binding: 'senderName' }),
      ] },
  },
  ...yearTemplates,
  ...graduationTemplates,
  ...weddingTemplates,
]);

export const CARD_TEMPLATE_IDS = Object.freeze(CARD_TEMPLATES.map(template => template.id));
export const cardTemplate = id => CARD_TEMPLATES.find(template => template.id === id) ?? null;

export function envelopeSurfaceStickers(design, wrapped = Boolean(design.envelope.packaging), inside = false) {
  const stickers = design.envelope.stickers.filter(item => (item.surface === 'inside') === inside);
  if (inside) return stickers;
  if (!wrapped) return stickers;
  const defaults = cardTemplate(design.templateId)?.envelope.stickers ?? [];
  // Template copies receive fresh IDs. Match the original artwork and placement
  // so edits and user-added stickers remain available on the new surface.
  return stickers.filter(sticker => !defaults.some(original =>
    ['x', 'y', 'width', 'height', 'rotation'].every(key => original[key] === sticker[key])
    && Object.keys(original.props).length === Object.keys(sticker.props).length
    && Object.keys(original.props).every(key => original.props[key] === sticker.props[key])));
}
export const templateCopyKey = (templateId, key) => `cardStudio.template.${templateId}.${key}`;

const blankCard = {
  id: null, mode: 'greeting',
  envelope: { shape: 'classic', color: '#ffffff', material: 'cotton', texture: 'none', pattern: 'none', patternColor: '#dddddd', stickers: [] },
  liner: { color: '#ffffff', pattern: 'none', patternColor: '#dddddd' },
  seal: { kind: 'none', color: '#555555', mark: 'initials', text: '' },
  openEffect: { kind: 'none', intensity: 1, sound: false },
  background: { kind: 'paper', color: '#fbf5ea', accent: '#efe2cc' },
  card: { paper: '#ffffff', material: 'cotton', texture: 'none', pattern: 'none', patternColor: '#dddddd',
    border: 'none', borderColor: '#2b2230', elements: () => [] },
};

const withIds = (elements, newId) => elements.map(element => ({ id: newId(), ...structuredClone(element) }));

/**
 * Khởi tạo tờ thiệp trắng hoặc áp dụng bộ thiết kế được chọn.
 * @param {{ templateId?: string, mode?: 'greeting'|'invitation', copy?: (key: string) => string, newId?: () => string }} options
 */
export function createCardDesign({ templateId = null, mode, copy = () => '', newId = () => elementId() } = {}) {
  const template = templateId === null ? blankCard : cardTemplate(templateId);
  if (!template) throw new RangeError(`Không có mẫu ${templateId}.`);
  const localized = key => copy(templateCopyKey(template.id, key));
  const cardMode = mode ?? template.mode;
  return {
    version: CARD_STUDIO_VERSION,
    mode: cardMode,
    templateId: template.id,
    envelope: { ...structuredClone(template.envelope), stickers: withIds(template.envelope.stickers, newId) },
    liner: structuredClone(template.liner),
    seal: structuredClone(template.seal),
    openEffect: structuredClone(template.openEffect),
    ...(template.backgroundEffect ? { backgroundEffect: structuredClone(template.backgroundEffect) } : {}),
    background: structuredClone(template.background),
    card: { ...structuredClone({ ...template.card, elements: undefined }), elements: withIds(template.card.elements(localized), newId) },
    items: { card: { kind: 'card', enabled: true }, ...structuredClone(template.items ?? {}) },
    // Thiệp mời mới nhận xác nhận tham dự ở cuối thiệp (người gửi tắt được trong mục Chi tiết).
    event: cardMode === 'invitation' ? { rsvp: true } : {},
    // Thiệp mời: thông tin chi tiết là các trang A4 nối sau thiệp chính (trang trắng hoặc trang mẫu).
    // Các phần có sẵn của mẫu vẫn được giữ cho thiệp cũ quay lại cách soạn trước.
    ...(cardMode === 'invitation' ? { details: { ...createDetails(newId, template.detailBlocks), layout: 'pages' } } : {}),
  };
}

/**
 * Đổi mẫu: cập nhật toàn bộ hệ thống thiết kế, giữ lựa chọn của người dùng còn ý nghĩa
 * (chế độ thiệp, vật phẩm bật/tắt, thông tin sự kiện, ảnh đã tải được đưa vào khung ảnh của mẫu mới).
 */
export function applyCardTemplate(design, templateId, options = {}) {
  const next = createCardDesign({ ...options, templateId, mode: design.mode });
  const photos = design.card.elements.filter(element => element.type === 'image' && element.props.assetId);
  const frames = next.card.elements.filter(element => element.type === 'image');
  frames.forEach((frame, index) => {
    const photo = photos[index];
    if (!photo) return;
    Object.assign(frame.props, { assetId: photo.props.assetId, focusX: photo.props.focusX ?? .5, focusY: photo.props.focusY ?? .5 });
  });
  next.items = structuredClone(design.items);
  if (design.event) next.event = structuredClone(design.event);
  // Giữ nguyên nội dung chi tiết người dùng đã soạn khi đổi bộ thiết kế.
  if (design.details) next.details = structuredClone(design.details);
  return next;
}

const catalogTemplatePattern = /^catalog-set:([a-z0-9][a-z0-9_-]{0,79}):([1-9][0-9]{0,9})$/;

export function catalogTemplateRef(value) {
  const match = typeof value === 'string' && catalogTemplatePattern.exec(value);
  return match && Number(match[2]) <= 0xFFFFFFFF ? { id: match[1], revision: Number(match[2]) } : null;
}

export function catalogSetAssetUrl(entry, assetId) {
  return '/api/designs/studio-catalog/set-assets/' + encodeURIComponent(entry.id) + '/' + entry.revision + '/' + encodeURIComponent(assetId);
}

export function createCatalogCard(entry, { mode, copy = () => '', newId = () => elementId() } = {}) {
  const templateId = 'catalog-set:' + entry.id + ':' + entry.revision;
  const cardMode = mode ?? entry.mode;
  if (entry.definition.type === 'builtin') {
    const originalId = entry.definition.templateId;
    const builtin = createCardDesign({ templateId: originalId, mode: cardMode, copy, newId });
    if (entry.id !== originalId) builtin.templateId = templateId;
    return builtin;
  }
  const layout = structuredClone(entry.definition.document);
  layout.mode = cardMode;
  layout.templateId = templateId;
  if (entry.definition.authored) {
    if (cardMode === 'invitation') layout.details ??= { ...createDetails(newId), layout: 'pages' };
    else delete layout.details;
    return layout;
  }
  const localize = elements => elements.forEach(element => {
    element.id = newId();
    if (element.type === 'text' && (!element.props.binding || element.props.binding === 'none'))
      element.props.text = copy('cardStudio.sample.message');
  });
  localize(layout.envelope.stickers);
  localize(layout.card.elements);
  for (const page of layout.pages ?? []) {
    if (page.id === 'main') continue;
    page.id = newId();
    localize(page.card.elements);
  }
  if (cardMode === 'invitation') layout.details = createDetails(newId, layout.details?.blocks.map(block => block.type));
  else delete layout.details;
  return layout;
}
