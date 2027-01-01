import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { cleanTemplate } from '../../../../src/modules/creator/works.mjs';
import { setLayoutFromDraft } from '../../../../src/modules/studio-catalog/set-layout.mjs';
import { createEditorStore } from '../../../../web/js/features/canvas-editor/store.js';
import { claimGuestDesign } from '../../../../web/js/features/card-studio/guest-design.js';
import { CardAmbience } from '../../../../web/js/features/card-studio/render/ambience.js';
import { applyCardResponseTheme, CardView } from '../../../../web/js/features/card-studio/render/card.js';
import { EnvelopeView } from '../../../../web/js/features/card-studio/render/envelope.js';
import { collapseLongReplies } from '../../../../web/js/features/gifts/inbox.js';
import { paperGeometry } from '../../../../web/js/features/card-studio/render/paper/paper-shape.js';
import { applyBackground, fitSurfaceImage } from '../../../../web/js/features/card-studio/render/paint.js';
import { assetIds, createDocument, duplicateDocument, publicDocument, validateDocument } from '../../../../web/js/shared/canvas/index.js';
import { cleanGiftLayout } from '../../../../web/js/shared/canvas/documents/clean-layout.js';
import {
  cardBackgroundEffect, clearBackgroundImageEffect, clearSurfaceImage, createCardDesign, pageViewCard, remapCardMedia,
} from '../../../../web/js/shared/card-studio/index.js';
import { flapSvg, pocketSvg } from '../../../../web/js/shared/card-studio/render/envelope-art.js';

function surfaces(studio) {
  return [studio.envelope, studio.liner, studio.background, studio.card, studio.pages[1].card, studio.items.paper.card];
}

function fixture(mode = 'invitation') {
  const doc = createDocument({ presetId: 'envelope-basic' });
  const studio = doc.cardStudio = createCardDesign({ mode });
  studio.pages = [{ id: 'main', title: '' }, { id: 'second', title: '', card: structuredClone(studio.card) }];
  studio.items.paper = { kind: 'paper', card: { ...structuredClone(studio.card), paperShape: 'heart' } };
  const ids = Array.from({ length: 7 }, () => randomUUID());
  doc.assets = ids.map(assetId => ({ assetId, kind: 'image' }));
  surfaces(studio).forEach((surface, i) => {
    Object.assign(surface, { assetId: ids[i], imageZoom: 1.5, imageOpacity: 65, focusX: .25, focusY: .7 });
  });
  studio.backgroundEffect = { assetId: ids[6], imageSize: 42, motion: 'float', kinds: ['snow'], intensity: 2 };
  return { doc: validateDocument(doc), ids };
}

function dom(t) {
  const instance = new JSDOM('<!doctype html>');
  const previous = globalThis.document;
  globalThis.document = instance.window.document;
  t.after(() => {
    globalThis.document = previous;
    instance.window.close();
  });
  return instance.window.document;
}

test('Reply form keeps the card shape and is placed inside that shape\'s safe area', t => {
  const document = dom(t);
  const respond = paperShape => {
    const page = document.createElement('section');
    page.className = 'cs-detail--response';
    page.append(Object.assign(document.createElement('form'), { className: 'reply-card' }));
    applyCardResponseTheme(page, { ...createCardDesign({ mode: 'greeting' }).card, paperShape, elements: [] }, null);
    return page;
  };
  const heart = respond('heart');
  assert.ok(heart.querySelector(':scope > .reply-card__paper').outerHTML.includes(paperGeometry({ paperShape: 'heart' }).path));
  assert.equal(heart.dataset.responseShape, 'heart');
  assert.deepEqual(['top', 'side', 'bottom', 'end'].map(side => heart.style.getPropertyValue(`--cs-response-safe-${side}`)), ['29.2%', '17%', '41.7%', '32.7%']);
  assert.ok(heart.hasAttribute('data-response-button-zone'));
  const circle = respond('circle');
  assert.equal(circle.style.getPropertyValue('--cs-response-safe-end'), '28%');
  assert.equal(circle.hasAttribute('data-response-button-zone'), false);
  const sheet = respond(undefined);
  assert.equal(sheet.dataset.responseShape, undefined);
  assert.equal(sheet.style.getPropertyValue('--cs-response-safe-top'), '');
});

