import { effectPreview, selectedArtwork } from './media/artwork.mjs';
import { attachArtwork } from './media/attachments.mjs';
import { randomUUID } from 'node:crypto';
import { createDocument, validateDocument } from '../../../web/js/shared/canvas/index.js';
import { STICKER_IDS } from '../../../web/js/shared/card-studio/index.js';
import { setLayoutFromDraft } from '../studio-catalog/set-layout.mjs';
import { canvasError, fields } from '../designs/errors.mjs';
import { hash } from '../designs/document-hash.mjs';
import { salesConfigured } from './ledger.mjs';
import { seller } from './subscription.mjs';
import { me } from './profiles.mjs';

const allowedFields = ['message', 'photo', 'senderName', 'recipientName'];
const builtins = new Set(STICKER_IDS);
export function requireCreator(state, actor) {
  const identity = me(state, actor);
  if (!identity.canCreate) throw canvasError(403, 'CREATOR_FORBIDDEN', 'Bạn chưa có quyền tạo tác phẩm.');
  return identity.profile;
}

export function originalDraft({ source, document, provenance }) {
  return source.kind === 'blank' && document.cardStudio && !document.cardStudio.templateId &&
    !provenance?.publishedEdit && !provenance?.selectedCardTemplate && !provenance?.communityVersion && !provenance?.regift && !provenance?.derived;
}

export function cleanTemplate(design, editable, links = []) {
  const { document } = design;
  if (!originalDraft(design))
    throw canvasError(403, 'CREATOR_SOURCE', 'Hãy dùng một bản nháp tự thiết kế từ thiệp trống.');
  const layout = setLayoutFromDraft(document, builtins);
  delete layout.envelope.letter;
  // A drawing may itself contain a private message. Do not copy strokes or free text.
  for (const page of [layout.card, ...(layout.pages || []).map(item => item.card).filter(Boolean)]) {
    delete page.ink;
    for (const element of page.elements) {
      if (element.type !== 'text') continue;
      delete element.props.suffix;
      delete element.props.emphasis;
      if (!editable.includes(element.props.binding)) delete element.props.binding;
    }
  }
  const sample = createDocument({ presetId: 'envelope-basic' });
  if (links.length) sample.assets = attachArtwork(layout, document.cardStudio, links);
  sample.cardStudio = layout;
  sample.personalization = { version: 1, mode: 'manual' };
  return validateDocument(sample);
}

export function workSummary(work) {
  const { id, title, topic, style, collection, designId, designRevision, revision, mode, fields, status,
    reason, priceVnd, publishedVersionId, versionId } = work;
  return { id, title, topic, style, collection, designId, designRevision, revision, mode, fields, status,
    reason, priceVnd, publishedVersionId, versionId, effect: effectPreview(work.document), artworkIds: (work.artwork ?? []).map(link => link.id) };
}

export function ownedWork(state, actor, id, expectedRevision) {
  requireCreator(state, actor);
  const work = state.works.find(w => w.id === id && w.ownerId === actor.sub);
  if (!work) throw canvasError(404, 'WORK_NOT_FOUND', 'Không tìm thấy tác phẩm.');
  if (work.revision !== expectedRevision) throw canvasError(409, 'WORK_CONFLICT', 'Tác phẩm đã thay đổi.');
  return work;
}

export function saveWork(state, actor, input, design) {
  requireCreator(state, actor);
  if (input.priceVnd !== undefined) throw canvasError(403, 'CREATOR_PRICE', 'Chưa mở quyền bán.');
  fields(input, ['id','expectedRevision','designId','designRevision','title','topic','style','collection','fields','rights','artworkIds']);
  const invalid = () => { throw canvasError(422, 'WORK_INVALID', 'Kiểm tra nội dung và quyền tác giả.'); };
  const label = (value, min, max) => {
    if (typeof value !== 'string' || value.trim().length < min || value.length > max || /[\u0000-\u001f]/.test(value)) invalid();
    return value.trim();
  };
  if (input.rights !== true || !Array.isArray(input.fields) || input.fields.length > 4 ||
      !input.fields.every(key => allowedFields.includes(key)) || !['message', 'photo'].every(key => input.fields.includes(key))) invalid();
  if (design.ownerId !== actor.sub || design.id !== input.designId) throw canvasError(404, 'WORK_SOURCE', 'Không tìm thấy bản nháp.');
  if (design.revision !== input.designRevision) throw canvasError(409, 'WORK_CONFLICT', 'Bản nháp đã thay đổi.');
  const existing = input.id === null ? null : ownedWork(state, actor, input.id, input.expectedRevision);
  if (existing?.priceVnd && (!salesConfigured(state.flags) || !seller(state, actor.sub).canSell))
    throw canvasError(403, 'CREATOR_PRICE', 'Quyền bán không còn hiệu lực.');
  if (existing ? existing.designId !== design.id : input.expectedRevision !== 0) invalid();
  if (!existing && state.works.some(w => w.designId === design.id))
    throw canvasError(409, 'WORK_EXISTS', 'Bản nháp đã có tác phẩm. Hãy cập nhật phiên bản mới.');
  const previousIds = (existing?.artwork ?? []).map(link => link.id);
  if (!state.flags?.publish && (hash(input.artworkIds ?? previousIds) !== hash(previousIds) ||
      (previousIds.length && existing.designRevision !== design.revision)))
    throw canvasError(409, 'WORK_CONFLICT', 'Chưa mở thay đổi ảnh đi kèm.');
  const links = selectedArtwork(state, actor, design, state.flags?.publish ? input.artworkIds : previousIds);
  const artwork = links.map(({ id, hash, width, height }) => ({ id, hash, width, height }));
  const document = cleanTemplate(design, input.fields, links);
  const work = { id: existing?.id ?? randomUUID(), ownerId: actor.sub, designId: design.id, designRevision: design.revision,
    title: label(input.title, 2, 80), topic: label(input.topic, 0, 50), style: label(input.style, 0, 50),
    collection: label(input.collection, 0, 50), fields: [...new Set(input.fields)], mode: document.cardStudio.mode,
    revision: input.expectedRevision + 1, versionId: null, document, artwork, digest: hash(document), status: 'draft', reason: '',
    rightsAt: new Date().toISOString(), priceVnd: existing?.priceVnd ?? 0, publishedVersionId: existing?.publishedVersionId ?? null };
  if (existing) Object.assign(existing, work);
  else state.works.unshift(work);
  return { work: workSummary(work) };
}
