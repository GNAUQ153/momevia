// Chỉ báo rằng phiên trình duyệt đã sẵn sàng. Tab nhận phải tự kiểm tra chủ nháp.
function sessionChannel() {
  try { return globalThis.BroadcastChannel && new BroadcastChannel('momevia:session-ready'); }
  catch { return null; } // Trình duyệt hạn chế liên lạc giữa các tab vẫn có thể thử lưu khi lấy lại focus.
}

export function onSessionReady(callback, signal) {
  const channel = sessionChannel();
  if (!channel) return;
  channel.onmessage = callback;
  signal.addEventListener('abort', () => channel.close(), { once: true });
}

const reconnectWindowMs = 60_000;

// Không dùng bộ hẹn giờ. Tab để mở, tải dữ liệu nền và sự kiện do mã tạo không gia hạn phiên.
export function trackSessionActivity(document, api, expectedUserId, signal) {
  const channel = sessionChannel();
  if (channel) {
    channel.postMessage('ready');
    channel.close();
  }
  let nextCheck = 0;
  let pending = false;
  let offlineActivity = null;
  const view = document.defaultView;
  async function renew(activityAt, retry = false) {
    offlineActivity = null;
    pending = true;
    try {
      const result = await api.post('/auth/sessions/renew', { expectedUserId }, { signal, cache: 'no-store' });
      nextCheck = Date.now() + Math.max(1, result.renewAfterSeconds) * 1000;
    } catch (error) {
      if (!retry && error.status === 0) offlineActivity = activityAt;
      nextCheck = Date.now() + (error.retryAfterSeconds || 30) * 1000;
    } finally {
      pending = false;
    }
  }
  function interact(event) {
    if (!event.isTrusted || document.hidden || pending) return;
    if (event.type === 'pointermove' && !event.buttons) return;
    const now = Date.now();
    if (view?.navigator.onLine === false && (now >= nextCheck || offlineActivity !== null)) {
      offlineActivity = now;
      return;
    }
    if (now >= nextCheck) return renew(now);
  }
  view?.addEventListener('online', () => {
    // Thử lại một lần cho thao tác vừa bị gián đoạn. Máy chủ vẫn kiểm tra hạn và chủ phiên.
    const activityAt = offlineActivity;
    offlineActivity = null;
    if (activityAt === null || document.hidden || pending || signal.aborted) return;
    const elapsed = Date.now() - activityAt;
    if (elapsed >= 0 && elapsed <= reconnectWindowMs) return renew(activityAt, true);
  }, { signal });
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'input', 'wheel', 'touchmove']) {
    document.addEventListener(type, interact, { capture: true, passive: true, signal });
  }
}
