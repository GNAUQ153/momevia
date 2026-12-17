import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const file = path => fs.readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const html = file('web/index.html');
const tokens = file('web/css/tokens.css');
const css = file('web/css/brand-system.css');
const staticServer = file('src/gateway/static.mjs');

test('Ba font đúng tên và đồng nhất trên giao diện VI/EN', () => {
  assert.match(tokens, /--font-display: "Bricolage Grotesque", var\(--canvas-font-display\);/);
  assert.match(tokens, /--font-body: "Be Vietnam Pro", var\(--canvas-font-body\);/);
  assert.match(tokens, /--font-serif: "Fraunces", var\(--canvas-font-serif\);/);
  assert.match(tokens, /--font-shell: var\(--font-body\);/);
  assert.match(tokens, /font-family: "Lora";/);
  assert.match(html, /<link id="app-fonts" rel="stylesheet"/);
  assert.match(html, /href="\/css\/app-fonts\.css\?v=20261126-typography"/);
  const fonts=file('web/css/app-fonts.css');
  assert.match(fonts,/font-family: 'Inter'/);assert.match(fonts,/font-family: 'Plus Jakarta Sans'/);
  assert.match(fonts,/font-weight: 400 800/);assert.match(fonts,/font-display: swap/);
  // Font tự host: CSP chỉ cho font và style từ chính trang, không gọi Google Fonts.
  assert.match(staticServer, /'content-security-policy': CONTENT_SECURITY_POLICY,/);
  assert.match(file('src/shared/csp.mjs'), /"style-src 'self'",\s*"font-src 'self' data:"/);
  assert.doesNotMatch(fonts, /fonts\.(googleapis|gstatic)\.com/);
});

test('Font dùng ở trang chủ lẫn các vai trò khác và không phụ thuộc tải JS', () => {
  const meta = html.indexOf('<meta name="description"');
  const font = html.indexOf('id="app-fonts"');
  const script = html.indexOf('<script type="module" src="/js/app.js"');
  assert(meta >= 0 && font > meta && script > font);
  assert.match(css, /\.site-header,\s*\.site-footer\s*\{\s*font-family: var\(--font-body\);/);
  assert.match(html, /href="\/css\/brand-system\.css\?v=20261127-type-scale"/);
});

test('CSS hoàn thiện được tách thành từng thuộc tính rõ ràng', () => {
  const lines = css.split(/\r?\n/);
  assert(lines.length > 125);
  for (const [index, line] of lines.entries()) {
    // Mỗi dòng khai báo tối đa một dấu chấm phẩy; không minify nhiều thuộc tính.
    assert((line.match(/;/g) || []).length <= 1, `CSS line ${index + 1} contains multiple declarations`);
  }
  assert.match(css, /--brand-text-muted: var\(--app-text-muted\);/);
  assert.match(tokens,/--app-text-muted: #[0-9a-f]{6};/);
  assert.match(css, /--ui-text-lead/);
});

test('Chuyển động 3D theo progressive enhancement, có focus và reduced motion', () => {
  assert.match(css, /\.role-workspace__link:hover \{[^}]*transform: translate3d\(0, -3px, 0\)/);
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\) and \(prefers-reduced-motion: no-preference\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.role-workspace__link:focus-visible/);
  assert.doesNotMatch(css, /\.gift-runtime-stage\s*\{/);
});
