import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHomeViews } from '../../web/js/pages/home.js';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

// Quà mẫu trong khối hành trình đã gỡ cùng journey.js; khoá ngôn ngữ còn giữ tới đợt dọn locale.
test('Homepage omits the gift demo and retains its locale data', () => {
  const html = createHomeViews({ state: { templates: [] }, buttonLink: (url, label) => `<a href="${url}">${label}</a>`, templateCard: () => '' }).home();
  assert.doesNotMatch(html, /data-mkt-gift-toggle|data-mkt-journey-scene/);
  for (const lang of ['vi', 'en']) {
    const locale = JSON.parse(read(`web/assets/locales/${lang}.json`));
    for (const key of ['open', 'close', 'message']) assert(locale[`home.journey.gift.${key}`]);
  }
});
