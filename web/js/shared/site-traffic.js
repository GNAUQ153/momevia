// Phân loại lượt truy cập website, dùng chung cho trình duyệt (ghi) và máy chủ (kiểm tra, tổng hợp).
// Chỉ giữ nhóm đã chuẩn hóa: không lưu URL đầy đủ, chuỗi trình duyệt, IP hay thông tin cá nhân.

export const TRAFFIC_SOURCES = Object.freeze(['direct', 'google', 'facebook', 'messenger', 'zalo', 'tiktok', 'instagram',
  'youtube', 'threads', 'x', 'bing', 'coccoc', 'email', 'other']);
export const TRAFFIC_DEVICES = Object.freeze(['mobile', 'tablet', 'desktop']);
export const TRAFFIC_LANDINGS = Object.freeze(['home', 'explore', 'studio', 'gift', 'account', 'info', 'other']);

const DETAIL = /^[a-z0-9][a-z0-9._-]{0,99}$/;
export const validTrafficDetail = value => typeof value === 'string' && DETAIL.test(value);

// Tên miền giới thiệu → nguồn. Khớp đúng tên miền hoặc tên miền con.
const HOSTS = [
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
  [/(^|\.)(messenger\.com|m\.me)$/, 'messenger'],
  [/(^|\.)(zalo\.me|zalo\.vn|zaloapp\.com)$/, 'zalo'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)threads\.(net|com)$/, 'threads'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'x'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)coccoc\.com$/, 'coccoc'],
  [/(^|\.)(mail\.google\.com|outlook\.live\.com|outlook\.office\.com|mail\.yahoo\.com)$/, 'email'],
];
// utm_source người gửi tự gắn vào link (vd. ?utm_source=fb).
const UTM_ALIASES = Object.freeze({
  fb: 'facebook', facebook: 'facebook', messenger: 'messenger', zalo: 'zalo', tiktok: 'tiktok', tt: 'tiktok',
  ig: 'instagram', instagram: 'instagram', youtube: 'youtube', yt: 'youtube', threads: 'threads', x: 'x', twitter: 'x',
  google: 'google', bing: 'bing', coccoc: 'coccoc', email: 'email', mail: 'email', newsletter: 'email',
});
// Mở link ngay trong app (Zalo, Messenger, Facebook…): nhận ra qua chuỗi trình duyệt nhúng của app.
// Messenger cũng mang FBAV và đi qua trang chuyển hướng l.facebook.com, nên phải xét trước Facebook.
const IN_APP = [
  [/FB_IAB\/MESSENGER|\bMessenger|Orca-Android/i, 'messenger'],
  [/FBAN|FBAV|FB_IAB|FB4A/i, 'facebook'],
  [/Instagram/i, 'instagram'],
  [/Zalo/i, 'zalo'],
  [/musical_ly|BytedanceWebview|TikTok/i, 'tiktok'],
];
const BOTS = /bot\b|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|pagespeed/i;

function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
}

// Tham số app tự gắn vào link khi người dùng bấm: Zalo thêm zarsrc, Facebook/Messenger thêm fbclid.
const CLICK_PARAMS = [['zarsrc', 'zalo'], ['fbclid', 'facebook']];

/** Nguồn của lượt vào: utm_source → app đang mở link → tham số app gắn vào link → trang giới thiệu → vào thẳng. */
export function trafficSource({ referrer = '', href = '', userAgent = '', ownHost = '' } = {}) {
  let utm = '';
  try { utm = new URL(href).searchParams.get('utm_source')?.trim().toLowerCase() ?? ''; } catch { /* Bỏ qua URL lỗi. */ }
  if (utm) {
    const known = UTM_ALIASES[utm];
    if (known) return { source: known, detail: null };
    // Bỏ dấu tiếng Việt để mã nguồn tự đặt vẫn đọc được (vd. "Hội chợ" → "hoi-cho").
    const detail = utm.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd')
      .replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, 100);
    return { source: 'other', detail: validTrafficDetail(detail) ? detail : null };
  }
  const app = IN_APP.find(([pattern]) => pattern.test(userAgent));
  if (app) return { source: app[1], detail: null };
  let params = null;
  try { params = new URL(href).searchParams; } catch { /* Bỏ qua URL lỗi. */ }
  const clicked = CLICK_PARAMS.find(([name]) => params?.has(name));
  if (clicked) return { source: clicked[1], detail: null };
  const host = hostOf(referrer);
  const own = ownHost.toLowerCase().replace(/^www\./, '');
  if (host && host !== own) {
    const email = HOSTS.find(([pattern, source]) => source === 'email' && pattern.test(host));
    if (email) return { source: 'email', detail: null };
    const match = HOSTS.find(([pattern]) => pattern.test(host));
    if (match) return { source: match[1], detail: null };
    return { source: 'other', detail: validTrafficDetail(host) ? host : null };
  }
  return { source: 'direct', detail: null };
}

/** Điện thoại, máy tính bảng hay máy tính (iPad đời mới tự nhận là Mac, nhận ra qua màn cảm ứng). */
export function trafficDevice({ userAgent = '', maxTouchPoints = 0 } = {}) {
  if (/iPad|Tablet|PlayBook|Silk|Kindle/i.test(userAgent) || (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent))
    || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)) return 'tablet';
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(userAgent)) return 'mobile';
  return 'desktop';
}

/** Nhóm trang vào đầu tiên theo đoạn đầu đường dẫn; null là trang không tính (Admin). */
export function trafficLanding(route = '') {
  if (route === 'admin') return null;
  if (!route) return 'home';
  if (route === 'explore') return 'explore';
  if (['design', 'studio', 'success'].includes(route)) return 'studio';
  if (route === 'g') return 'gift';
  if (['login', 'register', 'recover', 'verify-email', 'account-sessions', 'privacy-center'].includes(route)) return 'account';
  if (['about', 'policies'].includes(route)) return 'info';
  return 'other';
}

export const isBotAgent = userAgent => BOTS.test(userAgent);
