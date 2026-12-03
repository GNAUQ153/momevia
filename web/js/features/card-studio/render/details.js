import { t } from '../../../core/i18n.js';
import { soundtrackById } from '../../../shared/canvas/soundtracks.js';
import { DETAIL_SECTIONS, detailSection, visibleDetailBlocks } from '../../../shared/card-studio/index.js';
import { html, svg } from './paint.js';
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

// Nút thêm vào lịch (Google Calendar và tệp .ics) dùng chung cho khối "Lưu ngày" và "Lịch ngày vui".
function calendarActions(event, at, { signal, urls }) {
  const file = html('a', 'cs-detail__button', t('cardStudio.details.downloadIcs'));
  file.download = 'momevia-event.ics';
  file.href = '#';
  // Tạo tệp khi bấm để không giữ Blob URL lâu hơn cần thiết.
  file.addEventListener('click', () => {
    const url = calendarFile(event, at);
    urls.push(url);
    file.href = url;
  }, { signal });
  return html('div', 'cs-detail__actions', link(t('cardStudio.details.googleCalendar'), googleCalendar(event, at)), file);
}

// Lịch tháng bắt đầu từ thứ Hai; ngày sự kiện có hình tim.
function monthCalendar(at) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' })
    .formatToParts(at).map(part => [part.type, Number(part.value)]));
  const { year, month, day } = parts;
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weekday = new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' });
  const head = Array.from({ length: 7 }, (_, index) => html('span', 'cs-calendar__weekday',
    weekday.format(new Date(Date.UTC(2024, 0, 1 + index)))));
  const cells = [...Array.from({ length: offset }, () => html('span', 'cs-calendar__day is-blank')),
    ...Array.from({ length: days }, (_, index) => {
      const value = index + 1;
      const cell = html('span', 'cs-calendar__day' + (value === day ? ' is-event' : ''), String(value));
      if (value === day) cell.setAttribute('aria-current', 'date');
      return cell;
    })];
  const title = new Intl.DateTimeFormat(locale(), { timeZone, month: 'long', year: 'numeric' }).format(at);
  const grid = html('div', 'cs-calendar__grid', ...head, ...cells);
  grid.setAttribute('aria-hidden', 'true');
  const caption = html('p', 'cs-calendar__month', title);
  const spoken = html('p', 'visually-hidden', formatDate(at, { dateStyle: 'full' }));
  return html('div', 'cs-calendar', caption, grid, spoken);
}

function googleCalendar(event, at) {
  const stamp = date => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const end = new Date(at.getTime() + 2 * 3600 * 1000);
  const params = new URLSearchParams({ action: 'TEMPLATE', text: event.title || t('cardStudio.details.block.saveDate.title'),
    dates: `${stamp(at)}/${stamp(end)}`, ...(event.place ? { location: event.place } : {}) });
  return 'https://calendar.google.com/calendar/render?' + params;
}

// Đĩa than: rãnh, nhãn giữa màu con dấu; quay khi nhạc đang phát.
function vinyl(className = 'cs-vinyl') {
  const disc = html('span', className, html('span', 'cs-vinyl__label', html('span', 'cs-vinyl__hole')));
  disc.setAttribute('aria-hidden', 'true');
  return disc;
}

/**
 * Trình phát của khối Nhạc: đĩa than quay, nút Phát/Tạm dừng và Tắt tiếng.
 * Nhạc tiếp tục khi khách chuyển trang con; dừng khi rời thiệp (dispose).
 */
