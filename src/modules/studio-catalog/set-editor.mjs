import { createDocument, validateDocument } from '../../../web/js/shared/canvas/index.js';
import { cardStudioAssetIds, cardTemplate, createCardDesign, createCatalogCard } from '../../../web/js/shared/card-studio/index.js';
import { serverText } from '../../shared/locale.mjs';
import { hash } from '../designs/document-hash.mjs';
import { catalogError } from './validation.mjs';
import { adminStarterTemplates } from '../../../web/js/shared/card-studio/templates/admin-starters.js';

export function setEditorView(item, locale) {
  const { definition, mode, name } = item.draft;
  const copy = key => serverText(locale, key);
  const document = createDocument({ presetId: 'envelope-basic', localize: copy });
  const starter = item.revision === 0 && !definition ? adminStarterTemplates[mode] : null;
  document.cardStudio = definition
    ? createCatalogCard({ ...item.draft, id: item.id, revision: item.revision }, { copy })
    : createCardDesign({ mode, templateId: starter, copy });
  if (starter) {
    document.cardStudio.templateId = null;
    document.bindings.recipientName.value = copy('cardStudio.sample.recipient');
    document.bindings.senderName.value = copy('cardStudio.sample.sender');
    document.bindings.message.value = copy(mode === 'invitation' ? 'admin.studioCatalog.createDialog.invitationMessage' : 'cardStudio.sample.message');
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