test('Long replies in the sender inbox collapse behind a show-more toggle; short ones stay as they are', t => {
  const document = dom(t);
  const list = document.createElement('div');
  list.innerHTML = ['short', 'long'].map(kind => `<article class="reply-item"><div><p data-kind="${kind}">x</p></div></article>`).join('');
  for (const body of list.querySelectorAll('p')) {
    Object.defineProperty(body, 'clientHeight', { get: () => 60 });
    Object.defineProperty(body, 'scrollHeight', { get: () => body.dataset.kind === 'long' ? 140 : 60 });
  }
  collapseLongReplies(list);
  const [short, long] = list.querySelectorAll('p');
  assert.equal(short.hasAttribute('data-collapsed'), false);
  assert.equal(short.nextElementSibling, null);
  const toggle = long.nextElementSibling;
  assert.ok(long.hasAttribute('data-collapsed'));
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  toggle.click();
  assert.equal(long.hasAttribute('data-collapsed'), false);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  toggle.click();
  assert.ok(long.hasAttribute('data-collapsed'));
});

for (const mode of ['invitation', 'greeting']) {
  test('Private surfaces and particles survive reload, publication and remapping on ' + mode + ' cards', () => {
    const { doc, ids } = fixture(mode);
    const saved = validateDocument(JSON.parse(JSON.stringify(doc)));
    const sent = publicDocument(saved);
    assert.deepEqual(sent.cardStudio, doc.cardStudio);
    assert.deepEqual(new Set(assetIds(sent)), new Set(ids));
    assert.deepEqual(sent.assets, doc.assets);
    assert.deepEqual(cardBackgroundEffect(sent.cardStudio), doc.cardStudio.backgroundEffect);
    const copy = duplicateDocument(saved);
    const mapping = new Map(ids.map(assetId => [assetId, randomUUID()]));
    remapCardMedia(copy.cardStudio, mapping);
    copy.assets = [...mapping.values()].map(assetId => ({ assetId, kind: 'image' }));
    assert.deepEqual(new Set(assetIds(validateDocument(copy))), new Set(mapping.values()));
    assert.deepEqual(doc, saved);
    const second = saved.cardStudio.pages[1].card;
    assert.equal(pageViewCard(saved.cardStudio, 'second').assetId, second.assetId);
    clearSurfaceImage(second);
    assert.equal(pageViewCard(saved.cardStudio, 'second').assetId, undefined);
    assert.equal(pageViewCard(saved.cardStudio, 'main').assetId, ids[3]);
  });
}

test('Only declared images can be assigned, presentation settings are bounded and cannot dangle', () => {
  const { doc } = fixture();
  const rejected = edit => {
    const copy = structuredClone(doc);
    edit(copy);
    assert.throws(() => validateDocument(copy), { code: 'CARD_STUDIO' });
  };
  for (const [index] of doc.assets.entries()) {
    rejected(copy => copy.assets.splice(index, 1));
    rejected(copy => {
      copy.registryVersion = copy.schemaVersion = 3;
      copy.assets[index].kind = 'audio';
    });
  }
  for (const patch of [{ assetId: null }, { assetId: 'https://example.invalid/' }, { assetId: 'other' }, { imageOpacity: 101 },
    { imageOpacity: '50' }, { imageZoom: .9 }, { imageZoom: 3.1 }, { focusX: -.01 }, { focusY: 1.01 }, { href: 'blob:other' }]) {
    rejected(copy => Object.assign(copy.cardStudio.card, patch));
  }
  rejected(copy => { delete copy.cardStudio.envelope.assetId; });
  rejected(copy => { delete copy.cardStudio.backgroundEffect.assetId; });
  for (const patch of [{ frameDelays: [1, 100] }, { frameSpeed: 1 }, { frameDelays: [100,100], frameSpeed: 10 },
    { frameDelays: [200] }, { frameDelays: Array(81).fill(100) }, { frameDelays: ['a', 'b'] }, { motion: 'script' }, { imageSize: 11 }, { imageSize: 97 }, { imageSize: '42' }])
    rejected(copy => Object.assign(copy.cardStudio.backgroundEffect, patch));
  for (const motion of ['fall', 'float', 'spin']) {
    Object.assign(doc.cardStudio.backgroundEffect, { motion, imageSize: motion === 'fall' ? 12 : 96, kinds: [] });
    validateDocument(doc);
  }
  Object.assign(doc.cardStudio.liner, { imageOpacity: 0, imageZoom: 3, focusX: 1, focusY: 0 });
  doc.cardStudio.backgroundEffect = { kinds: [], intensity: 1, assetId: doc.assets[6].assetId };
  validateDocument(doc);
  clearBackgroundImageEffect(doc.cardStudio.backgroundEffect);
  assert.deepEqual(doc.cardStudio.backgroundEffect, { kinds: [], intensity: 1 });
});

