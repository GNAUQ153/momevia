import { message, t } from '../../core/i18n.js';

const pendingByScope = new Map();

export async function submitReplyIntent(scope, input, send, { authorStore, onRemember } = {}) {
  const storageKey = `momevia:reply:${scope}`;
  const payload = JSON.stringify([input.name.trim(), input.message.trim()]);
  const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload))),
    byte => byte.toString(16).padStart(2, '0')).join('');
  async function prepare() {
    const recovered = await authorStore?.findPending(payload);
    let record = pendingByScope.get(scope);
    if (!record) {
      try { record = JSON.parse(sessionStorage.getItem(storageKey)); } catch { /* Optional cache. */ }
    }
    const sameSession = record?.fingerprint === fingerprint && typeof record?.intentId === 'string' &&
      !authorStore?.isConfirmed(record.intentId);
    const intentId = recovered || (sameSession ? record.intentId : crypto.randomUUID());
    record = { fingerprint, intentId };
    const editKey = recovered || sameSession ? authorStore?.editKeyFor(intentId) : await authorStore?.remember(intentId, payload);
    if (editKey) onRemember?.();
    pendingByScope.set(scope, record);
    try { sessionStorage.setItem(storageKey, JSON.stringify(record)); } catch { /* Optional cache. */ }
    return { record, editKey };
  }
  // Reserve the intent before any network request. Where supported, tabs share the reservation lock.
  const locks = globalThis.navigator?.locks;
  const { record, editKey } = await (typeof locks?.request === 'function' ? locks.request(storageKey, prepare) : prepare());
  function clearPending() {
    if (pendingByScope.get(scope)?.intentId === record.intentId) pendingByScope.delete(scope);
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      if (saved?.intentId === record.intentId) sessionStorage.removeItem(storageKey);
    } catch { /* Optional cache. */ }
  }
  try {
    const result = await send({ ...input, intentId: record.intentId, ...(editKey ? { editKey } : {}) });
    if (result.author) authorStore?.confirm(record.intentId);
    else authorStore?.forget(record.intentId);
    clearPending();
    return result;
  } catch (error) {
    if (error.status === 409 && error.translation?.key === 'errors.gift.replyConflict') {
      authorStore?.confirm(record.intentId);
      clearPending();
      const key = 'gift.reply.ownSendConflict';
      throw Object.assign(new Error(t(key)), { status: 409, translation: message(key) });
    }
    throw error;
  }
}
