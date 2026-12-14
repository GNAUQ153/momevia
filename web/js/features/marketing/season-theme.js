import { vietnamDay } from '../catalog/seasonal.js';

export const seasonDateEvent = 'momevia-season-date';

// Ngày dương lịch của các dịp âm lịch, tra sẵn theo từng năm (giờ Việt Nam).
const lunarDays = {
  tet: ['2027-02-06', '2028-01-26', '2029-02-13'],
  midAutumn: ['2026-09-25', '2027-09-15', '2028-10-03', '2029-09-22'],
};

// Thứ tự là độ ưu tiên: dịp ngắn đứng trước để thắng mùa dài khi hai cửa sổ chồng nhau.
const campaigns = [
  { id: 'valentine', from: '02-12', to: '02-15' },
  { id: 'womensDay', from: '03-03', to: '03-08' },
  { id: 'womensDay', from: '10-15', to: '10-20' },
  { id: 'teachersDay', from: '11-14', to: '11-20' },
  { id: 'christmas', from: '11-10', to: '12-26' },
  { id: 'newYear', from: '12-27', to: '01-07' },
  // Giai đoạn truyền thông Tết thay đổi theo năm âm lịch.
  { id: 'tet', from: '2027-01-15', to: '2027-02-22' },
  { id: 'tet', from: '2028-01-08', to: '2028-02-10' },
  { id: 'tet', from: '2029-01-24', to: '2029-02-24' },
  // Trung thu: mười hai ngày trước rằm tháng Tám đến hết ngày sau rằm.
  ...lunarDays.midAutumn.map(day => ({ id: 'midAutumn', from: shiftDay(day, -12), to: shiftDay(day, 1) })),
];

export const seasons = Object.freeze(['everyday', 'christmas', 'newYear', 'tet', 'valentine', 'womensDay', 'midAutumn', 'teachersDay']);

// Lịch dịp trong năm trên trang chủ.
export const occasions = Object.freeze([
  { id: 'tet', template: 'tet-homecoming', dates: lunarDays.tet },
  { id: 'valentine', template: 'valentine-post', day: '02-14' },
  { id: 'womensDay', template: 'march-bouquet', day: '03-08' },
  { id: 'midAutumn', template: 'mid-autumn-table', type: 'invitation', dates: lunarDays.midAutumn },
  { id: 'vietnameseWomensDay', template: 'october-flower-cart', day: '10-20' },
  { id: 'teachersDay', template: 'teachers-keepsake', day: '11-20' },
  { id: 'christmas', template: 'christmas-snowglobe', day: '12-25' },
  { id: 'newYear', template: 'new-year-ticket', type: 'invitation', day: '01-01' },
]);

function shiftDay(day, offset) {
  return new Date(Date.parse(day + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
}

function dayDistance(from, to) {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);
}

export function seasonCampaign(date = new Date()) {
  const day = vietnamDay(date);
  for (const { id, from, to } of campaigns) {
    const value = from.length === 5 ? day.slice(5) : day;
    if (from <= to ? value >= from && value <= to : value >= from || value <= to) return id;
  }
  return 'everyday';
}

/**
 * Mùa đang hiển thị. Trên máy phát triển có thể xem trước từng mùa bằng ?seasonPreview=tet;
 * bản production luôn theo lịch thật để người dùng không bị lệch mùa.
 */
export function activeSeason(date = new Date(), view = globalThis) {
  const location = view?.location;
  if (location && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    const preview = new URLSearchParams(location.search).get('seasonPreview');
    if (seasons.includes(preview)) return preview;
  }
  return seasonCampaign(date);
}

/** Các dịp sắp tới (kể cả hôm nay), sắp theo số ngày còn lại. */
export function upcomingOccasions(date = new Date()) {
  const today = vietnamDay(date);
  const year = Number(today.slice(0, 4));
  return occasions.map(occasion => {
    const candidates = occasion.dates ?? [year, year + 1].map(value => `${value}-${occasion.day}`);
    const next = candidates.find(day => day >= today);
    return next ? { ...occasion, date: next, days: dayDistance(today, next) } : null;
  }).filter(Boolean).sort((first, second) => first.days - second.days);
}

export function seasonCatalogUrl(season, date = new Date()) {
  // Hai đợt dùng chung giao diện mùa nhưng có bộ thiệp theo ngày riêng.
  const id = season === 'womensDay' && vietnamDay(date).slice(5, 7) === '10' ? 'vietnameseWomensDay' : season;
  return occasions.some(occasion => occasion.id === id) ? '/explore?style=' + id : '/explore';
}

export function christmasCountdown(date) {
  const year = vietnamDay(date).slice(0, 4);
  const minutes = Math.max(0, Math.ceil((Date.parse(year + '-12-25T00:00:00+07:00') - date.getTime()) / 60000));
  return { days: Math.floor(minutes / 1440), hours: Math.floor(minutes / 60) % 24, minutes: minutes % 60 };
}

export function adventDay(date) {
  const day = vietnamDay(date).slice(5);
  if (day < '12-01') return 0;
  if (day > '12-24') return 24;
  return Number(day.slice(3));
}

export function watchSeasonMotion(view, callback, { signal } = {}) {
  const media = ['(prefers-reduced-motion: reduce)', '(prefers-reduced-data: reduce)'].map(query => view.matchMedia(query));
  const connection = view.navigator.connection;
  const options = { signal };
  const sync = () => callback({
    reduced: media.some(item => item.matches) || Boolean(connection?.saveData),
    hidden: view.document.hidden,
  });
  for (const item of media) item.addEventListener('change', sync, options);
  connection?.addEventListener?.('change', sync, options);
  view.document.addEventListener('visibilitychange', sync, options);
  sync();
}

export function mountSeasonTheme(doc) {
  const view = doc.defaultView;
  const root = doc.documentElement;
  let day;
  function syncDate() {
    const now = new Date();
    const next = vietnamDay(now);
    if (day !== next) {
      day = next;
      root.dataset.festival = activeSeason(now, view);
      view.dispatchEvent(new view.Event(seasonDateEvent));
    }
  }
  watchSeasonMotion(view, ({ reduced, hidden }) => {
    root.dataset.festivalStill = String(reduced || hidden);
    if (!hidden) syncDate();
  });
  view.setInterval(syncDate, 30000);
}
