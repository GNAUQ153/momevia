import { mysqlDate } from '../../src/infrastructure/mysql/datetime.mjs';

// Old snapshots omit the optional columns. A newer reply must retain its
// recipient scope, original deadline and author proof through a storage change.
export function replyImportRow(reply) {
  if (Object.hasOwn(reply, 'editKey')) throw new Error('Source reply contains a browser-only edit key.');
  const row = {
    id: reply.id, gift_id: reply.giftId, name: reply.name,
    message: reply.message, created_at: mysqlDate(reply.createdAt),
  };
  const revision = reply.editRevision ?? 0;
  const hasAuthor = reply.editKeyHash != null || reply.originalMessageHash != null || revision !== 0;
  if (reply.readStatus != null) row.read_status = reply.readStatus;
  if (reply.recipientId != null) row.recipient_id = reply.recipientId;
  if (reply.cardName != null) row.card_name = reply.cardName;
  if (!hasAuthor) return row;
  const hash = /^[a-f0-9]{64}$/;
  if (typeof reply.editKeyHash !== 'string' || !hash.test(reply.editKeyHash) ||
      typeof reply.originalMessageHash !== 'string' || !hash.test(reply.originalMessageHash) ||
      !Number.isSafeInteger(revision) || revision < 0 || revision > 4294967295) {
    throw new Error('Invalid reply author metadata in the source snapshot.');
  }
  return { ...row, edit_key_hash: reply.editKeyHash, original_message_hash: reply.originalMessageHash, edit_revision: revision };
}
