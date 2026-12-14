// Hộp thư đích khi người gửi đi từ /to/:code sang Card Studio. Lưu trong phiên trình duyệt để
// bước gửi thiệp biết gửi vào đâu; quá 6 giờ thì bỏ để không gửi nhầm vào hộp thư cũ.
const key = 'momevia:inbox-target';
const lifetime = 6 * 3600_000;
const codePattern = /^[a-z0-9]{8,16}$/;

export function rememberInboxTarget({ code, displayName }) {
  try { sessionStorage.setItem(key, JSON.stringify({ code, displayName, at: Date.now() })); } catch { /* Không có sessionStorage. */ }
}

export function inboxTarget(now = Date.now()) {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (value && codePattern.test(value.code) && typeof value.displayName === 'string' && now - value.at < lifetime) return value;
  } catch { /* Dữ liệu hỏng hoặc không có sessionStorage. */ }
  return null;
}

export function clearInboxTarget() {
  try { sessionStorage.removeItem(key); } catch { /* Không có sessionStorage. */ }
}
