import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = name => fs.readFileSync(new URL(`../../../../${name}`, import.meta.url), 'utf8');
const css = name => read(`web/css/${name}.css`);
const tokens = css('tokens');
const values = new Map([...tokens.matchAll(/^\s*(--[\w-]+):\s*([^;]+);$/gm)].map(([, name, value]) => [name, value]));
const px = name => {
  const value = values.get(name);
  assert(value, `Thiếu token ${name}`);
  const alias = /^var\((--[\w-]+)\)$/.exec(value);
  if (alias) return px(alias[1]);
  assert.match(value, /^\d+px$/);
  return Number.parseInt(value, 10);
};

test('Thang spacing theo bội số 4px, giữ token radius và control cũ', () => {
  for (const [name] of values) {
    const scale = /^--space-(\d+)$/.exec(name);
    if (scale) assert.equal(px(name), Number(scale[1]) * 4);
  }
  assert.equal(px('--ui-control-min-height'), 44);
  assert.equal(px('--radius-sm'), 10);
  assert.equal(px('--radius-md'), 18);
  assert.equal(px('--radius-lg'), 26);
  assert.equal(px('--radius-xl'), 34);
});

test('Container giữ max-width và gutter cũ tại mọi breakpoint', () => {
  assert.equal(px('--container'), 1190);
  assert.equal(px('--layout-gutter'), 36);
  assert.equal(px('--layout-gutter-tablet'), 22);
  assert.equal(px('--layout-gutter-mobile'), 17);
  assert.equal(px('--layout-gutter-small'), 13);
  assert.match(css('base'), /\.container\s*\{[^}]*width: min\(var\(--container\), calc\(100% - 2 \* var\(--layout-gutter\)\)\)/);
  const responsive = css('responsive');
  for (const [width, name] of [[900, 'tablet'], [680, 'mobile'], [370, 'small']]) {
    assert.match(responsive, new RegExp(`@media \\(max-width: ${width}px\\) \\{\\s*(?:html\\s*\\{[^}]*\\}\\s*)?:root\\s*\\{\\s*--layout-gutter: var\\(--layout-gutter-${name}\\);`));
  }
});

test('Hero, carousel và hộp thoại dùng token tại lớp cascade cuối', () => {
  const website = css('open-me-website');
  assert.match(website, /\.is-home \.open-me-hero \{[^}]*padding-block: var\(--layout-hero-space\)/);
  assert.match(website, /\.is-home \.open-me-hero \.mkt-hero__layout \{[^}]*gap: var\(--layout-hero-gap\)/);
  assert.match(website, /\.is-home \.open-me-hero \.mkt-actions \.btn \{[^}]*min-height: 48px;[^}]*border-radius: var\(--layout-radius-control\)/);
  assert.match(css('create-dialog'), /\.create-dialog \{[^}]*border-radius: 28px/);
  assert.match(css('featured-carousel'), /--featured-gap: var\(--layout-card-gap\)/);
  assert.match(css('featured-carousel'), /--featured-gap: var\(--layout-card-gap-mobile\)/);
  assert.match(css('marketing'), /--mkt-section-space: var\(--layout-section-space\)/);
});

test('Độ bo ảnh khớp card, bóng đổ hover dùng cùng token', () => {
  assert.equal(values.get('--layout-radius-card-inner'), 'calc(var(--layout-radius-card) - 1px)');
  assert.equal(px('--layout-radius-card'), 20);
  // Thẻ mẫu cũ trên trang chủ đã gỡ; ảnh trong card Studio và trình sửa vẫn dùng token bo góc/bóng đổ.
  for (const file of ['layout', 'studio-space', 'editor']) {
    assert.match(css(file), /border-radius: var\(--layout-radius-card-inner\)/);
  }
  assert.match(css('editor'), /box-shadow: var\(--layout-shadow-card-hover\)/);
});

