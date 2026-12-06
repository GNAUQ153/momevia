import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAROUSEL_LIMIT, EXPLORE_PAGE_SIZE, designSetsCarousel, designSetsGrid, explorePage } from '../../web/js/pages/design-sets.js';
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

test('Each calendar link opens its own editable design with the intended mode', () => {
  const html = renderYearFrames(new Date('2026-12-05T12:00:00Z'));
  for (const occasion of occasions) {
    assert.ok(html.includes(`href="/design/new?selectedSet=${occasion.template}&amp;type=${occasion.type ?? 'greeting'}"`));
  }
});

