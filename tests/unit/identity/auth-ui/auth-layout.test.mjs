import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditCssStyle } from '../../../../scripts/quality/check-css-style.mjs';

const read = relative => readFileSync(new URL('../../../../' + relative, import.meta.url), 'utf8');
const css = read('web/css/auth-pages.css');

function rule(selector) {
  const start = css.indexOf(selector + ' {');
  assert.notEqual(start, -1, selector);
  return css.slice(start, css.indexOf('}', start));
}

test('Artwork xác thực nằm trong luồng bố cục, không che phần giới thiệu', () => {
  assert.match(rule('.auth-showcase__art'), /position: relative;/);
  assert.match(rule('.auth-showcase__art'), /perspective: 800px;/);
  assert.match(rule('.auth-showcase__story'), /margin-top: 0;/);
});

test('Chuyển động chỉ chạy một lần trên thiết bị có chuột và không ép reduced motion', () => {
  assert.doesNotMatch(css, /animation:[^;]*\binfinite\b/);
  assert.match(css, /@media \(min-width: 991px\) and \(hover: hover\) and \(pointer: fine\) and \(prefers-reduced-motion: no-preference\)/);
  assert.match(css, /animation: auth-float 700ms ease-out both;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.auth-showcase__art > img \{\s*animation: none;\s*transform: none;/);
});

test('Nút xác thực giữ vị trí khi hover và dùng gradient thương hiệu', () => {
  assert.match(rule('.auth-panel .auth-submit'), /background: var\(--auth-action\);/);
  assert.match(rule('.auth-page'), /--auth-action: var\(--color-gradient-action\);/);
  assert.doesNotMatch(rule('.auth-panel .auth-submit:hover:not(:disabled)'), /transform:/);
  assert.doesNotMatch(rule('.auth-showcase__explore:hover'), /transform:/);
});

test('Nội dung tự xuống dòng, focus input hiện rõ và CSS không viết dồn', () => {
  assert.doesNotMatch(css, /white-space: nowrap;/);
  assert.match(rule('.auth-page .auth-lead'), /overflow-wrap: anywhere;/);
  assert.match(read('web/css/controls.css'), /:where\(button, \.btn, input, textarea\):focus-visible\s*\{[^}]*outline: var\(--control-focus-width\) solid var\(--ui-focus-ring\);/);
  assert.deepEqual(auditCssStyle(css, 'auth-pages.css').errors, []);
});

test('Login/Register dùng chung bố cục, tiêu đề, trường nhập và khối OAuth', () => {
  assert.match(rule('.auth-showcase'), /justify-content: flex-start/);
  assert.match(rule('.auth-panel'), /justify-content: flex-start/);
  assert.match(rule('.auth-page .auth-switch'), /border: 1px solid/);
  assert.doesNotMatch(css, /\.auth-page--(?:login|register)\s+\.(?:auth-panel|auth-lead|auth-field-icon|auth-required|auth-switch)\b/);
  assert.match(rule('.auth-panel .auth-input input'), /--input-height: 52px/);
  assert.match(rule('.auth-panel .auth-social'), /min-height: 52px/);
  assert.match(rule('.auth-consent'), /min-height: 44px/);
});

test("Typography 16px và vùng thao tác >=44px, cân đối tại desktop và mobile", () => {
  const css = read("web/css/auth-pages.css");
  const input = css.match(/\.auth-panel \.auth-input input\s*\{([^}]*)\}/)?.[1] || "";
  const controls = read("web/css/controls.css");
  assert.match(input, /--input-type:\s*16px;/);
  assert.match(input, /--input-height:\s*52px;/);
  assert.match(controls, /font-size: var\(--input-type,/);
  assert.match(controls, /min-height: var\(--input-height,/);
  assert.match(css, /\.auth-panel \.auth-toggle-password\s*\{[^}]*min-height:\s*44px;/);
  assert.match(css, /\.auth-panel \.auth-submit\s*\{[^}]*min-height:\s*54px;/);
  assert.match(css, /@media \(max-width:\s*990px\)\s*\{/);
  assert.match(css, /@media \(max-width:\s*600px\)\s*\{/);
  assert.match(css, /\.auth-panel \.auth-form\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);/);
  assert.doesNotMatch(css, /auth-page--register \.auth-form\s*\{[^}]*repeat\(2/);
});

test("CSS auth được kiểm tra chống khai báo dồn", () => {
  const auth = read("web/css/auth-pages.css");
  assert.deepEqual(auditCssStyle(auth, "auth-pages.css").errors, []);
  assert.doesNotMatch(auth, /\.auth-switch a\s*,\s*\.is-auth \.site-tools\s*\{\s*display:\s*none;/);
});

test("CSS tôn trọng reduced-motion; cả ba font Momevia dùng token chung", () => {
  const css = read("web/css/auth-pages.css");
  const tokens = read("web/css/tokens.css");
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /animation:\s*none;/);
  assert.match(css, /font-family:\s*var\(--font-body\)/);
  assert.match(css, /font-family:\s*var\(--font-display\)/);
  assert.match(css, /font-family:\s*var\(--font-serif\)/);
  assert.match(tokens, /--font-display:\s*"Bricolage Grotesque"/);
  assert.match(tokens, /--font-body:\s*"Be Vietnam Pro"/);
  assert.match(tokens, /--font-serif:\s*"Fraunces"/);
});

test('CSS Auth tập trung vào form một cột, input 16px và điều khiển đủ rộng', () => {
  const css = read('web/css/auth-pages.css');
  assert.match(css, /\.auth-panel \.auth-form\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  assert.doesNotMatch(css, /auth-page--register \.auth-form\s*\{[^}]*repeat\(2/);
  assert.match(css, /\.auth-panel \.auth-input input\s*\{[^}]*--input-type: 16px;/);
  assert.match(css, /\.auth-panel \.auth-submit\s*\{[^}]*min-height: 54px;/);
  assert.match(css, /\.auth-panel \.auth-social\s*\{[^}]*min-height: 52px;/);
  assert.match(css, /@media \(max-width: 990px\)/);
  assert.match(css, /@media \(max-width: 600px\)/);
  assert.match(css, /@media \(max-width: 460px\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.deepEqual(auditCssStyle(css, 'auth-pages.css').errors, []);
  assert.doesNotMatch(read('web/css/gift.css'), /\.auth-page\b/);
});

test('Form sáng và phần minh họa đậm màu dùng chung thẻ hai cột', () => {
  const css = read('web/css/auth-pages.css');
  assert.match(css, /\.auth-layout\s*\{[^}]*grid-template-columns:\s*minmax\(0, 0\.94fr\) minmax\(0, 1\.06fr\)/s);
  assert.match(css, /\.auth-panel\s*\{[^}]*background:\s*var\(--auth-paper, #fff\)/s);
  assert.match(css, /\.auth-showcase\s*\{[^}]*background:\s*radial-gradient/s);
  assert.match(css, /\.auth-page::before\s*\{[^}]*background-image/s);
  assert.deepEqual(auditCssStyle(css, 'auth-pages.css').errors, []);
});

test('Có breakpoint tablet/mobile và reduced motion, input 16px và nút mạng xã hội đủ cao', () => {
  const css = read('web/css/auth-pages.css');
  for (const size of ['990px', '600px', '460px', '360px']) assert.ok(css.includes(`@media (max-width: ${size})`));
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.auth-panel \.auth-input input\s*\{[^}]*--input-type: 16px;/);
  assert.match(css, /\.auth-panel \.auth-submit\s*\{[^}]*min-height: 54px/s);
  assert.match(css, /\.auth-panel \.auth-social\s*\{[^}]*min-height: 52px/s);
});

test('Auth CSS có version để tránh cache cũ sau khi deploy', () => {
  const html = read('web/index.html');
  assert.match(html, /href="\/css\/auth-pages\.css\?v=\d{8}-[a-z-]+"/);
});
