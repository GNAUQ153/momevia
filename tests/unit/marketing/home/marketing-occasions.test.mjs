import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { mountOccasionCards } from '../../../../web/js/features/marketing/occasion-cards.js';
import { renderOccasions } from '../../../../web/js/features/marketing/occasions.js';
import { cardTemplate } from '../../../../web/js/shared/card-studio/index.js';

test('homepage occasion previews show eight card faces split evenly on each side', () => {
  const html = renderOccasions();
  const items = html.match(/<li class="landing-occasions__item[^]*?<\/li>/g) ?? [];

  assert.equal(items.length, 6);
  for (const item of items) {
    assert.equal((item.match(/class="landing-occasion-card landing-occasion-card--/g) ?? []).length, 8);
    assert.equal((item.match(/class="landing-occasion__side"/g) ?? []).length, 2);
    const groups = item.split('class="landing-occasion__side"').slice(1);
    assert.deepEqual(groups.map(group => (group.match(/class="landing-occasion-card landing-occasion-card--/g) ?? []).length), [4, 4]);
    assert.doesNotMatch(item, /<img\b/);
  }
});

test('homepage occasions render eight distinct card layouts per group with unique frame images across groups', { timeout: 5000 }, async t => {
  const { window } = new JSDOM(renderOccasions());
  const controller = new window.AbortController();
  const previous = { document: globalThis.document, matchMedia: globalThis.matchMedia };
  Object.assign(globalThis, { document: window.document, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  t.after(() => {
    controller.abort();
    window.close();
    Object.assign(globalThis, previous);
  });
  const rows = [...window.document.querySelectorAll('.landing-occasions__item')];
  const ready = new Promise(resolve => {
    const observer = new window.MutationObserver(() => {
      if (window.document.querySelectorAll('[data-card-preview="ready"]').length === rows.length) {
        observer.disconnect();
        resolve();
      }
    });
    observer.observe(window.document.body, { subtree: true, attributes: true, attributeFilter: ['data-card-preview'] });
  });
  mountOccasionCards(window.document.body, controller.signal);
  for (const row of rows) {
    row.querySelector('.landing-occasion').dispatchEvent(new window.Event('pointerover', { bubbles: true }));
  }
  await ready;

  const usedPhotos = new Set();
  for (const row of rows) {
    const { occasion } = row.dataset;
    assert.equal(row.querySelector('.landing-occasion__art').hasAttribute('aria-hidden'), false);
    const groups = [...row.querySelectorAll('.landing-occasion__side')];
    assert.deepEqual(groups.map(group => group.children.length), [4, 4], occasion);
    const layouts = [...row.querySelectorAll('.occasion-card')].map(card => {
      assert.ok(card.matches('a[data-link][aria-label]'), occasion);
      const url = new URL(card.getAttribute('href'), 'http://localhost');
      assert.equal(url.pathname, '/design/new');
      assert.ok(cardTemplate(url.searchParams.get('selectedSet')), url.href);
      assert.equal(card.firstElementChild.getAttribute('aria-hidden'), 'true');
      const frames = [...card.querySelectorAll('.cs-el--image')];
      assert.ok(frames.length, occasion);
      for (const frame of frames) {
        const src = frame.querySelector('img')?.getAttribute('src');
        assert.ok(src && existsSync(new URL('../../../../web' + src, import.meta.url)), src ?? occasion);
        assert.ok(!usedPhotos.has(src), `${occasion} reuses ${src}`);
        usedPhotos.add(src);
      }
      assert.equal(card.querySelectorAll('.cs-el--sticker:empty').length, 0, occasion);
      return frames.map(frame => {
        const { left, top, width, height, transform } = frame.style;
        return [frame.firstElementChild.className, left, top, width, height, transform].join(' ');
      }).join('|');
    });
    assert.equal(new Set(layouts).size, 8, occasion);
  }
});
