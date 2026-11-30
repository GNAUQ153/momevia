import assert from 'node:assert/strict';
import test from 'node:test';
import { serverText } from '../../src/shared/locale.mjs';
import { builtinLibraryItems } from '../../src/modules/designs/library.seed.mjs';
import { CanvasLibraryService } from '../../src/modules/designs/library.service.mjs';
import { CORRESPONDENCE_TEMPLATES } from '../../web/js/shared/canvas/correspondence-meta.js';
import { createDocument, templatePreviewDocument } from '../../web/js/shared/canvas/presets.js';
import { coverVariant } from '../../web/js/shared/canvas/refresh-21-config.js';
import { EVENT_MEDIA, NATURAL_ARTWORK_LABEL } from '../../web/js/shared/canvas/event-media.js';
import { ENVELOPE_SOURCE_PRESET } from '../../web/js/shared/canvas/studio-constants.js';
import { builtinMedia } from '../../src/modules/designs/builtin-media.mjs';
import { duplicateDocument, validateDocument } from '../../web/js/shared/canvas/schema.js';
import { prosePages } from '../../web/js/features/gift-runtime/page-fit.js';

test('Correspondence layouts publish and duplicate in either language, including direct RSVP before optional activities', () => {
  const activity = {
    'ho-so-dem-tot-nghiep': 'four-choice-quiz',
    'ga-hen-ban-cu': 'flip-card',
    'buu-thiep-hai-mua': 'flip-card',
    'vuon-ep-trong-thu': 'foldout-letter',
    've-vao-may': 'wish-pick',
    'mat-ma-dom-dom': 'scratch-ticket',
    'buu-kien-ngay-mai': 'foldout-letter',
  };
  for (const [id, meta] of Object.entries(CORRESPONDENCE_TEMPLATES)) {
    for (const locale of ['vi', 'en']) {
      const translate = (key, params) => serverText(locale, key, params);
      const draft = createDocument({ template: { id }, localize: translate });
      const preview = templatePreviewDocument({ id }, translate);
      const model = key => draft.elements.find(element => element.id === key);
      assert.deepEqual(Object.values(draft.bindings).map(value => value.value), ['', '', ''], id);
      assert.equal(draft.scenes.length, meta.scenes, id);
      assert.equal(draft.responsive.sceneOverflow, 'screen-fit');
      if (meta.scenes === 1) {
        const popup = draft.elements.find(e => e.props.kind === 'popup-card');
        assert.deepEqual(popup.props.entries.map(entry=>entry.icon), ['letter','calendar','gift',id==='da-tiec-sau-rem'?'attire':'party']);
        assert.equal(popup.props.appearance,'stationery-stickers-v3');
        assert(popup.layout.width >= 360 && popup.layout.height >= 380);
        assert(!draft.elements.some(e => e.type === 'image'));
        assert.equal(popup.props.bodyBinding,'message');
        assert(!draft.elements.some(e => e.actions?.some(action=>action.type==='goToScene')));
        validateDocument(duplicateDocument(preview), {mode:'publish'});
        continue;
      }
      assert.equal(draft.scenes.at(-1).id, 'scene-finish', id);
      assert(draft.elements.some(e => e.id === 'scene-reply-finish' && e.actions[0].targetSceneId === 'scene-finish'));
      assert(draft.elements.some(e => e.id === 'scene-finish-replay' && e.actions[0].type === 'replay'));
      const feature = draft.elements.find(e => e.props.kind === activity[id]);
      if (feature.props.kind === 'flip-card') assert.equal(feature.props.appearance, 'paper-turn-v1');
      if (feature.props.kind === 'foldout-letter') assert.equal(feature.props.paperTreatment, 'tactile-v2');
      if (['four-choice-quiz', 'wish-pick'].includes(feature.props.kind)) assert.equal(feature.effects.reaction.id, 'R03');
      const photos = draft.elements.filter(e => e.type === 'image');
      assert(photos.length > 0 && photos.every(e => e.accessibility.decorative && e.accessibility.label === NATURAL_ARTWORK_LABEL), id);
      assert(draft.assets.every(ref => !EVENT_MEDIA[ref.assetId]?.previewOnly && builtinMedia(ref.assetId)?.bytes.length), id);
      assert(draft.elements.some(e => e.props.kind === activity[id]), id);
      assert(!draft.elements.some(e => e.props.text?.startsWith('templates.')), id);

      const coverObject = model('cover-art-open');
      if (coverObject) assert.equal(coverObject.effects.reaction.id, coverObject.type === 'gift-box' ? 'R02' : 'R01');
      if (coverObject?.type === 'envelope') {
        assert.equal(coverObject.props.preset, ENVELOPE_SOURCE_PRESET);
        assert.equal(coverObject.props.paperConstruction, 'physical-v2');
        assert(draft.assets.some(ref => ref.assetId === coverObject.props.sealAssetId));
      }
      if (meta.cardType === 'invitation') {
        assert.equal(draft.personalization.mode, 'self');
        assert.equal(draft.invitation.eventAt, null);
        assert(draft.scenes[0].elementIds.some(key => model(key).actions?.some(action => action.targetSceneId === 'scene-event')));
        assert.equal(model('scene-event-rsvp').actions[0].targetSceneId, 'scene-reply');
        assert.equal(model('reply-attendance').props.replyMode, 'attendance');
      } else assert.equal(model('reply-message').props.replyMode, 'message');

      validateDocument(preview, { mode: 'publish' });
      const duplicate = duplicateDocument(preview);
      assert.notEqual(duplicate.entrySceneId, preview.entrySceneId);
      validateDocument(duplicate, { mode: 'publish' });
      for (const [variant, height] of [['catalog', 330], ['seasonal', 466]]) {
        const cover = coverVariant(preview, variant, id);
        assert.equal(cover.artboard.baseSize.height, height);
        assert(cover.elements.some(element => element.id.startsWith('cover-art-')));
        validateDocument(cover, { mode: 'publish', requiredBindings: [] });
      }
    }
  }
});

