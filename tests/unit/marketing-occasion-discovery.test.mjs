import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAROUSEL_LIMIT, EXPLORE_PAGE_SIZE, designSetsCarousel, designSetsGrid, explorePage } from '../../web/js/pages/design-sets.js';
import { CARD_TEMPLATES } from '../../web/js/shared/card-studio/index.js';

test('Khám phá và trang chủ chỉ giới thiệu các bộ thiết kế Card Studio; mỗi bộ mở Studio với bộ đó', () => {
  for (const html of [designSetsGrid(), explorePage(), designSetsCarousel()]) {
    assert.equal((html.match(/<article class="design-set"[ >]/g) || []).length, CARD_TEMPLATES.length);
    for (const template of CARD_TEMPLATES) assert.match(html, new RegExp(`href="/design/new\\?selectedSet=${template.id}"`));
    assert.doesNotMatch(html, /template-card|\/template\/|\/create\//);
  }
  const home = fs.readFileSync(new URL('../../web/js/pages/home.js', import.meta.url), 'utf8');
  // Trang chủ: băng chuyền một hàng (tối đa 10 bộ) xoay vòng, chỉ có nút ‹ › ở hai đầu.
  assert.match(home, /<div id="home-featured-gifts">\$\{designSetsCarousel\(\)\}<\/div>/);
  assert.equal(CAROUSEL_LIMIT, 10);
  assert.equal(EXPLORE_PAGE_SIZE, 9);
  const carousel = designSetsCarousel();
  assert.equal((carousel.match(/data-carousel-step="(-1|1)"/g) || []).length, 2);
  assert.doesNotMatch(carousel, /data-carousel-toggle/);
  assert(CARD_TEMPLATES.length <= CAROUSEL_LIMIT || (carousel.match(/<article class="design-set"/g) || []).length === CAROUSEL_LIMIT);
});

