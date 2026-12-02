import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { designSetsGrid, explorePage } from '../../web/js/pages/design-sets.js';
import { CARD_TEMPLATES } from '../../web/js/shared/card-studio/index.js';

test('Khám phá và trang chủ chỉ giới thiệu các bộ thiết kế Card Studio; mỗi bộ mở Studio với bộ đó', () => {
  for (const html of [designSetsGrid(), explorePage()]) {
    assert.equal((html.match(/<article class="design-set"[ >]/g) || []).length, CARD_TEMPLATES.length);
    for (const template of CARD_TEMPLATES) assert.match(html, new RegExp(`href="/design/new\\?selectedSet=${template.id}"`));
    assert.doesNotMatch(html, /template-card|\/template\/|\/create\//);
  }
  const home = fs.readFileSync(new URL('../../web/js/pages/home.js', import.meta.url), 'utf8');
  assert.match(home, /<div id="home-featured-gifts">\$\{designSetsGrid\(\)\}<\/div>/);
});

