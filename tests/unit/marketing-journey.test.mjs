import test from 'node:test';
import assert from 'node:assert/strict';
import { createHomeViews } from '../../web/js/pages/home.js';

// Khối hành trình, journey.js và khoá ngôn ngữ home.journey.* đã gỡ (đợt dọn 2a và 3).
const html = createHomeViews({
  state: { templates: [] },
  buttonLink: (url, content) => `<a href="${url}" data-link>${content}</a>`,
  templateCard: () => '',
}).home();

test('Homepage omits the journey', () => {
  assert.doesNotMatch(html, /data-mkt-journey|data-mkt-step=|data-mkt-panel=/);
  assert.doesNotMatch(html, /[\p{Extended_Pictographic}]/u);
});
