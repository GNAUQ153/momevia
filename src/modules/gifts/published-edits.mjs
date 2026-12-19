import { randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { canvasError, fields, revision, uuid } from '../designs/errors.mjs';
import { designView, repairDraftTitle } from '../designs/design-views.mjs';
import { hash } from '../designs/document-hash.mjs';
import { requireLocalVideo } from '../designs/local-video.service.mjs';
import { assetIds, publicDocument, validateDocument } from '../../../web/js/shared/canvas/index.js';
import { publicInvitation } from '../../../web/js/shared/canvas/invitation.js';
import { runtimeVersionFor } from '../../../web/js/shared/canvas/schema.js';
import { requireActiveGift } from './access.mjs';
import { effectiveSnapshot, eventVersion } from './event-corrections.mjs';

export const contentRevision = gift => gift.contentEdits?.length ?? 0;
export const supportsContentEdit = gift => gift.sourceKind === 'blank' && Boolean(gift.documentSnapshot?.cardStudio);
export function contentEditUsage(gift, systemLimit = 1) {
  const available_edit = Math.max(systemLimit, gift.available_edit ?? 1);
  return { edited: contentRevision(gift), available_edit };
}

function requireEditable(gift) {
  if (!supportsContentEdit(gift)) throw localizedError(422, 'gift.contentEdit.unsupported');
  requireActiveGift(gift);
}

function requireRemaining(gift, systemLimit) {
  const usage = contentEditUsage(gift, systemLimit);
  if (usage.edited >= usage.available_edit) throw localizedError(409, 'gift.contentEdit.limitReached');
}

export function setContentEditLimit(gift, input, systemLimit) {
  fields(input, ['available_edit']);
  if (!supportsContentEdit(gift)) throw localizedError(422, 'gift.contentEdit.unsupported');
  const { available_edit } = input;
  if (!Number.isSafeInteger(available_edit) || available_edit < 1)
    throw localizedError(422, 'errors.validation');
  const current = contentEditUsage(gift, systemLimit);
  if (available_edit < current.available_edit) throw localizedError(409, 'admin.gifts.editLimitConflict');
  if (available_edit > current.available_edit) gift.available_edit = available_edit;
  return contentEditUsage(gift, systemLimit);
}

export async function startContentEdit(service, actor, gift, body, systemLimit) {
  service.requireEdit();
  service.requireProfile();
  fields(body, ['mutationId']);
  uuid(body.mutationId);
  requireEditable(gift);
  requireRemaining(gift, systemLimit);
  const requestHash = hash({ editPublishedGift: gift.id });
  const previous = await service.repository.findCreate(actor.sub, body.mutationId, requestHash);
  if (previous) return designView(previous.design);
  const document = validateDocument(effectiveSnapshot(gift));
  const now = new Date().toISOString();
  const design = {
    id: randomUUID(), ownerId: actor.sub, title: repairDraftTitle(gift.title || gift.templateTitle), source: { kind: 'blank' },
    provenance: { adapter: 'blank', artworkIds: document.assets.map(ref => ref.assetId), ...(gift.paidCommunity && { paidCommunity: true }), publishedEdit: { giftId: gift.id, slug: gift.slug,
      contentRevision: contentRevision(gift), eventVersion: eventVersion(gift) } },
    policy: { kind: 'sender-basic', lockedElements: {} }, revision: 1, document, documentHash: hash(document),
    createdAt: now, updatedAt: now, archivedAt: null,
  };
  const result = await service.repository.create(actor.sub, body.mutationId, requestHash, design);
  return designView(result.design);
}

export async function applyContentEdit(service, actor, gift, body, recoveredClockIds, readSettings) {
  service.requireEdit();
  service.requireProfile();
  fields(body, ['designId', 'expectedRevision', 'expectedDocumentHash']);
  uuid(body.designId, 'designId');
  revision(body.expectedRevision);
  if (!/^sha256:[a-f0-9]{64}$/.test(body.expectedDocumentHash ?? '')) throw localizedError(422, 'errors.validation');
  const terms = await service.cardPlans?.contentEditTerms(gift);
  return service.publication.updatePublishedGift(actor.sub, gift.id, body, async (current, loadDesign, connection) => {
    const { available_edit: systemLimit } = await readSettings(connection);
    const previous = current.contentEdits?.find(item => item.designId === body.designId);
    if (previous?.revision === body.expectedRevision && previous.documentHash === body.expectedDocumentHash)
      return { usage: contentEditUsage(current, systemLimit), replayed: true };
    requireEditable(current);
    const { design, getAsset } = await loadDesign();
    const target = design.provenance?.publishedEdit;
    if (target?.giftId !== current.id) throw localizedError(404, 'errors.gift.notFound');
    requireRemaining(current, systemLimit);
    if (target.contentRevision !== contentRevision(current) || target.eventVersion !== eventVersion(current))
      throw localizedError(409, 'gift.contentEdit.conflict');

    const original = effectiveSnapshot(current);
    if (hash(design.document.personalization ?? null) !== hash(original.personalization ?? null) ||
        (current.recipientMode !== undefined && current.recipientMode !== 'manual' && design.document.bindings.recipientName.value !== original.bindings.recipientName.value))
      throw localizedError(422, 'gift.contentEdit.deliveryLocked');
    // Legacy event fields still use the existing correction operation and its RSVP/clock rules.
    if (hash(publicInvitation(design.document) ?? null) !== hash(publicInvitation(original) ?? null))
      throw localizedError(422, 'gift.contentEdit.eventLocked');
    if (design.document.assets.some(asset => asset.kind === 'video')) requireLocalVideo();
    const check = await service.check(design, { getAsset, delivery: current.deliveryMode === 'single' || (current.recipientMode ?? 'manual') !== 'manual',
      existingPublication: true, anonymous: current.anonymous === true });
    const blockers = [...check.blockers, ...(terms?.(design.document, original) ?? [])];
    if (blockers.length) throw canvasError(422, 'PUBLISH_BLOCKED', 'Thiệp chưa đủ điều kiện cập nhật.', blockers);
    const document = publicDocument(design.document);
    // Thiệp gửi ẩn danh giữ nguyên bí danh khi sửa nội dung, không lộ tên trong bản nháp.
    if (current.anonymous === true) document.bindings.senderName = { ...document.bindings.senderName, value: current.senderName };
    if (design.title === (current.title || current.templateTitle) && hash(document) === hash(publicDocument(original)))
      throw localizedError(422, 'gift.contentEdit.noChanges');
    // The JSON profile can yield during validation. Check again immediately before the atomic write.
    const appliedLimit = connection ? systemLimit : (await readSettings()).available_edit;
    requireRemaining(current, appliedLimit);
    const runtimeVersion = runtimeVersionFor(document);
    const version = { id: randomUUID(), designId: design.id, revision: design.revision, schemaVersion: document.schemaVersion,
      runtimeVersion, documentHash: design.documentHash, document, createdAt: new Date().toISOString() };
    Object.assign(current, {
      title: design.title, designVersionId: version.id, documentSnapshot: document, runtimeVersion, assetIds: assetIds(document),
      recipientName: document.bindings.recipientName.value, senderName: document.bindings.senderName.value, message: document.bindings.message.value,
    });
    if (recoveredClockIds && !Array.isArray(current.eventClockIds)) current.eventClockIds = recoveredClockIds;
    (current.contentEdits ??= []).push({ designId: design.id, revision: design.revision, documentHash: design.documentHash });
    return { version, usage: contentEditUsage(current, appliedLimit), replayed: false };
  });
}
