import { t } from '../../../core/i18n.js';
import { soundtrackById } from '../../../shared/canvas/resources/soundtracks.js';
import { CARD_SIZE, cardPages, cardRsvpEnabled, pageViewCard, visibleDetailBlocks } from '../../../shared/card-studio/index.js';
import { applyCardResponseTheme, CardView } from './card.js';
import { paperGeometry } from './paper/paper-shape.js';
import { cssGradient, html } from './paint.js';
import { updateCardCountdowns } from './paper/utilities.js';
import { calendarFile } from './calendar-file.js';

// Vùng nội dung chi tiết của thiệp mời: các khối xếp dọc ngay bên dưới thiệp chính, người nhận lướt xuống để đọc.
// Studio, Xem trước và trang người nhận dùng chung hàm này để không lệch cấu trúc khi xuất bản.

const timeZone = 'Asia/Ho_Chi_Minh';
const locale = () => globalThis.document?.documentElement.lang || 'vi';
const mapsDirections = query => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(query);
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
 * Cách soạn phần thông tin dưới thiệp chính: 'sections' (các phần có sẵn), 'pages' (tự thiết kế từng trang),
 * null khi người gửi chưa chọn (thiệp vẫn hiện các phần có sẵn của mẫu).
 */
export function detailsMode(design) {
  const layout = design?.details?.layout;
  if (layout === 'pages') return 'pages';
  return layout ? 'sections' : null;
}

// Studio hiển thị cùng mẫu hồi âm ở chế độ chỉ xem.
function rsvpSample(config, signal, mountRsvpSample) {
  const sample = html('div', 'cs-detail__rsvp');
  mountRsvpSample(sample, { canRespond: true }, { signal, collectName: true, config });
  sample.inert = true;
  return sample;
}

// Địa chỉ hiển thị và chuỗi tìm trên Google Maps của khối Địa điểm (hoặc khối Bản đồ của thiệp cũ).
// Người gửi để trống thì dùng địa điểm của sự kiện.
function placeOf(block, event) {
  const own = (block.type === 'map' ? block.query : block.text)?.trim();
  const address = own || event.place?.trim() || '';
  return { address, query: own || event.mapQuery?.trim() || address };
}

/**
 * Địa điểm: bản đồ Google nhúng theo địa chỉ người gửi nhập và nút "Xem đường đi" mở chỉ đường tới đúng địa chỉ đó.
 * Studio, Xem trước và người nhận cùng thấy bản đồ thật (Studio giữ lại khung bản đồ khi vẽ lại, xem studio.js).
 */
function placeBody(block, event) {
  const { address, query } = placeOf(block, event);
  if (!query) return null;
  const map = html('iframe', 'cs-detail__map');
  map.src = mapsEmbed(query);
  map.loading = 'lazy';
  map.referrerPolicy = 'no-referrer-when-downgrade';
  map.title = t('cardStudio.details.mapTitle', { place: address || query });
  return html('div', 'cs-detail__place', address ? html('p', 'cs-detail__address', address) : null, map,
    html('div', 'cs-detail__actions', link(t('cardStudio.details.directions'), mapsDirections(query), 'cs-detail__button is-primary')));
}

/**
 * Nội dung của từng khối. Trả null khi khối chưa có gì để hiện (trang người nhận bỏ qua khối đó;
 * Studio hiện gợi ý nhập liệu thay thế).
 */
function blockBody(block, design, { assetUrl, mountRsvp, mountReply, mountRsvpSample, signal, urls, players, placeholders, publicView }) {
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
        image.alt = t('cardStudio.details.photoNumber', { number: index + 1 });
        image.loading = 'lazy';
        image.decoding = 'async';
        image.src = assetUrl(id);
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
      video.preload = publicView ? 'none' : 'metadata';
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
    case 'location':
    case 'map':
      return placeBody(block, event);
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
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        image.src = assetUrl(block.assetId);
      }
      return html('div', 'cs-detail__story', image, paragraph(block.text));
    }
    case 'rsvp': {
      const host = html('div', 'cs-detail__rsvp');
      host.dataset.rsvpHost = '';
      const mounted = mountRsvp?.(host);
      const reply = mountReply ? html('div', 'cs-detail__reply') : null;
      if (reply) mountReply(reply);
      if (!mounted && !reply) {
        if (!placeholders) return paragraph(block.text) ?? null;
        return html('div', '', paragraph(block.text), rsvpSample(design.replyCard, signal, mountRsvpSample));
      }
      return html('div', '', paragraph(block.text), mounted ? host : null, reply);
    }
    default:
      return null;
  }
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

/**
 * Trang người gửi tự tạo (trang trắng) của thiệp mời: các trang thiệp ngoài trang chính.
 * Nối tiếp sau các khối nội dung chi tiết, người nhận lướt tới như các trang khác của thiệp.
 */
export function detailCustomPages(design) {
  if (design?.mode !== 'invitation') return [];
  return cardPages(design).filter(page => page.id !== 'main');
}

