import { t } from '../../../core/i18n.js';
import { html } from './paint.js';

const timeZone = 'Asia/Ho_Chi_Minh';
const locale = () => globalThis.document.documentElement.lang || 'vi';

export function updateCardCountdowns(root, now = Date.now()) {
  for (const node of root.querySelectorAll('[data-countdown-at]')) {
    const seconds = Math.max(0, Math.ceil((Number(node.dataset.countdownAt) - now) / 1000));
    const days = Math.floor(seconds / 86400);
    const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
      .map(value => String(value).padStart(2, '0')).join(':');
    const value = days ? t('cardStudio.tf.daysClock', { days, clock }) : clock;
    if (node.textContent !== value) node.textContent = value;
  }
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
  return html('div', 'cs-utility__calendar', ...weekdays, ...cells);
}

export function renderUtility(props, { assetUrl, interactive, onRsvp }) {
  const { kind, text, dateTime } = props;
  const title = t('cardStudio.tf.utility.' + kind);
  const root = html('div', 'cs-utility cs-utility--' + kind);
  const label = html('strong', '', kind === 'map' && text ? text : title);
  const date = dateTime ? new Date(dateTime + '+07:00') : null;
  const formatted = date && new Intl.DateTimeFormat(locale(), {
    dateStyle: kind === 'calendar' ? 'long' : 'medium', ...(kind === 'calendar' ? {} : { timeStyle: 'short' }), timeZone,
  }).format(date);
  if (kind === 'map' && text && interactive) {
    const link = html('a', 'cs-utility__action', text);
    link.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(text);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    root.append(link);
  } else if (kind === 'rsvp' && interactive) {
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
  if (kind === 'calendar' && date) root.append(html('small', '', formatted), monthCalendar(dateTime));
  if (kind === 'dateTime' && date) root.append(html('time', '', formatted));
  if (kind === 'countdown' && date) {
    const countdown = html('time');
    countdown.dataset.countdownAt = String(date.getTime());
    root.append(countdown);
    updateCardCountdowns(root);
  }
  if (text && !['map', 'rsvp'].includes(kind)) root.append(html('span', 'cs-utility__text', text));
  return root;
}
