import { createDocument, validateDocument } from '../../../web/js/shared/canvas/index.js';
import { cardStudioAssetIds, cardTemplate, createCardDesign, createCatalogCard } from '../../../web/js/shared/card-studio/index.js';
import { serverText } from '../../shared/locale.mjs';
import { hash } from '../designs/document-hash.mjs';
import { catalogError } from './validation.mjs';

export function setEditorView(item, locale) {
  const { definition, mode, name } = item.draft;
  const copy = key => serverText(locale, key);
  const document = createDocument({ presetId: definition ? 'envelope-basic' : 'blank', localize: copy });
  document.cardStudio = definition
    ? createCatalogCard({ ...item.draft, id: item.id, revision: item.revision }, { copy })
    : createCardDesign({ mode, copy });
  if (!definition) {
    const design = document.cardStudio;
    design.background = { kind: 'solid', color: '#ffffff', accent: '#ffffff' };
    if (mode === 'invitation') {
      design.details.blocks = [];
      design.event.rsvp = false;
    }
  }
  if (definition?.authored) {
    document.bindings = structuredClone(definition.bindings);
    document.assets = structuredClone(definition.assets);
    document.schemaVersion = document.registryVersion = 3;
  }
  const messageKey = cardTemplate(definition?.templateId)?.messageKey;
  if (messageKey) document.bindings.message.value = copy(messageKey);
  // Mẫu mới dựng từ bộ có sẵn: chưa có phiên bản nào nên không mang mã của bộ gốc.
  if (item.revision === 0) document.cardStudio.templateId = null;
  document.personalization = { version: 1, mode: definition?.personalization ?? 'manual' };
  return { id: 'catalog-set:' + item.id, title: name[locale], revision: item.revision,
    document, documentHash: hash(document) };
}

export function authoredSetDefinition(input) {
  const document = validateDocument(input);
  if (!document.cardStudio) throw catalogError(422, 'STUDIO_CATALOG_CARD_STUDIO_REQUIRED');
  const referenced = new Set(cardStudioAssetIds(document.cardStudio));
  return { type: 'layout', authored: true, document: { ...document.cardStudio, templateId: null },
    bindings: document.bindings, personalization: document.personalization?.mode === 'self' ? 'self' : 'manual',
    assets: document.assets.filter(asset => referenced.has(asset.assetId)) };
}