test('Stationery validates approved icons, accepts legacy documents and keeps grapheme clusters in long popups', () => {
  const document = createDocument({ template:{id:'da-tiec-sau-rem'} });
  const popup = document.elements.find(element=>element.props.kind==='popup-card');
  const old = structuredClone(document);
  const oldProps = old.elements.find(element=>element.id===popup.id).props;
  delete oldProps.appearance;
  delete oldProps.detailColor;
  for (const entry of oldProps.entries) delete entry.icon;
  assert.deepEqual(validateDocument(old),old);
  popup.props.entries[0].icon = 'external-icon';
  assert.throws(()=>validateDocument(document), error=>error.details?.[0]?.path.endsWith('.entries.0.icon'));
  const family='👨‍👩‍👧‍👦', text='Địa điểm hẹn. ' + family.repeat(25) + ' a\u0301'.repeat(8);
  const pages=prosePages(text,12,{graphemes:true});
  const segmenter=new Intl.Segmenter('vi');
  const starts=new Set(Array.from(segmenter.segment(text),x=>x.index));
  assert.equal(pages.join(''),text);
  let offset=0;
  for(const page of pages) { assert(starts.has(offset)); offset+=page.length; }
});

test('Seeding a populated Canvas library adds only missing correspondence cards', async () => {
  const ids = Object.keys(CORRESPONDENCE_TEMPLATES);
  const rows = builtinLibraryItems().filter(row => row.kind !== 'template' || !ids.slice(1).includes(row.id));
  const existing = rows.find(row => row.kind === 'template' && row.id === ids[0]);
  existing.status = 'disabled';
  existing.revision = 7;
  existing.definition.title.vi = 'Tên đã chỉnh trong Admin';
  const before = structuredClone(existing);
  const inserted = [];
  const service = new CanvasLibraryService({ withTransaction: run => run({
    async execute(sql, params) {
      if (sql.includes('FOR UPDATE')) return [[{ version: '013_canvas_library' }]];
      if (sql.startsWith('SELECT kind')) return [rows.map(row => ({ ...row, sort_order: row.sortOrder }))];
      assert(sql.startsWith('INSERT INTO canvas_library_items'));
      const [kind, id, revision, status, sortOrder, definition] = params;
      assert(!rows.some(row => row.kind === kind && row.id === id));
      inserted.push(id);
      rows.push({ kind, id, revision, status, sortOrder, definition: JSON.parse(definition) });
      return [{ affectedRows: 1 }];
    },
  }) });
  await service.seedCollections();
  await service.seedCollections();
  assert.deepEqual(inserted, ids.slice(1));
  assert.deepEqual(existing, before);
});
