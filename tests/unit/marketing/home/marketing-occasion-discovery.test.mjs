import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { CAROUSEL_LIMIT, EXPLORE_PAGE_SIZE, cardTypeOptions, designSetsCarousel, designSetsGrid, explorePage, mountDesignSetFilters } from '../../../../web/js/pages/design-sets.js';
import { CARD_TEMPLATES } from '../../../../web/js/shared/card-studio/index.js';
import { renderHorizonYear } from '../../../../web/js/features/marketing/horizon.js';
import { occasions, seasonCatalogUrl } from '../../../../web/js/features/marketing/season-theme.js';
import { createLayout } from '../../../../web/js/ui/layout.js';
import { createGuestDesign } from '../../../../web/js/features/card-studio/guest-design.js';
import { setPreviewSample } from '../../../../web/js/features/card-studio/preview.js';

test('Khám phá và trang chủ chỉ giới thiệu các bộ thiết kế Card Studio; mỗi bộ mở Studio với bộ đó', () => {
  for (const [html, templates] of [[designSetsGrid(), CARD_TEMPLATES], [explorePage(), CARD_TEMPLATES],
    [designSetsCarousel(), CARD_TEMPLATES.slice(0, CAROUSEL_LIMIT)]]) {
    assert.equal((html.match(/<article class="design-set"[ >]/g) || []).length, templates.length);
    for (const template of templates) assert.match(html, new RegExp(`href="/design/new\\?selectedSet=${template.id}"`));
    assert.doesNotMatch(html, /template-card|\/template\/|\/create\//);
  }
  const home = fs.readFileSync(new URL('../../../../web/js/shared/marketing/home-markup.js', import.meta.url), 'utf8');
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

test('Khám phá lọc theo tất cả lựa chọn và chỉ hiện chủ đề còn mẫu phù hợp', t => {
  const templates = [
    { id: 'grad', mode: 'invitation', topics: ['graduation'] },
    { id: 'grad-meetup', mode: 'invitation', topics: ['graduation', 'meetup'] },
    { id: 'ticket', mode: 'invitation', topics: ['meetup', 'y2k'] },
    { id: 'congrats', mode: 'greeting', topics: ['graduation', 'y2k'] },
  ];
  const { root: document, open, location } = discovery(t, templates);
  open('/explore?cardType=invitation&style=graduation%2Cy2k');
  const input = value => document.querySelector(`[data-design-filters] input[value="${value}"]`);
  const count = value => Number(input(value).parentElement.querySelector('.design-filter__count').textContent);
  const visible = () => [...document.querySelectorAll('.design-set:not([hidden]) [data-design-set-art]')]
    .map(node => node.dataset.designSetArt);

  assert.deepEqual(visible(), []);
  assert.equal(document.querySelector('[data-design-sets-empty]').hidden, false);
  assert.equal(count('greeting'), 1);
  assert.equal(input('y2k').parentElement.hidden, false);
  input('y2k').click();
  assert.deepEqual(visible(), ['grad', 'grad-meetup']);
  assert.equal(input('y2k').parentElement.hidden, true);
  assert.equal(count('meetup'), 1);
  input('meetup').click();
  assert.deepEqual(visible(), ['grad-meetup']);
  input('graduation').click();
  assert.equal(input('y2k').parentElement.hidden, false);
  assert.equal(count('y2k'), 1);
  input('y2k').click();
  assert.deepEqual(visible(), ['ticket']);
  assert.equal(new URL(location.href).searchParams.get('style'), 'meetup,y2k');
});

test('The card wall has one catalog action and keeps occasions outside the banner', () => {
  const { window } = new JSDOM(renderHorizonYear());
  const wall = window.document.querySelector('[data-hz-year]');
  assert.equal(wall.querySelectorAll('a, button, select, details').length, 1);
  assert.equal(wall.querySelector('a').getAttribute('href'), '/explore');
  assert.equal(wall.querySelector('[data-occasion]'), null);
  window.close();
});

function discovery(t, sets = CARD_TEMPLATES, topics) {
  const { window } = new JSDOM('<main></main>', { url: 'https://momevia.example/' });
  const { document, location, history } = window;
  const previous = { document: globalThis.document, location: globalThis.location, history: globalThis.history };
  Object.assign(globalThis, { document, location, history });
  t.after(() => {
    window.close();
    Object.assign(globalThis, previous);
  });
  const root = document.querySelector('main');
  const open = href => {
    history.replaceState(null, '', href);
    root.innerHTML = explorePage(sets, topics);
    mountDesignSetFilters(root);
  };
  const links = () => [...root.querySelectorAll('.design-set:not([hidden]) .design-set__use')]
    .map(link => new URL(link.href).searchParams);
  return { root, open, links, location };
}

test('Desktop and mobile occasion links open the right sets and keep the chosen mode through preview and creation', t => {
  const { root, open, links, location } = discovery(t);
  const header = {};
  createLayout({ state: { user: null }, header, footer: {} }).refreshNav();
  const nav = JSDOM.fragment(header.innerHTML);
  const urls = id => [...nav.querySelectorAll('#' + id + ' [data-nav-panel] a')].map(link => link.getAttribute('href'));
  const desktop = urls('nav-explore-menu');
  assert.equal(desktop.length, 14);
  assert.deepEqual(urls('mobile-explore-menu'), desktop);
  const expected = {
    birthday: ['y2k-starlight'], tet: ['tet-homecoming'], womensDay: ['march-bouquet'],
    teachersDay: ['teachers-keepsake'], newYear: ['new-year-ticket'], christmas: ['christmas-classic', 'christmas-snowglobe'],
  };
  const seen = new Set();
  for (const href of desktop) {
    open(href);
    const params = new URLSearchParams(location.search);
    const type = params.get('cardType'), style = params.get('style');
    const ids = links().map(link => link.get('selectedSet'));
    assert(ids.length > 0, href);
    if (expected[style]) assert.deepEqual(ids, expected[style]);
    seen.add(style);
    for (const link of links()) {
      const cardSet = link.get('selectedSet');
      assert.equal(link.get('type'), type);
      const draft = createGuestDesign({ id: crypto.randomUUID(), title: 'Test', cardMode: link.get('type'), cardSet });
      assert.equal(draft.document.cardStudio.mode, type);
      assert.equal(setPreviewSample(cardSet, type).document.cardStudio.mode, type);
      if (CARD_TEMPLATES.find(item => item.id === cardSet).mode !== type) {
        assert.match(root.querySelector('[data-design-sets-count]').textContent, /cùng dịp/);
        assert.equal(root.querySelector('[data-design-blank]:not([hidden])').getAttribute('href'), '/design/new?type=' + type);
      }
    }
  }
  for (const key of Object.keys(expected)) assert(seen.has(key), key);
  open('/explore?style=birthday&cardType=invitation');
  const adapted = mode => root.querySelector('input[value="' + mode + '"]').parentElement.querySelector('.design-filter__adapt');
  assert.equal(adapted('invitation').hidden, false);
  assert.equal(adapted('greeting').hidden, true);
  root.querySelector('input[value="y2k"]').click();
  assert.equal(links()[0].get('type'), 'invitation');
  root.querySelector('input[value="greeting"]').click();
  assert.equal(links()[0].get('type'), 'greeting');
  assert(root.querySelector('[data-design-blank]').hidden);
});

test('Public catalog takes precedence, including removed sets, new native designs and custom topic labels', t => {
  const item = (id, mode, topics) => ({ id, mode, topics, name: { vi: id }, description: { vi: id } });
  const sets = [item('custom', 'invitation', ['birthday']), item('y2k-starlight', 'greeting', ['birthday']),
    item('custom-tet', 'greeting', ['tet']), item('custom-classic', 'greeting', ['vintage'])];
  const topics = new Map([['tet', { name: { vi: 'Tết sum vầy' } }], ['birthday', {}], ['vintage', {}]]);
  const { root, open, links } = discovery(t, sets, topics);
  open('/explore?style=birthday&cardType=invitation');
  assert.deepEqual(links().map(link => link.get('selectedSet')), ['custom']);
  open('/explore?style=tet&cardType=greeting');
  assert.deepEqual(links().map(link => link.get('selectedSet')), ['custom-tet']);
  assert.equal(root.querySelector('input[value="tet"]').nextElementSibling.textContent, 'Tết sum vầy');
  open('/explore?style=vintage&cardType=greeting');
  assert.deepEqual(links().map(link => link.get('selectedSet')), ['custom-classic']);
  open('/explore?style=teachersDay&cardType=greeting');
  assert.deepEqual(links(), []);
  assert.equal(root.querySelector('[data-design-blank]:not([hidden])').getAttribute('href'), '/design/new?type=greeting');
});

test('Seasonal campaigns find the calendar set, including distinct March and October greetings', t => {
  const { open, links, location } = discovery(t);
  for (const { id, template } of occasions) {
    const season = id === 'vietnameseWomensDay' ? 'womensDay' : id;
    const date = new Date(id === 'vietnameseWomensDay' ? '2026-10-19' : '2026-03-08');
    open(seasonCatalogUrl(season, date));
    assert.equal(new URLSearchParams(location.search).get('style'), id);
    assert(links().some(link => link.get('selectedSet') === template));
  }
  assert.equal(seasonCatalogUrl('everyday'), '/explore');
});

