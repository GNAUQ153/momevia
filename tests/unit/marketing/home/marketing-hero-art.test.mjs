import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');
const css = read('web/css/open-me-website.css');

test('Thiết bị thiếu WebGL vẫn hiện bìa thiệp từ thư viện mẫu', () => {
  const moments = read('web/css/moments.css');
  assert.match(moments, /\[data-envelope-renderer="preview"\] \.mkt-hero__cover \{[^}]*visibility: visible;/);
  assert.doesNotMatch(moments, /mkt-stage__envelope|mkt-hero__paper/);
  assert.doesNotMatch(css, /@import|url\(https?:/);
  assert.match(read('web/index.html'), /open-me-website\.css\?v=\d{8}(?:-[a-z0-9-]+)?"/);
});

test('Ẩn nhãn trang trí tại cột hẹp, bỏ transform và transition trong reduced motion', () => {
  assert.match(css, /@media \(max-width: 520px\), \(min-width: 768px\) and \(max-width: 1100px\) \{[^}]*\.mkt-stage__reply \{\s*display: none;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\.mkt-hero__cover:hover \{\s*transform: none;\s*transition: none;/);
  assert.match(css, /\.mkt-hero__cover \[data-exiting\] \{\s*transform: none;\s*transition: none;/);
});

test('Mesh trang trí dùng token màu, không chặn thao tác và không tải tài nguyên ngoài', () => {
  const layer = css.match(/\.is-home \.open-me-stack \.mkt-stage__atmosphere::before \{([^}]+)\}/)?.[1];
  assert(layer);
  assert.equal((layer.match(/radial-gradient\(/g) || []).length, 3);
  for (const name of ['peach', 'pink', 'primary-light']) assert(layer.includes(`var(--color-${name})`));
  assert.match(layer, /position: absolute;/);
  assert.match(layer, /pointer-events: none;/);
  assert.doesNotMatch(layer, /url\(|@import/);
});

test('Mesh chỉ chuyển động một lượt ngắn trên màn hình lớn có con trỏ chính xác', () => {
  assert.match(css, /@media \(min-width: 900px\) and \(hover: hover\) and \(pointer: fine\) and \(prefers-reduced-motion: no-preference\) \{\s*\.is-home \.open-me-stack \.mkt-stage__atmosphere::before \{\s*animation: momevia-hero-mesh 4400ms ease-in-out both;\s*animation-play-state: paused;/);
  assert.equal((css.match(/animation: momevia-hero-mesh/g) || []).length, 1);
  assert.match(css, /@keyframes momevia-hero-mesh \{\s*0%, 100% \{\s*transform: none;\s*opacity: \.48;/);
});

test('One foreground cover has a fixed artboard and a bounded teaser stage', () => {
  const block = css.match(/\.is-home \.open-me-stack\s*\{([^}]+)\}/);
  assert.ok(block, 'Artwork có vùng bố cục riêng');
  assert.match(block[1], /min-height:\s*0/);
});

test('CSS trang chủ không che tràn ngang ở cấp trang', () => {
  assert.doesNotMatch(css, /(?:html|body)\s*\{[^}]*overflow[^:]*:\s*(?:hidden|clip)/);
});
