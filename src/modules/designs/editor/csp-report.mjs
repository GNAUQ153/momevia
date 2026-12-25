import { RateLimiter } from '../../../shared/rate-limit.mjs';
import { clientIp } from '../../../shared/access/proxy.mjs';

// Nhận báo cáo vi phạm Content Security Policy từ trình duyệt và ghi một dòng log đã lược bớt.
// Không lưu database, không ghi chuỗi truy vấn, mã thiệp hay nội dung người dùng.
// Đoạn mẫu (report-sample) chỉ giữ 40 ký tự đã che URL và mã; trình duyệt chỉ ghi nhóm (Facebook, Zalo, Safari iOS…), không ghi User-Agent.
const maxBytes = 16 * 1024;
const contentTypes = new Set(['application/csp-report', 'application/reports+json', 'application/json']);

// Đoạn chữ dài lẫn số hoặc chữ hoa (mã thiệp, token, id) thay bằng :token; chữ thường có gạch nối như studio-catalog giữ nguyên.
const tokenLike = /[A-Za-z0-9_-]{16,}/g;
const maskTokens = value => value.replace(tokenLike, part => /[0-9A-Z]/.test(part) ? ':token' : part);

// Chỉ giữ origin + đường dẫn; che mã thiệp, mã trang xác nhận và id trong đường dẫn để log không lộ link riêng tư.
export function redactUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  if (/^(inline|eval|wasm-eval|trusted-types-sink|self)$/i.test(value)) return value.toLowerCase();
  if (/^(data|blob|about|chrome-extension|moz-extension|safari-extension):/i.test(value)) return value.split(':', 1)[0].toLowerCase() + ':';
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return url.protocol;
    const path = url.pathname
      .replace(/^\/g\/[^/]+/, '/g/:slug')
      .replace(/^\/to\/[^/]+/, '/to/:inbox')
      .replace(/^\/success\/[^/]+/, '/success/:token')
      .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/:id')
      .slice(0, 120);
    return url.origin + maskTokens(path);
  } catch {
    return 'invalid';
  }
}

const field = (value, max = 80) => typeof value === 'string' ? value.slice(0, max) : null;

// Mẫu đoạn bị chặn: bỏ ký tự điều khiển, che nội dung trong url(...), địa chỉ http(s) và chuỗi giống mã.
export function redactSample(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  return maskTokens(value.slice(0, 40)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/url\(\s*[^)]*\)?/gi, 'url(…)')
    .replace(/(?:https?:|data:|blob:)[^\s'")]*/gi, '…'))
    .trim() || null;
}

// Nhóm trình duyệt thô để tách nhiễu do trình duyệt trong app (Facebook, Zalo…) khỏi lỗi thật; thứ tự kiểm tra có ý nghĩa.
const browserGroups = [
  ['bot', /bot|crawler|spider|headless|lighthouse/i],
  ['facebook', /FBAN|FBAV|FB_IAB|FBIOS|Messenger/i],
  ['instagram', /Instagram/i],
  ['zalo', /Zalo/i],
  ['tiktok', /musical_ly|BytedanceWebview|TikTok/i],
  ['line', /\bLine\//],
  ['coccoc', /coc_coc|CocCoc/i],
  ['edge', /Edg(?:e|A|iOS)?\//],
  ['opera', /OPR\/|Opera/],
  ['samsung', /SamsungBrowser/],
  ['firefox', /Firefox\/|FxiOS/],
  ['chrome-ios', /CriOS/],
  ['chrome', /Chrome\/|Chromium\//],
  ['safari-ios', /(?:iPhone|iPad|iPod).*Safari\//],
  ['webview-ios', /iPhone|iPad|iPod/],
  ['safari', /Safari\//],
];

export function browserGroup(userAgent) {
  const value = String(userAgent || '');
  if (!value) return null;
  return browserGroups.find(([, pattern]) => pattern.test(value))?.[0] ?? 'other';
}

// Chuẩn hoá cả hai định dạng: report-uri ({"csp-report": {...}}) và Reporting API ([{type, body}]).
export function summarizeReports(payload) {
  const items = Array.isArray(payload)
    ? payload.filter(item => item?.type === 'csp-violation').map(item => item.body)
    : [payload?.['csp-report']];
  return items.filter(item => item && typeof item === 'object').slice(0, 10).map(item => ({
    directive: field(item['effective-directive'] ?? item.effectiveDirective ?? item['violated-directive']),
    blocked: redactUrl(item['blocked-uri'] ?? item.blockedURL),
    page: redactUrl(item['document-uri'] ?? item.documentURL),
    source: redactUrl(item['source-file'] ?? item.sourceFile),
    line: Number.isSafeInteger(item['line-number'] ?? item.lineNumber) ? (item['line-number'] ?? item.lineNumber) : null,
    disposition: field(item.disposition, 10),
    sample: redactSample(item['script-sample'] ?? item.sample),
  }));
}

async function readBody(req) {
  if (Number(req.headers['content-length']) > maxBytes) return null;
  const chunks = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > maxBytes) return null;
    chunks.push(part);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return null; }
}

export function registerCspReportRoute(router, { log = line => console.warn(line) } = {}) {
  // Mỗi IP 20 báo cáo/phút, toàn tiến trình 300/phút để báo cáo dồn dập không làm ngập log.
  const perClient = new RateLimiter({ limit: 20, windowMs: 60_000 });
  const total = new RateLimiter({ limit: 300, windowMs: 60_000, maxKeys: 1 });
  router.on('POST', '/csp-report', async ({ req, res }) => {
    const type = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
    if (contentTypes.has(type) && perClient.consume(clientIp(req)) && total.consume('all')) {
      const payload = await readBody(req);
      const browser = browserGroup(req.headers['user-agent']);
      for (const report of payload ? summarizeReports(payload) : []) log(JSON.stringify({ type: 'csp-violation', ...report, browser }));
    } else {
      req.resume();
    }
    res.writeHead(204, { 'cache-control': 'no-store' });
    res.end();
  });
  return { close() { perClient.close(); total.close(); } };
}
