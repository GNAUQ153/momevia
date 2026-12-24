import { t } from '../../../../core/i18n.js';
import { googleMapsEmbedUrl } from '../../../../shared/card-studio/details/map.js';
import { html } from '../paint.js';
import { calendarFile } from '../calendar-file.js';
import { renderKeepsake } from '../keepsake.js';
import { keepsakeBlocks } from '../../../../shared/card-studio/details/keepsake-blocks.js';

const timeZone = 'Asia/Ho_Chi_Minh';
const locale = () => globalThis.document.documentElement.lang || 'vi';

export function updateCardCountdowns(root, now = Date.now()) {
  let running = false;
  for (const node of root.querySelectorAll('[data-countdown-at]')) {
    const seconds = Math.max(0, Math.ceil((Number(node.dataset.countdownAt) - now) / 1000));
    if (seconds > 0) running = true;
    if (node.parentElement.classList.contains('cs-timer')) {
      node.parentElement.classList.toggle('is-finished', seconds === 0);
    }
    const days = Math.floor(seconds / 86400);
    // Khung đếm ngược cố định: bốn ô ngày/giờ/phút/giây.
    const units = node.querySelectorAll('[data-unit]');
    if (units.length) {
      const values = { days, hours: Math.floor(seconds / 3600) % 24, minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60 };
      for (const unit of units) {
        const value = String(values[unit.dataset.unit]).padStart(2, '0');
        if (unit.textContent !== value) unit.textContent = value;
        if (unit.dataset.unit === 'days') unit.style.setProperty('--day-digits', Math.max(2, value.length));
      }
      continue;
    }
    const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
      .map(value => String(value).padStart(2, '0')).join(':');
    const value = days ? t('cardStudio.tf.daysClock', { days, clock }) : clock;
    if (node.textContent !== value) node.textContent = value;
  }
  return running;
}

export function watchCountdowns(root) {
  if (!updateCardCountdowns(root)) return null;
  const interval = setInterval(() => {
    if (!updateCardCountdowns(root)) clearInterval(interval);
  }, 1000);
  return interval;
}

function mapUtility(root, props, interactive) {
  const directEmbed = props.display !== 'button' && googleMapsEmbedUrl(props.link);
  // Giữ cách hiển thị bản đồ đã lưu từ trước khi có ô dán link nhúng.
  const destination = props.pin ? props.pin.lat + ',' + props.pin.lng : props.text || props.venue;
  const legacyEmbed = props.display === 'embed' && destination
    ? 'https://www.google.com/maps?output=embed&q=' + encodeURIComponent(destination)
    : '';
  if (directEmbed || legacyEmbed) {
    root.classList.add('cs-utility--map-embed');
    const frame = html('iframe', 'cs-utility__map');
    frame.src = directEmbed || legacyEmbed;
    frame.title = t('cardStudio.tf.utility.map');
    frame.loading = 'lazy';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    if (!interactive) {
      frame.tabIndex = -1;
      frame.style.pointerEvents = 'none';
    }
    root.append(frame);
    const address = props.text?.trim() || props.venue?.trim();
    if (address) {
      const caption = html('span', 'cs-utility__address', address);
      caption.title = address;
      root.append(caption);
    }
    return;
  }
  const href = props.link || (destination && 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(destination));
  if (href) {
    root.classList.add('cs-utility--map-button');
    if (destination) root.append(html('span', 'cs-utility__text', destination));
    const action = html(interactive ? 'a' : 'span', 'cs-utility__action', t('cardStudio.utility.openMaps'));
    if (interactive) {
      action.href = href;
      action.target = '_blank';
      action.rel = 'noopener noreferrer';
    }
    root.append(action);
  } else root.append(html('span', '', t(interactive ? 'cardStudio.utility.noAddress' : 'cardStudio.utility.mapEmpty')));
}

export function countdownFrame(date, label) {
  const clock = html(date ? 'time' : 'span', 'cs-utility__countdown');
  if (date) {
    clock.dataset.countdownAt = String(date.getTime());
    clock.dateTime = date.toISOString();
  }
  for (const unit of ['days', 'hours', 'minutes', 'seconds']) {
    const value = html('span', 'cs-utility__count', date ? '' : '– –');
    value.dataset.unit = unit;
    clock.append(html('span', 'cs-utility__cell', value, html('small', '', t('cardStudio.utility.unit.' + unit))));
  }
  return [html('strong', '', label), clock];
}

function monthCalendar(dateTime, editing) {
  const formatDay = new Intl.DateTimeFormat(locale(), { weekday: 'narrow', timeZone: 'UTC' });
  const weekdays = Array.from({ length: 7 }, (_, index) => html('span', 'cs-utility__weekday', formatDay.format(Date.UTC(2024, 0, index + 1))));
  if (!dateTime) {
    const dots = Array.from({ length: 35 }, (_, i) => html('span', 'cs-calendar-mark', i === 17 ? '♥' : '•'));
    const grid = html('div', 'cs-utility__calendar is-undated', ...weekdays, ...dots);
    grid.setAttribute('aria-hidden', 'true');
    return html('div', 'cs-utility__month', html('strong', 'cs-utility__month-name',
      t(editing ? 'cardStudio.page.chooseDate' : 'cardStudio.utility.pending')), grid);
  }
  const [year, month, day] = dateTime.slice(0, 10).split('-').map(Number);
  const monthStart = new Date(0);
  monthStart.setUTCFullYear(year, month - 1, 1);
  const monthEnd = new Date(monthStart);
  monthEnd.setUTCMonth(month, 0);
  const start = (monthStart.getUTCDay() + 6) % 7;
  const cells = Array.from({ length: start + monthEnd.getUTCDate() }, (_, i) => {
    const value = i - start + 1;
    const cell = html('span', value === day ? 'is-event-day' : '', value > 0 ? String(value) : '');
    if (value === day) cell.setAttribute('aria-current', 'date');
    return cell;
  });
  const heading = new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(monthStart);
  return html('div', 'cs-utility__month', html('strong', 'cs-utility__month-name', heading.charAt(0).toLocaleUpperCase(locale()) + heading.slice(1)),
    html('div', 'cs-utility__calendar', ...weekdays, ...cells));
}

