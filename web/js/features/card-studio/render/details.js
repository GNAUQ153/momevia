import { t } from '../../../core/i18n.js';
import { visibleDetailBlocks } from '../../../shared/card-studio/index.js';
import { html } from './paint.js';
import { updateCardCountdowns } from './utilities.js';

// Vùng nội dung chi tiết của thiệp mời: các khối xếp dọc bên dưới phong thư.
// Studio, Xem trước và trang người nhận dùng chung hàm này để không lệch cấu trúc khi xuất bản.

const timeZone = 'Asia/Ho_Chi_Minh';
const locale = () => globalThis.document?.documentElement.lang || 'vi';
const mapsSearch = query => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
const mapsEmbed = query => 'https://www.google.com/maps?q=' + encodeURIComponent(query) + '&output=embed';

function eventInstant(event) {
  if (!event?.date) return null;
  const at = new Date(`${event.date}T${event.time || '00:00'}:00+07:00`);
  return Number.isFinite(at.getTime()) ? at : null;
}

function formatDate(at, options) {
  return new Intl.DateTimeFormat(locale(), { timeZone, ...options }).format(at);
}

function paragraph(value, className = 'cs-detail__text') {
  return value?.trim() ? html('p', className, value.trim()) : null;
}

function link(label, href, className = 'cs-detail__button') {
  const node = html('a', className, label);
  node.href = href;
  node.target = '_blank';
  node.rel = 'noopener noreferrer';
  return node;
}

