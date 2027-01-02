import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { CARD_CHOICES, CARD_TEMPLATES, STICKERS, STICKER_THEMES, applyCardTemplate, cardBackgroundEffect, cardOpeningEffects, cardRsvpEnabled, cardStudioAssetIds, createCardDesign, envelopeLayers,
  cardStickerUses, enclosedStickerKeys, setEnvelopeLayers, stickerById }
  from '../../../../web/js/shared/card-studio/index.js';
import { retiredReferenceStickers } from '../../../../web/js/shared/card-studio/reference-stickers.js';
import { occasionPhotoUrl } from '../../../../web/js/shared/card-studio/media/occasion-photos.js';
import { letteringFonts } from '../../../../web/js/shared/card-studio/media/fonts.js';
import { CARD_PICKS, OPENING_EFFECTS, pageViewCard } from '../../../../web/js/shared/card-studio/model.js';
import { MEANDER_BORDERS, RETIRED_SKINS, forgetRemovedPrints } from '../../../../web/js/shared/card-studio/media/paper-prints.js';
import { REMOVED_STICKER_IDS, forgetRemovedStickers } from '../../../../web/js/shared/card-studio/stickers.js';
import { availableOpeningEffects, effectiveOpeningEffect } from '../../../../web/js/shared/card-studio/opening-effects.js';
import { PACKAGING_PRESETS } from '../../../../web/js/shared/card-studio/packaging.js';
import { meanderFrame } from '../../../../web/js/shared/card-studio/render/meander-border.js';
import { CARD_FONTS } from '../../../../web/js/features/card-studio/render/card.js';
import { cardText } from '../../../../web/js/features/card-studio/player.js';
import { addPrize, drawPrize, prizeGroups, removePrize, setPrizeWeight } from '../../../../web/js/shared/card-studio/random-gift.js';
import { assetIds, createDocument, publicDocument, validateDocument } from '../../../../web/js/shared/canvas/index.js';
import { cleanGiftLayout } from '../../../../web/js/shared/canvas/documents/clean-layout.js';
import { rsvpView, supportsRsvp } from '../../../../src/modules/gifts/responses/rsvp.mjs';
import { sendGiftSharePreview } from '../../../../src/modules/gifts/share-preview.mjs';
import { studioCatalogDefaults } from '../../../../src/modules/studio-catalog/defaults.mjs';
import { JsonDesignRepository } from '../../../../src/modules/designs/json.repository.mjs';
import { DesignsService } from '../../../../src/modules/designs/designs.service.mjs';
import { designSummary, designView } from '../../../../src/modules/designs/design-views.mjs';
import { occasions } from '../../../../web/js/features/marketing/season-theme.js';

const read = file => JSON.parse(fs.readFileSync(new URL(`../../../../${file}`, import.meta.url), 'utf8'));
const vi = read('web/assets/locales/vi.json');
const en = read('web/assets/locales/en.json');
const copy = key => vi[key];

function documentWith(design) {
  const document = createDocument({ presetId: 'envelope-basic' });
  document.cardStudio = design;
  return document;
}

test('Meander borders can be selected and survive validation and publication', () => {
  for (const border of Object.keys(MEANDER_BORDERS)) {
    assert(CARD_PICKS.cardBorder.includes(border));
    assert(vi['cardStudio.option.border.' + border]);
    assert(en['cardStudio.option.border.' + border]);
    const design = createCardDesign({ templateId: 'tet-homecoming', mode: 'greeting', copy });
    Object.assign(design.card, { border, borderColor: '#b51f2d', borderOpacity: 70, borderThickness: 5 });
    const document = documentWith(design);
    validateDocument(document);
    const card = publicDocument(document).cardStudio.card;
    assert.equal(card.border, border);
    assert.equal(card.borderColor, '#b51f2d');
    assert.equal(card.borderOpacity, 70);
    assert.equal(card.borderThickness, 5);
  }
});

test('Supplied meander modules keep their proportions and meet the rotated corners', () => {
  const matches = (a, b) => a?.length === b.length && a.every(([x, y], i) =>
    Math.abs(x - b[i][0]) < 1e-5 && Math.abs(y - b[i][1]) < 1e-5);
  for (const [border, art] of Object.entries(MEANDER_BORDERS)) {
    for (const [height, paperShape] of [[600], [840], [1230], [840, 'square']]) {
      for (const thickness of [2, 4, 8]) {
        const width = 600;
        const color = '#b51f2d';
        const frame = meanderFrame({ border, paperShape, borderColor: color, borderThickness: thickness }, { width, height });
        const [outer, inner, motif] = frame.children;
        const paths = motif.attrs.d.slice(1).split('M').map(path => path.split('L').map(pair => pair.split(' ').map(Number)));
        const scale = width * thickness / 3200;
        const margin = width * .02;
        const edge = margin + 32 * scale;
        const top = paperShape === 'square' ? (height - width) / 2 : 0;
        const bottom = height - top;
        const sides = [
          [width - 2 * edge, ([x, y]) => [edge + x, top + margin + y]],
          [bottom - top - 2 * edge, ([x, y]) => [width - margin - y, top + edge + x]],
          [width - 2 * edge, ([x, y]) => [width - edge - x, bottom - margin - y]],
          [bottom - top - 2 * edge, ([x, y]) => [margin + y, bottom - edge - x]],
        ];
        const expected = [];
        const scalePoint = ([x, y], offset) => [offset + x * scale, y * scale];
        for (const [length, place] of sides) {
          const pitch = art.pitch * scale;
          const count = Math.floor(length / pitch);
          const gap = (length - count * pitch) / (count + 1);
          for (let index = 0; index < count; index++) {
            const offset = gap + index * (pitch + gap);
            expected.push(...art.edge.map(module => module.map(point => place(scalePoint(point, offset)))));
          }
          expected.push(...art.corner.map(module => module.map(point => place(scalePoint(point, length)))));
        }
        let index = 0;
        for (const module of expected) {
          while (art.port !== null && paths[index]?.length === 2 && !matches(paths[index], module)) index++;
          assert(matches(paths[index++], module), border + ' keeps each edge and corner module');
        }
        assert.equal(index, paths.length);
        assert.equal(Number(outer.attrs.x), margin);
        assert(Math.abs(Number(inner.attrs.x) - margin - art.innerRail * scale) < 1e-8);
        for (const node of [outer, inner, motif]) assert.equal(node.attrs.stroke, color);
      }
    }
  }
});

test('Packaging finishes and custom colour survive validation and public projection', () => {
  const document = documentWith(createCardDesign({ templateId: 'cherry-post', copy }));
  const envelope = document.cardStudio.envelope;
  const original = structuredClone(envelope);
  for (const preset of PACKAGING_PRESETS) {
    envelope.packaging = preset.id;
    envelope.packagingColor = '#803c60';
    assert.equal(validateDocument(document).cardStudio.envelope.packaging, preset.id);
    assert.equal(publicDocument(document).cardStudio.envelope.packagingColor, '#803c60');
    for (const key of [`cardStudio.packaging.finish.${preset.id}`, `cardStudio.packaging.open.${preset.kind}`]) {
      assert(vi[key] && en[key], key);
    }
  }
  envelope.packaging = 'unknown-package';
  assert.throws(() => validateDocument(document), /envelope\.packaging/);
  delete envelope.packaging;
  assert.doesNotThrow(() => validateDocument(document));
  delete envelope.packagingColor;
  assert.deepEqual(envelope, original);
});

test('An invitation preserves separate inside and cover stickers and positions in an open package', () => {
  const document = documentWith(createCardDesign({ templateId: 'editorial-noir', mode: 'invitation', copy }));
  const { envelope, items } = document.cardStudio;
  envelope.packaging = 'book-indigo';
  const sticker = { id: 'outer', type: 'sticker', x: 90, y: 120, width: 72, height: 72, rotation: 15, props: { sticker: 'daisy' } };
  envelope.stickers = [sticker, { ...sticker, id: 'inner', surface: 'inside' }];
  items.card.packagePosition = { x: 23.5, y: 40 };
  items.sticker = { kind: 'sticker', stickerId: 'pine', packagePosition: { x: 80, y: 70 } };
  const snapshot = publicDocument(validateDocument(JSON.parse(JSON.stringify(document))));
  assert.deepEqual(snapshot.cardStudio.envelope.stickers, envelope.stickers);
  assert.deepEqual(snapshot.cardStudio.items, items);
  for (const point of [{ x: 101, y: 10 }, { x: 10, y: -1 }, { x: 3 }, { x: 0, y: 0, extra: true }]) {
    items.sticker.packagePosition = point;
    assert.throws(() => validateDocument(document), /packagePosition/);
  }
  delete items.sticker.packagePosition;
  envelope.stickers[1].surface = 'other';
  assert.throws(() => validateDocument(document), /surface/);
});

