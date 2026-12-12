import { t } from '../../core/i18n.js';
import { createDocument, validateDocument } from '../../shared/canvas/index.js';
import {
  CARD_CHOICES, CARD_MUSIC_TYPES, cardStudioAssetIds, cardTemplate, catalogTemplateRef,
  createCardDesign, createCatalogCard, remapCardMedia,
} from '../../shared/card-studio/index.js';
import { catalogSetAssetUrl } from '../../shared/card-studio/templates.js';
import { trialHeaders } from '../analytics/journey.js';

const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const templateChanged = () => new Error(t('guestDraft.templateChanged'));

// Dựng tài liệu có thể sửa như DesignsService.create. Mẫu xem thử chứa chữ và ảnh minh hoạ.
export function createGuestDesign({ id, title, cardMode, cardSet = null, catalogSets = null }) {
  if (!uuid.test(id) || !CARD_CHOICES.mode.includes(cardMode)) throw new Error(t('editor.save.notReady'));
  const selected = cardSet && catalogSets?.find(item => item.id === cardSet);
  if (cardSet && !selected && (catalogSets || !cardTemplate(cardSet))) throw templateChanged();
  const document = createDocument({ presetId: 'envelope-basic', localize: t });
  const options = { mode: cardMode, copy: t };
  document.cardStudio = selected ? createCatalogCard(selected, options) : createCardDesign({ ...options, templateId: cardSet });
  document.personalization = { version: 1, mode: 'manual' };
  if (selected?.definition.authored) {
    const definition = selected.definition;
    document.schemaVersion = document.registryVersion = 3;
    document.bindings = structuredClone(definition.bindings);
    document.personalization.mode = definition.personalization;
    const used = new Set(cardStudioAssetIds(document.cardStudio));
    document.assets = definition.assets.filter(ref => used.has(ref.assetId));
  } else {
    const messageKey = cardTemplate(selected ? selected.definition.templateId : cardSet)?.messageKey;
    if (messageKey) document.bindings.message.value = t(messageKey);
  }
  return {
    id, title, initialTitle: title, cardMode, cardSet, revision: 0, edited: false,
    document: validateDocument(document), assets: [], templateAssets: structuredClone(document.assets),
  };
}

export function guestCatalogAssetUrl(draft, assetId) {
  const ref = catalogTemplateRef(draft.document.cardStudio.templateId);
  return ref && draft.templateAssets.some(asset => asset.assetId === assetId)
    ? catalogSetAssetUrl(ref, assetId) : '';
}

const uploads = {
  image: ['assets', ['image/jpeg', 'image/png', 'image/webp']],
  audio: ['audio', ['audio/wav']],
  music: ['music', CARD_MUSIC_TYPES],
  video: ['video', ['video/webm']],
};

// Không tải lên tệp đã bị gỡ khỏi thiệp hoặc tin đường dẫn/headers lưu trong IndexedDB.
function mediaForClaim(draft, document) {
  const used = new Set(cardStudioAssetIds(document.cardStudio));
  const originals = draft.templateAssets.filter(ref => used.has(ref.assetId));
  const files = new Map(draft.assets.map(file => [file.id, file]));
  const pending = [];
  for (const { assetId, kind } of document.assets) {
    if (!used.has(assetId) || originals.some(ref => ref.assetId === assetId && ref.kind === kind)) continue;
    const file = files.get(assetId);
    const [endpoint, types] = uploads[kind];
    if (!uuid.test(assetId) || file?.endpoint !== endpoint || !types.includes(file.type) ||
        !(file.body instanceof Blob) || !file.body.size) throw new Error(t('editor.upload.notReady'));
    pending.push({ file, kind, endpoint });
  }
  return { originals, pending };
}

// Lần đầu, copyToDesign trả tài nguyên theo thứ tự khai báo của bản mẫu. Khi phát lại
// lần tạo, MySQL có thể trả bản r2 đã lưu, với các tài nguyên mẫu còn dùng ở đầu danh sách.
function mapTemplateMedia(draft, design, originals) {
  const mapping = new Map();
  const refs = design.revision === 1 ? draft.templateAssets : originals;
  for (const [index, ref] of refs.entries()) {
    const copied = design.document.assets[index];
    if (!copied || copied.kind !== ref.kind) throw templateChanged();
    mapping.set(ref.assetId, copied.assetId);
  }
  return mapping;
}

export async function claimGuestDesign({ draft, request, ownerId, onProgress }) {
  if (!ownerId || (draft.ownerId && draft.ownerId !== ownerId)) throw new Error(t('trial.otherPending'));
  const { id, cardMode, cardSet, title } = draft;
  const document = validateDocument(draft.document);
  if (!uuid.test(id) || document.cardStudio?.mode !== cardMode) throw new Error(t('editor.save.notReady'));
  const { originals, pending } = mediaForClaim(draft, document);
  const { design, localVideoAvailable } = await request('/designs/designs', {
    source: { kind: 'blank' }, presetId: 'envelope-basic', editor: 'card', mutationId: id, expectedOwnerId: ownerId,
    title: draft.initialTitle, cardMode, ...(cardSet ? { cardTemplate: cardSet, fromDesignSet: true } : {}),
  }, { headers: { 'content-type': 'application/json', ...trialHeaders(id) } });
  if (![1, 2].includes(design.revision)) throw new Error(t('editor.status.conflict'));
  const template = design.document.cardStudio.templateId;
  const selected = document.cardStudio.templateId;
  if (template !== selected && (catalogTemplateRef(template) || catalogTemplateRef(selected))) throw templateChanged();
  const path = '/designs/designs/' + encodeURIComponent(design.id);
  const mapping = mapTemplateMedia(draft, design, originals);
  const assets = new Map(originals.map(ref => [mapping.get(ref.assetId), ref.kind]));
  for (const [index, { file, endpoint, kind }] of pending.entries()) {
    const headers = { 'content-type': file.type, 'x-mutation-id': file.id };
    if (kind === 'image' && file.headers?.['x-prize-photo'] === '1') headers['x-prize-photo'] = '1';
    const { asset } = await request(path + '/' + endpoint, undefined, { method: 'POST', headers, body: file.body });
    if (!asset?.id || asset.status !== 'ready') throw new Error(t('editor.upload.notReady'));
    mapping.set(file.id, asset.id);
    assets.set(asset.id, kind);
    onProgress?.(index + 1, pending.length);
  }
  remapCardMedia(document.cardStudio, mapping);
  document.assets = Array.from(assets, ([assetId, kind]) => ({ assetId, kind }));
  validateDocument(document);

  // Tạo và lưu dùng hai bảng mã thao tác riêng. Khi thử lại, luôn ghi trên r1 để
  // chỉ nhận lại ACK cùng nội dung, không ghi đè thay đổi từ phiên khác.
  const ack = await request(path + '/save', { expectedRevision: 1, mutationId: id, title, document });
  if (ack.designId !== design.id || ack.mutationId !== id || ack.savedRevision !== 2 || !ack.documentHash)
    throw new Error(t('trial.pending'));
  if (ack.replayed) {
    const current = await request(path);
    if (current.design.revision !== ack.savedRevision || current.design.documentHash !== ack.documentHash)
      throw new Error(t('editor.status.conflict'));
    return current;
  }
  return { design: { ...design, title, document, revision: ack.savedRevision, documentHash: ack.documentHash }, localVideoAvailable };
}