export function utilityDateTime(value, event) {
  return value || (event?.date && event.time ? event.date + 'T' + event.time : '');
}

function scheduleRows(text) {
  const rows = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const list = html('ol', 'cs-utility__schedule');
  for (const row of rows) {
    const match = row.match(/^(\d{1,2}:\d{2})\s*(?:[·–—-]\s*)?(.+)$/u);
    list.append(html('li', '', match ? html('strong', '', match[1]) : null, match ? ' ' : null, html('span', '', match?.[2] ?? row)));
  }
  return list;
}

export function renderUtility(props, { assetUrl, interactive, editing, onRsvp, event, detailTheme, recipientGift }) {
  if (Object.hasOwn(keepsakeBlocks, props.kind)) {
    const keepsake = renderKeepsake(props, { assetUrl, interactive, editing, event, recipientGift });
    keepsake.dataset.utilityStyle = props.style ?? 'paper';
    return keepsake;
  }
  const { kind, text } = props;
  const dateTime = utilityDateTime(props.dateTime, event);
  const title = t('cardStudio.tf.utility.' + kind);
  const root = html('div', 'cs-utility cs-utility--' + kind);
  if (kind !== 'calendar') root.dataset.utilityStyle = props.style ?? 'paper';
  const label = kind === 'rsvp' ? text || t('cardStudio.pageTemplate.rsvp.button') : title;
  const date = dateTime ? new Date(dateTime + '+07:00') : null;
  if (!date && (kind === 'dateTime' || kind === 'save-date' || (!detailTheme && ['calendar', 'countdown'].includes(kind)))) {
    root.append(html('strong', '', title), html('span', 'cs-utility__text', t(editing ? 'cardStudio.utility.noDate' : 'cardStudio.utility.pending')));
    return root;
  }
  if (kind === 'save-date') {
    const action = html(interactive && date ? 'a' : 'span', 'cs-utility__action', text || title);
    if (interactive && date) {
      action.href = '#';
      action.download = 'momevia-event.ics';
      action.addEventListener('click', () => {
        const end = props.endTime ? new Date(dateTime.slice(0, 10) + 'T' + props.endTime + ':00+07:00') : null;
        if (end && end < date) end.setUTCDate(end.getUTCDate() + 1);
        const url = calendarFile({ ...event, place: event?.mapQuery || event?.place }, date, end);
        action.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
    }
    root.append(action);
    return root;
  }
  if (kind === 'map') {
    mapUtility(root, { ...props, text: props.text?.trim() || event?.mapQuery || event?.place }, interactive);
    return root;
  }
  if (kind === 'countdown') {
    root.append(...countdownFrame(date, text?.trim() || title));
    updateCardCountdowns(root);
    return root;
  }
  if (kind === 'calendar') {
    root.append(monthCalendar(dateTime, editing));
    if (text) root.append(html('span', 'cs-utility__text', text));
    return root;
  }
  if (kind === 'dateTime' && date) {
    const format = options => new Intl.DateTimeFormat(locale(), { ...options, timeZone }).format(date);
    root.append(html('span', 'cs-utility__weekday-name', format({ weekday: 'long' })),
      html('strong', 'cs-utility__clock', format({ hour: '2-digit', minute: '2-digit' })),
      html('time', '', format({ day: '2-digit', month: 'long', year: 'numeric' })));
    if (text) root.append(html('span', 'cs-utility__text', text));
    return root;
  }
  if (kind === 'rsvp') {
    const action = html(interactive ? 'button' : 'span', 'cs-utility__action', label);
    if (interactive) {
      action.type = 'button';
      action.disabled = !onRsvp;
      action.addEventListener('click', () => onRsvp?.());
    }
    root.append(action);
    return root;
  }
  if (kind === 'schedule' && text?.trim()) {
    root.append(scheduleRows(text));
    return root;
  }
  root.append(html('strong', '', label));
  if (kind === 'album' && !props.photoAssetIds?.length)
    root.append(html('span', 'cs-utility__text', t(editing ? 'cardStudio.utility.noPhotos' : 'gift.interactions.albumEmptyRecipient')));
  if (kind === 'album' && props.photoAssetIds?.length) {
    root.append(html('div', 'cs-utility__album', ...props.photoAssetIds.map(id => {
      const image = html('img');
      image.src = assetUrl(id);
      image.alt = '';
      image.draggable = false;
      if (!interactive) return image;
      const link = html('a', '', image);
      link.href = image.src;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', t('cardStudio.print.number', { number: props.photoAssetIds.indexOf(id) + 1 }));
      return link;
    })));
  }
  if (text && kind !== 'rsvp') root.append(html('span', 'cs-utility__text', text));
  return root;
}
