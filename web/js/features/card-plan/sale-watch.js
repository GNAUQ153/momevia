// Expiry uses the server clock. Periodic reads cover edits and new campaigns on other devices.
const channelName = 'momevia-card-plan';
export function notifyPlanChange() {
  if (!globalThis.BroadcastChannel) return;
  const channel = new BroadcastChannel(channelName);
  channel.postMessage('refresh');
  channel.close();
}

function planVersion(config) {
  return JSON.stringify([config.revision, config.active, config.purchasePaused, config.payment, config.sale,
    config.settings.basePriceVnd, config.settings.addonPriceVnd]);
}

export function watchPlan({ signal, read, initial, onChange, onExpire }) {
  if (signal.aborted) return;
  let version = initial && planVersion(initial);
  let timer, boundary, busy = false, queued = false;
  const channel = globalThis.BroadcastChannel ? new BroadcastChannel(channelName) : null;
  function schedule(value) {
    clearTimeout(boundary);
    const now = Date.parse(value.serverNow) || Date.now();
    const next = Date.parse(value.nextChangeAt || value.sale?.endsAt);
    if (!Number.isFinite(next) || next - now > 2_147_000_000) return;
    boundary = setTimeout(() => {
      if (value.sale) onExpire?.();
      version = null;
      void refresh();
    }, Math.max(50, next - now));
  }
  async function refresh() {
    if (signal.aborted) return;
    if (busy) { queued = true; return; }
    clearTimeout(timer);
    busy = true;
    let failed = false;
    try {
      const value = await read({ signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]), cache: 'no-store' });
      if (signal.aborted) return;
      const next = planVersion(value);
      schedule(value);
      if (next !== version) {
        version = next;
        onChange(value);
      }
    } catch {
      failed = true;
    } finally {
      busy = false;
      if (!signal.aborted) {
        if (queued) { queued = false; void refresh(); }
        else if (!document.hidden) timer = setTimeout(refresh, failed ? 5000 : 15000 + Math.random() * 2000);
      }
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer);
    else void refresh();
  }, { signal });
  globalThis.addEventListener('online', refresh, { signal });
  globalThis.addEventListener('pageshow', event => { if (event.persisted) void refresh(); }, { signal });
  if (channel) channel.onmessage = refresh;
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    clearTimeout(boundary);
    channel?.close();
  }, { once: true });
  if (initial) {
    schedule(initial);
    timer = setTimeout(refresh, 15000);
  } else void refresh();
}

// Update only the countdown text. Detached ribbons stop ticking, including after dialog dismissal.
export function countdown(target, sale, format, serverNow) {
  const end = Date.parse(sale.endsAt);
  const offset = (Date.parse(serverNow) || Date.now()) - Date.now();
  const tick = () => {
    const now = Date.now() + offset;
    const left = end - now;
    if (!(left > 0)) { target.hidden = true; return; }
    const text = format(now);
    if (target.textContent !== text) target.textContent = text;
    const interval = left <= 3600000 ? 1000 : 60000;
    setTimeout(() => { if (target.isConnected) tick(); }, left % interval || interval);
  };
  tick();
}
