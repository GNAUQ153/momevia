import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHomeViews } from '../../web/js/pages/home.js';
import { mountHomeChoices } from '../../web/js/features/marketing/home-choices.js';

function fixture() {
  const triggers = [new EventTarget(), new EventTarget()];
  const opened = [];
  const state = { closed: 0 };
  const dispose = mountHomeChoices({ querySelectorAll: () => triggers }, {
    open: source => opened.push(source),
    close: () => { state.closed++; },
  });
  return { triggers, opened, state, dispose };
}

test('Hai CTA mở popup chọn loại dùng chung, ghi nhận đúng nút mở để trả focus', () => {
  const { triggers, opened, dispose } = fixture();
  triggers[0].dispatchEvent(new Event('click'));
  triggers[1].dispatchEvent(new Event('click'));
  assert.deepEqual(opened, triggers);
  dispose();
});

test('Dispose đóng popup và tháo listener của cả hai CTA', () => {
  const { triggers, opened, state, dispose } = fixture();
  triggers[1].dispatchEvent(new Event('click'));
  dispose();
  assert.equal(state.closed, 1);
  triggers.forEach(trigger => trigger.dispatchEvent(new Event('click')));
  assert.equal(opened.length, 1);
});

test('Homepage retains the hero and closing create actions', () => {
  const html = createHomeViews({ state: { templates: [] }, buttonLink: (url, label) => `<a href="${url}">${label}</a>`, templateCard: () => '' }).home();
  assert.doesNotMatch(html, /data-home-create-after-demo/);
  assert.equal((html.match(/data-home-create aria-haspopup="dialog"/g) || []).length, 2);
  for (const lang of ['vi', 'en']) {
    const locale = JSON.parse(readFileSync(new URL(`../../web/assets/locales/${lang}.json`, import.meta.url), 'utf8'));
    assert(locale['home.landing.create'].trim());
    assert(locale['home.landing.closingAction'].trim());
  }
});
