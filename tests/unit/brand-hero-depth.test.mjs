import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const css = read('web/css/open-me-website.css');

test('Thiết bị thiếu WebGL vẫn hiện bìa thiệp từ thư viện mẫu', () => {
  const moments = read('web/css/moments.css');
  assert.match(moments, /\[data-envelope-renderer="preview"\] \.mkt-hero__cover \{[^}]*visibility: visible;/);
  assert.doesNotMatch(moments, /mkt-stage__envelope|mkt-hero__paper/);
  assert.doesNotMatch(css, /@import|url\(https?:/);
  assert.match(read('web/index.html'), /open-me-website\.css\?v=20261130-catalog-hero-three/);
});

test('Ẩn nhãn trang trí tại cột hẹp, bỏ transform và transition trong reduced motion', () => {
  assert.match(css, /@media \(max-width: 520px\), \(min-width: 768px\) and \(max-width: 1100px\) \{[^}]*\.mkt-stage__reply \{\s*display: none;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^}]*\.mkt-hero__cover:hover \{\s*transform: none;\s*transition: none;/);
  assert.match(css, /\.mkt-hero__cover \[data-exiting\] \{\s*transform: none;\s*transition: none;/);
});
