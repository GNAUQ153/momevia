// Chỉ giữ đích của chính bản nháp đã tạo từ link hộp thư trong phiên của người gửi.
const lifetime = 6 * 3600_000;
const storeKey = (ownerId, designId) => `momevia:inbox-target:${ownerId}:${designId}`;
const valid = value => typeof value?.code === 'string' && /^[a-z0-9]{8,16}$/.test(value.code)
  && typeof value.displayName === 'string';

export function rememberInboxTarget(ownerId, designId, target) {
  if (!ownerId || !designId || !valid(target)) return null;
  const value = { code: target.code, displayName: target.displayName, at: Date.now() };
  try {
    sessionStorage.setItem(storeKey(ownerId, designId), JSON.stringify(value));
  } catch { /* Nếu bộ nhớ bị tắt, chỉ giữ đích trên màn hình đang mở. */ }
  return value;
}

export function currentInboxTarget(value, now = Date.now()) {
  return valid(value) && Number.isFinite(value.at) && value.at <= now && now - value.at < lifetime ? value : null;
}

export function inboxTarget(ownerId, designId) {
  if (!ownerId || !designId) return null;
  try {
    const key = storeKey(ownerId, designId);
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const value = currentInboxTarget(JSON.parse(raw));
    if (!value) sessionStorage.removeItem(key);
    return value;
  } catch { return null; }
}

export function clearInboxTarget(ownerId, designId) {
  try { sessionStorage.removeItem(storeKey(ownerId, designId)); } catch { /* Bộ nhớ bị tắt. */ }
}
