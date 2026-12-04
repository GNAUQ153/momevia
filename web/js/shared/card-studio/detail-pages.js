import { CARD_LIMITS, CARD_SIZE, elementId } from './model.js';

/**
 * Trang mẫu khổ A4 cho phần Chi tiết của thiệp mời. Mỗi trang là một tấm thiệp cùng hệ toạ độ với thiệp chính
 * (600 × 840), dựng sẵn bằng các phần tử thường (chữ, đường kẻ, lịch, đếm ngược, bản đồ, album, nút xác nhận)
 * nên người gửi sửa trực tiếp như soạn thiệp chính. Nội dung điền sẵn từ thông tin sự kiện khi đã có.
 */
export const DETAIL_PAGE_TEMPLATES = Object.freeze(['blank', 'invitation', 'schedule', 'location', 'date', 'album', 'rsvp']);

const clip = (value, max = CARD_LIMITS.text) => String(value ?? '').slice(0, max);

/**
 * Phần tử của một trang mẫu. `copy(key)` trả chữ mẫu theo ngôn ngữ (khoá cardStudio.pageTemplate.<mẫu>.<trường>).
 * @param {string} templateId một giá trị trong DETAIL_PAGE_TEMPLATES
 * @param {{ design: object, copy: (key: string) => string, newId?: () => string }} options
 */
export function detailPageElements(templateId, { design, copy, newId = () => elementId() }) {
  if (!DETAIL_PAGE_TEMPLATES.includes(templateId)) throw new RangeError(`Không có trang mẫu ${templateId}.`);
  if (templateId === 'blank') return [];
  const ink = design.card.borderColor;
  const accent = design.seal.color;
  const event = design.event ?? {};
  const say = key => copy(`cardStudio.pageTemplate.${templateId}.${key}`);
  const text = (value, { y, height, size = 24, font = 'serif', color = ink, x = 70, width = CARD_SIZE.width - 140, lineHeight = 1.45, ...rest }) => ({
    id: newId(), type: 'text', x, y, width, height, rotation: 0,
    props: { text: clip(value), font, size, color, align: 'center', lineHeight, ...rest } });
  const utility = (kind, { y, width, height, ...props }) => ({
    id: newId(), type: 'utility', x: Math.round((CARD_SIZE.width - width) / 2), y, width, height, rotation: 0, props: { kind, ...props } });
  // Đầu trang chung: dòng nhỏ, tiêu đề lớn và đường kẻ trang trí.
  const header = [
    text(say('kicker'), { y: 64, height: 34, size: 16, font: 'sans', color: accent, uppercase: true, letterSpacing: 3 }),
    text(say('title'), { y: 100, height: 76, size: 46, font: 'display', lineHeight: 1.15 }),
    { id: newId(), type: 'shape', x: 220, y: 184, width: 160, height: 16, rotation: 0, props: { shape: 'divider', stroke: accent, strokeWidth: 2 } },
  ];
  const when = event.date ? `${event.date}T${event.time || '00:00'}` : '';
  const place = event.place?.trim() ?? '';
  const pages = {
    invitation: () => [
      text(event.notes?.trim() || say('text'), { y: 224, height: 200, size: 24, lineHeight: 1.55 }),
      utility('dateTime', { y: 446, width: 400, height: 220, dateTime: when }),
      text(place || say('place'), { y: 690, height: 90, size: 22, font: 'italic' }),
    ],
    schedule: () => [
      utility('schedule', { y: 230, width: 460, height: 400, text: clip(event.schedule?.trim() || say('text'), CARD_LIMITS.eventLong) }),
      text(event.dressCode?.trim() ? `${say('dress')}: ${event.dressCode.trim()}` : say('note'), { y: 660, height: 110, size: 20, font: 'italic' }),
    ],
    location: () => [
      text(place || say('place'), { y: 220, height: 80, size: 24 }),
      utility('map', { y: 316, width: 420, height: 420, display: 'embed', text: clip(event.mapQuery?.trim() || place, CARD_LIMITS.eventLong) }),
      text(say('note'), { y: 752, height: 50, size: 18, font: 'italic' }),
    ],
    date: () => [
      utility('calendar', { y: 224, width: 440, height: 340, dateTime: when }),
      utility('countdown', { y: 590, width: 460, height: 210, dateTime: when, text: clip(say('countdown'), CARD_LIMITS.eventLong) }),
    ],
    album: () => [
      text(say('text'), { y: 220, height: 70, size: 22, font: 'italic' }),
      utility('album', { y: 310, width: 460, height: 460, photoAssetIds: [] }),
    ],
    rsvp: () => [
      text(say('text'), { y: 232, height: 170, size: 24, lineHeight: 1.55 }),
      utility('rsvp', { y: 430, width: 440, height: 190, text: clip(say('button'), CARD_LIMITS.eventLong) }),
      text(say('note'), { y: 660, height: 110, size: 20, font: 'italic' }),
    ],
  };
  return [...header, ...pages[templateId]()];
}
