import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHomeViews } from '../../web/js/pages/home.js';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const css = read('web/css/marketing-journey.css');
const html = createHomeViews({
  state: { templates: [] },
  buttonLink: (url, label) => `<a href="${url}" data-link>${label}</a>`,
  templateCard: () => '',
}).home();

test('Homepage omits the journey showcase', () => {
  assert.doesNotMatch(html, /data-mkt-journey|data-mkt-step=|data-mkt-panel=/);
});

test('Danh sách các bước có trạng thái rõ ràng, chỉ báo tiến độ và rail mobile', () => {
  assert.match(css, /grid-template-areas: "symbol label index"/);
  assert.match(css, /@media \(max-width: 500px\) \{[\s\S]*?grid-auto-flow: column;[\s\S]*?overflow-x: auto;/);
  assert.match(css, /box-shadow: inset 0 0 0 1px var\(--mkt-action\)/);
});

test('Hover giới hạn thiết bị và giảm chuyển động, hướng dẫn có VI/EN', () => {
  assert.match(css, /@media \(min-width: 901px\) and \(hover: hover\) and \(pointer: fine\) and \(prefers-reduced-motion: no-preference\)/);
  for (const lang of ['vi', 'en']) {
    const locale = JSON.parse(read(`web/assets/locales/${lang}.json`));
    assert(locale['home.journey.keyboardHint']?.length > 20);
  }
  assert.match(read('web/index.html'), /marketing-journey\.css\?v=20261129-journey-demo/);
});
