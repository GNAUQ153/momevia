import { RateLimiter } from '../../../shared/rate-limit.mjs';
import { clientIp } from '../../../shared/access/proxy.mjs';

// Nhận báo cáo vi phạm Content Security Policy từ trình duyệt và ghi một dòng log đã lược bớt.
// Không lưu database, không ghi chuỗi truy vấn, mã thiệp hay nội dung người dùng.
const maxBytes = 16 * 1024;
const contentTypes = new Set(['application/csp-report', 'application/reports+json', 'application/json']);

// Chỉ giữ origin + đường dẫn; che mã thiệp và id trong đường dẫn để log không lộ link riêng tư.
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
      .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, '/:id')
      .slice(0, 120);
    return url.origin + path;
  } catch {
    return 'invalid';
  }
}

const field = (value, max = 80) => typeof value === 'string' ? value.slice(0, max) : null;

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
      for (const report of payload ? summarizeReports(payload) : []) log(JSON.stringify({ type: 'csp-violation', ...report }));
    } else {
      req.resume();
    }
    res.writeHead(204, { 'cache-control': 'no-store' });
    res.end();
  });
  return { close() { perClient.close(); total.close(); } };
}