function musicPlayer(block, { assetUrl, signal, players }) {
  const track = block.trackId ? soundtrackById(block.trackId) : null;
  const source = block.assetId ? assetUrl(block.assetId) : track?.src;
  if (!source) return null;
  const audio = html('audio');
  audio.preload = 'none';
  audio.loop = true;
  audio.src = source;
  const disc = vinyl('cs-vinyl cs-music__disc');
  const play = html('button', 'cs-music__button is-primary', t('cardStudio.details.music.play'));
  play.type = 'button';
  const mute = html('button', 'cs-music__button', t('cardStudio.details.music.mute'));
  mute.type = 'button';
  mute.setAttribute('aria-pressed', 'false');
  const status = html('p', 'cs-music__status');
  status.setAttribute('role', 'status');
  const sync = () => {
    const playing = !audio.paused;
    play.textContent = t(playing ? 'cardStudio.details.music.pause' : 'cardStudio.details.music.play');
    disc.classList.toggle('is-playing', playing);
    for (const node of players.charms) node.classList.toggle('is-playing', playing);
  };
  play.addEventListener('click', () => {
    if (!audio.paused) return audio.pause();
    status.textContent = '';
    void audio.play().catch(error => { if (error.name !== 'AbortError') status.textContent = t('cardStudio.packet.audioError'); });
  }, { signal });
  mute.addEventListener('click', () => {
    audio.muted = !audio.muted;
    mute.setAttribute('aria-pressed', String(audio.muted));
    mute.textContent = t(audio.muted ? 'cardStudio.details.music.unmute' : 'cardStudio.details.music.mute');
  }, { signal });
  for (const type of ['playing', 'pause', 'ended']) audio.addEventListener(type, sync, { signal });
  players.audio.push(audio);
  const name = block.assetId ? null : track ? t(track.titleKey) : null;
  return html('div', 'cs-music', disc,
    name ? html('p', 'cs-music__track', name) : null,
    block.text?.trim() ? html('p', 'cs-music__quote', block.text.trim()) : null,
    html('div', 'cs-music__controls', play, mute), audio, status);
}

/**
 * Nội dung của từng khối. Trả null khi khối chưa có gì để hiện (trang người nhận bỏ qua khối đó;
 * Studio hiện gợi ý nhập liệu thay thế).
 */
