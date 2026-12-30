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

const plainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const importedNames = value => typeof value === 'string' ? { vi: value, en: value }
  : plainObject(value) && typeof value.vi === 'string' && typeof value.en === 'string' ? { vi: value.vi, en: value.en } : null;

/**
 * Nội dung một file JSON Admin nhập làm mẫu thiệp: một bộ trong danh mục mẫu (mục trong `sets`, hoặc bản có `draft`)
 * (cả dạng `{ item }` của trang chi tiết mẫu Admin) hoặc tài liệu thiệp có phần `cardStudio`. Chỉ nhận mẫu tự soạn trong
 * Studio: bộ dựng sẵn trong mã đã có ở mọi máy chủ, còn file chỉ có lời chúc và các cảnh thì thiếu thiết kế thiệp.
 */
export function importedSet(input, locale) {
  const source = plainObject(input?.item) ? input.item : input;
  if (!plainObject(source)) throw catalogError(422, 'STUDIO_CATALOG_IMPORT_UNSUPPORTED');
  const entry = plainObject(source.draft) ? { ...source.draft, id: source.id } : source;
  const id = typeof entry.id === 'string' ? entry.id : null;
  const name = importedNames(entry.name ?? entry.title);
  const description = importedNames(entry.description);
  const topics = Array.isArray(entry.topics) ? entry.topics : null;
  const { definition } = entry;
  if (plainObject(definition)) {
    if (definition.type !== 'layout' || definition.authored !== true || !plainObject(definition.document))
      throw catalogError(422, 'STUDIO_CATALOG_IMPORT_UNSUPPORTED');
    const mode = definition.document.mode === 'invitation' ? 'invitation' : 'greeting';
    const { document } = setEditorView({ id: 'import', revision: 0, draft: { definition, mode, name: name ?? { vi: '', en: '' } } }, locale);
    return { id, name, description, topics, document };
  }
  // Tài liệu thiệp: `title` chỉ là tên đi kèm, không thuộc tài liệu nên bỏ ra trước khi kiểm tra.
  if (plainObject(source.cardStudio)) {
    const { title: _title, ...document } = source;
    return { id: null, name, description: null, topics: null, document };
  }
  throw catalogError(422, 'STUDIO_CATALOG_IMPORT_UNSUPPORTED');
}

export function authoredSetDefinition(input) {
  const document = validateDocument(input);
  if (!document.cardStudio) throw catalogError(422, 'STUDIO_CATALOG_CARD_STUDIO_REQUIRED');
  const referenced = new Set(cardStudioAssetIds(document.cardStudio));
  return { type: 'layout', authored: true, document: { ...document.cardStudio, templateId: null },
    bindings: document.bindings, personalization: document.personalization?.mode === 'self' ? 'self' : 'manual',
    assets: document.assets.filter(asset => referenced.has(asset.assetId)) };
}
