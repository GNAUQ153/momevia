const authorPrefix = 'momevia:reply-author:v1:';
const selfPrefix = 'momevia:reply-self:v1:';
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const giftUuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const token = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;
const fingerprint = /^[\da-f]{64}$/;
const browserStorage = () => globalThis.localStorage;

export const replyScope = (giftId, receiptId) => `${giftId}:${receiptId || 'manual'}`;

function createEditKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function pendingFingerprint(editKey, input) {
  const bytes = Uint8Array.from(atob(editKey.replaceAll('-', '+').replaceAll('_', '/') + '='), byte => byte.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const stamp = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input));
  return Array.from(new Uint8Array(stamp), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function createReplyAuthorStore(scope, storage = browserStorage) {
  const prefix = `${authorPrefix}${scope}:`;
  const keyFor = intentId => prefix + intentId;
  function recordFor(intentId) {
    if (!uuid.test(intentId)) return null;
    try {
      const record = JSON.parse(storage().getItem(keyFor(intentId)));
      if (typeof record?.editKey !== 'string' || !token.test(record.editKey) ||
        (record.pending !== null && (typeof record.pending !== 'string' || !fingerprint.test(record.pending)))) return null;
      return { editKey: record.editKey, pending: record.pending };
    } catch { return null; }
  }
  function records() {
    try {
      const local = storage(), replies = [];
      for (let index = 0; index < local.length; index++) {
        const key = local.key(index);
        if (!key?.startsWith(prefix)) continue;
        const intentId = key.slice(prefix.length);
        const record = recordFor(intentId);
        if (record) replies.push({ intentId, ...record });
      }
      return replies;
    } catch { return []; }
  }
  return {
    editKeyFor: intentId => recordFor(intentId)?.editKey || null,
    async remember(intentId, input) {
      if (!uuid.test(intentId)) return null;
      try {
        const existing = recordFor(intentId);
        if (existing) return existing.editKey;
        const local = storage();
        const key = keyFor(intentId), editKey = createEditKey();
        const pending = input === undefined ? null : await pendingFingerprint(editKey, input);
        const record = JSON.stringify({ editKey, pending });
        local.setItem(key, record);
        return local.getItem(key) === record ? editKey : null;
      } catch { return null; }
    },
    async findPending(input) {
      for (const { intentId, editKey, pending } of records()) {
        if (pending && await pendingFingerprint(editKey, input) === pending && recordFor(intentId)?.pending === pending) return intentId;
      }
      return null;
    },
    isConfirmed: intentId => recordFor(intentId)?.pending === null,
    confirm(intentId) {
      const record = recordFor(intentId);
      if (!record?.pending) return;
      try { storage().setItem(keyFor(intentId), JSON.stringify({ editKey: record.editKey, pending: null })); } catch { /* Optional cache. */ }
    },
    forget(intentId) {
      if (!uuid.test(intentId)) return;
      try { storage().removeItem(keyFor(intentId)); } catch { /* Optional cache. */ }
    },
    proofs() {
      return records().map(({ intentId, editKey }) => ({ intentId, editKey }));
    },
  };
}

export function rememberSelfReplyContext(slug, { giftId, receiptId, receiptToken }, storage = browserStorage) {
  if (!giftUuid.test(giftId) || !uuid.test(receiptId) || !token.test(receiptToken)) return;
  try { storage().setItem(selfPrefix + slug, JSON.stringify({ giftId, receiptId, receiptToken })); } catch { /* Optional recovery. */ }
}

export function readSelfReplyContext(slug, storage = browserStorage) {
  try {
    const saved = JSON.parse(storage().getItem(selfPrefix + slug));
    if (giftUuid.test(saved?.giftId) && uuid.test(saved.receiptId) && token.test(saved.receiptToken) &&
      createReplyAuthorStore(replyScope(saved.giftId, saved.receiptId), storage).proofs().length) return saved;
  } catch { /* Optional recovery. */ }
  return null;
}

export function forgetSelfReplyContext(slug, storage = browserStorage) {
  try { storage().removeItem(selfPrefix + slug); } catch { /* Optional recovery. */ }
}

export function forgetUnusedSelfReplyContext(slug, giftId, receiptId, storage = browserStorage) {
  try {
    const saved = JSON.parse(storage().getItem(selfPrefix + slug));
    if (saved?.giftId === giftId && saved.receiptId === receiptId &&
        !createReplyAuthorStore(replyScope(giftId, receiptId), storage).proofs().length)
      forgetSelfReplyContext(slug, storage);
  } catch { /* Optional recovery. */ }
}