function blockBody(block, design, { assetUrl, mountRsvp, mountReply, signal, urls, players }) {
  const event = design.event ?? {};
  const at = eventInstant(event);
  switch (block.type) {
    case 'family': {
      const sides = (block.sides ?? []).filter(side => side.label.trim() || side.names.trim() || side.place.trim());
      const partners = (block.partners ?? []).map(name => name.trim()).filter(Boolean);
      const monogram = block.monogram?.trim();
      if (!sides.length && !partners.length && !monogram && !block.text?.trim()) return null;
      const people = [];
      partners.forEach((name, index) => {
        if (index) people.push(html('span', 'cs-family__and', t('cardStudio.details.partnersJoin')));
        people.push(html('strong', 'cs-family__partner', name));
      });
      return html('div', 'cs-family',
        monogram ? html('p', 'cs-family__monogram', monogram) : null,
        sides.length ? html('div', 'cs-family__sides', ...sides.map(side => html('div', 'cs-family__side',
          side.label.trim() ? html('p', 'cs-family__label', side.label.trim()) : null,
          side.names.trim() ? html('p', 'cs-family__names', side.names.trim()) : null,
          side.place.trim() ? html('p', 'cs-family__place', side.place.trim()) : null))) : null,
        paragraph(block.text, 'cs-family__announce'),
        people.length ? html('p', 'cs-family__partners', ...people) : null);
    }
    case 'music':
      return musicPlayer(block, { assetUrl, signal, players });
    case 'calendar':
      if (!at) return null;
      return html('div', 'cs-detail__calendar', monthCalendar(at), calendarActions(event, at, { signal, urls }));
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
      return html('div', 'cs-detail__save', date, calendarActions(event, at, { signal, urls }));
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

// Họa tiết nhỏ trên khung mục lục (vẽ bằng SVG, không dùng ảnh ngoài).
const ORNAMENTS = Object.freeze({
  info: 'M12 3l2.2 4.6 5 .7-3.6 3.5.9 5L12 14.5 7.5 16.8l.9-5L4.8 8.3l5-.7Z',
  story: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z',
  rsvp: 'M4 6h16v12H4ZM4 7l8 6 8-6',
});

function ornament(name) {
  const root = svg('svg', { viewBox: '0 0 24 24', width: 30, height: 30, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3,
    'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' });
  root.append(svg('path', { d: ORNAMENTS[name] }));
  return root;
}

/** Lời ký tên cuối thiệp (vd. "Thương mến, Daisy & Ben"). */
function signatureLine(design) {
  const value = design.details?.signature?.trim();
  return value ? html('p', 'cs-details__signature', value) : null;
}

/** Chữ trên bìa thiệp mời (phong thư đang đóng): người gửi soạn, để trống thì lấy tên và ngày của sự kiện. */
export function coverCopy(design) {
  if (design?.mode !== 'invitation') return null;
  const cover = design.details?.cover ?? {};
  const at = eventInstant(design.event);
  const title = cover.title?.trim() || design.event?.title?.trim() || '';
  const date = cover.date?.trim() || (at ? formatDate(at, { day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/[/.-]/g, ' · ') : '');
  if (!title && !date && !cover.kicker?.trim()) return null;
  return { kicker: cover.kicker?.trim() || t('cardStudio.cover.kicker'), title, date };
}

export const detailSectionIds = () => Object.keys(DETAIL_SECTIONS);
export const detailsLayout = design => (design?.details?.layout === 'hub' ? 'hub' : 'scroll');

/**
 * Dựng vùng nội dung chi tiết.
 * - Cuộn dọc: các khối xếp dọc bên dưới phong thư.
 * - Mục lục: trang khung trang trí nối nhau, mỗi khung mở một trang con (Thông tin, Câu chuyện, Phản hồi).
 * `placeholders` (Studio) hiện gợi ý cho khối chưa có dữ liệu; `page` chọn trang mở sẵn ('hub' hoặc mã trang con);
 * `onNavigate` báo trang đang xem để Studio đồng bộ thanh các bước.
 * @returns {{ element: HTMLElement, dispose: () => void, empty: boolean, show: (page: string) => void }}
 */
export function renderDetails(document, { assetUrl, mountRsvp, mountReply, placeholders = false, page = 'hub', onNavigate } = {}) {
  const design = document.cardStudio;
  const lifetime = new AbortController();
  const urls = [];
  const layout = detailsLayout(design);
  const element = html('section', 'cs-details cs-details--' + layout);
  element.setAttribute('aria-label', t('cardStudio.details.label'));
  element.style.setProperty('--details-bg', design.background.color);
  element.style.setProperty('--details-soft', design.background.accent);
  element.style.setProperty('--details-paper', design.card.paper);
  element.style.setProperty('--details-accent', design.seal.color);
  const sections = [];
  const players = { audio: [], charms: [] };
  let chapter = 0;
  let replyMounted = false;
  let rsvpMounted = false;
  for (const block of visibleDetailBlocks(design)) {
    const first = block.type === 'rsvp' && !rsvpMounted;
    const reply = first && !replyMounted ? mountReply : undefined;
    if (reply) replyMounted = true;
    if (first && mountRsvp) rsvpMounted = true;
    const body = blockBody(block, design, { assetUrl, mountRsvp: first ? mountRsvp : undefined, mountReply: reply, signal: lifetime.signal, urls, players });
    if (!body && !placeholders) continue;
    // Khối câu chuyện là các chương đánh số; chương nền đậm dùng màu con dấu.
    const label = block.type === 'story'
      ? html('p', 'cs-detail__chapter', t('cardStudio.details.chapter', { number: String(++chapter).padStart(2, '0') })) : null;
    const node = html('section', 'cs-detail cs-detail--' + block.type, label,
      html('h2', 'cs-detail__title', block.title?.trim() || t(`cardStudio.details.block.${block.type}.title`)),
      body ?? html('p', 'cs-detail__placeholder', t(`cardStudio.details.block.${block.type}.empty`)));
    if (block.type === 'story' && block.tone === 'accent') node.classList.add('is-accent');
    node.dataset.blockId = block.id;
    sections.push({ section: detailSection(block.type), node });
  }
  // Có RSVP/lời hồi đáp nhưng người gửi đã ẩn hoặc xóa khối RSVP: vẫn thêm ở cuối để khách phản hồi được.
  if (mountRsvp && !rsvpMounted) {
    const host = html('div', 'cs-detail__rsvp');
    host.dataset.rsvpHost = '';
    mountRsvp(host);
    sections.push({ section: 'rsvp', node: html('section', 'cs-detail cs-detail--rsvp', html('h2', 'cs-detail__title', t('cardStudio.details.block.rsvp.title')), host) });
  }
  if (mountReply && !replyMounted) {
    const reply = html('div', 'cs-detail__reply');
    mountReply(reply);
    sections.push({ section: 'rsvp', node: html('section', 'cs-detail cs-detail--reply', reply) });
  }
  let show = () => {};
  if (layout === 'scroll') {
    element.append(...sections.map(item => item.node));
    const signature = signatureLine(design);
    if (signature && sections.length) element.append(signature);
  } else {
    const copy = id => ({
      title: design.details?.sections?.[id]?.title?.trim() || t(`cardStudio.details.section.${id}.title`),
      text: design.details?.sections?.[id]?.text?.trim() || t(`cardStudio.details.section.${id}.text`),
    });
    const has = id => sections.some(item => item.section === id);
    let ids = detailSectionIds().filter(id => id !== 'music' && (placeholders || has(id)));
    // Trang Nhạc không có khung riêng: huy hiệu đĩa than cạnh khung đầu tiên mở trang này.
    // Thiệp chỉ có nhạc thì Nhạc thành khung duy nhất.
    let music = placeholders || has('music');
    if (!ids.length && music) {
      ids = ['music'];
      music = false;
    }
    const pageIds = music ? [...ids.slice(0, 1), 'music', ...ids.slice(1)] : ids;
    const hub = html('div', 'cs-hub');
    hub.dataset.detailsPage = 'hub';
    const frames = html('ol', 'cs-hub__frames');
    const pages = new Map();
    for (const [index, id] of ids.entries()) {
      const { title, text } = copy(id);
      const frame = html('button', 'cs-hub__frame', html('span', 'cs-hub__ornament', ornament(id)),
        html('strong', 'cs-hub__title', title), html('span', 'cs-hub__cta', text));
      frame.type = 'button';
      frame.dataset.section = id;
      frame.addEventListener('click', () => show(id, { focus: true }), { signal: lifetime.signal });
      let charm;
      if (index === 0 && music) {
        charm = html('button', 'cs-hub__charm cs-hub__charm--music', vinyl('cs-vinyl cs-hub__vinyl'),
          html('span', 'visually-hidden', copy('music').title));
        charm.type = 'button';
        charm.dataset.section = 'music';
        charm.addEventListener('click', () => show('music', { focus: true }), { signal: lifetime.signal });
        players.charms.push(charm);
      } else {
        charm = html('span', 'cs-hub__charm', ornament(id));
        charm.setAttribute('aria-hidden', 'true');
      }
      const item = html('li', 'cs-hub__item', frame, charm);
      item.dataset.side = index % 2 ? 'end' : 'start';
      frames.append(item);
    }
    for (const id of pageIds) {
      const { title } = copy(id);
      const back = html('button', 'cs-hub__back', '← ' + t('cardStudio.details.hub.back'));
      back.type = 'button';
      back.addEventListener('click', () => show('hub', { focus: true, from: id }), { signal: lifetime.signal });
      const heading = html('h2', 'cs-hub__page-title', title);
      heading.tabIndex = -1;
      const content = sections.filter(entry => entry.section === id).map(entry => entry.node);
      // Tiêu đề khối trùng tiêu đề trang (vd. trang Nhạc chỉ có một khối): chỉ giữ cho trình đọc màn hình.
      for (const node of content) {
        const blockTitle = node.querySelector(':scope > .cs-detail__title');
        if (blockTitle?.textContent.trim() === title) blockTitle.classList.add('visually-hidden');
      }
      const pageNode = html('div', 'cs-hub__page', back, heading,
        ...(content.length ? content : [html('p', 'cs-detail__placeholder', t('cardStudio.details.section.empty'))]),
        id === pageIds.at(-1) ? signatureLine(design) : null);
      pageNode.dataset.detailsPage = id;
      pageNode.hidden = true;
      pages.set(id, pageNode);
    }
    hub.append(frames);
    const signature = signatureLine(design);
    if (signature) hub.append(signature);
    element.append(hub, ...pages.values());
    show = (target, { focus = false, from } = {}) => {
      const next = pages.has(target) ? target : 'hub';
      hub.hidden = next !== 'hub';
      for (const [id, node] of pages) node.hidden = id !== next;
      element.dataset.page = next;
      if (focus) {
        const goal = next === 'hub' ? frames.querySelector(`[data-section="${from}"]`) : pages.get(next).querySelector('.cs-hub__page-title');
        goal?.focus({ preventScroll: true });
        if (!placeholders) element.scrollIntoView?.({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
      onNavigate?.(next);
    };
    show(page);
  }
  updateCardCountdowns(element);
  const timer = element.querySelector('[data-countdown-at]') ? setInterval(() => updateCardCountdowns(element), 1000) : null;
  return {
    element,
    empty: sections.length === 0 && (layout === 'scroll' || !placeholders),
    show: target => show(target),
    dispose() {
      for (const audio of players.audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      lifetime.abort();
      clearInterval(timer);
      for (const url of urls) URL.revokeObjectURL(url);
      element.remove();
    },
  };
}
