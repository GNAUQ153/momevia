import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { localizedError } from '../../../shared/http.mjs';
import { sanitizeText } from '../../../shared/security.mjs';
import { requireGiftPermission } from '../access.mjs';
import { receiptFor } from '../recipients.mjs';

const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const replyUuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const editWindow = 24 * 60 * 60 * 1000;
const authorNotFound = () => localizedError(404, 'errors.gift.replyAuthorNotFound');
const conflict = () => localizedError(409, 'errors.gift.replyEditConflict');

function decodeEditKey(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  const bytes = Buffer.from(value, 'base64url');
  return bytes.length === 32 && bytes.toString('base64url') === value ? bytes : null;
}

function keyHash(id, key) {
  return createHash('sha256').update('reply-author-v1:' + id + ':').update(key).digest('hex');
}

function matchingHash(a, b) {
  return typeof a === 'string' && typeof b === 'string' && /^[0-9a-f]{64}$/.test(a) && /^[0-9a-f]{64}$/.test(b)
    && timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function replyProof(id, message, editKey, intentId) {
  if (editKey === undefined) return {};
  const key = decodeEditKey(editKey);
  if (!key || typeof intentId !== 'string' || !uuid.test(intentId)) throw localizedError(422, 'errors.gift.replyIntent');
  return { editKeyHash: keyHash(id, key), editRevision: 0,
    originalMessageHash: createHmac('sha256', key).update('reply-message-v1:' + id + ':').update(message).digest('hex') };
}

export function scopedReplyId(gift, receipt, intentId) {
  return replyId(receipt ? `${gift.id}:${receipt.id}` : gift.id, intentId);
}

export function replyRecipient(gift, token) {
  return gift.deliveryMode === 'single' ? null : receiptFor(gift, token);
}

export function checkReplySubmissionScope(gift, invite, token, recipientId) {
  if (!gift) throw localizedError(404, 'errors.gift.notFound');
  requireGiftPermission(gift, invite, 'canSend');
  if ((replyRecipient(gift, token)?.id ?? null) !== (recipientId ?? null)) throw localizedError(403, 'recipient.error.receipt');
}
export function replyId(giftId, intentId) {
  if (intentId === undefined) return randomUUID();
  if (typeof intentId !== 'string' || !uuid.test(intentId)) throw localizedError(422, 'errors.gift.replyIntent');
  const hex = createHash('sha256').update(`${giftId}:${intentId.toLowerCase()}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function checkReplyReplay(previous, intended) {
  const sameMessage = previous.editKeyHash
    ? matchingHash(previous.editKeyHash, intended.editKeyHash) && matchingHash(previous.originalMessageHash, intended.originalMessageHash)
    : previous.message === intended.message;
  if (previous.name !== intended.name || !sameMessage || previous.recipientId !== intended.recipientId)
    throw localizedError(409, 'errors.gift.replyConflict');
  return previous;
}

// Thiệp gửi một người, hoặc người nhận có tên (link riêng, tự xác nhận tên): mỗi người nhận chỉ một lời đáp.
// Link chung không phân biệt được người nhận nên chỉ giới hạn trên từng trình duyệt (xem card-reply.js).
export function oneReplyPerRecipient(gift, recipientId) {
  return Boolean(recipientId) || gift.deliveryMode === 'single';
}

// Gọi trong khoá của kho lưu, sau bước nhận lại cùng một lần gửi (replay), trước khi thêm lời đáp mới.
export function checkFirstReply(gift, reply, replies) {
  const owner = reply.recipientId ?? null;
  if (oneReplyPerRecipient(gift, owner) && replies.some(item => (item.recipientId ?? null) === owner))
    throw localizedError(409, 'errors.gift.replyAlreadySent');
}

export function replyView(reply, owner = false) {
  const { id, giftId, name, message, createdAt, readStatus, recipientId, cardName } = reply;
  return { id, giftId, name, message, createdAt, ...(owner ? { recipientId, cardName, unread: readStatus === 'unread' } : {}) };
}

export function authorMetadata(reply, canSend) {
  const cutoff = Date.parse(reply.createdAt) + editWindow;
  if (!Number.isFinite(cutoff)) throw authorNotFound();
  return { editableUntil: new Date(cutoff).toISOString(), revision: reply.editRevision, canEdit: canSend && Date.now() < cutoff };
}

// Resolve the recipient-specific intent for recovery, including when the original POST response was lost.
export function authoredReplyId(gift, invite, token, body) {
  requireGiftPermission(gift, invite);
  const receipt = replyRecipient(gift, token);
  if (typeof body.intentId !== 'string' || !uuid.test(body.intentId)) throw authorNotFound();
  return scopedReplyId(gift, receipt, body.intentId);
}

// The repository provides the current gift and original reply together inside its lock.
export function authorOperation(gift, reply, invite, token, body, editing) {
  const permissions = requireGiftPermission(gift, invite, editing ? 'canSend' : 'canOpen');
  const receipt = replyRecipient(gift, token);
  const key = decodeEditKey(body.editKey);
  if (!reply || reply.giftId !== gift.id || (reply.recipientId ?? null) !== (receipt?.id ?? null)
    || !key || !matchingHash(reply.editKeyHash, keyHash(reply.id, key))) throw authorNotFound();
  const author = authorMetadata(reply, permissions.canSend);
  if (!editing) return { changed: false, response: { reply: replyView(reply), author } };
  if (!author.canEdit) throw localizedError(410, 'errors.gift.replyEditExpired');
  const message = sanitizeText(body.message, 1000);
  if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) throw localizedError(422, 'errors.validation');
  if (body.expectedRevision !== author.revision &&
      !(body.expectedRevision === author.revision - 1 && message === reply.message)) throw conflict();
  const changed = message !== reply.message;
  if (changed) author.revision++;
  return { changed, response: { reply: { ...replyView(reply), message }, author } };
}

export function readRequestIds(body) {
  if (!Array.isArray(body.ids) || body.ids.length < 1 || body.ids.length > 100 ||
      body.ids.some(id => typeof id !== 'string' || !replyUuid.test(id)))
    throw localizedError(422, 'errors.gift.replySelection');
  return new Set(body.ids);
}
