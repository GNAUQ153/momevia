// Ô datetime-local dùng giờ máy của người dùng; máy chủ nhận và trả ISO UTC.
import { currentLocale } from '../core/i18n.js';

export function localInput(iso) {
  const date = new Date(iso);
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** ISO UTC, hoặc chuỗi rỗng khi ô để trống hay chưa gõ đủ. */
export function fromLocalInput(value) {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : '';
}

export function shortDateTime(iso) {
  return new Intl.DateTimeFormat(currentLocale() === 'en' ? 'en-GB' : 'vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
}