export const customPageId = id => 'page:' + id;
export const customPageTitle = (page, index) => page.title?.trim() || t('cardStudio.details.page.untitled', { number: index + 1 });

// Trang A4 tự tạo: thiệp cùng hệ toạ độ 600 × 840 với thiệp chính, co theo bề rộng khung.
function customPage(design, page, { assetUrl, text, observers, cards, placeholders, onRsvp, publicView, defer, index, recipientGift }) {
  const view = new CardView({ assetUrl, text, interactive: !placeholders, editing: placeholders, onRsvp, publicView, lazyPhotos: publicView, recipientGift });
  if (publicView) cards.push(view);
  const model = pageViewCard(design, page.id);
  const frame = html('div', 'cs-detail-page__frame');
  const geometry = paperGeometry(model);
  frame.style.aspectRatio = '600 / ' + geometry.height;
  if (geometry.size !== 1) {
    frame.style.maxWidth = Math.round(520 * geometry.size) + 'px';
    frame.style.width = Math.min(100, geometry.size * 100) + '%';
  }
  const mount = () => {
    const card = view.render({ ...design, card: model });
    card.style.top = (geometry.height - CARD_SIZE.height) / 2 / geometry.height * 100 + '%';
    frame.append(card);
  };
  if (defer) {
    frame.tabIndex = 0;
    frame.setAttribute('aria-label', customPageTitle(page, index));
    defer(frame, mount);
  } else mount();
  const fit = width => { if (width) frame.style.setProperty('--card-scale', String(width / CARD_SIZE.width)); };
  if (globalThis.ResizeObserver) {
    const observer = new ResizeObserver(([entry]) => fit(entry.contentRect.width));
    observer.observe(frame);
    observers.push(observer);
  }
  const node = html('section', 'cs-detail cs-detail-page', frame);
  node.dataset.pageId = page.id;
  return node;
}
/**
 * Dựng vùng nội dung chi tiết: các khối xếp dọc nối tiếp nhau, sau cùng là các trang người gửi tự tạo.
 * Người nhận thấy vùng này ngay dưới thiệp chính sau khi chạm vào thiệp; Studio hiện cùng thứ tự bên dưới thiệp đang soạn.
 * `placeholders` (Studio) hiện gợi ý cho khối chưa có dữ liệu.
 * @returns {{ element: HTMLElement, dispose: () => void, setVisible: (visible: boolean) => void, empty: boolean }}
 */
