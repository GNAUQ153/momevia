import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHomeViews } from '../../web/js/pages/home.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const vi = JSON.parse(read('../../web/assets/locales/vi.json'));
const en = JSON.parse(read('../../web/assets/locales/en.json'));
// Khối hành trình và module journey.js đã gỡ; khoá ngôn ngữ của năm bước còn giữ tới đợt dọn locale.
const journeySteps = ['create', 'share', 'open', 'reply', 'keep'];
const html = createHomeViews({
  state: { templates: [] },
  buttonLink: (url, content) => `<a href="${url}" data-link>${content}</a>`,
  templateCard: () => '',
}).home();

test('Homepage omits the journey and keeps locale data for its five steps', () => {
  assert.doesNotMatch(html, /data-mkt-journey|data-mkt-step=|data-mkt-panel=/);
  assert.doesNotMatch(html, /[\p{Extended_Pictographic}]/u);
  for (const id of journeySteps) {
    for (const key of [`home.journey.${id}.title`, `home.journey.${id}.body`]) {
      assert.equal(typeof vi[key], 'string', key);
      assert.equal(typeof en[key], 'string', key);
    }
  }
});
