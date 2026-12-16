import test from 'node:test';
import assert from 'node:assert/strict';
import { createHomeViews } from '../../web/js/pages/home.js';

// Quà mẫu trong khối hành trình đã gỡ cùng journey.js và khoá home.journey.gift.*.
test('Homepage omits the gift demo', () => {
  const html = createHomeViews({ state: { templates: [] }, buttonLink: (url, label) => `<a href="${url}">${label}</a>`, templateCard: () => '' }).home();
  assert.doesNotMatch(html, /data-mkt-gift-toggle|data-mkt-journey-scene/);
});
