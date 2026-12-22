import { RECIPIENT_LIMIT, validRecipientName } from './recipient-naming.js';
import { validGiftPassword } from '../gift-password.js';

export function exactOpeningNameKey(name) {
  return name.toUpperCase().normalize('NFC').trim().replace(/\s+/gu, ' ');
}

export function openingNameKey(name) {
  return name.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
    .replaceAll('Đ', 'D').trim().replace(/\s+/gu, ' ');
}

export function rosterIssues(rows) {
  const keys = rows.map(row => {
    const value = typeof row?.name === 'string' ? row.name : '';
    return { name: exactOpeningNameKey(value), folded: openingNameKey(value) };
  });
  const counts = new Map();
  const foldedGroups = new Map();
  for (const { name, folded } of keys) {
    if (!name) continue;
    counts.set(name, (counts.get(name) || 0) + 1);
    const group = foldedGroups.get(folded) ?? new Set();
    group.add(name);
    foldedGroups.set(folded, group);
  }
  return rows.map((row, index) => {
    const { name, folded } = keys[index];
    if (counts.get(name) > 1) return 'delivery.duplicate';
    if (!name || !validRecipientName(row.name)) return 'recipient.error.name';
    const group = foldedGroups.get(folded);
    // A spelling without accents must not be both an exact name and the
    // result of stripping accents from another guest's name.
    if (group.size > 1 && group.has(folded)) return 'delivery.ambiguousName';
    if (row.displayName && !validRecipientName(row.displayName)) return 'recipient.error.name';
    if (row.password && !validGiftPassword(row.password)) return 'gift.password.length';
    return '';
  });
}

export function validRosterSize(rows) {
  return Array.isArray(rows) && rows.length > 0 && rows.length <= RECIPIENT_LIMIT;
}
