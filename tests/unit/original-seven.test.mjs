import assert from 'node:assert/strict';
import test from 'node:test';
import { createDocument, templatePreviewDocument } from '../../web/js/shared/canvas/presets.js';
import { duplicateDocument, publicDocument, validateDocument } from '../../web/js/shared/canvas/schema.js';
import { editInvitation, invitationSlots, publicInvitation } from '../../web/js/shared/canvas/invitation.js';
import { scenePresentation } from '../../web/js/shared/canvas/scene-presentation.js';
import { stationeryEnvelopeSvg } from '../../web/js/shared/canvas/stationery-envelope.js';
import { stationeryArtwork } from '../../web/js/shared/canvas/stationery-artwork.js';
import { STUDIO_ENVELOPE_CONSTRUCTION } from '../../web/js/shared/canvas/studio-envelope-art.js';
import { invitationChapters } from '../../web/js/shared/canvas/invitation-chapters.js';
import { STATIONERY_TEMPLATES } from '../../web/js/shared/canvas/original-seven-meta.js';
import { enforceEditPolicy } from '../../src/modules/designs/edit-policy.mjs';

test('the seven native templates support both modes with editable card and envelope layers', () => {
  for (const [id, metadata] of Object.entries(STATIONERY_TEMPLATES)) {
    const doc = createDocument({ template: { id } });
    assert.equal(Boolean(doc.invitation), metadata.cardType === 'invitation');
    assert(!doc.envelopeStudio);
    assert(doc.elements.some(layer => layer.props.sourceArtwork));
    assert.equal(doc.elements.filter(layer => layer.props.stationeryItem).length, 4);
    const cover = templatePreviewDocument({ id });
    assert.equal(cover.entrySceneId, 'scene-cover');
    for (const enabled of [true,false]) {
      editInvitation(doc, 'enabled', enabled, { optionalDetails:true });
      const card = doc.scenes.find(scene => scene.id === 'scene-card');
      assert(scenePresentation(doc, card).elements.some(layer => layer.id === (enabled ? 'to-event' : 'to-response')));
      assert(!scenePresentation(doc, card).elements.some(layer => layer.id === (enabled ? 'to-response' : 'to-event')));
      assert.doesNotThrow(() => validateDocument(doc, { mode:'publish', requiredBindings:[] }));
      assert.deepEqual(publicDocument(doc).elements.find(layer => layer.id === 'to-event').showInMode, 'invitation');
      assert.doesNotThrow(() => duplicateDocument(doc));
    }
  }
});

test('partial event details enable only their own controls and mode toggles preserve the entered time', () => {
  const doc = createDocument({ template: { id:'birthday-dinner' } });
  editInvitation(doc,'enabled',true,{ optionalDetails:true });
  editInvitation(doc,'date','2027-05-08T19:35');
  assert.equal(publicInvitation(doc), undefined);
  assert.equal(publicInvitation(doc, {allowPartial:true}).eventAt, '2027-05-08T12:35:00.000Z');
  editInvitation(doc,'enabled',false);
  editInvitation(doc,'enabled',true,{ optionalDetails:true });
  assert.equal(doc.invitation.eventAt, '2027-05-08T12:35:00.000Z');
  editInvitation(doc,'date','');
  editInvitation(doc,'venue','QA Venue');
  assert.equal(publicInvitation(doc,{allowPartial:true}).venue,'QA Venue');
  assert.equal(publicInvitation(doc,{allowPartial:true}).eventAt,null);
  assert.equal(invitationSlots(doc).venue.props.text,'QA Venue');
  assert.doesNotThrow(() => publicDocument(doc));
});

test('approved artwork and masks fail closed and optional event details cannot weaken another template', () => {
  const chrome = createDocument({ template: { id:'liquid-chrome' } });
  const photo = chrome.elements.find(layer => layer.id === 'card-photo');
  photo.props.sourceArtwork = 'https://example.test/photo.png';
  assert.throws(() => validateDocument(chrome), /Unknown stationery artwork/);
  photo.props.sourceArtwork = 'chrome-heart-photo';
  photo.props.sourceMask = 'chrome-headline';
  assert.throws(() => validateDocument(chrome), /approved photo mask/);
  const existing = createDocument({ template: { id:'garden-tea' } });
  const changed = structuredClone(existing);
  changed.invitation.optionalDetails = true;
  assert.throws(() => enforceEditPolicy({
    source:{ templateId:'garden-tea' }, policy:{ kind:'sender-basic' }, document:existing,
  }, changed), error => error.code === 'INVITATION_SOURCE_UNSUPPORTED');
});


test('source envelope construction pins its own liner and preserves rendering of older snapshots', () => {
  for (const id of Object.keys(STATIONERY_TEMPLATES)) {
    const document = createDocument({ template:{ id } });
    const closed = document.elements.find(layer => layer.id === 'open-gift');
    const opened = document.elements.find(layer => layer.id === 'open-envelope-art');
    assert.equal(closed.props.stationeryConstruction, STUDIO_ENVELOPE_CONSTRUCTION);
    assert.equal(opened.props.stationeryConstruction, STUDIO_ENVELOPE_CONSTRUCTION);
    const liner = stationeryArtwork(closed.props.stationeryLinerSource);
    assert.equal(liner.suite, id);
    assert.equal(closed.props.stationeryLinerSource, opened.props.stationeryLinerSource);
    assert.match(stationeryEnvelopeSvg(closed.props, id), /viewBox="0 0 600 560"/);
    assert.match(stationeryEnvelopeSvg(closed.props, id), /class="gift-stationery-seal"/);
    assert.match(stationeryEnvelopeSvg(opened.props, id), /class="gift-stationery-open-flap" opacity="1"/);

    delete closed.props.stationeryConstruction;
    const legacy = publicDocument(document).elements.find(layer => layer.id === 'open-gift');
    assert.equal(legacy.props.stationeryConstruction, undefined);
    assert.match(stationeryEnvelopeSvg(legacy.props, id), /viewBox="-4 -4 328 318"/);
  }
});

test('only the two source envelope scenes receive an approved atmosphere, with legacy colors still valid', () => {
  for (const id of Object.keys(STATIONERY_TEMPLATES)) {
    const doc = createDocument({ template:{ id } });
    const hero = doc.scenes.filter(scene => scene.background.studioAtmosphere);
    assert.deepEqual(hero.map(scene => scene.id),['scene-cover','scene-envelope']);
    for (const scene of hero) assert.equal(scene.background.studioAtmosphere,id);
    for (const scene of hero) delete scene.background.studioAtmosphere;
    assert.deepEqual(publicDocument(doc).scenes.map(scene => scene.background.studioAtmosphere),Array(doc.scenes.length).fill(undefined));

    hero[0].background.studioAtmosphere = 'url(unsafe)';
    assert.throws(() => validateDocument(doc));
  }
});

test('six invitation chapters and Birthday Dinner wide roles survive publication and duplication', () => {
  for (const id of Object.keys(STATIONERY_TEMPLATES)) {
    const doc = createDocument({template:{id}});
    const wide = id === 'birthday-dinner';
    const published = publicDocument(duplicateDocument(doc));
    assert.deepEqual(invitationChapters(published).map(scene=>scene.invitationChapter),
      ['music',wide?'birthday-card':'card','event','album','video','response']);
    const wideLayers = published.elements.filter(e=>e.invitationWideRole);
    assert.equal(wideLayers.length,wide?8:0);
    for (const scene of doc.scenes) delete scene.invitationChapter;
    assert.deepEqual(invitationChapters(publicDocument(doc)),[]);
  }
});