test('Undo and redo preserve the selected page and image controls', () => {
  const { doc } = fixture();
  const store = createEditorStore({ document: doc, title: 'QA' });
  store.update(value => clearSurfaceImage(value.document.cardStudio.pages[1].card));
  assert.equal(store.get().document.cardStudio.pages[1].card.assetId, undefined);
  assert.equal(store.undo(), true);
  assert.deepEqual(store.get().document, doc);
  assert.equal(store.redo(), true);
  assert.deepEqual(store.get().document.cardStudio.card, doc.cardStudio.card);
});

test('Claiming a guest draft remaps all private image slots, uploading no unused files', async () => {
  const { doc, ids } = fixture();
  const unused = randomUUID();
  doc.assets.push({ assetId: unused, kind: 'image' });
  const draft = { id: randomUUID(), cardMode: 'invitation', document: doc, templateAssets: [], title: 'QA', initialTitle: 'QA',
    assets: [...ids, unused].map(id => ({ id, type: 'image/png', endpoint: 'assets', body: new Blob(['fixture']) })) };
  const copies = new Map();
  const request = async (path, input, options) => {
    if (path === '/designs/designs') return { design: { id: 'saved', revision: 1, document: { cardStudio: { templateId: null } } } };
    if (path.endsWith('/assets')) {
      const id = randomUUID();
      copies.set(options.headers['x-mutation-id'], id);
      return { asset: { id, status: 'ready' } };
    }
    assert.equal(path, '/designs/designs/saved/save');
    return { designId: 'saved', mutationId: input.mutationId, savedRevision: 2, documentHash: 'qa' };
  };
  const { design } = await claimGuestDesign({ draft, request, ownerId: 'qa-owner' });
  assert.deepEqual([...copies.keys()], ids);
  assert.deepEqual(new Set(assetIds(design.document)), new Set(copies.values()));
  assert.deepEqual(new Set(assetIds(draft.document)), new Set(ids));
});

test('Regift, catalog import, community and unauthenticated preview omit private surface and particle images', () => {
  const { doc, ids } = fixture();
  const before = structuredClone(doc);
  const gift = validateDocument(cleanGiftLayout(publicDocument(doc)));
  const catalog = setLayoutFromDraft(doc, new Set());
  const shared = cleanTemplate({ source: { kind: 'blank' }, document: doc }, ['message', 'photo']);
  for (const studio of [gift.cardStudio, catalog, shared.cardStudio]) {
    assert.deepEqual(studio.backgroundEffect, { kinds: ['snow'], intensity: 2 });
    assert.doesNotMatch(JSON.stringify(studio), /assetId|imageOpacity|imageZoom|focusX|focusY|imageSize|motion/);
  }
  assert.deepEqual(assetIds(gift), []);
  assert.deepEqual(assetIds(shared), []);
  const envelope = doc.cardStudio.envelope;
  const plain = JSON.stringify([pocketSvg(envelope), flapSvg(envelope)]);
  for (const id of ids) assert(!plain.includes(id));
  assert.deepEqual(doc, before);
});

