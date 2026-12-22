import { createHmac, randomUUID } from 'node:crypto';
import { exactOpeningNameKey, openingNameKey, rosterIssues, validRosterSize } from '../../../../web/js/shared/delivery/gift-delivery.js';
import { validRecipientName } from '../../../../web/js/shared/delivery/recipient-naming.js';
import { randomId } from '../../../shared/security.mjs';
import { hashGiftPassword } from '../password.mjs';
import { namingError, requireNamingEnabled } from '../recipients.mjs';

export const nameProof = (name, secret) => createHmac('sha256', secret)
  .update('momevia:opening-name:v1:').update(openingNameKey(name)).digest('base64url');

const exactNameProof = (name, secret) => createHmac('sha256', secret)
  .update('momevia:opening-name:exact:v1:').update(exactOpeningNameKey(name)).digest('base64url');

// Never guess a different opening name from a display name in the sender's export.
export function matchesDisplayName(row, secret) {
  return Boolean(row.openingExactNameHash) && row.openingExactNameHash === exactNameProof(row.name, secret);
}

export async function prepareDelivery(input, owner, intent, secret) {
  if (input === undefined) return null;
  if (input?.mode === 'single' && Object.keys(input).length === 1) return { mode: 'single' };
  if (input?.mode !== 'roster' || Object.keys(input).some(key => key !== 'mode' && key !== 'rows')
    || !validRosterSize(input.rows) || input.rows.some(row => !row || typeof row !== 'object'
      || Object.keys(row).some(key => !['name', 'displayName', 'password'].includes(key) || typeof row[key] !== 'string')))
    throw namingError('recipient.error.list');
  requireNamingEnabled({ mode: 'list' }, owner);
  const issue = rosterIssues(input.rows).find(Boolean);
  if (issue) throw namingError(issue);
  const rows = [];
  for (const [index, row] of input.rows.entries()) {
    rows.push({
      row: index + 2,
      name: (row.displayName?.trim() || row.name.trim()).normalize('NFC'),
      openingNameHash: nameProof(row.name, secret),
      openingExactNameHash: exactNameProof(row.name, secret),
      ...(row.password ? { privatePasswordHash: await hashGiftPassword(row.password, owner, `${intent}:row:${index}`, secret) } : {}),
    });
  }
  return { mode: 'roster', rows };
}

export function giftDelivery(delivery, now) {
  if (delivery.mode === 'single') return { deliveryMode: 'single', recipientMode: 'manual', recipientTextVersion: 1, recipients: [] };
  return {
    deliveryMode: 'roster', recipientMode: 'list', recipientTextVersion: 1,
    recipients: delivery.rows.map(row => ({ ...row, id: randomUUID(), token: randomId(32), source: 'list', createdAt: now })),
  };
}

export function rosterCandidate(gift, name, secret) {
  if (!validRecipientName(name)) return null;
  const exactKey = exactNameProof(name, secret);
  const exact = gift.recipients?.find(row => row.openingExactNameHash === exactKey);
  if (exact) return exact;

  // Older rosters only stored the accent-insensitive proof. A fallback must
  // identify exactly one row, otherwise it could open another guest's card.
  const key = nameProof(name, secret);
  const matches = gift.recipients?.filter(row => row.openingNameHash === key) ?? [];
  return matches.length === 1 ? matches[0] : null;
}
