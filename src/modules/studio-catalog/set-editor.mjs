import { createDocument, validateDocument } from '../../../web/js/shared/canvas/index.js';
import { cardStudioAssetIds, cardTemplate, createCardDesign, createCatalogCard } from '../../../web/js/shared/card-studio/index.js';
import { serverText } from '../../shared/locale.mjs';
import { hash } from '../designs/document-hash.mjs';
import { catalogError } from './validation.mjs';

export function setEditorView(item, locale) {
  const { definition, mode, name } = item.draft;
  const copy = key => serverText(locale, key);
  const document = createDocument({ presetId: 'envelope-basic', localize: copy });
  document.cardStudio = definition
    ? createCatalogCard({ ...item.draft, id: item.id, revision: item.revision }, { copy })
    : createCardDesign({ mode, copy });
  if (definition?.authored) {
    document.bindings = structuredClone(definition.bindings);
    document.assets = structuredClone(definition.assets);
    document.schemaVersion = document.registryVersion = 3;
  }
  const messageKey = cardTemplate(definition?.templateId)?.messageKey;
  if (messageKey) document.bindings.message.value = copy(messageKey);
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
