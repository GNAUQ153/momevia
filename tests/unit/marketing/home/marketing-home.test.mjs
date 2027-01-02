import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHomeViews } from '../../../../web/js/pages/home.js';
import { setImmediate as settle } from 'node:timers/promises';
import { HOME_CREATE_WAIT_MS, mountHomeChoices } from '../../../../web/js/features/marketing/home-choices.js';
import { t } from '../../../../web/js/core/i18n.js';

function render() {
  return createHomeViews({
    state: { templates: [] },
    buttonLink: (url, label) => '<a href="' + url + '" data-link>' + label + '</a>',
  }).home();
}

const css = readFileSync(new URL('../../../../web/css/marketing.css', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../../../web/index.html', import.meta.url), 'utf8');

test('Trang chủ giới thiệu lợi ích thật, có CTA và FAQ dùng HTML native', () => {
  const html = render();
  assert.match(html, /href="\/explore"/);
  // Bảng giá đã gỡ: trang chủ không còn dẫn tới /pricing.
  assert.doesNotMatch(html, /href="\/pricing"/);
  assert.doesNotMatch(html, /data-mkt-journey|data-mkt-step=|data-mkt-panel=|data-mkt-gift-toggle|data-home-create-after-demo/);
  assert.match(html, /id="how-it-works"/);
  assert.match(html, /aria-labelledby="home-guide"/);
  assert.doesNotMatch(html, /landing-guide__note/);
  assert.match(html, /<section class="mkt-section mkt-faq" id="home-faq" aria-labelledby="mkt-faq-title">/);
  assert.match(html, /<details class="mkt-faq__item">/);
  // Hero Tết 2027 thay tiêu đề cũ; tiêu đề xuống dòng giữa hai vế.
  assert.match(html, /<h1 id="home-title">(?:<!--[^>]*-->)?Trao gửi lời chúc\s+Gắn kết yêu thương/);
  assert(html.includes(t('home.tet.title')));
  assert.match(html, /href="\/explore" data-link data-home-explore/);
});

test('Không dựng số liệu hay đánh giá giả và không dùng emoji trong content', () => {
  const html = render();
  assert.doesNotMatch(html, /\b\d+(?:[.,]\d+)?\+?\s*(?:khách hàng|người dùng|lượt dùng|đánh giá)\b/i);
  assert.doesNotMatch(html, /[\p{Extended_Pictographic}]/u);
});

test('CSS marketing chia file và hỗ trợ responsive, keyboard, giảm chuyển động', () => {
  assert.match(page, /\/css\/marketing\.css/);
  assert(page.indexOf('marketing.css') > page.indexOf('studio-space.css'));
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /Lucide \(ISC\)/);
  // Các thuộc tính CSS mới đặt riêng từng dòng; không nén nhiều khai báo trong một dòng.
  for (const [filename, source] of [['marketing.css', css]]) {
    const bad = source.split('\n').filter(line => (line.match(/;\s*\S+\s*:/g) || []).length > 0);
    assert.deepEqual(bad, [], `${filename} chứa nhiều khai báo CSS trên một dòng`);
  }
});

function fixture({ isAdmin } = {}) {
  // Nút ở hero mang sẵn bộ thiệp Tết; nút cuối trang để popup tự chọn.
  const triggers = [
    Object.assign(new EventTarget(), { dataset: { homeCreateSet: 'tet-homecoming' } }),
    Object.assign(new EventTarget(), { dataset: {} }),
  ];
  const opened = [];
  const sets = [];
  const state = { closed: 0 };
  const dispose = mountHomeChoices({ querySelectorAll: () => triggers }, {
    isAdmin,
    open: (source, set) => {
      opened.push(source);
      sets.push(set);
    },
    close: () => { state.closed++; },
  });
  return { triggers, opened, sets, state, dispose };
}

test('Hai CTA mở popup chọn loại dùng chung, ghi nhận đúng nút mở để trả focus', () => {
  const { triggers, opened, sets, dispose } = fixture();
  triggers[0].dispatchEvent(new Event('click'));
  triggers[1].dispatchEvent(new Event('click'));
  assert.deepEqual(opened, triggers);
  assert.deepEqual(sets, ['tet-homecoming', null]);
  dispose();
});

test('Admin uses the blank template route from the seasonal CTA', () => {
  const { triggers, opened, sets, dispose } = fixture({ isAdmin: () => true });
  triggers[0].dispatchEvent(new Event('click'));
  assert.deepEqual(opened, [triggers[0]]);
  assert.deepEqual(sets, [null]);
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

test('SSR create buttons stay disabled until session identity is ready', async () => {
  const ready = Promise.withResolvers();
  const trigger = Object.assign(new EventTarget(), { dataset: {}, disabled: true });
  const dispose = mountHomeChoices({ querySelectorAll: () => [trigger] }, { ready: ready.promise, close: () => {} });
  assert.equal(trigger.disabled, true);
  ready.resolve();
  await settle();
  assert.equal(trigger.disabled, false);
  dispose();
});

test('Create buttons do not wait for a slow or failed session check', async () => {
  assert(HOME_CREATE_WAIT_MS <= 3000);
  const slow = Object.assign(new EventTarget(), { dataset: {}, disabled: true });
  const disposeSlow = mountHomeChoices({ querySelectorAll: () => [slow] }, { ready: new Promise(() => {}), wait: 20, close: () => {} });
  assert.equal(slow.disabled, true);
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(slow.disabled, false);
  disposeSlow();
  const failed = Object.assign(new EventTarget(), { dataset: {}, disabled: true });
  const disposeFailed = mountHomeChoices({ querySelectorAll: () => [failed] }, { ready: Promise.reject(new Error('offline')), close: () => {} });
  await settle();
  assert.equal(failed.disabled, false);
  disposeFailed();
});

test('Homepage exposes create actions in the hero, demo, guide and closing', () => {
  const html = render();
  for (const id of ['home-interactive-title', 'home-guide', 'home-closing']) {
    const section = html.split('aria-labelledby="' + id + '"')[1]?.split('</section>')[0];
    assert.match(section ?? '', /<button[^>]*data-home-create[^>]*aria-haspopup="dialog"/);
  }
  assert.match(html, /<button[^>]*data-home-create-set="tet-homecoming"[^>]*aria-haspopup="dialog"/);
  for (const lang of ['vi', 'en']) {
    const locale = JSON.parse(readFileSync(new URL(`../../../../web/assets/locales/${lang}.json`, import.meta.url), 'utf8'));
    assert(locale['home.landing.create'].trim());
    assert(locale['home.landing.closingAction'].trim());
  }
});
