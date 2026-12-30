import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import { Router } from '../../../src/shared/http.mjs';
import { CONTENT_SECURITY_POLICY, CONTENT_SECURITY_POLICY_HOSTINGER, CONTENT_SECURITY_POLICY_REPORTING, CSP_REPORT_PATH, STRICT_TRANSPORT_SECURITY } from '../../../src/shared/csp.mjs';
import { browserGroup, redactSample, redactUrl, registerCspReportRoute, summarizeReports } from '../../../src/modules/designs/editor/csp-report.mjs';

const read = path => fs.readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

test('Hostinger và máy chủ Node dùng cùng một Content Security Policy, kèm HSTS', () => {
  const htaccess = read('deploy/hostinger/.htaccess');
  assert.ok(htaccess.includes(`Header always set Content-Security-Policy "${CONTENT_SECURITY_POLICY_HOSTINGER}"`));
  assert.ok(htaccess.includes(`Header always set Content-Security-Policy-Report-Only "${CONTENT_SECURITY_POLICY_REPORTING}"`));
  assert.equal((htaccess.match(/Header always set Content-Security-Policy(?:-Report-Only)? /g) || []).length, 2);
  // Hostinger chặn thật: chỉ khác chính sách của Node ở ngoại lệ thuộc tính style, không gửi báo cáo (header chỉ báo cáo lo).
  assert.equal(CONTENT_SECURITY_POLICY_HOSTINGER, `${CONTENT_SECURITY_POLICY}; style-src-attr 'unsafe-inline'`);
  assert.doesNotMatch(CONTENT_SECURITY_POLICY_HOSTINGER, /report-uri|script-src[^;]*unsafe|style-src [^;]*unsafe/);
  assert.equal(CONTENT_SECURITY_POLICY_REPORTING, `${CONTENT_SECURITY_POLICY}; report-uri ${CSP_REPORT_PATH}`);
  assert.ok(htaccess.includes(`Header always set Strict-Transport-Security "${STRICT_TRANSPORT_SECURITY}"`));
  assert.match(read('src/gateway/static.mjs'), /'content-security-policy': CONTENT_SECURITY_POLICY,/);
  // Không nới chính sách: không inline script/style, không eval, không nguồn script ngoài.
  assert.doesNotMatch(CONTENT_SECURITY_POLICY, /unsafe-inline|unsafe-eval|\*/);
  assert.match(CONTENT_SECURITY_POLICY, /script-src 'self' 'report-sample';/);
  assert.match(CONTENT_SECURITY_POLICY, /style-src 'self' 'report-sample';/);
  assert.match(CONTENT_SECURITY_POLICY, /object-src 'none'/);
  assert.match(CONTENT_SECURITY_POLICY, /frame-ancestors 'none'/);
  assert.equal(CSP_REPORT_PATH, '/api/designs/csp-report');
  // Relay PHP chỉ chuyển tiếp các tiền tố đã khai báo; báo cáo phải nằm trong /api/designs.
  assert.match(read('deploy/hostinger/api-relay.php'), /\|designs\|/);
});

test('Báo cáo CSP che mã thiệp, id và chuỗi truy vấn', () => {
  assert.equal(redactUrl('https://momevia.io.vn/g/AbCdEfGhIjKlMnOpQrSt?r=secret#x'), 'https://momevia.io.vn/g/:slug');
  assert.equal(redactUrl('https://momevia.io.vn/to/inbox-code-123/open'), 'https://momevia.io.vn/to/:inbox/open');
  assert.equal(redactUrl('https://momevia.io.vn/design/8f14e45f-ceea-467a-9575-7d4b0a3e5c11?x=1'), 'https://momevia.io.vn/design/:id');
  // Mã trang xác nhận và mọi đoạn giống mã (dài, lẫn số/chữ hoa) đều bị che; tên trang chữ thường giữ nguyên.
  assert.equal(redactUrl('https://momevia.io.vn/success/5TI2_j6raknLuy7U2AObP1-N-octPL4O'), 'https://momevia.io.vn/success/:token');
  assert.equal(redactUrl('https://momevia.io.vn/studio/card-plan/AbCd1234EfGh5678IjKl'), 'https://momevia.io.vn/studio/card-plan/:token');
  assert.equal(redactUrl('https://momevia.io.vn/admin/studio-catalog/set/new'), 'https://momevia.io.vn/admin/studio-catalog/set/new');
  assert.equal(redactUrl('https://momevia.io.vn/assets/app/chunks/chunk-TUM5NVQL.js'), 'https://momevia.io.vn/assets/app/chunks/chunk-TUM5NVQL.js');
  assert.equal(redactUrl('data:image/png;base64,AAAA'), 'data:');
  assert.equal(redactUrl('blob:https://momevia.io.vn/123'), 'blob:');
  assert.equal(redactUrl('inline'), 'inline');
  assert.equal(redactUrl('not a url'), 'invalid');
  assert.equal(redactUrl(undefined), null);
  const legacy = summarizeReports({ 'csp-report': { 'document-uri': 'https://momevia.io.vn/g/AbCdEfGhIjKlMnOpQrSt', 'effective-directive': 'img-src',
    'blocked-uri': 'https://evil.example/pixel.gif?u=1', 'source-file': 'https://momevia.io.vn/assets/app/app.js', 'line-number': 12, disposition: 'report' } });
  assert.deepEqual(legacy, [{ directive: 'img-src', blocked: 'https://evil.example/pixel.gif', page: 'https://momevia.io.vn/g/:slug',
    source: 'https://momevia.io.vn/assets/app/app.js', line: 12, disposition: 'report', sample: null }]);
  const modern = summarizeReports([{ type: 'csp-violation', body: { documentURL: 'https://momevia.io.vn/', effectiveDirective: 'style-src-attr', blockedURL: 'inline' } },
    { type: 'deprecation', body: {} }]);
  assert.equal(modern.length, 1);
  assert.equal(modern[0].directive, 'style-src-attr');
});

