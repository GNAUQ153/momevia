const KEY = 'momevia:reader-opening';
const ENTRY = 'momeviaReaderEntry';
const WINDOW = 60_000;

export function interruptedOpenings(record, entry, now) {
  if (!entry || record?.entry !== entry || !Number.isFinite(record.started) ||
      now < record.started || now - record.started >= WINDOW) return 0;
  return Number.isInteger(record.attempts) ? Math.min(2, Math.max(0, record.attempts)) : 0;
}

/** One opaque history entry, one short-lived marker, written only after a gesture. */
export function recipientRecovery(window, signal) {
  let entry;
  let attempts = 0;
  let started;
  let timer;
  let pending = false;
  const mark = milestone => {
    const name = 'recipient:' + milestone;
    window.performance.clearMarks(name);
    window.performance.mark(name);
  };
  try {
    entry = window.history.state?.[ENTRY];
    const record = JSON.parse(window.sessionStorage.getItem(KEY));
    const back = window.performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
    if (!back) attempts = interruptedOpenings(record, entry, Date.now());
    if (attempts) started = record.started;
    if (record && !attempts) window.sessionStorage.removeItem(KEY);
  } catch { /* History or storage can be restricted in an in-app browser. */ }

  const clear = () => {
    window.clearTimeout(timer);
    if (!pending) return;
    pending = false;
    try {
      const record = JSON.parse(window.sessionStorage.getItem(KEY));
      if (record?.entry === entry) window.sessionStorage.removeItem(KEY);
    } catch { /* Best effort. */ }
    attempts = 0;
    started = undefined;
  };
  window.addEventListener('pagehide', clear, { signal });
  signal.addEventListener('abort', () => {
    clear();
    mark('leave');
  }, { once: true });
  mark('build');

  return {
    safe: attempts >= 2,
    mark,
    begin() {
      if (pending) return;
      mark('open');
      try {
        if (!entry) {
          entry = window.crypto.randomUUID?.() ?? String(window.crypto.getRandomValues(new Uint32Array(2)).join('-'));
          window.history.replaceState({ ...window.history.state, [ENTRY]: entry }, '');
        }
        started ??= Date.now();
        window.sessionStorage.setItem(KEY, JSON.stringify({ entry, started, attempts: attempts + 1 }));
        pending = true;
        timer = window.setTimeout(clear, Math.max(0, WINDOW - (Date.now() - started)));
      } catch { /* Starting light covers environments without storage. */ }
    },
    settled(milestone) {
      mark(milestone);
      if (!pending) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(clear, 1800);
    },
    clear,
  };
}
