import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { buildPanel } from '../../../../web/js/features/card-studio/studio/panels/panels.js';

test('sticker uploads outside items are visible only to admins', () => {
  const dom = new JSDOM('<!doctype html>');
  const previous = globalThis.document;
  globalThis.document = dom.window.document;
  try {
    const makeApi = admin => ({
      canUploadDesignMedia: admin, openStickerLibraryUpload: admin ? () => {} : null,
      catalogStickers: [], catalogTopics: [], state: {},
      cardPlan: () => null, planLocked: () => false,
      design: () => ({ items: {} }),
      enclosedStickerKey: () => null,
      resourceOptions: (_type, choices) => choices,
    });
    const files = (tab, admin) => buildPanel(tab, makeApi(admin)).nodes
      .flatMap(node => [...node.querySelectorAll('input[type=file]')]).length;
    assert.equal(files('card-stickers', false), 0);
    assert.equal(files('card-stickers', true), 1);
    assert.equal(files('envelope-stickers', false), 0);
    assert.equal(files('stickers', false), 1);
    assert.equal(files('decor', false), 1);
    assert.equal(files('music', false), 1);
    assert.equal(files('music', true), 1);
  } finally {
    globalThis.document = previous;
    dom.window.close();
  }
});
