import { t } from '../../../core/i18n.js';
import { html } from './paint.js';
import { calendarFile } from './calendar-file.js';
import { renderKeepsake } from './keepsake.js';
import { keepsakeBlocks } from '../../../shared/card-studio/keepsake-blocks.js';

const timeZone = 'Asia/Ho_Chi_Minh';
const locale = () => globalThis.document.documentElement.lang || 'vi';

export function updateCardCountdowns(root, now = Date.now()) {
  for (const node of root.querySelectorAll('[data-countdown-at]')) {
    const seconds = Math.max(0, Math.ceil((Number(node.dataset.countdownAt) - now) / 1000));
    const days = Math.floor(seconds / 86400);
    // Khung đếm ngược cố định: bốn ô ngày/giờ/phút/giây.
    const units = node.querySelectorAll('[data-unit]');
    if (units.length) {
      const values = { days, hours: Math.floor(seconds / 3600) % 24, minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60 };
      for (const unit of units) {
        const value = String(values[unit.dataset.unit]).padStart(2, '0');
        if (unit.textContent !== value) unit.textContent = value;
      }
      continue;
    }
    const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
      .map(value => String(value).padStart(2, '0')).join(':');
    const value = days ? t('cardStudio.tf.daysClock', { days, clock }) : clock;
    if (node.textContent !== value) node.textContent = value;
  }
}

const mapsSearch = query => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
const mapsEmbed = query => 'https://www.google.com/maps?q=' + encodeURIComponent(query) + '&output=embed';

// Bản đồ trên thiệp: khung nhúng vuông (người nhận) hoặc nút mở Google Maps.
// Trong Studio không tải bản đồ thật (thiệp vẽ lại liên tục khi chỉnh); hiện hình bản đồ giả kèm địa chỉ.
function mapUtility(root, { text, display, link }, interactive) {
  const address = text?.trim() ?? '';
  const href = link?.trim() || (address ? mapsSearch(address) : '');
  if (display === 'embed') {
    root.classList.add('cs-utility--map-embed');
    if (interactive && address) {
      const frame = html('iframe', 'cs-utility__map');
      frame.src = mapsEmbed(address);
      frame.title = address;
      frame.loading = 'lazy';
      frame.referrerPolicy = 'no-referrer';
      root.append(frame);
    } else {
      const art = html('span', 'cs-utility__map-art', html('span', 'cs-utility__map-pin'));
      art.setAttribute('aria-hidden', 'true');
      root.append(art, html('span', 'cs-utility__map-address', address || t('cardStudio.tf.utility.map')));
    }
    return;
  }
  root.classList.add('cs-utility--map-button');
  root.append(html('strong', '', address || t('cardStudio.tf.utility.map')));
  const label = t('cardStudio.utility.openMaps');
  if (interactive && href) {
    const action = html('a', 'cs-utility__action', label);
    action.href = href;
    action.target = '_blank';
    action.rel = 'noopener noreferrer';
    root.append(action);
  } else root.append(html('span', 'cs-utility__action', label));
}

function countdownFrame(date, label) {
  const clock = html('time', 'cs-utility__countdown');
  clock.dataset.countdownAt = String(date.getTime());
  clock.dateTime = date.toISOString();
  for (const unit of ['days', 'hours', 'minutes', 'seconds']) {
    const value = html('span', 'cs-utility__count');
    value.dataset.unit = unit;
    clock.append(html('span', 'cs-utility__cell', value, html('small', '', t('cardStudio.utility.unit.' + unit))));
  }
  return [html('strong', '', label), clock];
}

function monthCalendar(dateTime) {
  const [year, month, day] = dateTime.slice(0, 10).split('-').map(Number);
  const monthStart = new Date(0);
  monthStart.setUTCFullYear(year, month - 1, 1);
  const monthEnd = new Date(monthStart);
  monthEnd.setUTCMonth(month, 0);
  const formatDay = new Intl.DateTimeFormat(locale(), { weekday: 'narrow', timeZone: 'UTC' });
  const weekdays = Array.from({ length: 7 }, (_, index) => html('span', 'cs-utility__weekday', formatDay.format(Date.UTC(2024, 0, index + 1))));
  const start = (monthStart.getUTCDay() + 6) % 7;
  const cells = Array.from({ length: start + monthEnd.getUTCDate() }, (_, i) => {
    const value = i - start + 1;
    return html('span', value === day ? 'is-event-day' : '', value > 0 ? String(value) : '');
  });
  const heading = new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(monthStart);
  return html('div', 'cs-utility__month', html('strong', 'cs-utility__month-name', heading),
    html('div', 'cs-utility__calendar', ...weekdays, ...cells));
}

export function renderUtility(props, { assetUrl, interactive, onRsvp, event }) {
  if (Object.hasOwn(keepsakeBlocks, props.kind)) return renderKeepsake(props, { assetUrl, interactive, event });
  const { kind, text } = props;
  const dateTime = props.dateTime || (event?.date && event.time ? event.date + 'T' + event.time : '');
  const title = t('cardStudio.tf.utility.' + kind);
  const root = html('div', 'cs-utility cs-utility--' + kind);
  const label = html('strong', '', title);
  const date = dateTime ? new Date(dateTime + '+07:00') : null;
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
  if (kind === 'countdown' && date) {
    root.append(...countdownFrame(date, text?.trim() || title));
    updateCardCountdowns(root);
    return root;
  }
  if (kind === 'calendar' && date) {
    root.append(monthCalendar(dateTime));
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
  if (kind === 'rsvp' && interactive) {
    const action = html('button', 'cs-utility__action', text || title);
    action.type = 'button';
    action.disabled = !onRsvp;
    action.addEventListener('click', () => onRsvp?.());
    root.append(action);
  } else root.append(label);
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