export function renderDetails(document, { assetUrl, mountRsvp, mountReply, mountRsvpSample, placeholders = false, responsePage = false, mountResponse,
  publicView = false, recipientGift, text = element => element.props.text } = {}) {
  const design = document.cardStudio;
  const lifetime = new AbortController();
  const urls = [];
  const observers = [];
  const cards = [];
  let timer = null;
  let running = false;
  const element = html('section', 'cs-details');
  const onRsvp = mountResponse || mountRsvp ? () => {
    const form = element.querySelector('[data-rsvp-host]');
    form?.scrollIntoView({ block: 'start' });
    form?.querySelector('input:not([type="hidden"]), button:not(:disabled)')?.focus({ preventScroll: true });
  } : undefined;
  const separate = !placeholders && design.items?.card?.pageMode === 'paged';
  let defer;
  if (publicView && !separate && globalThis.IntersectionObserver) {
    const mounts = new Map();
    const complete = frame => {
      const mount = mounts.get(frame);
      if (!mount) return;
      mounts.delete(frame);
      viewport.unobserve(frame);
      frame.removeEventListener('focus', enter);
      frame.tabIndex = -1;
      mount();
      if (running && !timer) setVisible(true);
    };
    const enter = event => complete(event.currentTarget);
    const viewport = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) complete(entry.target);
    }, { rootMargin: '150px' });
    observers.push(viewport);
    lifetime.signal.addEventListener('abort', () => mounts.clear(), { once: true });
    defer = (frame, mount) => {
      mounts.set(frame, mount);
      frame.addEventListener('focus', enter, { signal: lifetime.signal });
      viewport.observe(frame);
    };
  }
  const custom = separate ? [] : detailCustomPages(design).map((entry, index) => customPage(design, entry, {
    assetUrl, text, observers, cards, placeholders, onRsvp, publicView, defer, index, recipientGift,
  }));
  element.setAttribute('aria-label', t('cardStudio.details.label'));
  element.style.setProperty('--details-bg', design.background.color);
  element.style.setProperty('--details-soft', design.background.accent);
  const { paper, gradient } = design.card;
  element.style.setProperty('--details-paper', gradient ? cssGradient(paper, gradient) : paper);
  element.style.setProperty('--details-accent', design.seal.color);
  const nodes = [];
  const players = { audio: [] };
  const event = design.event ?? {};
  // Tự thiết kế từng trang: chỉ các trang người gửi tạo; các phần có sẵn được giữ lại nhưng không hiện.
  const pagesMode = detailsMode(design) === 'pages' || design.mode === 'greeting';
  // Trang A4: các tờ giấy cùng bề rộng thiệp chính, xếp nối tiếp nhau (phần xác nhận tham dự cũng là một tờ).
  element.classList.toggle('cs-details--pages', pagesMode);
  const blocks = pagesMode ? [] : visibleDetailBlocks(design);
  // Khối Địa điểm đã kèm bản đồ: khối Bản đồ của thiệp cũ không lặp lại cùng một bản đồ.
  const located = blocks.some(block => block.type === 'location' && placeOf(block, event).query);
  let chapter = 0;
  let replyMounted = false;
  let rsvpMounted = false;
  for (const block of blocks) {
    if ((block.type === 'map' && located) || (block.type === 'rsvp' && (responsePage || !cardRsvpEnabled(design)))) continue;
    const first = block.type === 'rsvp' && !rsvpMounted;
    const reply = first && !replyMounted ? mountReply : undefined;
    if (reply) replyMounted = true;
    if (first && mountRsvp) rsvpMounted = true;
    const body = blockBody(block, design, { assetUrl, mountRsvp: first ? mountRsvp : undefined, mountReply: reply, mountRsvpSample, signal: lifetime.signal,
      urls, players, placeholders, publicView });
    if (!body && !placeholders) continue;
    // Khối câu chuyện là các chương đánh số; chương nền đậm dùng màu con dấu.
    const label = block.type === 'story'
      ? html('p', 'cs-detail__chapter', t('cardStudio.details.chapter', { number: String(++chapter).padStart(2, '0') })) : null;
    const node = html('section', 'cs-detail cs-detail--' + block.type, label,
      html('h2', 'cs-detail__title', block.title?.trim() || t(`cardStudio.details.block.${block.type}.title`)),
      body ?? html('p', 'cs-detail__placeholder', t(`cardStudio.details.block.${block.type}.empty`)));
    if (block.type === 'story' && block.tone === 'accent') node.classList.add('is-accent');
    node.dataset.blockId = block.id;
    nodes.push(node);
  }
  // Có RSVP/lời hồi đáp nhưng người gửi đã ẩn hoặc xóa khối RSVP: vẫn thêm ở cuối để khách phản hồi được.
  // Studio, chế độ tự thiết kế: xác nhận tham dự luôn được thêm ở cuối thiệp nên hiện mẫu ở đó.
  if (!responsePage && placeholders && pagesMode && !mountRsvp && cardRsvpEnabled(design)) {
    nodes.push(html('section', 'cs-detail cs-detail--rsvp', html('h2', 'cs-detail__title', t('cardStudio.details.block.rsvp.title')),
      html('p', 'cs-detail__placeholder', t('cardStudio.details.mode.rsvpAuto')), rsvpSample(design.replyCard, lifetime.signal, mountRsvpSample)));
  }
  if (mountRsvp && !rsvpMounted) {
    const host = html('div', 'cs-detail__rsvp');
    host.dataset.rsvpHost = '';
    mountRsvp(host);
    nodes.push(html('section', 'cs-detail cs-detail--rsvp', html('h2', 'cs-detail__title', t('cardStudio.details.block.rsvp.title')), host));
  }
  if (mountReply && !replyMounted) {
    const reply = html('div', 'cs-detail__reply');
    mountReply(reply);
    nodes.push(html('section', 'cs-detail cs-detail--reply', reply));
  }
  // Trang tự thiết kế đứng trước phần xác nhận tham dự tự thêm ở cuối.
  if (pagesMode) element.append(...custom, ...nodes);
  else element.append(...nodes, ...custom);
  const signature = signatureLine(design);
  if (signature && (nodes.length || custom.length)) element.append(signature);
  if (mountResponse) {
    const invitation = design.mode === 'invitation';
    const response = html('section', 'cs-detail cs-detail--response ' + (invitation ? 'cs-detail--rsvp' : 'cs-detail--reply'));
    response.dataset.responsePage = '';
    if (invitation) response.dataset.rsvpHost = '';
    mountResponse(response, lifetime.signal);
    response.inert = placeholders;
    element.append(response);
  }
  for (const response of element.querySelectorAll('.cs-detail--rsvp, .cs-detail--reply')) {
    applyCardResponseTheme(response, design.card, design.replyCard, lifetime.signal);
  }
  const tick = () => updateCardCountdowns(element);
  function setVisible(visible) {
    running = visible;
    clearInterval(timer);
    timer = null;
    if (!visible) return;
    tick();
    if (element.querySelector('[data-countdown-at]')) timer = setInterval(tick, 1000);
  }
  if (!publicView) setVisible(true);
  return {
    element,
    setVisible,
    empty: !mountResponse && nodes.length === 0 && custom.length === 0,
    dispose() {
      for (const audio of players.audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      lifetime.abort();
      for (const card of cards) card.dispose();
      for (const observer of observers) observer.disconnect();
      clearInterval(timer);
      for (const url of urls) URL.revokeObjectURL(url);
      element.remove();
    },
  };
}
