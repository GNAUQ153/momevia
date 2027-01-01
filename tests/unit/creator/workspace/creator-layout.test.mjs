import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { cleanTemplate } from '../../../../src/modules/creator/works.mjs';
import { designView } from '../../../../src/modules/designs/design-views.mjs';
import { authoredSetDefinition } from '../../../../src/modules/studio-catalog/set-editor.mjs';
import { setLayoutFromDraft } from '../../../../src/modules/studio-catalog/set-layout.mjs';
import { createEditorStore } from '../../../../web/js/features/canvas-editor/store.js';
import { assetIds, createDocument, duplicateDocument, publicDocument, validateDocument } from '../../../../web/js/shared/canvas/index.js';
import { cleanGiftLayout } from '../../../../web/js/shared/canvas/documents/clean-layout.js';
import { cardStickerUses, createCardDesign, remapCardMedia, UPLOADED_STICKER } from '../../../../web/js/shared/card-studio/index.js';

const fields = ['message', 'photo'];
const secret = 'PRIVATE <img src="private"> Mây';
const element = (id, type, props) => ({ id, type, x: 40, y: 72, width: 120, height: 100, rotation: -15, props });
const original = document => ({ source: { kind: 'blank' }, document, title: secret, provenance: { adapter: 'blank' } });

function placed(mode = 'greeting') {
  const document = createDocument({ presetId: 'envelope-basic' });
  const studio = document.cardStudio = createCardDesign({ mode });
  const ids = Array.from({ length: 6 }, () => randomUUID());
  document.assets = ids.map(assetId => ({ assetId, kind: 'image' }));
  const image = i => element('uploaded-' + i, 'sticker', { sticker: UPLOADED_STICKER, assetId: ids[i], tint: '#2468ac' });
  studio.envelope.stickers.push(image(0));
  studio.card.elements.push(image(1), element('stock', 'sticker', { sticker: 'daisy' }));
  studio.items.sticker = { kind: 'sticker', stickerId: UPLOADED_STICKER, assetId: ids[2], size: 115, note: secret };
  studio.items.decor = { kind: 'decor', stickers: [
    { id: 'uploaded-decor', stickerId: UPLOADED_STICKER, assetId: ids[3], effect: 'glow' },
    { id: 'stock-decor', stickerId: 'cherry', effect: 'shake' },
  ] };
  studio.items.paper = { kind: 'paper', card: { ...studio.card, elements: [image(4)], paperShape: 'heart' } };
  studio.pages = [{ id: 'main', title: '' }, { id: 'extra', title: '', transition: 'slide',
    card: { ...studio.card, elements: [image(5)] } }];
  return { document: validateDocument(document), ids };
}

function uploaded(studio) {
  return [studio.envelope.stickers[0].props, studio.card.elements[0].props, studio.items.sticker,
    studio.items.decor.stickers[0], studio.items.paper.card.elements[0].props, studio.pages[1].card.elements[0].props];
}

function addPersonalText(document) {
  const studio = document.cardStudio;
  for (const binding of Object.values(document.bindings)) binding.value = secret;
  studio.envelope.letter = { kicker: secret, title: secret, note: secret };
  studio.seal.text = 'XYZ';
  studio.items.card.intro = secret;
  studio.event = { title: secret, place: secret, mapQuery: secret, date: '2032-03-04', time: '18:30', rsvp: true };
  studio.pages[1].title = secret;
  for (const [index, card] of [studio.card, studio.pages[1].card].entries()) {
    card.ink = [{ tool: 'pen', color: '#252525', width: 3, opacity: 100, points: [0, 840, 600, 0] }];
    card.elements.push(element('private-text-' + index, 'text', {
      text: secret, suffix: secret, emphasis: secret, binding: index ? 'recipientName' : 'message',
      font: 'sans', color: '#335577', size: 22, align: 'center',
    }));
  }
}

function addMedia(document) {
  const studio = document.cardStudio;
  document.schemaVersion = document.registryVersion = 3;
  const [photo, music, video, audio] = ['image', 'music', 'video', 'audio'].map(kind => {
    const assetId = randomUUID();
    document.assets.push({ kind, assetId });
    return assetId;
  });
  studio.card.elements.push(element('frame', 'image', { assetId: photo, caption: secret, frame: 'arch' }));
  studio.pages[1].card.elements.push(element('album', 'utility', { kind: 'album', photoAssetIds: [photo] }));
  studio.music = { assetId: music, title: secret };
  studio.items.video = { kind: 'video', assetId: video, posterId: photo };
  studio.items.record = { kind: 'record', assetId: audio, message: secret };
  studio.items.photo = { kind: 'photo', assetId: photo, caption: secret };
  studio.details.blocks = [
    { id: 'family', type: 'family', title: secret, partners: [secret, secret] },
    { id: 'photos', type: 'photos', assetIds: [photo] },
    { id: 'private-story', type: 'story', assetId: photo, text: secret },
    { id: 'rsvp', type: 'rsvp', title: secret, text: secret },
  ];
}

