/** @typedef {{windowMs:number, http:{groups:Record<string,{status:{'5xx':number}}>}, mysql:{operations:Record<string,{errors:number}>}}} Sample */

/** @param {string | undefined} raw @param {number} fallback @param {string} key */
function positive(raw, fallback, key) {
  const value = Number(raw || fallback);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(key + ' phải là số nguyên dương.');
  return value;
}

// Chỉ xuất số đếm tổng hợp. Không chuyển request, địa chỉ webhook hoặc lỗi gốc vào log.
/** @param {NodeJS.ProcessEnv} env */
export function createOperationsAlerts(env, { send = globalThis.fetch, now = Date.now, warn = console.warn } = {}) {
  const threshold = positive(env.MOMEVIA_ALERT_THRESHOLD, 3, 'MOMEVIA_ALERT_THRESHOLD');
  const cooldown = positive(env.MOMEVIA_ALERT_COOLDOWN_MS, 300_000, 'MOMEVIA_ALERT_COOLDOWN_MS');
  const endpoint = env.MOMEVIA_ALERT_WEBHOOK?.trim();
  if (endpoint) {
    let url;
    try {
      url = new URL(endpoint);
    } catch {
      /* Không in URL chứa token. */
    }
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.hash)
      throw new Error('MOMEVIA_ALERT_WEBHOOK phải là URL HTTPS hợp lệ.');
  }

  let next = 0;
  let pending = false;
  /** @param {Sample} sample */
  return async function notify(sample) {
    const http5xx = Object.values(sample.http.groups).reduce((sum, row) => sum + row.status['5xx'], 0);
    const mysqlErrors = Object.values(sample.mysql.operations).reduce((sum, row) => sum + row.errors, 0);
    const timestamp = now();
    if (Math.max(http5xx, mysqlErrors) < threshold || pending || timestamp < next) return;
    const payload = JSON.stringify({ event: 'momevia.alert', windowMs: sample.windowMs, http5xx, mysqlErrors });
    warn(payload);
    next = timestamp + cooldown;
    if (!endpoint) return;
    pending = true;
    try {
      const response = await send(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: payload,
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error();
    } catch {
      warn('Momevia alert delivery failed.');
      // Thử lại trong cửa sổ tiếp theo nếu lỗi tiếp diễn.
      next = 0;
    } finally {
      pending = false;
    }
  };
}