test('Text links survive publication and reject unsafe destinations', () => {
  const document = documentWith(createCardDesign({ templateId: 'cherry-post', copy }));
  const layer = document.cardStudio.card.elements.find(element => element.props.binding === 'message');
  const id = layer.id;
  layer.props.link = 'https://example.test/event?day=1#location';
  assert.equal(publicDocument(document).cardStudio.card.elements.find(element => element.id === id).props.link, layer.props.link);
  for (const link of ['javascript:alert(1)', 'data:text/html,hello', '//example.test', 'https://a.test@b.test', 'https://a.test/\npage']) {
    layer.props.link = link;
    assert.throws(() => validateDocument(document), /props\.link/);
  }
  delete layer.props.link;
  assert.doesNotThrow(() => validateDocument(document));
});

test('Animal prints survive publication on paper, liners, frames and backgrounds and render in share images', async () => {
  const catalog = studioCatalogDefaults();
  const design = createCardDesign({ mode: 'greeting', templateId: 'cherry-post' });
  async function shareImage(documentSnapshot) {
    let bytes;
    await sendGiftSharePreview({ method: 'GET' }, {
      writeHead(status) { assert.equal(status, 200); },
      end(image) { bytes = image; },
    }, { documentSnapshot });
    return bytes;
  }
  const plain = await shareImage(documentWith(design));
  for (const token of ['leopard-gold', 'snakeskin', 'leopard-fur', 'crocodile-cognac', 'python-pearl', 'leather-grain']) {
    // Loại da đã gỡ không còn trong danh mục và bộ chọn, nhưng thiệp cũ vẫn hợp lệ và hiển thị.
    const retired = RETIRED_SKINS.includes(token);
    for (const type of ['pattern', 'background']) {
      const entry = catalog.find(item => item.kind === 'resource' && item.id === type + '-' + token);
      if (retired) assert.equal(entry, undefined, token);
      else assert.equal(entry.published.definition.token, token);
      assert.equal(CARD_PICKS[type].includes(token), !retired, token);
      assert(CARD_CHOICES[type].includes(token), token);
    }
    assert.equal(CARD_PICKS.cardBorder.includes(token + '-print'), !retired, token);
    design.envelope.pattern = design.card.pattern = design.liner.pattern = token;
    design.background.kind = token;
    design.card.border = token + '-print';
    design.card.borderThickness = 6;
    design.card.skinOpacity = 41;
    const doc = documentWith(design);
    validateDocument(doc);
    const published = publicDocument(doc);
    for (const field of ['envelope', 'card', 'liner']) assert.equal(published.cardStudio[field].pattern, token);
    assert.equal(published.cardStudio.background.kind, token);
    assert.equal(published.cardStudio.card.border, token + '-print');
    assert.equal(published.cardStudio.card.borderThickness, 6);
    assert.equal(published.cardStudio.card.skinOpacity, 41);
    const image = await shareImage(published);
    assert.equal((await sharp(image).metadata()).format, 'jpeg');
    assert(!image.equals(plain), token);
  }
  design.card.skinOpacity = 101;
  assert.throws(() => validateDocument(documentWith(design)), /skinOpacity/);
});

test('Paper and sticker transparency survive validation and publishing', () => {
  const design = createCardDesign({ templateId: 'cherry-post', copy });
  design.card.patternOpacity = 35;
  design.card.borderOpacity = 0;
  design.envelope.patternOpacity = 50;
  design.liner.patternOpacity = 65;
  const makeSticker = id => ({
    id, type: 'sticker', x: 30, y: 30, width: 100, height: 100, rotation: 0,
    props: { sticker: 'pine', opacity: 25 },
  });
  design.card.elements.push(makeSticker('opacity-card'));
  design.envelope.stickers.push(makeSticker('opacity-envelope'));
  design.items.sticker = { kind: 'sticker', stickerId: 'pine', opacity: 70 };
  design.items.decor = { kind: 'decor', stickers: [{ id: 'opacity-decor', stickerId: 'pine', effect: 'glow', opacity: 0 }] };
  const document = documentWith(design);
  validateDocument(document);
  const published = publicDocument(document).cardStudio;
  assert.equal(published.card.patternOpacity, 35);
  assert.equal(published.card.borderOpacity, 0);
  assert.equal(published.envelope.patternOpacity, 50);
  assert.equal(published.liner.patternOpacity, 65);
  assert.equal(published.card.elements.at(-1).props.opacity, 25);
  assert.equal(published.envelope.stickers.at(-1).props.opacity, 25);
  assert.equal(published.items.sticker.opacity, 70);
  assert.equal(published.items.decor.stickers[0].opacity, 0);
  design.items.decor.stickers[0].opacity = 101;
  assert.throws(() => validateDocument(document), /opacity/);
});

test('Photo frames keep an opacity between 10% and 100% through publishing', () => {
  const design = createCardDesign({ mode: 'greeting', templateId: 'cherry-post' });
  const frame = design.card.elements.find(item => item.type === 'image');
  assert(frame, 'mẫu có khung ảnh');
  frame.props.opacity = 35;
  const doc = documentWith(design);
  validateDocument(doc);
  assert.equal(publicDocument(doc).cardStudio.card.elements.find(item => item.id === frame.id).props.opacity, 35);
  for (const value of [9, 101, '50']) {
    frame.props.opacity = value;
    assert.throws(() => validateDocument(documentWith(design)), /opacity/, String(value));
  }
});

test('Removed crocodile print is rejected, and old guest drafts fall back to defaults', () => {
  const design = createCardDesign({ mode: 'invitation', templateId: 'cherry-post' });
  design.card.pattern = 'crocodile';
  assert.throws(() => validateDocument(documentWith(design)), /pattern/);
  design.envelope.pattern = design.liner.pattern = 'crocodile';
  design.background.kind = 'crocodile';
  design.card.border = 'crocodile-print';
  design.pages = [{ id: 'main', title: '' }, { id: 'second', title: '', patternOverride: 'crocodile', borderOverride: 'crocodile-print',
    card: { ...design.card, pattern: 'dots', elements: [] } }];
  forgetRemovedPrints(design);
  validateDocument(documentWith(design));
  assert.deepEqual([design.card.pattern, design.envelope.pattern, design.liner.pattern, design.background.kind, design.card.border],
    ['none', 'none', 'none', 'solid', 'none']);
  assert.equal(Object.hasOwn(design.pages[1], 'patternOverride') || Object.hasOwn(design.pages[1], 'borderOverride'), false);
  assert.equal(design.pages[1].card.pattern, 'dots');
});

test('Chủ đề Chữ cái có bốn bộ sticker và lưu được trên thiệp', () => {
  const letters = STICKERS.filter(item => item.themes.includes('letters'));
  assert(STICKER_THEMES.includes('letters'));
  const ids = new Set(letters.map(item => item.id));
  assert.equal(ids.size, 188);
  for (const [group, count] of Object.entries({ green: 47, red: 64, news: 25, collage: 52 })) {
    assert.equal(letters.filter(item => item.id.startsWith('letters-' + group + '-')).length, count);
  }
  for (const char of 'abcdefghijklmnopqrstuvwxyz') {
    assert(ids.has('letters-green-' + char));
    assert(ids.has('letters-collage-' + char));
    assert(ids.has('letters-collage-lower-' + char));
  }
  const design = createCardDesign({ templateId: 'cherry-post', copy });
  for (const stickerId of ['letters-green-0', 'letters-red-a', 'letters-news-ampersand', 'letters-collage-lower-z']) {
    design.items.sticker = { kind: 'sticker', stickerId };
    validateDocument(documentWith(design));
  }
});