test('Mẫu đoạn bị chặn chỉ giữ 40 ký tự đã che URL và mã', () => {
  assert.equal(redactSample('transform: translate(12px, 4px)'), 'transform: translate(12px, 4px)');
  assert.equal(redactSample("background-image: url('https://momevia.io.vn/api/x')"), 'background-image: url(…)');
  assert.equal(redactSample('fetch("https://evil.example/a?b=1")'), 'fetch("…")');
  assert.equal(redactSample('--gift: AbCdEfGh12345678IjKl'), '--gift: :token');
  assert.equal(redactSample('color:red;\n\tfont-size:2px'), 'color:red; font-size:2px');
  assert.equal(redactSample('x'.repeat(80)).length, 40);
  for (const empty of [undefined, null, '', '   ', 12]) assert.equal(redactSample(empty), null);
  const [report] = summarizeReports({ 'csp-report': { 'effective-directive': 'style-src-attr', 'blocked-uri': 'inline', 'script-sample': 'opacity: 0.5' } });
  assert.equal(report.sample, 'opacity: 0.5');
  const [modern] = summarizeReports([{ type: 'csp-violation', body: { effectiveDirective: 'style-src-elem', sample: '.a{color:red}' } }]);
  assert.equal(modern.sample, '.a{color:red}');
});

test('Báo cáo CSP chỉ ghi nhóm trình duyệt, không ghi User-Agent', () => {
  const ua = {
    facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/490.0]',
    zalo: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 Zalo android/12100',
    coccoc: 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) coc_coc_browser/131.0 Chrome/131.0 Safari/537.36',
    edge: 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0',
    'chrome-ios': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
    chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    'safari-ios': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    'webview-ios': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
    safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
    firefox: 'Mozilla/5.0 (Windows NT 10.0; rv:133.0) Gecko/20100101 Firefox/133.0',
    bot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    other: 'curl/8.5',
  };
  for (const [group, agent] of Object.entries(ua)) assert.equal(browserGroup(agent), group, agent);
  assert.equal(browserGroup(undefined), null);
  assert.equal(browserGroup(''), null);
});

function post(router, body, { type = 'application/csp-report', ip = '203.0.113.7', agent } = {}) {
  const req = Readable.from([Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]);
  Object.assign(req, { method: 'POST', url: '/csp-report', headers: { 'content-type': type, ...(agent ? { 'user-agent': agent } : {}) }, socket: { remoteAddress: ip } });
  return new Promise(resolve => {
    const res = { headers: {}, setHeader(name, value) { this.headers[name] = value; },
      writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers); },
      end() { resolve(this); } };
    router.handle(req, res, { pathname: '/csp-report' });
  });
}

test('API báo cáo CSP luôn trả 204, ghi log đã lược bớt và có giới hạn tần suất', async () => {
  const lines = [];
  const router = new Router();
  const route = registerCspReportRoute(router, { log: line => lines.push(line) });
  try {
    const report = { 'csp-report': { 'document-uri': 'https://momevia.io.vn/g/AbCdEfGhIjKlMnOpQrSt?r=1', 'effective-directive': 'script-src-elem',
      'blocked-uri': 'https://cdn.example/x.js' } };
    const agent = 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 [FBAN/FBIOS;FBAV/490.0]';
    assert.equal((await post(router, report, { agent })).status, 204);
    assert.deepEqual(JSON.parse(lines[0]), { type: 'csp-violation', directive: 'script-src-elem', blocked: 'https://cdn.example/x.js',
      page: 'https://momevia.io.vn/g/:slug', source: null, line: null, disposition: null, sample: null, browser: 'facebook' });
    assert.doesNotMatch(lines[0], /FBAV|iPhone/);
    // Sai kiểu nội dung hoặc JSON hỏng: vẫn 204, không ghi log.
    assert.equal((await post(router, report, { type: 'text/plain' })).status, 204);
    assert.equal((await post(router, '{hỏng')).status, 204);
    assert.equal(lines.length, 1);
    // Body quá 16 KB bị bỏ qua.
    assert.equal((await post(router, { 'csp-report': { 'blocked-uri': 'x'.repeat(20_000) } })).status, 204);
    assert.equal(lines.length, 1);
    // Một IP tối đa 20 báo cáo mỗi phút.
    for (let i = 0; i < 25; i++) await post(router, report, { ip: '198.51.100.9' });
    assert.equal(lines.filter(line => line.includes('script-src-elem')).length, 21);
  } finally {
    route.close();
  }
});
