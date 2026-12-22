import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { studioCatalogDefaults } from '../../../../src/modules/studio-catalog/defaults.mjs';
import { mountOccasionCards } from '../../../../web/js/features/marketing/occasion-cards.js';
import { renderOccasions } from '../../../../web/js/features/marketing/occasions.js';

test('homepage occasions have no card links before the published catalog loads', () => {
  const html = renderOccasions();
  const items = html.match(/<li class="landing-occasions__item[^]*?<\/li>/g) ?? [];

  assert.equal(items.length, 6);
  for (const item of items) {
    assert.match(item, /class="landing-occasion__art" aria-hidden="true"><\/span>/);
    assert.doesNotMatch(item, /\/design\/new|<img\b/);
  }
});

test('homepage occasions render the published catalog documents and skip unavailable sets', { timeout: 5000 }, async t => {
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
  const sets = studioCatalogDefaults().filter(item => item.kind === 'set' && item.id !== 'birthday-cherry-cake')
    .map(item => ({ id: item.id, revision: item.publishedRevision, ...item.published }));
  const birthdayKeepsake = sets.find(set => set.id === 'birthday-photo-keepsake');
  birthdayKeepsake.name.vi = 'Kỷ niệm đã cập nhật';
  birthdayKeepsake.definition.bindings.recipientName.value = 'Người nhận mới';
  const ready = new Promise(resolve => {
    const observer = new window.MutationObserver(() => {
      if (window.document.querySelectorAll('[data-card-preview="ready"]').length === rows.length) {
        observer.disconnect();
        resolve();
      }
    });
    observer.observe(window.document.body, { subtree: true, attributes: true, attributeFilter: ['data-card-preview'] });
  });
  mountOccasionCards(window.document.body, controller.signal, Promise.resolve({ sets }));
  for (const row of rows) {
    row.querySelector('.landing-occasion').dispatchEvent(new window.Event('pointerover', { bubbles: true }));
  }
  await ready;

  for (const row of rows) {
    const { occasion } = row.dataset;
    assert.equal(row.querySelector('.landing-occasion__art').hasAttribute('aria-hidden'), false);
    const groups = [...row.querySelectorAll('.landing-occasion__side')];
    assert.deepEqual(groups.map(group => group.children.length), occasion === 'birthday' ? [4, 3] : [4, 4], occasion);
    const ids = [...row.querySelectorAll('.occasion-card')].map(card => {
      assert.ok(card.matches('a[data-link][aria-label]'), occasion);
      const url = new URL(card.getAttribute('href'), 'http://localhost');
      assert.equal(url.pathname, '/design/new');
      const id = url.searchParams.get('selectedSet');
      const set = sets.find(item => item.id === id);
      assert.ok(set, url.href);
      assert.equal(card.getAttribute('aria-label'), set.name.vi);
      assert.equal(card.firstElementChild.getAttribute('aria-hidden'), 'true');
      const frames = [...card.querySelectorAll('.cs-el--image')];
      assert.ok(frames.length, occasion);
      for (const frame of frames) {
        const src = frame.querySelector('img')?.getAttribute('src');
        assert.ok(src && existsSync(new URL('../../../../web' + src, import.meta.url)), src ?? occasion);
      }
      assert.equal(card.querySelectorAll('.cs-el--sticker:empty').length, 0, occasion);
      return id;
    });
    assert.equal(new Set(ids).size, ids.length, occasion);
  }
  const keepsake = rows[0].querySelector('[aria-label="Kỷ niệm đã cập nhật"]');
  assert.match(keepsake.textContent, /Người nhận mới/);
  assert.equal(rows[0].querySelector('[href*="birthday-cherry-cake"]'), null);
});
