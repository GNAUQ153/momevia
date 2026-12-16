// A long poll holds no write lock. The cursor advances only after integration
// or a local ACK, so reconnecting always asks for any missing changes.
export function watchDraft({ session, request, path, signal, busy }) {
  let timer, active, failures = 0;
  function schedule(delay) {
    clearTimeout(timer);
    if (!signal.aborted) timer = setTimeout(check, delay);
  }
  async function check() {
    if (signal.aborted || active || document.hidden || !navigator.onLine) return;
    if (busy() || ['conflict', 'session-expired', 'offline', 'error'].includes(session.status)) {
      schedule(800);
      return;
    }
    active = new AbortController();
    let delay = 0;
    try {
      const after = session.revision;
      const update = await request(path + '/changes?after=' + after, undefined, {
        signal: AbortSignal.any([signal, active.signal, AbortSignal.timeout(22000)]),
      });
      if (!Number.isSafeInteger(update.revision) || update.revision < after) throw new Error('Invalid revision');
      if (busy()) delay = 300;
      else if (!signal.aborted && update.revision > session.revision) {
        await session.receive(update);
      }
      failures = 0;
    } catch (error) {
      if (error.name !== 'AbortError') {
        delay = Math.max(1000 * (error.retryAfterSeconds || 0), Math.min(30000, 1000 * 2 ** failures++));
      }
    } finally {
      active = null;
      schedule(delay);
    }
  }
  function resume() {
    active?.abort();
    schedule(0);
  }
  document.addEventListener('visibilitychange', resume, { signal });
  globalThis.addEventListener('online', resume, { signal });
  globalThis.addEventListener('pageshow', resume, { signal });
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  schedule(0);
}