test('Removed Pixel art stickers leave the library, and old guest drafts drop them', () => {
  assert.equal(REMOVED_STICKER_IDS.length, 25);
  assert.equal(STICKER_THEMES.includes('pixel'), false);
  assert.equal(STICKERS.some(sticker => sticker.id.startsWith('pixel-') || sticker.themes.includes('pixel')), false);
  const design = createCardDesign({ mode: 'invitation', templateId: 'cherry-post' });
  const sticker = (id, name) => ({ id, type: 'sticker', x: 30, y: 30, width: 72, height: 72, rotation: 0, props: { sticker: name } });
  design.card.elements.push(sticker('kept', 'daisy'), sticker('pixel-card', 'pixel-burger'));
  design.envelope.stickers = [sticker('pixel-envelope', 'pixel-egg'), sticker('outer', 'pine')];
  design.items.sticker = { kind: 'sticker', stickerId: 'pixel-donut' };
  assert.throws(() => validateDocument(documentWith(design)), /sticker/i);
  forgetRemovedStickers(design);
  validateDocument(documentWith(design));
  assert.deepEqual(design.card.elements.filter(element => ['kept', 'pixel-card'].includes(element.id)).map(element => element.id), ['kept']);
  assert.deepEqual(design.envelope.stickers.map(element => element.id), ['outer']);
  assert.equal(Object.hasOwn(design.items, 'sticker'), false);
  for (const id of REMOVED_STICKER_IDS)
    assert.equal(fs.existsSync(new URL(`../../../../web/assets/card-studio/style-stickers/pixel/${id}.png`, import.meta.url)), false, id);
});

test('Handwritten ink is validated, published and kept on its own invitation page', () => {
  const design = createCardDesign({ mode: 'invitation' });
  const doc = documentWith(design);
  const pen = { tool: 'pen', color: '#292037', width: 3, opacity: 100, points: [0, 840, 600, 0] };
  const marker = { tool: 'marker', color: '#f9ce54', width: 19, opacity: 38, points: [120, 200, 200, 290] };
  const gradient = { end: '#be87d2', angle: 115 };
  const page = { id: 'note', title: 'Handwritten note', card: { ...design.card, elements: [], ink: [marker] } };
  design.card.gradient = gradient;
  design.card.ink = [pen];
  design.pages = [{ id: 'main', title: '' }, page];
  validateDocument(doc);
  const published = publicDocument(doc).cardStudio;
  assert.deepEqual(pageViewCard(published, 'main').ink, [pen]);
  assert.deepEqual(pageViewCard(published, 'note').ink, [marker]);
  assert.deepEqual(pageViewCard(published, 'note').gradient, gradient);
  delete page.card.ink;
  assert.equal(pageViewCard(design, 'note').ink, undefined);
  for (const changes of [{ tool: 'eraser' }, { color: 'url(#x)' }, { opacity: 110 }, { points: [25] }, { points: [601, 0] }]) {
    design.card.ink = [{ ...pen, ...changes }];
    assert.throws(() => validateDocument(doc), /cardStudio\.card\.ink\.0/);
  }
});

test('Opening and background effects survive publication and retain the ambience of older cards', () => {
  const design = createCardDesign();
  for (const [kind, kinds] of [['petals-spiral', ['petals']], ['butterfly-glide', ['butterfly-glide']], ['boxing-glove', []], ['jack-in-the-box', []]]) {
    design.openEffect = { kind, intensity: 3, sound: false };
    validateDocument(documentWith(design));
    assert.deepEqual(cardBackgroundEffect(design), { kinds, intensity: 3 });
  }
  design.backgroundEffect = { kinds: ['snow', 'fireflies', 'leaf-shadows'], intensity: 1 };
  const doc = documentWith(design);
  validateDocument(doc);
  const published = publicDocument(doc).cardStudio;
  assert.deepEqual(published.openEffect, design.openEffect);
  assert.deepEqual(published.backgroundEffect, design.backgroundEffect);
  design.openEffect.kind = 'leaf-shadows';
  assert.throws(() => validateDocument(doc), /openEffect.kind/);
  design.openEffect.kind = 'boxing-glove';
  design.backgroundEffect.kinds = [];
  assert.deepEqual(cardBackgroundEffect(design).kinds, []);
  for (const kinds of [['snow', 'snow'], ['boxing-glove']]) {
    design.backgroundEffect.kinds = kinds;
    assert.throws(() => validateDocument(doc), /backgroundEffect.kinds/);
  }
});

test('Multiple opening effects are preserved in published cards and validated', () => {
  const design = createCardDesign();
  design.openEffect = { kind: 'butterfly-flock', kinds: ['butterfly-flock', 'petals'], intensity: 2, sound: false };
  const doc = documentWith(design);
  validateDocument(doc);
  assert.deepEqual(publicDocument(doc).cardStudio.openEffect.kinds, ['butterfly-flock', 'petals']);
  design.openEffect.kinds = ['petals', 'petals'];
  assert.throws(() => validateDocument(doc), /openEffect.kinds/);
});

test('Opening compatibility uses package, front card and visible resolved text without changing the saved effect', () => {
  for (const mode of ['greeting', 'invitation']) {
    const design = createCardDesign({ mode });
    design.openEffect.kind = 'petals-spiral';
    for (const preset of PACKAGING_PRESETS) {
      design.envelope.packaging = preset.id;
      assert.deepEqual(availableOpeningEffects(design), ['none', 'confetti', 'sparkles', 'hearts']);
      assert.equal(effectiveOpeningEffect(design), 'none');
      assert.equal(design.openEffect.kind, 'petals-spiral');
      design.envelope.delivery = 'red-packet';
      assert.equal(effectiveOpeningEffect(design), 'petals-spiral');
      assert(availableOpeningEffects(design).includes('paper-popup'));
      assert.equal(design.envelope.packaging, preset.id);
      delete design.envelope.delivery;
      assert.equal(effectiveOpeningEffect(design), 'none');
    }
    delete design.envelope.packaging;
    assert.equal(effectiveOpeningEffect(design), 'petals-spiral');
    assert(!availableOpeningEffects(design).includes('ink-reveal'));
    assert(availableOpeningEffects(design).includes('paper-popup'));
    design.items.card.enabled = false;
    assert(!availableOpeningEffects(design).includes('paper-popup'));
    design.items.card.enabled = true;
    design.openEffect.kind = 'ink-reveal';
    const text = { type: 'text', props: { binding: 'message' } };
    design.card.elements = [text];
    assert.equal(effectiveOpeningEffect(design, () => 'Nội dung đã điền'), 'ink-reveal');
    assert.equal(effectiveOpeningEffect(design, () => '  '), 'none');
    text.hidden = true;
    assert.equal(effectiveOpeningEffect(design, () => 'Nội dung đã điền'), 'none');
    design.pages = [{ id: 'main' }, { id: 'later', card: { ...design.card, elements: [{ ...text, hidden: false }] } }];
    design.items.card.pageId = 'later';
    assert.equal(effectiveOpeningEffect(design, () => 'Nội dung đã điền'), mode === 'invitation' ? 'none' : 'ink-reveal');
  }
});

test('Retired paper openings remain readable but play the standard opening', () => {
  for (const kind of ['gatefold', 'tear-strip']) {
    assert(!OPENING_EFFECTS.includes(kind));
    const design = createCardDesign();
    design.openEffect = { kind, intensity: 2, sound: false };
    for (const legacyList of [false, true]) {
      if (legacyList) {
        design.openEffect.kinds = [kind];
        design.backgroundEffect = { kinds: ['petals'], intensity: 1 };
      }
      const published = publicDocument(validateDocument(documentWith(design))).cardStudio;
      assert.equal(published.openEffect.kind, kind);
      assert.deepEqual(cardOpeningEffects(published), []);
      assert.deepEqual(cardBackgroundEffect(published).kinds, legacyList ? ['petals'] : []);
    }
  }
});

test('Paper and card entrance effects keep their selection through publication and stay out of background effects', () => {
  const design = createCardDesign();
  const doc = documentWith(design);
  for (const kind of ['ink-reveal', 'paper-popup', 'rise-spin']) {
    design.openEffect = { kind, intensity: 2, sound: false };
    validateDocument(doc);
    const published = publicDocument(doc).cardStudio;
    assert.deepEqual(cardOpeningEffects(published), [kind]);
    assert.deepEqual(cardBackgroundEffect(published).kinds, []);
    for (const locale of [vi, en]) assert(locale[`cardStudio.option.effect.${kind}`]);
    design.backgroundEffect = { kinds: [kind], intensity: 2 };
    assert.throws(() => validateDocument(doc), /backgroundEffect.kinds/);
    delete design.backgroundEffect;
  }
});