for (const mode of ['greeting', 'invitation']) {
  test('Q05/Q08 ' + mode + ' preserves six private placements after reloading, remapping and publication', () => {
    const { document, ids } = placed(mode);
    const reopened = validateDocument(JSON.parse(JSON.stringify(document)));
    const sent = publicDocument(reopened);
    assert.deepEqual(uploaded(sent.cardStudio).map(row => row.assetId), ids);
    assert.deepEqual(new Set(assetIds(sent)), new Set(ids));
    assert.deepEqual(cardStickerUses(sent.cardStudio).map(item => item.ref), ['daisy', 'cherry']);
    const copy = duplicateDocument(reopened);
    assert.notEqual(copy.entrySceneId, reopened.entrySceneId);
    const mapping = new Map(ids.map(id => [id, randomUUID()]));
    remapCardMedia(copy.cardStudio, mapping);
    for (const asset of copy.assets) asset.assetId = mapping.get(asset.assetId);
    assert.deepEqual(uploaded(validateDocument(copy).cardStudio).map(row => row.assetId), [...mapping.values()]);
    assert.deepEqual(reopened, document);
    for (const id of ids) {
      const missing = structuredClone(document);
      missing.assets = missing.assets.filter(row => row.assetId !== id);
      assert.throws(() => validateDocument(missing), { code: 'CARD_STUDIO' });
    }
  });
}

test('Q06 Rotating and resizing an extra-page sticker is one undoable editor gesture', () => {
  const { document, ids } = placed();
  const store = createEditorStore(original(document));
  const target = value => value.document.cardStudio.pages[1].card.elements[0];
  for (const angle of [20, 45]) store.update(value => {
    Object.assign(target(value), { rotation: angle, width: 180, height: 150 });
  }, 'Rotate', { merge: 'uploaded-5' });
  const final = validateDocument(store.get().document);
  assert.equal(target(store.get()).rotation, 45);
  assert.equal(store.undo(), true);
  assert.deepEqual(store.get().document, document);
  assert.equal(store.canUndo, false);
  assert.equal(store.redo(), true);
  assert.deepEqual(store.get().document, final);
  assert.deepEqual(uploaded(publicDocument(final).cardStudio).map(row => row.assetId), ids);
});

test('Q08 Regift removes private sticker placements and retains reusable stock art', () => {
  const { document, ids } = placed();
  const sent = publicDocument(document);
  const clean = validateDocument(cleanGiftLayout(sent));
  assert.deepEqual(assetIds(clean), []);
  assert.deepEqual(clean.assets, []);
  assert.deepEqual(cardStickerUses(clean.cardStudio).map(item => item.ref), ['daisy', 'cherry']);
  assert.equal(clean.cardStudio.items.paper, undefined);
  assert.equal(clean.cardStudio.items.sticker, undefined);
  assert.doesNotMatch(JSON.stringify(clean), /uploaded-image|PRIVATE/);
  for (const id of ids) assert(!JSON.stringify(clean).includes(id));
  assert.deepEqual(uploaded(sent.cardStudio).map(row => row.assetId), ids);
});

test('Q08 A regift must not carry personal text, sender letters, event fields or handwriting across accounts', () => {
  const { document } = placed('invitation');
  addPersonalText(document);
  const sent = publicDocument(validateDocument(document));
  const clean = validateDocument(cleanGiftLayout(sent));
  assert.doesNotMatch(JSON.stringify(clean), /PRIVATE|2032-03-04|18:30|XYZ/);
  assert.equal(clean.cardStudio.card.ink, undefined);
  assert.equal(clean.cardStudio.pages[1].card.ink, undefined);
});

test('Personal red-packet titles stay on the original gift and authored template only', () => {
  const document = createDocument({ presetId: 'envelope-basic' });
  document.cardStudio = createCardDesign({ mode: 'greeting' });
  const { envelope } = document.cardStudio;
  Object.assign(envelope, { delivery: 'red-packet', packetShape: 'straight', packetTitle: secret });
  for (const delivery of ['red-packet', 'envelope']) {
    // Switching the wrapping can leave a title on a currently hidden packet.
    envelope.delivery = delivery;
    const snapshot = publicDocument(validateDocument(document));
    const copies = [
      validateDocument(cleanGiftLayout(snapshot)).cardStudio,
      cleanTemplate(original(document), fields).cardStudio,
      setLayoutFromDraft(document, new Set()),
    ];
    for (const copy of copies) {
      assert.equal(copy.envelope.packetTitle, undefined);
      assert.equal(copy.envelope.delivery, delivery);
      assert.equal(copy.envelope.packetShape, 'straight');
    }
    assert.equal(snapshot.cardStudio.envelope.packetTitle, secret);
    assert.equal(authoredSetDefinition(document).document.envelope.packetTitle, secret);
    assert.equal(envelope.packetTitle, secret);
  }
});

