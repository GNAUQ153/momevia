import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = file => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const html = source('web/index.html');
const css = source('web/css/header-compact.css');
const shell = source('web/js/ui/layout.js');
const app = source('web/js/app/main.js');
const browserTest = source('tests/browser/home.mjs');

test('CSS header được nạp cuối; menu đầy đủ từ 1000px, nút menu dưới 1000px', () => {
  const brand = html.indexOf('/css/brand-system.css');
  const compact = html.indexOf('/css/header-compact.css');
  assert(brand > 0 && compact > brand);
  assert.match(css, /min-width: 901px\) and \(max-width: 999px/);
  assert.doesNotMatch(css, /max-width: 1150px/);
  assert.doesNotMatch(source('web/css/ui-polish.css'), /min-width: 901px\) and \(max-width: 1020px/);
  assert.match(css, /\.site-header \.nav-links,/);
  assert.match(css, /\.site-header \.nav-toggle/);
  assert.match(css, /display: inline-flex !important;/);
  assert.doesNotMatch(css, /overflow-x:\s*hidden/);
});

test('Menu có nhãn navigation và focus; Đăng nhập nằm trước nút menu, menu không lặp Đăng nhập/Đăng ký', () => {
  assert.match(shell, /<nav class="mobile-nav" id="mobile-nav" hidden \$\{attr\("aria-label", "shell.nav.main"\)\}>/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /\.nav-actions:has\(\.nav-auth\) > \.nav-toggle \{\s*order: 1;/);
  const start = shell.indexOf('<nav class="mobile-nav"');
  const mobileNav = shell.slice(start, shell.indexOf('</nav>', start));
  assert.doesNotMatch(mobileNav, /href="\/login"|href="\/register"/);
  assert.match(css, /min-height: 48px;/);
  assert.match(css, /font-size: var\(--header-link-type\);/);
  const layout = source('web/css/layout.css');
  assert.match(layout, /--header-link-type: \.9375rem;/);
  assert.match(layout, /--header-button-type: \.875rem;/);
  assert.match(layout, /--header-row: 72px;/);
});

test('Khi trở lại desktop (từ 1000px), menu được đóng và aria-expanded đồng bộ', () => {
  assert.match(app, /matchMedia\("\(min-width: 1000px\)"\)/);
  assert.match(app, /setMobileMenu\(trigger, menu, false\)/);
  assert.match(app, /menu\.contains\(document\.activeElement\)/);
});

test('Browser regression vẫn chống tràn ngang và xác nhận menu hoạt động', () => {
  assert.match(browserTest, /documentElement\.scrollWidth\), width/);
  assert.match(browserTest, /width === 820/);
  assert.match(browserTest, /await toggle\.press\('Escape'\)/);
});