// Tệp lịch .ics tạo ngay trên trình duyệt, không gửi dữ liệu đi đâu.
function calendarFile(event, at) {
  const stamp = date => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const escape = value => String(value ?? '').replace(/[\\;,]/g, match => '\\' + match).replace(/\n/g, '\\n');
  const end = new Date(at.getTime() + 2 * 3600 * 1000);
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Momevia//Invitation//VI', 'BEGIN:VEVENT',
    `UID:${stamp(at)}-${Math.random().toString(36).slice(2)}@momevia`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(at)}`, `DTEND:${stamp(end)}`, `SUMMARY:${escape(event.title || t('cardStudio.details.block.saveDate.title'))}`,
    ...(event.place ? [`LOCATION:${escape(event.place)}`] : []), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return URL.createObjectURL(new Blob([body], { type: 'text/calendar' }));
}

function googleCalendar(event, at) {
  const stamp = date => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const end = new Date(at.getTime() + 2 * 3600 * 1000);
  const params = new URLSearchParams({ action: 'TEMPLATE', text: event.title || t('cardStudio.details.block.saveDate.title'),
    dates: `${stamp(at)}/${stamp(end)}`, ...(event.place ? { location: event.place } : {}) });
  return 'https://calendar.google.com/calendar/render?' + params;
}

/**
 * Nội dung của từng khối. Trả null khi khối chưa có gì để hiện (trang người nhận bỏ qua khối đó;
 * Studio hiện gợi ý nhập liệu thay thế).
 */
function blockBody(block, design, { assetUrl, mountRsvp, mountReply, signal, urls }) {
  const event = design.event ?? {};
  const at = eventInstant(event);
  switch (block.type) {
    case 'invitation':
    case 'rules':
    case 'thanks':
      return paragraph(block.text);
    case 'eventInfo': {
      const rows = [
        event.title?.trim() && html('p', 'cs-detail__event-name', event.title.trim()),
        at && html('p', 'cs-detail__row', html('strong', '', t('cardStudio.event.date')), html('time', '', formatDate(at, { dateStyle: 'full' }))),
        event.time && at && html('p', 'cs-detail__row', html('strong', '', t('cardStudio.event.time')), html('span', '', formatDate(at, { timeStyle: 'short' }))),
        event.place?.trim() && html('p', 'cs-detail__row', html('strong', '', t('cardStudio.event.place')), html('span', '', event.place.trim())),
      ].filter(Boolean);
      return rows.length ? html('div', 'cs-detail__event', ...rows) : null;
    }
    case 'photos': {
      if (!block.assetIds?.length) return null;
      return html('div', 'cs-detail__gallery', ...block.assetIds.map((id, index) => {
        const image = html('img');
        image.src = assetUrl(id);
        image.alt = t('cardStudio.details.photoNumber', { number: index + 1 });
        image.loading = 'lazy';
        image.decoding = 'async';
        const open = html('a', 'cs-detail__photo', image);
        open.href = image.src;
        open.target = '_blank';
        open.rel = 'noopener noreferrer';
        return open;
      }));
    }
    case 'video': {
      if (!block.assetId) return null;
      const video = html('video', 'cs-detail__video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.src = assetUrl(block.assetId);
      return video;
    }
    case 'saveDate': {
      if (!at) return null;
      const date = html('div', 'cs-detail__date',
        html('span', 'cs-detail__weekday', formatDate(at, { weekday: 'long' })),
        html('strong', 'cs-detail__day', formatDate(at, { day: '2-digit' })),
        html('span', 'cs-detail__month', formatDate(at, { month: 'long', year: 'numeric' })),
        event.time ? html('span', 'cs-detail__hour', formatDate(at, { timeStyle: 'short' })) : null);
      const file = html('a', 'cs-detail__button', t('cardStudio.details.downloadIcs'));
      file.download = 'momevia-event.ics';
      file.href = '#';
      // Tạo tệp khi bấm để không giữ Blob URL lâu hơn cần thiết.
      file.addEventListener('click', () => {
        const url = calendarFile(event, at);
        urls.push(url);
        file.href = url;
      }, { signal });
      return html('div', 'cs-detail__save', date,
        html('div', 'cs-detail__actions', link(t('cardStudio.details.googleCalendar'), googleCalendar(event, at)), file));
    }
    case 'countdown': {
      if (!at) return null;
      const clock = html('time', 'cs-detail__countdown');
      clock.dataset.countdownAt = String(at.getTime());
      clock.dateTime = at.toISOString();
      return clock;
    }
    case 'schedule': {
      const entries = (block.entries ?? []).filter(entry => entry.time.trim() || entry.text.trim());
      if (!entries.length) return paragraph(event.schedule);
      return html('ol', 'cs-detail__timeline', ...entries.map(entry =>
        html('li', '', html('span', 'cs-detail__time', entry.time), html('span', '', entry.text))));
    }
    case 'location': {
      const place = block.text?.trim() || event.place?.trim();
      if (!place) return null;
      return html('div', 'cs-detail__place', html('p', 'cs-detail__address', place),
        link(t('cardStudio.details.openMaps'), mapsSearch(event.mapQuery?.trim() || place)));
    }
    case 'map': {
      const query = block.query?.trim() || event.mapQuery?.trim() || event.place?.trim();
      if (!query) return null;
      const open = link(t('cardStudio.details.openMaps'), mapsSearch(query));
      if (block.display !== 'embed') return html('div', 'cs-detail__map-card', html('p', 'cs-detail__address', query), open);
      const frame = html('iframe', 'cs-detail__map');
      frame.src = mapsEmbed(query);
      frame.loading = 'lazy';
      frame.referrerPolicy = 'no-referrer-when-downgrade';
      frame.title = t('cardStudio.details.mapTitle', { place: query });
      return html('div', 'cs-detail__map-embed', frame, open);
    }
    case 'dressCode': {
      const swatches = (block.colors ?? []).map(value => {
        const swatch = html('span', 'cs-detail__swatch');
        swatch.style.setProperty('--swatch', value);
        swatch.setAttribute('aria-label', value);
        swatch.setAttribute('role', 'img');
        return swatch;
      });
      if (!block.text?.trim() && !swatches.length) return paragraph(event.dressCode);
      return html('div', 'cs-detail__dress', paragraph(block.text), swatches.length ? html('div', 'cs-detail__swatches', ...swatches) : null);
    }
    case 'story': {
      if (!block.text?.trim() && !block.assetId) return null;
      let image = null;
      if (block.assetId) {
        image = html('img', 'cs-detail__story-image');
        image.src = assetUrl(block.assetId);
        image.alt = '';
        image.loading = 'lazy';
      }
      return html('div', 'cs-detail__story', image, paragraph(block.text));
    }
    case 'rsvp': {
      const host = html('div', 'cs-detail__rsvp');
      host.dataset.rsvpHost = '';
      const mounted = mountRsvp?.(host);
      const reply = mountReply ? html('div', 'cs-detail__reply') : null;
      if (reply) mountReply(reply);
      if (!mounted && !reply) return paragraph(block.text) ?? null;
      return html('div', '', paragraph(block.text), mounted ? host : null, reply);
    }
    default:
      return null;
  }
}

/**
 * Dựng vùng nội dung chi tiết. `placeholders` (Studio) hiện gợi ý cho khối chưa có dữ liệu thay vì ẩn đi.
 * @returns {{ element: HTMLElement, dispose: () => void, empty: boolean }}
 */
export function renderDetails(document, { assetUrl, mountRsvp, mountReply, placeholders = false } = {}) {
  const design = document.cardStudio;
  const lifetime = new AbortController();
  const urls = [];
  const element = html('section', 'cs-details');
  element.setAttribute('aria-label', t('cardStudio.details.label'));
  element.style.setProperty('--details-bg', design.background.color);
  element.style.setProperty('--details-soft', design.background.accent);
  element.style.setProperty('--details-paper', design.card.paper);
  element.style.setProperty('--details-accent', design.seal.color);
  let rendered = 0;
  let replyMounted = false;
  let rsvpMounted = false;
  for (const block of visibleDetailBlocks(design)) {
    const first = block.type === 'rsvp' && !rsvpMounted;
    const reply = first && !replyMounted ? mountReply : undefined;
    if (reply) replyMounted = true;
    if (first && mountRsvp) rsvpMounted = true;
    const body = blockBody(block, design, { assetUrl, mountRsvp: first ? mountRsvp : undefined, mountReply: reply, signal: lifetime.signal, urls });
    if (!body && !placeholders) continue;
    const section = html('section', 'cs-detail cs-detail--' + block.type,
      html('h2', 'cs-detail__title', block.title?.trim() || t(`cardStudio.details.block.${block.type}.title`)),
      body ?? html('p', 'cs-detail__placeholder', t(`cardStudio.details.block.${block.type}.empty`)));
    section.dataset.blockId = block.id;
    element.append(section);
    rendered++;
  }
  // Có RSVP/lời hồi đáp nhưng người gửi đã ẩn hoặc xóa khối RSVP: vẫn thêm ở cuối để khách phản hồi được.
  if (mountRsvp && !rsvpMounted) {
    const host = html('div', 'cs-detail__rsvp');
    host.dataset.rsvpHost = '';
    mountRsvp(host);
    element.append(html('section', 'cs-detail cs-detail--rsvp', html('h2', 'cs-detail__title', t('cardStudio.details.block.rsvp.title')), host));
    rendered++;
  }
  if (mountReply && !replyMounted) {
    const reply = html('div', 'cs-detail__reply');
    mountReply(reply);
    element.append(html('section', 'cs-detail cs-detail--reply', reply));
    rendered++;
  }
  updateCardCountdowns(element);
  const timer = element.querySelector('[data-countdown-at]') ? setInterval(() => updateCardCountdowns(element), 1000) : null;
  return {
    element,
    empty: rendered === 0,
    dispose() {
      lifetime.abort();
      clearInterval(timer);
      for (const url of urls) URL.revokeObjectURL(url);
      element.remove();
    },
  };
}
