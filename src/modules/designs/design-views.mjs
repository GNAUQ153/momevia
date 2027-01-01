import { serverText } from '../../shared/locale.mjs';

const copy = value => structuredClone(value);

// An older catalog stored the translation key as the set name in automatic draft titles.
// Use the language of the saved timestamp and leave the sender's own titles alone.
export function repairDraftTitle(title) {
  if (!title?.startsWith('cardStudio.template.')) return title;
  const match = /^(cardStudio\.template\.[a-z0-9_-]+\.name)( [·-] )(.+)$/.exec(title);
  if (!match) return title;
  const [, key, separator, time] = match;
  const viTime = /^\d{1,2}:\d{2}\s+\d{1,2}\s+thg\s+\d{1,2}$/u;
  const enTime = /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}, \d{1,2}:\d{2}\s[AP]M$/u;
  if (viTime.test(time)) return serverText('vi', key) + separator + time;
  if (enTime.test(time)) return serverText('en', key) + separator + time;
  return title;
}

// Thiệp trống và mẫu trong thư viện hệ thống đều là bản nháp cá nhân.
// Chỉ dùng nguồn gốc do máy chủ lưu, không suy quyền từ templateId trong nội dung.
export function canPublishTemplateSource({ source, document, provenance = {} }) {
  return source?.kind === 'blank' && Boolean(document?.cardStudio) &&
    !['publishedEdit', 'communityVersion', 'paidCommunity', 'regift', 'derived'].some(key => Object.hasOwn(provenance, key));
}

export function designView(d) {
  const document = copy(d.document);
  return { id: d.id, title: repairDraftTitle(d.title), source: copy(d.source), policy: copy(d.policy), revision: d.revision, schemaVersion: document.schemaVersion, document, documentHash: d.documentHash,
    canPublishTemplateSource: canPublishTemplateSource(d),
    ...(d.provenance?.startingLocale ? { startingLocale: d.provenance.startingLocale } : {}),
    ...(d.provenance?.selectedCardTemplate ? { selectedCardTemplate: d.provenance.selectedCardTemplate } : {}),
    ...(d.provenance?.publishedEdit ? { publishedEdit: { slug: d.provenance.publishedEdit.slug } } : {}),
    createdAt: d.createdAt, updatedAt: d.updatedAt };
}
export const designSummary = d => ({ id: d.id, title: repairDraftTitle(d.title), revision: d.revision, sourceKind: d.source.kind, updatedAt: d.updatedAt, createdAt: d.createdAt });

export { giftSummary, publicGiftView } from '../gifts/publication/gift-views.mjs';