test('Q08 A catalog track survives a regift without a private title', () => {
  const { document } = placed();
  document.cardStudio.music = { trackId: 'music-happy', title: secret };
  const sent = publicDocument(validateDocument(document));
  assert.deepEqual(cleanGiftLayout(sent).cardStudio.music, { trackId: 'music-happy' });
  assert.equal(sent.cardStudio.music.title, secret);
});

test('Q08 A regift with private media retains an editable frame without dangling image, music or video references', () => {
  const { document } = placed('invitation');
  addMedia(document);
  const sent = publicDocument(validateDocument(document));
  const clean = validateDocument(cleanGiftLayout(sent));
  assert.deepEqual(clean.assets, []);
  assert.deepEqual(assetIds(clean), []);
  assert.equal(clean.cardStudio.card.elements.find(row => row.type === 'image')?.props.assetId, null);
  assert.doesNotMatch(JSON.stringify(clean), /PRIVATE/);
});

test('Q10 Community conversion strips all sender data, preserves style and selected bindings and leaves draft unchanged', () => {
  const { document } = placed('invitation');
  addPersonalText(document);
  addMedia(document);
  const design = original(validateDocument(document));
  const baseline = structuredClone(design);
  const clean = validateDocument(cleanTemplate(design, fields));
  assert.deepEqual(design, baseline);
  const studio = clean.cardStudio;
  assert.equal(studio.mode, 'invitation');
  assert.equal(studio.pages[1].transition, 'slide');
  assert.equal(studio.card.ink, undefined);
  assert.equal(studio.pages[1].card.ink, undefined);
  assert.equal(studio.envelope.letter, undefined);
  assert.equal(studio.music, undefined);
  assert.deepEqual(studio.event, {});
  assert.deepEqual(Object.keys(studio.items), ['card']);
  assert.deepEqual(clean.assets, []);
  assert.deepEqual(assetIds(clean), []);
  assert.deepEqual(cardStickerUses(studio).map(item => item.ref), ['daisy']);
  assert.equal(studio.card.elements.find(row => row.type === 'image').props.assetId, null);
  const message = studio.card.elements.find(row => row.type === 'text');
  assert.equal(message.props.binding, 'message');
  assert.equal(message.props.color, '#335577');
  assert.equal(message.rotation, -15);
  assert.equal(studio.pages[1].card.elements.find(row => row.type === 'text').props.binding, undefined);
  const payload = JSON.stringify(clean);
  assert.doesNotMatch(payload, /PRIVATE|2032-03-04|18:30|XYZ|uploaded-image/);
  for (const id of assetIds(design.document)) assert(!payload.includes(id));
});

test('Creator templates accept blank and system drafts while excluding received and community designs', () => {
  const document = createDocument({ presetId: 'envelope-basic' });
  document.cardStudio = createCardDesign({ templateId: 'cherry-post' });
  const legacy = validateDocument(JSON.parse(JSON.stringify(document)));
  const copy = duplicateDocument(legacy);
  assert.deepEqual(publicDocument(copy).cardStudio, legacy.cardStudio);
  const blocked = design => {
    assert.equal(designView(design).canPublishTemplateSource, false);
    assert.throws(() => cleanTemplate(design, fields), { status: 403, code: 'CREATOR_SOURCE' });
  };
  const blank = original(placed().document);
  const selected = original(copy);
  selected.provenance.selectedCardTemplate = 'cherry-post';
  const catalog = structuredClone(selected);
  catalog.document.cardStudio.templateId = 'catalog-set:cherry-post:2';
  for (const design of [blank, original(legacy), selected, catalog]) {
    const view = designView(design);
    assert.equal(view.canPublishTemplateSource, true);
    assert.equal(view.provenance, undefined);
    const clean = cleanTemplate(design, fields);
    assert.equal(clean.cardStudio.templateId, null);
    assert.deepEqual(clean.assets, []);
  }
  blocked({ ...blank, source: { kind: 'template' } });
  for (const key of ['publishedEdit', 'regift', 'communityVersion', 'paidCommunity', 'derived']) {
    blocked({ ...selected, provenance: { ...selected.provenance, [key]: true } });
  }
});
