import { t } from '../../../core/i18n.js';

export function calendarFile(event, at, end = new Date(at.getTime() + 2 * 3600 * 1000)) {
  const stamp = date => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const escape = value => String(value ?? '').replace(/[\\;,]/g, match => '\\' + match).replace(/\n/g, '\\n');
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Momevia//Invitation//VI', 'BEGIN:VEVENT',
    `UID:${stamp(at)}-${Math.random().toString(36).slice(2)}@momevia`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(at)}`, ...(end ? [`DTEND:${stamp(end)}`] : []), `SUMMARY:${escape(event.title || t('cardStudio.details.block.saveDate.title'))}`,
    ...(event.place ? [`LOCATION:${escape(event.place)}`] : []), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
}
