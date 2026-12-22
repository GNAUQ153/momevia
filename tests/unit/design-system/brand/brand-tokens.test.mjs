import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = name => fs.readFileSync(new URL(`../../../../${name}`, import.meta.url), 'utf8');
const tokens = read('web/css/tokens.css');
const palette = Object.fromEntries([...tokens.matchAll(/^\s*(--color-[\w-]+): (#[\da-f]{6});$/gmi)].map(([, name, value]) => [name.slice(8), value]));

// Công thức độ tương phản WCAG cho hai màu sRGB đục, không thay thế nghiệm thu gradient thật.
function luminance(hex) {
  assert.match(hex || '', /^#[a-f\d]{6}$/i);
  const channels = hex.slice(1).match(/../g).map(value => Number.parseInt(value, 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(foreground, background, colors = palette) {
  const a = luminance(colors[foreground]);
  const b = luminance(colors[background]);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('Chữ, trạng thái và viền điều khiển đủ tương phản trên các nền tối', () => {
  const dark = Object.fromEntries([...read('web/css/color-mode.css').matchAll(/^\s*--mode-([\w-]+): (#[\da-f]{6});$/gmi)]
    .map(([, name, value]) => [name, value]));
  for (const bg of ['page', 'panel', 'raised']) {
    for (const fg of ['text', 'muted', 'link', 'pink', 'success', 'warning', 'error', 'edge']) {
      const ratio = contrast(fg, bg, dark);
      assert(ratio >= (fg === 'edge' ? 3 : 4.5), `${fg}/${bg}: ${ratio.toFixed(2)}`);
    }
  }
});

test('Chữ thường và màu CTA đạt 4.5:1 trên các nền đục đã chọn', () => {
  const pairs = [
    ...['white', 'page', 'lavender', 'pink-soft', 'peach-soft', 'pink', 'peach'].map(bg => ['ink', bg]),
    ...['white', 'page', 'lavender', 'pink-soft', 'peach-soft'].map(bg => ['muted', bg]),
    ...['primary', 'primary-hover', 'primary-light'].map(bg => ['on-primary', bg]),
    ['primary-hover', 'lavender'], ['primary-hover', 'white'], ['primary', 'white'],
    ['primary', 'lavender'], ['primary', 'pink-soft'], ['primary', 'peach-soft'],
    ['success', 'success-soft'], ['warning', 'warning-soft'], ['error', 'error-soft'], ['info', 'info-soft'],
  ];
  for (const [fg, bg] of pairs) assert(contrast(fg, bg) >= 4.5, `${fg}/${bg}: ${contrast(fg, bg).toFixed(2)}`);
});

test('Viền điều khiển và focus đạt 3:1 trên nền sáng đã chọn', () => {
  for (const fg of ['control-border', 'focus']) {
    for (const bg of ['white', 'page', 'lavender', 'pink-soft', 'peach-soft']) {
      assert(contrast(fg, bg) >= 3, `${fg}/${bg}: ${contrast(fg, bg).toFixed(2)}`);
    }
  }
});

test('Không đổi màu hành động cũ hoặc màu nền ứng dụng', () => {
  assert.equal(palette.primary, '#5939d0');
  assert.equal(palette['primary-hover'], '#4327a8');
  assert.equal(palette.success, '#167957');
  assert.equal(palette.error, '#ba3053');
  assert.match(tokens, /--app-text: #222137;/);
  assert.match(tokens, /--app-page: #faf8f2;/);
  assert.match(tokens, /--app-accent: var\(--color-primary\);/);
});

test('Marketing dùng cùng token ở cả stylesheet thường và immersive', () => {
  const marketing = read('web/css/marketing.css');
  const immersive = read('web/css/marketing-immersive.css');
  assert.match(marketing, /--mkt-ink: var\(--color-ink\)/);
  assert.match(marketing, /background: var\(--color-gradient-action\)/);
  for (const css of [marketing, immersive]) assert.match(css, /background: var\(--color-gradient-hero\)/);
  for (const css of [marketing, immersive]) {
    assert.doesNotMatch(css, /:lang\(|\[lang[=|]/);
  }
});

test('Lớp cascade cuối không ghi đè CTA về màu vàng cũ', () => {
  const website = read('web/css/open-me-website.css');
  const system = read('web/css/open-me-system.css');
  assert.match(website, /\.is-home \.open-me-hero \{[^}]*background: var\(--color-gradient-hero\)/);
  assert.doesNotMatch(website, /--mkt-ink: var\(--open-me-ink/);
  assert.match(system, /\.is-home \.open-me-hero \.btn\.mkt-primary \{[^}]*background: var\(--color-gradient-action\)/);
  assert.match(system, /\.is-home \.btn\.mkt-secondary \{[^}]*border-color: var\(--color-control-border\)/);
});

const css = name => read(`web/css/${name}.css`);
const styles = ['marketing', 'marketing-immersive', 'open-me-website'];
const token = name => tokens.match(new RegExp(`^\\s*--type-${name}: ([^;]+);`, 'm'))?.[1];

// Đánh giá công thức clamp tại các viewport, không thay thế computed style của trình duyệt.
function size(name, width, rem = 16) {
  let value = token(name),depth=0,alias;
  while((alias=/^var\((--[\w-]+)\)$/.exec(value))){
    assert(++depth<10,'Typography aliases must not cycle');
    value=tokens.match(new RegExp(`^\\s*${alias[1]}: ([^;]+);`,'m'))?.[1];
  }
  const match = /^clamp\(([\d.]+)rem, ([\d.]+)rem \+ ([\d.]+)vw, ([\d.]+)rem\)$/.exec(value);
  assert(match, name);
  const [, min, base, fluid, max] = match.map(Number);
  return Math.min(max * rem, Math.max(min * rem, base * rem + fluid * width / 100));
}

test('Thang chữ fluid có giới hạn, phân cấp và không giảm khi viewport rộng hơn', () => {
  const names = ['display', 'h1', 'h2', 'h3', 'card','body','small','caption'];
  for (const name of names) {
    let previous = 0;
    for (const width of [320, 390, 680, 768, 1024, 1440, 1920]) {
      const value = size(name, width);
      assert(value >= previous, name);
      previous = value;
    }
  }
  for (const width of [320, 390, 768, 1440, 1920]) {
    const values = names.map(name => size(name, width));
    assert(values.every((v, i) => i === 0 || values[i - 1] >= v));
  }
  assert.equal(size('display', 320), 36);
  assert.equal(size('display', 1920), 72);
  assert.equal(size('body',320),15);assert.equal(size('body',1920),16);
  assert.equal(size('small',320),13);assert.equal(size('small',1920),14);
  assert.equal(size('caption',320),12);assert.equal(size('caption',1920),13);
});

test('Cỡ chữ tương đối tăng khi người dùng đổi font mặc định', () => {
  for (const name of ['display', 'h1', 'h2', 'h3', 'card', 'lead','body','small','caption']) {
    for (const width of [320, 768, 1440]) assert(size(name, width, 32) > size(name, width, 16));
  }
  assert.equal(token('line-display'), '1.2');
  assert.equal(token('line-heading'), '1.3');
  assert.equal(token('line-body'), '1.65');
});

test('Mọi khai báo cỡ chữ Hero tại các breakpoint dùng chung token', () => {
  let rules = 0;
  for (const name of styles) {
    for (const [block] of css(name).matchAll(/\.is-home \.(?:mkt-hero|open-me-hero) h1\s*\{[^{}]*\}/g)) {
      if (!block.includes('font-size:')) continue;
      rules++;
      assert.match(block, /font-size: var\(--type-display\);/);
    }
  }
  // marketing-mobile.css (2 quy tắc Hero) đã gỡ ở đợt dọn CSS 2a.
  assert(rules >= 7);
  assert.match(css('open-me-website'), /\.is-home \.open-me-hero h1 \{[^}]*overflow-wrap: anywhere;[^}]*line-height: var\(--type-line-display\)/);
});

test('Marketing dùng cùng thang chữ; không đổi token Canvas', () => {
  assert.match(css('brand-system'), /\.is-home \.mkt-journey__heading p \{[^}]*var\(--type-lead\)/);
  assert.match(tokens, /\.editor-artboard,\s*\.gift-runtime-stage \{\s*--font-display: var\(--canvas-font-display\)/);
  assert.doesNotMatch(tokens.split('.editor-artboard,')[1], /--type-/);
});

test('CSS mới được tải theo cùng thứ tự và không có thang chữ riêng theo locale', () => {
  const html = read('web/index.html');
  for (const name of ['tokens', ...styles, 'brand-system']) {
    assert.match(html, new RegExp(`/css/${name}\\.css\\?v=\\d{8}(?:-[a-z0-9-]+)?"`), name);
    assert.doesNotMatch(css(name), /(?:\[lang[^\]]*\]|:lang\([^)]*\))[^{}]*\{[^}]*var\(--type-/);
  }
});
