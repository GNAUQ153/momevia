import { CARD_LIMITS, CARD_SIZE, elementId } from '../model.js';
import { mainCardStyle } from '../details/detail-style.js';

/**
 * Trang mẫu khổ A4 cho phần Chi tiết của thiệp mời. Mỗi trang là một tấm thiệp cùng hệ toạ độ với thiệp chính
 * (600 × 840), dựng sẵn bằng các phần tử thường (chữ, đường kẻ, lịch, đếm ngược, bản đồ, album, nút xác nhận)
 * nên người gửi sửa trực tiếp như soạn thiệp chính. Nội dung điền sẵn từ thông tin sự kiện khi đã có.
 */
export const DETAIL_PAGE_TEMPLATES = Object.freeze(['blank', 'invitation', 'schedule', 'location', 'date', 'album', 'rsvp']);

const clip = (value, max = CARD_LIMITS.text) => String(value ?? '').slice(0, max);
const eventTime = event => event.date ? `${event.date}T${event.time || '00:00'}` : '';
const eventMap = event => clip(event.mapQuery?.trim() || event.place?.trim(), CARD_LIMITS.eventLong);
const linked = element => ({ ...element, followEvent: true });

// Bản nháp A4 cũ chưa đánh dấu liên kết. Chỉ nhận lại các ô mẫu còn nguyên vị trí và giá trị ban đầu.
function legacyField(item, previous, copy) {
  const { props, type, y } = item;
  if (type === 'text') {
    if (y !== 690 && y !== 220) return false;
    const placeholder = y === 690 ? copy('cardStudio.pageTemplate.invitation.place') : copy('cardStudio.pageTemplate.location.place');
    return props.text === (previous.place?.trim() || placeholder);
  }
  if (type !== 'utility') return false;
  if (props.kind === 'map') return y === 316 && props.display === 'embed' && props.text === eventMap(previous);
  return y === ({ dateTime: 446, calendar: 224, countdown: 590 })[props.kind] && props.dateTime === eventTime(previous);
}

// Ghi thông tin và các ô điền tự động cùng một bước Hoàn tác. Mỗi ô sửa tay tách riêng khỏi sự kiện.
export function setCardEventField(design, key, value, copy) {
  const previous = design.event ?? {};
  const event = design.event = { ...previous, [key]: value };
  if (design.mode !== 'invitation' || !['date', 'time', 'place', 'mapQuery'].includes(key)) return;
  for (const { card } of design.pages ?? []) {
    if (!card) continue;
    const legacy = card.elements[2]?.props.shape === 'divider' && card.elements[2].y === 184;
    for (const item of card.elements) {
      if (!(item.followEvent ?? (legacy && legacyField(item, previous, copy)))) continue;
      const { props } = item;
      item.followEvent = true;
      if (item.type === 'text') {
        if (key === 'place') props.text = event.place.trim();
      } else if (props.kind === 'map') {
        if (key === 'mapQuery' || key === 'place') props.text = eventMap(event);
      } else if (key === 'date' || key === 'time') props.dateTime = eventTime(event);
    }
  }
}

export function editDetailElement(item, mutate, key) {
  const { text, dateTime, binding, link, pin, font, color, stroke } = item.props;
  mutate(item);
  if (key === 'font' || font !== item.props.font) delete item.followFont;
  if (key === 'color' || key === 'stroke' || color !== item.props.color || stroke !== item.props.stroke) delete item.followColor;
  if (!item.followEvent) return;
  const next = item.props;
  const changed = item.type === 'text' ? text !== next.text || binding !== next.binding
    : next.kind === 'map' ? text !== next.text || link !== next.link || pin !== next.pin
      : dateTime !== next.dateTime;
  if (changed) item.followEvent = false;
}