test('Mỗi mẫu tạo thiết kế hợp lệ, tách thành element độc lập và có chữ VI/EN', () => {
  const writingTemplates = new Set(['gratitude-post', 'long-love-letter']);
  for (const template of CARD_TEMPLATES) {
    const design = createCardDesign({ templateId: template.id, copy });
    validateDocument(documentWith(design));
    assert.equal(design.templateId, template.id);
    assert(design.card.elements.length >= 6, `${template.id}: thiệp chính phải gồm nhiều element`);
    assert(new Set(design.card.elements.map(element => element.type)).size >= 3, `${template.id}: các loại element được chỉnh riêng`);
    assert(design.card.elements.some(element => element.props.binding === 'recipientName'));
    const frames = design.card.elements.filter(element => element.type === 'image');
    if (writingTemplates.has(template.id)) {
      assert.equal(frames.length, 0, `${template.id}: ưu tiên diện tích cho lời nhắn`);
      assert(design.card.elements.some(element => element.props.binding === 'message' && element.height >= 200));
    } else assert(frames.length > 0, `${template.id}: có khung ảnh`);
    for (const { props } of frames) {
      assert.equal(props.assetId, null, `${template.id}: ảnh mẫu không cần tài nguyên tải lên`);
      const url = occasionPhotoUrl(props.occasionPhoto);
      assert(url && fs.existsSync(new URL(`../../../../web${url}`, import.meta.url)), `${template.id}: ảnh mẫu có sẵn`);
    }
    for (const key of ['name', 'note', writingTemplates.has(template.id) ? 'headline' : 'kicker']) {
      assert(vi[`cardStudio.template.${template.id}.${key}`], `vi ${template.id}.${key}`);
      assert(en[`cardStudio.template.${template.id}.${key}`], `en ${template.id}.${key}`);
    }
  }
  // Các mẫu có thể dùng chung một hiệu ứng theo mùa, nhưng mỗi bộ có bảng màu riêng.
  for (const key of ['envelope.color', 'liner.color', 'seal.color']) {
    const values = CARD_TEMPLATES.map(template => key.split('.').reduce((value, part) => value[part], template));
    assert.equal(new Set(values).size, CARD_TEMPLATES.length, key);
  }
});

