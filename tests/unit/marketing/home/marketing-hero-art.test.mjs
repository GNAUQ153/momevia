import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');
const css = read('web/css/open-me-website.css');

// Hero phong thư cũ (mkt-hero, mkt-stage, open-me-stack) đã gỡ khỏi trang chủ cùng CSS của nó.
test('CSS trang chủ được nạp kèm cache bust và không tải tài nguyên ngoài', () => {
  assert.doesNotMatch(css, /@import|url\(https?:/);
  assert.match(read('web/index.html'), /open-me-website\.css\?v=\d{8}(?:-[a-z0-9-]+)?"/);
});

test('CSS trang chủ không che tràn ngang ở cấp trang', () => {
  assert.doesNotMatch(css, /(?:html|body)\s*\{[^}]*overflow[^:]*:\s*(?:hidden|clip)/);
});