test('CSS thay đổi được cache bust, không thêm phân nhánh layout VI/EN', () => {
  const html = read('web/index.html');
  for (const name of ['tokens', 'base', 'responsive', 'marketing', 'featured-carousel', 'marketing-immersive', 'open-me-website', 'open-me-system', 'brand-system']) {
    assert.match(html, new RegExp(`/css/${name}\\.css\\?v=\\d{8}(?:-[a-z0-9-]+)?"`), name);
    // Không cấm selector locale cũ ngoài phạm vi; token layout mới không phụ thuộc ngôn ngữ.
    assert.doesNotMatch(css(name), /(?:\[lang[^\]]*\]|:lang\([^)]*\))[^{}]*\{[^}]*--(?:layout|space)-/);
  }
});

test('Featured giữ khoảng đệm tối thiểu 24px từ tablet rộng, chung VI/EN', () => {
  assert.equal(px('--space-6'), 24);
  assert.match(css('marketing'), /@media \(min-width: 681px\) \{\s*\.is-home \.mkt-featured \{\s*padding-top: var\(--space-6\);/);
});

const html = read('web/index.html');
const brandCss = read('web/css/brand-system.css');
const staticServer = read('src/gateway/static.mjs');

test('Ba font đúng tên và đồng nhất trên giao diện VI/EN', () => {
  assert.match(tokens, /--font-display: "Bricolage Grotesque", var\(--canvas-font-display\);/);
  assert.match(tokens, /--font-body: "Be Vietnam Pro", var\(--canvas-font-body\);/);
  assert.match(tokens, /--font-serif: "Fraunces", var\(--canvas-font-serif\);/);
  assert.match(tokens, /--font-shell: var\(--font-body\);/);
  assert.match(tokens, /font-family: "Lora";/);
  assert.match(html, /<link id="app-fonts" rel="stylesheet"/);
  assert.match(html, /href="\/css\/app-fonts\.css\?v=20261126-typography"/);
  const fonts=read('web/css/app-fonts.css');
  assert.match(fonts,/font-family: 'Inter'/);assert.match(fonts,/font-family: 'Plus Jakarta Sans'/);
  assert.match(fonts,/font-weight: 400 800/);assert.match(fonts,/font-display: swap/);
  // Font tự host: CSP chỉ cho font và style từ chính trang, không gọi Google Fonts.
  assert.match(staticServer, /'content-security-policy': CONTENT_SECURITY_POLICY,/);
  assert.match(read('src/shared/csp.mjs'), /"style-src 'self' 'report-sample'",\s*"font-src 'self' data:"/);
  assert.doesNotMatch(fonts, /fonts\.(googleapis|gstatic)\.com/);
});

test('Font dùng ở trang chủ lẫn các vai trò khác và không phụ thuộc tải JS', () => {
  const meta = html.indexOf('<meta name="description"');
  const font = html.indexOf('id="app-fonts"');
  const script = html.indexOf('<script type="module" src="/js/app.js"');
  assert(meta >= 0 && font > meta && script > font);
  assert.match(brandCss, /\.site-header,\s*\.site-footer\s*\{\s*font-family: var\(--font-body\);/);
  assert.match(html, /href="\/css\/brand-system\.css\?v=20261127-type-scale"/);
});

test('CSS hoàn thiện được tách thành từng thuộc tính rõ ràng', () => {
  const lines = brandCss.split(/\r?\n/);
  assert(lines.length > 125);
  for (const [index, line] of lines.entries()) {
    // Mỗi dòng khai báo tối đa một dấu chấm phẩy; không minify nhiều thuộc tính.
    assert((line.match(/;/g) || []).length <= 1, `CSS line ${index + 1} contains multiple declarations`);
  }
  assert.match(brandCss, /--brand-text-muted: var\(--app-text-muted\);/);
  assert.match(tokens,/--app-text-muted: #[0-9a-f]{6};/);
  assert.match(brandCss, /--ui-text-lead/);
});

test('Chuyển động 3D theo progressive enhancement, có focus và reduced motion', () => {
  assert.match(brandCss, /\.role-workspace__link:hover \{[^}]*transform: translate3d\(0, -3px, 0\)/);
  assert.match(brandCss, /@media \(hover: hover\) and \(pointer: fine\) and \(prefers-reduced-motion: no-preference\)/);
  assert.match(brandCss, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(brandCss, /\.role-workspace__link:focus-visible/);
  assert.doesNotMatch(brandCss, /\.gift-runtime-stage\s*\{/);
});