test('Dữ liệu sai bị chặn với đường dẫn trường rõ ràng (client và server dùng chung)', () => {
  const base = createCardDesign({ templateId: 'cherry-post', copy });
  const cases = [
    [design => { design.extra = 1; }, /cardStudio\.extra/],
    [design => { design.envelope.color = 'red'; }, /envelope\.color.*#RRGGBB/],
    [design => { design.templateId = 'khong-co'; }, /templateId/],
    [design => { design.card.elements[0].props.font = 'comic'; }, /props\.font/],
    [design => { design.card.elements.push({ ...structuredClone(design.card.elements[0]) }); }, /trùng mã/],
    [design => { design.card.elements[0].props.text = 'a\u0007b'; }, /ký tự không hợp lệ/],
    [design => { design.card.elements[0].x = 1e9; }, /\.x/],
    [design => { design.card.elements.find(element => element.type === 'sticker').props.sticker = 'emoji'; }, /thư viện/],
    [design => { design.envelope.stickers.push({ ...design.card.elements[0], id: 'textonenv' }); }, /chỉ nhận sticker/],
    [design => { design.event = { date: '01/12/2026' }; }, /YYYY-MM-DD/],
    [design => { design.items.card.kind = 'photo'; }, /không khớp/],
    [design => { design.items.card.layer = 1.5; }, /items\.card\.layer.*số nguyên/],
    [design => { design.items.card.layer = 99; }, /items\.card\.layer/],
    [design => { design.card.elements = Array.from({ length: 41 }, (_, index) => ({ ...structuredClone(base.card.elements[0]), id: `e${index}` })); }, /tối đa 40/],
    [design => { design.card.elements.find(element => element.type === 'image').props.assetId = randomUUID(); }, /chưa được khai báo/],
  ];
  for (const [mutate, pattern] of cases) {
    const design = structuredClone(base);
    mutate(design);
    assert.throws(() => validateDocument(documentWith(design)), pattern);
  }
  const both = documentWith(structuredClone(base));
  both.envelopeStudio = {};
  assert.throws(() => validateDocument(both), /hai trình thiết kế/);
});

test('Ảnh của Card Studio được khai báo, giữ trong bản công khai và tính vào quyền sở hữu tài sản', () => {
  const design = createCardDesign({ templateId: 'cherry-post', copy });
  const assetId = randomUUID();
  design.card.elements.find(element => element.type === 'image').props.assetId = assetId;
  const document = documentWith(design);
  document.assets.push({ assetId, kind: 'image' });
  validateDocument(document);
  assert.deepEqual(cardStudioAssetIds(design), [assetId]);
  assert(assetIds(document).includes(assetId));
  const published = publicDocument(document);
  assert.deepEqual(published.cardStudio, design);
  assert(published.assets.some(asset => asset.assetId === assetId));
});

test('Surface gradients stay optional and survive publication', () => {
  const design = createCardDesign();
  const surfaces = ['envelope', 'liner', 'card', 'background'];
  assert.doesNotThrow(() => publicDocument(documentWith(design)));
  for (const surface of surfaces) design[surface].gradient = { end: '#be87d2', angle: 115 };
  const published = publicDocument(documentWith(design)).cardStudio;
  for (const surface of surfaces) assert.deepEqual(published[surface].gradient, design[surface].gradient);
  design.card.gradient = null;
  assert.doesNotThrow(() => validateDocument(documentWith(design)));
  design.liner.gradient.angle = 361;
  assert.throws(() => validateDocument(documentWith(design)), /liner.gradient.angle/);
});

test('Enclosed sticker size and recipient note survive publication and are validated', () => {
  const design = createCardDesign();
  const sticker = { kind: 'sticker', stickerId: 'daisy', size: 135, note: 'Mot loi nhan\nva dong thu hai.' };
  design.items.sticker = sticker;
  assert.deepEqual(publicDocument(documentWith(design)).cardStudio.items.sticker, sticker);
  assert.throws(() => validateDocument(documentWith({ ...design, items: { ...design.items, sticker: { ...sticker, size: 151 } } })),
    /items\.sticker\.size/);
  assert.throws(() => validateDocument(documentWith({ ...design, items: { ...design.items, sticker: { ...sticker, note: 'x'.repeat(401) } } })),
    /items\.sticker\.note/);
});

test('Enclosed stickers keep independent keys, layers and media through save, publication and regift', () => {
  const design = createCardDesign({ mode: 'greeting' });
  const document = documentWith(design);
  const assetId = randomUUID();
  document.assets = [{ assetId, kind: 'image' }];
  design.items.sticker = { kind: 'sticker', stickerId: 'cake', note: 'Private A' };
  design.items['sticker:b'] = { kind: 'sticker', stickerId: 'uploaded-image', assetId, note: 'Private B', rotation: 37 };
  design.items['sticker:a'] = { kind: 'sticker', stickerId: 'pine', note: 'Private C', size: 120 };
  const keys = ['sticker', 'sticker:a', 'sticker:b'];
  assert.deepEqual(enclosedStickerKeys(design.items), keys);
  assert.deepEqual(cardStickerUses(design).filter(use => use.placement === 'insert').map(use => use.ref), ['cake', 'pine']);
  const layers = ['sticker:b', 'card', 'sticker:a', 'sticker'];
  setEnvelopeLayers(design, layers);
  const published = publicDocument(validateDocument(JSON.parse(JSON.stringify(document))));
  assert.deepEqual(envelopeLayers(published.cardStudio).map(entry => entry.key), layers);
  assert.deepEqual(published.cardStudio.items, design.items);
  assert.deepEqual(assetIds(published), [assetId]);
  const clean = cleanGiftLayout(published);
  assert.deepEqual(enclosedStickerKeys(clean.cardStudio.items), ['sticker', 'sticker:a']);
  assert.deepEqual(clean.assets, []);
  assert.ok(!JSON.stringify(clean).includes('Private '));
  delete design.items.sticker;
  assert.deepEqual(enclosedStickerKeys(validateDocument(document).cardStudio.items), ['sticker:a', 'sticker:b']);
  design.items['sticker:b'].assetId = randomUUID();
  assert.throws(() => validateDocument(document), /assetId/);
  delete design.items['sticker:b'];
  design.items['sticker:'] = design.items['sticker:a'];
  assert.throws(() => validateDocument(document), /sticker:/);
});

test('Uploaded stickers reference design images in all four placements and stay out of regift copies', () => {
  const card = createCardDesign({ templateId: 'cherry-post', copy });
  const document = documentWith(card);
  const ids = Array.from({ length: 4 }, () => randomUUID());
  const element = card.card.elements.find(item => item.type === 'sticker');
  element.props = { sticker: 'uploaded-image', assetId: ids[0] };
  card.envelope.stickers.push({ ...structuredClone(element), id: 'uploaded-on-envelope',
    props: { sticker: 'uploaded-image', assetId: ids[1] } });
  card.items.sticker = { kind: 'sticker', stickerId: 'uploaded-image', assetId: ids[2] };
  card.items.decor = { kind: 'decor', stickers: [{ id: 'ornament-1', effect: 'shake', stickerId: 'uploaded-image', assetId: ids[3] }] };
  document.assets = ids.map(assetId => ({ assetId, kind: 'image' }));
  assert.deepEqual(new Set(assetIds(validateDocument(document))), new Set(ids));
  const placements = [element.props, card.envelope.stickers.at(-1).props, card.items.sticker, card.items.decor.stickers[0]];
  for (const placement of placements) placement.tint = '#2255aa';
  const published = publicDocument(document);
  assert.deepEqual(published.assets, document.assets);
  const snapshot = published.cardStudio;
  assert.deepEqual([snapshot.card.elements.find(item => item.id === element.id).props,
    snapshot.envelope.stickers.at(-1).props, snapshot.items.sticker, snapshot.items.decor.stickers[0]], placements);
  for (const placement of placements) placement.tint = null;
  assert.doesNotThrow(() => publicDocument(document));
  card.items.sticker.tint = 'invalid';
  assert.throws(() => validateDocument(document), /items.sticker.tint/);
  card.items.sticker.tint = null;
  assert.deepEqual(cleanGiftLayout(document).assets, []);
  document.assets.pop();
  assert.throws(() => validateDocument(document), /assetId/);
});

test('Random Gift chia theo điểm phần trăm, dừng ở 0 và dùng đúng tỷ lệ để quay', () => {
  const prizes = [];
  const weights = () => prizes.map(prize => prize.weight);
  for (const id of ['a', 'b', 'c', 'd']) addPrize(prizes, id, id);
  assert.deepEqual(weights(), [2500, 2500, 2500, 2500]);
  setPrizeWeight(prizes, 'a', 6000);
  assert.deepEqual(weights(), [6000, 1333, 1333, 1334]);
  removePrize(prizes, 'a');
  assert.deepEqual(weights(), [3333, 3333, 3334]);
  for (const [index, weight] of [5000, 4500, 500].entries()) prizes[index].weight = weight;
  setPrizeWeight(prizes, 'b', 8000);
  assert.deepEqual(weights(), [8000, 2000, 0]);
  const draws = new Map();
  for (let i = 0; i < 10000; i++) {
    const { id } = drawPrize(prizes, () => (i + .5) / 10000);
    draws.set(id, (draws.get(id) ?? 0) + 1);
  }
  assert.deepEqual([...draws], [['b', 8000], ['c', 2000]]);
  setPrizeWeight(prizes, 'b', 6000);
  assert.deepEqual(weights(), [6000, 3000, 1000]);
  removePrize(prizes, 'b');
  assert.deepEqual(weights(), [6000, 4000]);
  addPrize(prizes, 'e', 'E');
  assert.deepEqual(weights(), [3334, 3333, 3333]);
  for (const id of ['c', 'd']) removePrize(prizes, id);
  setPrizeWeight(prizes, 'e', 0);
  assert.deepEqual(weights(), [10000]);
  removePrize(prizes, 'e');
  assert.deepEqual(prizes, []);
});

test('Random Gift luân phiên phần lẻ khi bấm tăng giảm liên tiếp, kể cả sau khi mở lại', () => {
  const original = ['A', 'B', 'C', 'D', 'E'].map(id => ({ id, name: id, weight: 2000 }));
  let prizes = structuredClone(original);
  for (let value = 2001; value <= 2030; value++) {
    setPrizeWeight(prizes, 'C', value);
    if (value === 2011) prizes = JSON.parse(JSON.stringify(prizes));
  }
  assert.deepEqual(prizes.map(prize => prize.weight), [1992, 1992, 2030, 1993, 1993]);
  const direct = structuredClone(original);
  setPrizeWeight(direct, 'C', 2030);
  assert.deepEqual(prizes, direct);
  for (let value = 2029; value >= 2000; value--) setPrizeWeight(prizes, 'C', value);
  assert.deepEqual(prizes, original);

  const grouped = ['hello', 'hele', 'hehe', 'hihi', 'hele'].map((name, i) => ({ id: String(i), name, weight: 2000 }));
  for (let value = 2001; value <= 2030; value++) setPrizeWeight(grouped, '2', value);
  assert.deepEqual(prizeGroups(grouped).map(group => group.weight), [1990, 3990, 2030, 1990]);
});

test('Random Gift cộng dồn lượt trùng tên và ảnh, giữ tổng tỷ lệ đã chỉnh trong bản nháp cũ', () => {
  const prizes = ['hello', 'hele', 'hehe', 'hihi', ' HELE '].map((name, index) => ({ id: String(index), name, weight: 2000 }));
  const rates = () => prizeGroups(prizes).map(prize => prize.weight);
  assert.deepEqual(rates(), [2000, 4000, 2000, 2000]);
  addPrize(prizes, 'third', 'hele');
  assert.deepEqual(rates(), [1667, 5000, 1667, 1666]);
  addPrize(prizes, 'photo', 'hele', 'photo-a');
  addPrize(prizes, 'other', 'hele', 'photo-b');
  addPrize(prizes, 'same', 'hele', 'photo-a');
  assert.deepEqual(prizeGroups(prizes).map(group => group.entries.length), [1, 3, 1, 1, 2, 1]);
  setPrizeWeight(prizes, 'photo', 10000);
  assert.deepEqual(rates(), [0, 0, 0, 0, 10000, 0]);
  assert.equal(drawPrize(prizeGroups(prizes), () => .75).assetId, 'photo-a');
  removePrize(prizes, 'photo');
  assert.deepEqual(rates(), [2000, 2000, 2000, 2000, 2000]);
});

test('Random Gift giữ ảnh trên trang phụ khi xuất bản và kiểm tra tổng tỷ lệ, ID, loại ảnh', () => {
  const design = createCardDesign({ templateId: 'cherry-post', copy });
  const image = randomUUID();
  const element = { id: 'draw', type: 'randomGift', x: 10, y: 10, width: 300, height: 360, rotation: 0,
    props: { mode: 'wheel', prizes: [{ id: 'tea', name: 'Trà', weight: 10000, assetId: image }] } };
  design.pages = [{ id: 'main', title: '' }, { id: 'second', title: '', card: { ...design.card, elements: [element] } }];
  const doc = documentWith(design);
  doc.assets.push({ assetId: image, kind: 'image' });
  assert.deepEqual(cardStudioAssetIds(design), [image]);
  for (const mode of ['wheel', 'reel', 'shuffle']) {
    element.props.mode = mode;
    const published = publicDocument(doc);
    assert.deepEqual(published.cardStudio.pages[1].card.elements[0], element);
    assert.deepEqual(published.assets, doc.assets);
  }
  const prize = element.props.prizes[0];
  prize.weight = 9999;
  assert.throws(() => validateDocument(doc), /100%/);
  element.props.prizes.push({ ...prize, weight: 1 });
  assert.throws(() => validateDocument(doc), /trùng mã món quà/);
  element.props.prizes.pop();
  prize.weight = 10000;
  doc.schemaVersion = doc.registryVersion = 3;
  doc.assets[0].kind = 'audio';
  assert.throws(() => validateDocument(doc), /assetId/);
});

test('Vòng lặp giữ mặc định cũ, chỉ nhận vô hạn hoặc số lượt nguyên dương cho sticker động', () => {
  const design = createCardDesign({ templateId: 'cherry-post', copy });
  const doc = documentWith(design);
  const props = design.envelope.stickers[0].props;
  props.sticker = 'pouring-teapot';
  assert(!Object.hasOwn(publicDocument(doc).cardStudio.envelope.stickers[0].props, 'loopCount'));
  for (const value of [1, 7, 100, 'infinite']) {
    props.loopCount = value;
    assert.equal(publicDocument(doc).cardStudio.envelope.stickers[0].props.loopCount, value);
  }
  for (const value of [0, -1, 2.5, '3', 'default', Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    props.loopCount = value;
    assert.throws(() => validateDocument(doc), error => error.details[0].path.endsWith('.props.loopCount'));
  }
  Object.assign(props, { sticker: 'cherry', loopCount: 2 });
  assert.throws(() => validateDocument(doc), /loopCount/);
});

test('Ảnh trượt ra giữ thứ tự ảnh riêng của thiệp và phong thư khi xuất bản', () => {
  const design = createCardDesign({ templateId: 'cherry-post', copy });
  const doc = documentWith(design);
  const ids = Array.from({ length: 4 }, () => randomUUID());
  doc.schemaVersion = doc.registryVersion = 3;
  doc.assets = ids.map(assetId => ({ kind: 'image', assetId }));
  const camera = design.card.elements.find(el => el.type === 'sticker').props;
  camera.sticker = 'instant-print';
  camera.photoAssetIds = [ids[2], ids[0]];
  Object.assign(design.envelope.stickers[0].props, { sticker: camera.sticker, photoAssetIds: [ids[1]] });
  const snapshot = publicDocument(doc);
  assert.deepEqual(snapshot.assets, doc.assets.slice(0, 3));
  assert.deepEqual(snapshot.cardStudio, design);
  for (const invalid of [ids, [ids[0], ids[0]], [randomUUID()]]) {
    camera.photoAssetIds = invalid;
    assert.throws(() => validateDocument(doc), /photoAssetIds/);
  }
  camera.photoAssetIds = [ids[0]];
  doc.assets[0].kind = 'audio';
  assert.throws(() => validateDocument(doc), /photoAssetIds/);
  camera.sticker = 'cherry';
  assert.throws(() => validateDocument(doc), /photoAssetIds/);
});

test('Photo enclosures publish every print and blank media enclosures keep their original state', () => {
  const design = createCardDesign({ copy });
  const document = documentWith(design);
  document.schemaVersion = document.registryVersion = 3;
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  document.assets = ids.map(assetId => ({ assetId, kind: 'image' }));
  design.items.photo = { kind: 'photo', assetId: ids[0], photoAssetIds: ids, caption: 'One\nTwo\nThree' };
  design.items.record = { kind: 'record', empty: true };
  design.items.video = { kind: 'video', empty: true };
  const published = publicDocument(document);
  assert.deepEqual(published.assets, document.assets);
  assert.deepEqual(published.cardStudio.items, design.items);
  design.items.record.trackId = 'music-happy';
  assert.throws(() => validateDocument(document), /items\.record/);
  delete design.items.record.trackId;
  design.items.photo.photoAssetIds = [ids[0], randomUUID()];
  assert.throws(() => validateDocument(document), /items\.photo\.photoAssetIds/);
});

test('Event text layers follow the editable event and sender', () => {
  const doc = documentWith(createCardDesign({ copy }));
  const value = (binding, suffix) => cardText(doc, { props: { binding, suffix } });
  doc.bindings.senderName.value = 'Mai';
  doc.cardStudio.event = { date: '2026-11-07', time: '09:45', place: 'HUTECH' };
  assert.equal(value('senderName', '’s Graduation'), 'Mai’s Graduation');
  assert.equal(value('eventDate'), '07/11/2026');
  assert.equal(value('eventTime'), '09:45');
  assert.equal(value('eventAddress'), 'HUTECH');
  Object.assign(doc.cardStudio.event, { date: '2027-02-14', mapQuery: 'Địa điểm mới' });
  assert.equal(value('eventMonth'), 'February');
  assert.equal(value('eventDay'), '14');
  assert.equal(value('eventAddress'), 'Địa điểm mới');
});

test('A full vinyl track retains its music asset in the published card', () => {
  const doc = documentWith(createCardDesign({ copy }));
  const assetId = randomUUID();
  doc.schemaVersion = doc.registryVersion = 3;
  doc.assets = [{ assetId, kind: 'music' }];
  doc.cardStudio.items.record = { kind: 'record', assetId, fullTrack: true };
  validateDocument(doc);
  assert.deepEqual(publicDocument(doc).assets, doc.assets);
  doc.assets[0].kind = 'audio';
  assert.throws(() => validateDocument(doc), /items\.record\.assetId/);
});

test('Ảnh kèm và ghi âm giữ đúng loại tài sản khi xuất bản', () => {
  const design = createCardDesign({ copy });
  const document = documentWith(design);
  const photoId = randomUUID(), audioId = randomUUID(), unusedId = randomUUID();
  document.schemaVersion = document.registryVersion = 3;
  document.assets = [{ assetId: photoId, kind: 'image' }, { assetId: audioId, kind: 'audio' }, { assetId: unusedId, kind: 'image' }];
  design.items.photo = { kind: 'photo', assetId: photoId, caption: 'Kỷ niệm' };
  design.items.record = { kind: 'record', assetId: audioId };
  design.items.sticker = { kind: 'sticker', stickerId: 'pine' };
  design.items.card.intro = 'Một món quà nhỏ';
  assert.deepEqual(publicDocument(document).assets, document.assets.slice(0, 2));
  assert.deepEqual(applyCardTemplate(design, 'editorial-noir', { copy }).items, design.items);
  design.items.record.assetId = photoId;
  assert.throws(() => validateDocument(document), /items\.record\.assetId/);
  design.items.record = { kind: 'record', trackId: 'https://example.test/music' };
  assert.throws(() => validateDocument(document), /items\.record\.trackId/);
});

test('Đổi mẫu cập nhật cả hệ thống thiết kế, giữ ảnh, vật phẩm bật/tắt, thông tin sự kiện và loại thiệp', () => {
  const design = createCardDesign({ templateId: 'cherry-post', copy, mode: 'invitation' });
  const assetId = randomUUID();
  design.card.elements.find(element => element.type === 'image').props.assetId = assetId;
  design.items.card.enabled = false;
  design.event = { title: 'Tiệc tối', date: '2027-01-02', time: '19:00' };
  const next = applyCardTemplate(design, 'editorial-noir', { copy });
  assert.equal(next.templateId, 'editorial-noir');
  assert.equal(next.mode, 'invitation');
  assert.equal(next.envelope.color, CARD_TEMPLATES.find(item => item.id === 'editorial-noir').envelope.color);
  assert.equal(next.card.elements.find(element => element.type === 'image').props.assetId, assetId);
  assert.equal(next.items.card.enabled, false);
  assert.deepEqual(next.event, design.event);
  assert.notEqual(next.card.elements[0].id, design.card.elements[0].id);
});

test('Cutout duplicates are hidden from the library and remain valid in saved cards', () => {
  const cutouts = STICKERS.filter(sticker => sticker.id.startsWith('cutout-'));
  assert.equal(cutouts.length, 392);
  const themes = STICKER_THEMES.filter(theme => cutouts.some(sticker => sticker.themes.includes(theme)));
  assert.deepEqual(Object.fromEntries(themes.map(theme => [
    theme, cutouts.filter(sticker => sticker.themes.includes(theme)).length,
  ])), {
    'cutout-tet-2027': 89,
    christmas: 23,
    'cutout-wedding-frames': 3, 'cutout-mid-autumn': 8,
    'cutout-circus': 9, 'cutout-leopard': 9,
    'cutout-flowers': 41,
    'cutout-butterflies': 7,
    'cutout-cats': 4,
    'cutout-party': 30,
    'cutout-romance': 10,
    'vintage': 45,
    'cutout-summer': 10,
    'graduation': 33,
    'birthday': 16,
    'cutout-vietnam': 43,
    'cutout-blue': 12,
  });
  for (const theme of themes) assert(vi[`cardStudio.theme.${theme}`] && en[`cardStudio.theme.${theme}`], theme);
  assert.equal(new Set(cutouts.map(sticker => sticker.src)).size, cutouts.length);
  assert.equal(stickerById('cutout-sheet-76-dark-mirror-ball'), stickerById('cutout-37-mirror-disco-ball'));
  const design = createCardDesign({ templateId: 'cherry-post', copy });
  assert.equal(retiredReferenceStickers.length, 40);
  assert(!STICKER_THEMES.includes('cutout-lunar-new-year'));
  for (const { id } of retiredReferenceStickers) {
    assert(!cutouts.some(sticker => sticker.id === id), id);
    assert(fs.existsSync(new URL('../../../../web' + stickerById(id).src, import.meta.url)), id);
    design.items.sticker = { kind: 'sticker', stickerId: id };
    validateDocument(documentWith(design));
  }
  const oldId = 'cutout-15-sky-blue-blossom';
  design.items.sticker = { kind: 'sticker', stickerId: oldId };
  validateDocument(documentWith(design));
  assert.equal(stickerById(oldId), stickerById('cutout-14-sky-blue-blossom'));
});

test('64 họ font riêng biệt và hai kiểu Fraunces cũ đều dùng được trên thiệp công khai', () => {
  assert.equal(letteringFonts.length, 64);
  assert.equal(new Set(letteringFonts.map(([, name]) => name)).size, 64);
  const doc = documentWith(createCardDesign({ templateId: 'cherry-post', copy }));
  const text = doc.cardStudio.card.elements.find(item => item.type === 'text');
  for (const [id, family] of [...letteringFonts, ['serif', 'Fraunces'], ['italic', 'Fraunces']]) {
    text.props.font = id;
    validateDocument(doc);
    const saved = publicDocument(doc).cardStudio.card.elements.find(item => item.id === text.id);
    assert.equal(saved.props.font, id);
    assert.equal(CARD_FONTS[id].family.split(',')[0], '"' + family + '"');
  }
  assert.equal(CARD_FONTS.italic.style, 'italic');
});

test('Thư viện sticker và mọi lựa chọn trong Studio có nhãn VI/EN', async () => {
  assert(STICKERS.length >= 20);
  for (const sticker of STICKERS) {
    assert(vi[`cardStudio.sticker.${sticker.id}`] && en[`cardStudio.sticker.${sticker.id}`], sticker.id);
    assert(sticker.themes.length, sticker.id);
    if (sticker.src) {
      const image = fs.readFileSync(new URL(`../../../../web${sticker.src}`, import.meta.url));
      const { format, width, height, hasAlpha } = await sharp(image).metadata();
      assert.equal(format, sticker.src.split('.').at(-1), sticker.id);
      assert.deepEqual([width, height, hasAlpha], [sticker.width, sticker.height, true], sticker.id);
    } else assert(sticker.parts.every(part => typeof part.d === 'string' && part.d.length > 4), sticker.id);
  }
  const groups = { shape: 'envelopeShape', material: 'material', texture: 'texture', pattern: 'pattern', seal: 'sealKind', mark: 'sealMark',
    effect: 'openEffect', background: 'background', border: 'cardBorder', font: 'font', align: 'align', binding: 'binding', frame: 'frame', shapeKind: 'shape' };
  for (const [group, choice] of Object.entries(groups))
    for (const value of CARD_CHOICES[choice]) {
      assert(vi[`cardStudio.option.${group}.${value}`], `vi ${group}.${value}`);
      assert(en[`cardStudio.option.${group}.${value}`], `en ${group}.${value}`);
    }
  const viKeys = Object.keys(vi).filter(key => key.startsWith('cardStudio.'));
  const enKeys = Object.keys(en).filter(key => key.startsWith('cardStudio.'));
  assert.deepEqual(new Set(viKeys), new Set(enKeys));
});

function service(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-card-studio-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repository = new JsonDesignRepository(path.join(root, 'canvas.json'));
  return new DesignsService({ repository, publication: repository,
    config: { giftTtlDays: 365, baseUrl: 'http://fixture.test' }, flags: { read: true, edit: true, publish: true },
    mediaRoot: path.join(root, 'assets'), profile: { mode: 'json', supported: true } });
}
const owner = { sub: '6f2b1d55-4d2a-4c55-9d38-0c5a9e7b3a11', role: 'sender' };

test('Studio resolves saved automatic titles in the editor and list and preserves personal titles', async t => {
  const designs = service(t);
  const key = 'cardStudio.template.valentine-post.name';
  for (const [stored, expected] of [
    [key + ' - 00:00 6 thg 12', 'Thư gửi người thương - 00:00 6 thg 12'],
    [key + ' · Dec 6, 12:00 AM', 'A letter for you · Dec 6, 12:00 AM'],
    [key + ' - my notes', key + ' - my notes'],
    ['Gửi em - 00:00 6 thg 12', 'Gửi em - 00:00 6 thg 12'],
  ]) {
    const input = { source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card',
      cardTemplate: 'valentine-post', mutationId: randomUUID(), title: stored };
    const { design } = await designs.create(owner, input);
    assert.equal(design.title, expected);
    const legacy = { ...design, title: stored };
    assert.equal(designView(legacy).title, expected);
    assert.equal(designSummary(legacy).title, expected);
  }
});

test('Graduation drafts retain their enclosures, movement, localized message and invitation mode', async t => {
  const designs = service(t);
  const templates = CARD_TEMPLATES.filter(template => template.id.startsWith('grad-'));
  assert.equal(templates.filter(template => template.mode === 'invitation').length, 2);
  assert.equal(templates.filter(template => template.mode === 'greeting').length, 4);
  for (const template of templates) {
    for (const [locale, dictionary] of [['vi', vi], ['en', en]]) {
      const { design } = await designs.create(owner, { source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card',
        cardTemplate: template.id, fromDesignSet: true, mutationId: randomUUID() }, { locale });
      const card = publicDocument(design.document).cardStudio;
      assert.ok(template.themes.includes('graduation'));
      assert.equal(card.openEffect.kind, template.openEffect.kind);
      assert.deepEqual(card.backgroundEffect, template.backgroundEffect);
      assert.ok(card.items.record || card.items.sticker);
      assert.equal(Boolean(card.event.rsvp), template.mode === 'invitation');
      assert.ok(card.card.elements.some(element => element.props.animate));
      assert.ok(dictionary[template.messageKey]);
      assert.equal(design.document.bindings.message.value, dictionary[template.messageKey]);
    }
  }
});

test('Eight calendar occasions create distinct, editable drafts with their own greeting or invitation', async t => {
  const designs = service(t);
  assert.equal(new Set(occasions.map(item => item.template)).size, 8);
  for (const occasion of occasions) {
    const mode = occasion.type ?? 'greeting';
    for (const [locale, messages] of [['vi', vi], ['en', en]]) {
      const { design } = await designs.create(owner, { source: { kind: 'blank' }, presetId: 'envelope-basic',
        editor: 'card', cardTemplate: occasion.template, fromDesignSet: true, mutationId: randomUUID() }, { locale });
      const card = design.document.cardStudio;
      assert.equal(card.mode, mode);
      assert.equal(card.templateId, occasion.template);
      assert.equal(Boolean(card.event.rsvp), mode === 'invitation');
      const key = 'cardStudio.template.' + occasion.template;
      assert.ok(messages[key + '.message']);
      assert.equal(design.document.bindings.message.value, messages[key + '.message']);
      assert.ok(card.card.elements.some(element => element.props.text === messages[key + '.headline']));
      assert.ok(card.card.elements.some(element => element.props.binding === 'message'));
    }
  }
});

test('Server tạo bản nháp Card Studio, lưu thay đổi, không cho đổi loại trình thiết kế hay dùng ảnh của người khác', async t => {
  const designs = service(t);
  const input = { source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card' };
  const { design: blank } = await designs.create(owner, { ...input, mutationId: randomUUID() });
  const card = blank.document.cardStudio;
  assert.equal(card.templateId, null);
  assert.deepEqual(card.card.elements, []);
  assert.deepEqual(card.envelope.stickers, []);
  assert.equal(card.seal.kind, 'none');
  assert.equal(card.openEffect.kind, 'none');
  assert.deepEqual(card.background, { kind: 'paper', color: '#fbf5ea', accent: '#efe2cc' });
  assert.deepEqual(publicDocument(blank.document).cardStudio, card);
  const { design } = await designs.create(owner, { ...input, cardTemplate: 'cherry-post', mutationId: randomUUID() });
  assert.equal(design.document.cardStudio.templateId, 'cherry-post');
  assert.equal(design.document.cardStudio.card.elements[0].props.text, vi['cardStudio.template.cherry-post.kicker'], 'chữ mẫu dịch theo ngôn ngữ');
  await assert.rejects(designs.create(owner, { source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'canvas', mutationId: randomUUID() }),
    error => error.code === 'INVALID_EDITOR');

  const document = structuredClone(design.document);
  document.cardStudio.envelope.color = '#1f2a44';
  await designs.save(owner, design.id, { expectedRevision: design.revision, mutationId: randomUUID(), title: 'Thiệp phong thư', document });
  const saved = await designs.get(owner, design.id);
  assert.equal(saved.document.cardStudio.envelope.color, '#1f2a44');

  const stripped = structuredClone(saved.document);
  delete stripped.cardStudio;
  await assert.rejects(designs.save(owner, design.id, { expectedRevision: saved.revision, mutationId: randomUUID(), title: 'x', document: stripped }),
    error => error.code === 'INVALID_EDITOR');

  const foreign = structuredClone(saved.document);
  const assetId = randomUUID();
  foreign.assets.push({ assetId, kind: 'image' });
  foreign.cardStudio.card.elements.find(element => element.type === 'image').props.assetId = assetId;
  await assert.rejects(designs.save(owner, design.id, { expectedRevision: saved.revision, mutationId: randomUUID(), title: 'x', document: foreign }),
    error => error.code === 'ASSET_NOT_READY');
});


test('Loose paper keeps independent media, shape and page transitions through publication', () => {
  const design = createCardDesign({ mode: 'greeting', copy });
  const assetId = randomUUID();
  const image = { id: 'loosePhoto', type: 'image', x: 50, y: 90, width: 320, height: 400, rotation: 10,
    props: { assetId, frame: 'rect' } };
  design.items.paper = { kind: 'paper', card: { ...design.card, paperShape: 'heart', paperSize: 70, elements: [image] } };
  design.pages = [{ id: 'main', title: '', transition: 'stack' },
    { id: 'second', title: 'Two', transition: 'cube', card: { ...design.card, paperShape: 'triangle', paperSize: 120, elements: [] } }];
  const doc = documentWith(design);
  doc.assets = [{ assetId, kind: 'image' }];
  validateDocument(doc);
  const sent = publicDocument(JSON.parse(JSON.stringify(doc)));
  assert.deepEqual(sent.cardStudio.items.paper, design.items.paper);
  assert.deepEqual(sent.cardStudio.pages, design.pages);
  assert.ok(assetIds(sent).includes(assetId));
  assert.ok(envelopeLayers(sent.cardStudio).some(entry => entry.kind === 'paper'));
  assert.ok(!cleanGiftLayout(sent).cardStudio.items.paper);
  for (const mutate of [
    d => { d.items.paper.card.paperSize = 69; },
    d => { d.pages[1].card.paperSize = 121; },
    d => { d.card.paperShape = 'unknown'; },
    d => { d.pages[1].transition = 'unknown'; },
    d => { d.items.card.pageMode = 'unknown'; },
    d => { d.items.paper.card.elements[0].props.assetId = randomUUID(); },
  ]) {
    const bad = structuredClone(doc);
    mutate(bad.cardStudio);
    assert.throws(() => validateDocument(bad));
  }
});

test('Additional pages and enclosures validate and retain all referenced media in the published snapshot', () => {
  const design = createCardDesign({ mode: 'invitation', copy });
  const photo = randomUUID(), poster = randomUUID(), video = randomUUID();
  const page = { id: 'details', title: 'Details', card: { ...design.card, elements: [
    { id: 'album', type: 'utility', x: 60, y: 60, width: 450, height: 200, rotation: 0, props: { kind: 'album', photoAssetIds: [photo] } },
  ] } };
  design.pages = [page, { id: 'main', title: '' }];
  design.items.card.pageId = page.id;
  design.items.video = { kind: 'video', assetId: video, posterId: poster, x: -65, y: 115, rotation: 37 };
  const document = documentWith(design);
  document.schemaVersion = document.registryVersion = 3;
  document.assets = [{ assetId: photo, kind: 'image' }, { assetId: poster, kind: 'image' }, { assetId: video, kind: 'video' }];
  const output = publicDocument(document);
  assert.deepEqual(output.cardStudio.pages, design.pages);
  assert.deepEqual(output.cardStudio.items, design.items);
  assert.deepEqual(new Set(assetIds(output)), new Set([photo, poster, video]));
  for (const mutate of [
    bad => { bad.cardStudio.items.card.pageId = 'deleted'; },
    bad => { bad.cardStudio.items.video.assetId = photo; },
    bad => { bad.cardStudio.pages[0].card.elements.unshift(bad.cardStudio.card.elements[0]); },
    bad => { bad.cardStudio.items.video.x = 101; },
    bad => { bad.cardStudio.items.video.rotation = 181; },
    bad => { bad.cardStudio.items.video.y = 201; },
  ]) {
    const bad = structuredClone(document);
    mutate(bad);
    assert.throws(() => validateDocument(bad));
  }
});

test('Thứ tự lớp vật phẩm: mặc định thiệp dưới cùng, sắp xếp lại được lưu bằng số lớp hợp lệ', () => {
  const design = createCardDesign({ templateId: 'cherry-post', copy });
  design.items.record = { kind: 'record', trackId: 'music-wintery' };
  design.items.decor = { kind: 'decor', stickers: [{ id: 'd1', stickerId: STICKERS[0].id, effect: 'shake' }] };
  assert.deepEqual(envelopeLayers(design).map(entry => entry.key), ['card', 'record', 'decor:d1']);
  setEnvelopeLayers(design, ['decor:d1', 'card', 'record']);
  assert.deepEqual([design.items.decor.stickers[0].layer, design.items.card.layer, design.items.record.layer], [1, 2, 3]);
  assert.deepEqual(envelopeLayers(design).map(entry => entry.key), ['decor:d1', 'card', 'record']);
  assert.doesNotThrow(() => validateDocument(documentWith(design)));
  // Thiệp chính đã tắt không nằm trong danh sách sắp xếp.
  design.items.card.enabled = false;
  assert.deepEqual(envelopeLayers(design).map(entry => entry.key), ['decor:d1', 'record']);
});

test('Thiệp mời dùng các phần có sẵn bật RSVP theo phần Xác nhận tham dự; tự thiết kế dùng công tắc riêng', () => {
  const design = createCardDesign({ mode: 'invitation', copy });
  design.details.layout = 'scroll';
  design.event = { rsvp: false };
  assert.equal(cardRsvpEnabled(design), true);
  design.details.blocks.find(block => block.type === 'rsvp').hidden = true;
  assert.equal(cardRsvpEnabled(design), false);
  design.details.layout = 'pages';
  assert.equal(cardRsvpEnabled(design), false);
  design.event.rsvp = true;
  assert.equal(cardRsvpEnabled(design), true);
});

test('Card Studio RSVP reuses the named-recipient policy and closes at the Vietnam event time', () => {
  const design = createCardDesign({ mode: 'invitation', copy });
  design.event = { date: '2030-03-12', time: '18:30', rsvp: true };
  const gift = { recipientMode: 'self', documentSnapshot: documentWith(design) };
  assert(supportsRsvp(gift));
  const receipt = { rsvp: { status: 'attending', updatedAt: '2030-03-12T11:00:00Z' } };
  assert(rsvpView(gift, receipt, true, Date.parse('2030-03-12T11:29:59Z')).canRespond);
  assert.equal(rsvpView(gift, receipt, true, Date.parse('2030-03-12T11:30:00Z')).canRespond, false);
  assert.equal(rsvpView({ ...gift, recipientMode: 'manual' }, receipt, true), undefined);
  design.event.date = '2030-02-30';
  assert.equal(supportsRsvp(gift), false);
});
