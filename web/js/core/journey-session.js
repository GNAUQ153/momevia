const storageKey = 'momevia:journey:session-v1';
const inactivityLimit = 30 * 60_000;
let memorySession;

export const isJourneyId = id => typeof id === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[48][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(id);

function currentSession() {
  try {
    const now = Date.now();
    let session = memorySession;
    if (!session) {
      try { session = JSON.parse(sessionStorage.getItem(storageKey)); } catch { /* Storage may be unavailable. */ }
    }
    if (!isJourneyId(session?.id) || !(session.last > now - inactivityLimit && session.last <= now)) {
      session = { id: crypto.randomUUID(), last: now };
    }
    session.last = now;
    memorySession = session;
    try { sessionStorage.setItem(storageKey, JSON.stringify(session)); } catch { /* Use this page lifetime. */ }
    return session.id;
  } catch { return null; }
}

export function journeySessionHeaders() {
  const session = currentSession();
  return session ? { 'x-momevia-journey-session': session } : {};
}