test('Card, loose paper, envelope folds and liner use the private resolver with matching clip paths and continuous crop', t => {
  dom(t);
  const { doc, ids } = fixture();
  const design = doc.cardStudio;
  const assetUrl = id => '/private/' + encodeURIComponent(id);
  const envelope = new EnvelopeView({ staticOpen: true }).render(design, { assetUrl });
  for (const selector of ['.cs-env__back', '.cs-env__pocket', '.cs-env__flap-out']) {
    assert.equal(envelope.querySelector(selector + ' image').getAttribute('href'), assetUrl(ids[0]));
  }
  for (const selector of ['.cs-env__inside-folded', '.cs-env__inside-flat', '.cs-env__flap-in']) {
    assert.deepEqual([...envelope.querySelectorAll(selector + ' image')].map(node => node.getAttribute('href')),
      [assetUrl(ids[0]), assetUrl(ids[1])]);
  }
  for (const [index, page] of ['main', 'second', '@paper'].entries()) {
    const card = pageViewCard(design, page);
    const node = new CardView({ assetUrl }).render({ ...design, card });
    const image = node.querySelector('.cs-card__paper image');
    assert.equal(image.getAttribute('href'), assetUrl(ids[3 + index]));
    assert.equal(image.getAttribute('opacity'), '0.65');
    const clip = image.getAttribute('clip-path').slice(4, -1);
    assert.ok(node.querySelector(clip + (page === '@paper' ? ' path' : ' rect')));
    fitSurfaceImage(image, { naturalWidth: 1200, naturalHeight: 840 });
    assert.deepEqual(['x', 'y', 'width', 'height'].map(key => Math.round(Number(image.getAttribute(key)))), [-300, -294, 1800, 1260]);
  }
});

test('An image can animate on its own or next to a stock effect and is removed independently', t => {
  const document = dom(t);
  const controller = new document.defaultView.AbortController();
  t.after(() => controller.abort());
  const layer = new CardAmbience('Animation', controller.signal);
  const { doc, ids } = fixture();
  const { backgroundEffect: effect, background } = doc.cardStudio;
  const source = id => '/private/' + encodeURIComponent(id);
  layer.render({ ...effect, kinds: [] }, background, source);
  const image = layer.element.querySelector('[data-effect="custom-image"] img');
  assert.equal(image.getAttribute('src'), source(ids[6]));
  assert.equal(image.parentNode.style.getPropertyValue('--particle-start'), '108cqh');
  layer.render({ ...effect, assetId: ids[0], motion: 'fall' }, background, source);
  assert.equal(layer.element.querySelector('[data-effect="custom-image"] img').getAttribute('src'), source(ids[0]));
  assert.ok(layer.element.querySelector('[data-effect="snow"]'));
  clearBackgroundImageEffect(effect);
  layer.render(effect, background, source);
  assert.equal(layer.element.querySelector('[data-effect="custom-image"]'), null);
  assert.ok(layer.element.querySelector('[data-effect="snow"]'));
});

test('Background keeps view content and CSS layers, uses an inert image URL and removes it when reset', t => {
  const document = dom(t);
  const node = document.createElement('section');
  const content = document.createElement('div');
  node.append(content);
  const { doc, ids } = fixture();
  const surface = doc.cardStudio.background;
  const assetUrl = id => '/asset/' + encodeURIComponent(id) + '?label=' + encodeURIComponent('") , url(never)');
  applyBackground(node, surface, assetUrl);
  const image = node.querySelector('img');
  assert.equal(node.firstElementChild, content);
  assert.equal(image.getAttribute('src'), assetUrl(ids[2]));
  assert.equal(image.style.objectPosition, '25% 70%');
  assert.equal(image.style.width, '150%');
  assert.equal(image.style.opacity, '0.65');
  assert.doesNotMatch(node.style.backgroundImage, /never/);
  node.replaceChildren(content);
  applyBackground(node, surface, assetUrl);
  assert.equal(node.querySelectorAll('img').length, 1);
  clearSurfaceImage(surface);
  applyBackground(node, surface, assetUrl);
  assert.equal(node.querySelector('img'), null);
  assert.equal(node.firstElementChild, content);
  assert.equal(node.style.isolation, '');
});
