import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { CAROUSEL_LIMIT, EXPLORE_PAGE_SIZE, cardTypeOptions, designSetsCarousel, designSetsGrid, explorePage } from '../../web/js/pages/design-sets.js';
import { CARD_TEMPLATES } from '../../web/js/shared/card-studio/index.js';
import { renderYearFrames } from '../../web/js/features/marketing/horizon.js';
import { occasions } from '../../web/js/features/marketing/season-theme.js';

test('Khám phá và trang chủ chỉ giới thiệu các bộ thiết kế Card Studio; mỗi bộ mở Studio với bộ đó', () => {
  for (const [html, templates] of [[designSetsGrid(), CARD_TEMPLATES], [explorePage(), CARD_TEMPLATES],
    [designSetsCarousel(), CARD_TEMPLATES.slice(0, CAROUSEL_LIMIT)]]) {
    assert.equal((html.match(/<article class="design-set"[ >]/g) || []).length, templates.length);
    for (const template of templates) assert.match(html, new RegExp(`href="/design/new\\?selectedSet=${template.id}"`));
    assert.doesNotMatch(html, /template-card|\/template\/|\/create\//);
  }
  const home = fs.readFileSync(new URL('../../web/js/pages/home.js', import.meta.url), 'utf8');
  assert.doesNotMatch(home, /home-featured-gifts|designSetsCarousel/);
  assert.equal(CAROUSEL_LIMIT, 10);
  assert.equal(EXPLORE_PAGE_SIZE, 9);
  const carousel = designSetsCarousel();
  assert.equal((carousel.match(/data-carousel-step="(-1|1)"/g) || []).length, 2);
  assert.doesNotMatch(carousel, /data-carousel-toggle/);
  assert(CARD_TEMPLATES.length <= CAROUSEL_LIMIT || (carousel.match(/<article class="design-set"/g) || []).length === CAROUSEL_LIMIT);
});

test('Khám phá dựng mặt thiệp cả khi mẫu có ảnh bìa riêng', () => {
  const [template] = CARD_TEMPLATES;
  const templates = [{ ...template, cover: { src: '/cover.webp' } }];
  const explore = explorePage(templates);
  assert.ok(explore.includes(`data-design-set-art="${template.id}"`));
  assert.doesNotMatch(explore, /design-set__cover/);
  for (const render of [designSetsCarousel, cardTypeOptions]) {
    assert.match(render(templates), /class="design-set__cover" src="\/cover\.webp"/);
  }
});

test('Bộ lọc giải thích tên phong cách mặc định và hiển thị tên do quản trị viên đặt', () => {
  const template = { ...CARD_TEMPLATES[0], topics: ['vintage', 'y2k'] };
  const topics = new Map([
    ['vintage', { name: { vi: 'Vintage' }, definition: { occasion: false } }],
    ['y2k', { name: { vi: 'Sắc tím ánh bạc' }, definition: { occasion: false } }],
  ]);
  const form = JSDOM.fragment(explorePage([template], topics)).querySelector('[data-design-filters]');
  const label = value => form.querySelector(`input[value="${value}"]`).nextElementSibling.textContent;
  assert.equal(label('vintage'), 'Hoài cổ (Vintage)');
  assert.equal(label('y2k'), 'Sắc tím ánh bạc');
});

test('Each calendar link opens its own editable design with the intended mode', () => {
  const html = renderYearFrames(new Date('2026-12-05T12:00:00Z'));
  for (const occasion of occasions) {
    assert.ok(html.includes(`href="/design/new?selectedSet=${occasion.template}&amp;type=${occasion.type ?? 'greeting'}"`));
  }
});