/**
 * Phần tử của một trang mẫu. `copy(key)` trả chữ mẫu theo ngôn ngữ (khoá cardStudio.pageTemplate.<mẫu>.<trường>).
 * @param {string} templateId một giá trị trong DETAIL_PAGE_TEMPLATES
 * @param {{ design: object, copy: (key: string) => string, newId?: () => string }} options
 */
export function detailPageElements(templateId, { design, copy, newId = () => elementId() }) {
  if (!DETAIL_PAGE_TEMPLATES.includes(templateId)) throw new RangeError(`Không có trang mẫu ${templateId}.`);
  if (templateId === 'blank') return [];
  const style = mainCardStyle(design.card);
  const accent = style.accent.color;
  const event = design.event ?? {};
  const say = key => copy(`cardStudio.pageTemplate.${templateId}.${key}`);
  const text = (value, { y, height, size = 24, role = 'body', x = 70, width = CARD_SIZE.width - 140, lineHeight = 1.45, ...rest }) => ({
    id: newId(), type: 'text', x, y, width, height, rotation: 0, followFont: role, followColor: role,
    props: { text: clip(value), ...style[role], size, align: 'center', lineHeight, ...rest } });
  const utility = (kind, { y, width, height, ...props }) => ({
    id: newId(), type: 'utility', x: Math.round((CARD_SIZE.width - width) / 2), y, width, height, rotation: 0, props: { kind, ...props } });
  // Đầu trang chung: dòng nhỏ, tiêu đề lớn và đường kẻ trang trí.
  const header = [
    text(say('kicker'), { role: 'accent', x: 140, width: 320, y: 55, height: 34, size: 18, weight: 700, uppercase: true, letterSpacing: 3 }),
    text(say('title'), { role: 'title', x: 90, width: 420, y: 93, height: 84, size: 52, weight: 600, lineHeight: 1.15 }),
    { id: newId(), type: 'shape', x: 220, y: 184, width: 160, height: 16, rotation: 0, followColor: 'accent', props: { shape: 'divider', stroke: accent, strokeWidth: 2 } },
  ];
  const when = eventTime(event);
  const place = event.place?.trim() ?? '';
  const pages = {
    invitation: () => [
      text(event.notes?.trim() || say('text'), { y: 224, height: 200, size: 24, lineHeight: 1.55 }),
      linked(utility('dateTime', { y: 446, width: 400, height: 220, dateTime: when })),
      linked(text(place || say('place'), { y: 690, height: 90, size: 22, italic: true })),
    ],
    schedule: () => [
      utility('schedule', { y: 230, width: 460, height: 400, text: clip(event.schedule?.trim() || say('text'), CARD_LIMITS.eventLong) }),
      text(event.dressCode?.trim() ? `${say('dress')}: ${event.dressCode.trim()}` : say('note'), { y: 660, height: 110, size: 20, italic: true }),
    ],
    location: () => [
      linked(text(place || say('place'), { y: 220, height: 80, size: 24 })),
      linked(utility('map', { y: 316, width: 420, height: 420, display: 'embed', text: eventMap(event) })),
      text(say('note'), { y: 739, height: 46, size: 18, italic: true }),
    ],
    date: () => [
      linked(utility('calendar', { y: 224, width: 460, height: 340, dateTime: when })),
      linked(utility('countdown', { y: 590, width: 460, height: 178, dateTime: when, text: clip(say('countdown'), CARD_LIMITS.eventLong) })),
    ],
    album: () => [
      text(say('text'), { y: 220, height: 70, size: 22, italic: true }),
      utility('album', { y: 310, width: 460, height: 460, photoAssetIds: [] }),
    ],
    rsvp: () => [
      text(say('text'), { y: 232, height: 170, size: 24, lineHeight: 1.55 }),
      utility('rsvp', { y: 430, width: 440, height: 190, text: clip(say('button'), CARD_LIMITS.eventLong) }),
      text(say('note'), { y: 660, height: 110, size: 20, italic: true }),
    ],
  };
  return [...header, ...pages[templateId]()];
}
