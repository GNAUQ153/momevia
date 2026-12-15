import { isBotAgent, trafficDevice, trafficLanding, trafficSource } from '../../shared/site-traffic.js';

const storageKey = 'momevia:journey:session-v1';
const visitorKey = 'momevia:journey:visitor-v1';
const uuid = id => typeof id === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[48][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(id);
const observed = new Set();
let memorySession;
let disabled = false;
function currentSession() {
  try {
    const now = Date.now();
    let session = memorySession;
    if (!session) {
      try { session = JSON.parse(sessionStorage.getItem(storageKey)); } catch { /* Storage may be unavailable. */ }
    }
    if (!uuid(session?.id) || !(session.last > now - 1800000 && session.last <= now)) {
      session = { id: crypto.randomUUID(), last: now };
      observed.clear();
    }
    session.last = now;
    memorySession = session;
    try { sessionStorage.setItem(storageKey, JSON.stringify(session)); } catch { /* Use this page lifetime. */ }
    return session.id;
  } catch { return null; }
}
export function trialHeaders(trialId) {
  return uuid(trialId) ? { 'x-momevia-journey-trial': trialId } : {};
}
export function journeySessionHeaders() {
  const session = currentSession();
  return session ? { 'x-momevia-journey-session': session } : {};
}
function retryDelay(response, attempt) {
  const value = response?.headers?.get('retry-after');
  const delay = !value ? NaN : /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  // Never retry earlier than requested. Discard longer waits rather than retaining URLs indefinitely.
  if (delay > 120000) return null;
  return Math.max(1000 * 2 ** attempt, delay || 0) + Math.floor(Math.random() * 250);
}
async function deliver(path, options, attempt = 0) {
  if (disabled) return;
  let response;
  try {
    response = await fetch('/api' + path, options);
    if (response.headers?.get('x-momevia-journey') === 'disabled') disabled = true;
    if (response.ok || (response.status !== 429 && response.status < 500)) return;
  } catch { /* A network error may have occurred after the write committed. */ }
  if (disabled || attempt >= 2) return;
  const delay = retryDelay(response, attempt);
  if (delay !== null) setTimeout(() => void deliver(path, options, attempt + 1), delay);
}
function postOnce(path, body, key) {
  try {
    if (disabled || globalThis.navigator?.webdriver === true) return;
    const headers = journeySessionHeaders();
    if (!headers['x-momevia-journey-session'] || observed.has(key)) return;
    // Keep retries in memory only. The session and event key must survive every attempt unchanged.
    observed.add(key);
    void deliver(path, { method: 'POST', credentials: 'same-origin', keepalive: true,
      referrerPolicy: 'no-referrer', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  } catch { observed.delete(key); }
}
const sender = (type, id, extra) => postOnce('/designs/journey', id ? { type, id, ...extra } : { type }, type + (id || ''));
export const trackVisit = () => sender('visit');
export const trackSale = (type, id) => {
  if (uuid(id) && ['sale_seen', 'sale_clicked', 'sale_quote'].includes(type)) sender(type, id);
};

// Mã khách ngẫu nhiên giữ trên trình duyệt để đếm số người (một người vào nhiều lần chỉ tính một).
function visitor() {
  try {
    const known = localStorage.getItem(visitorKey);
    if (uuid(known)) return { id: known, returning: true };
    const id = crypto.randomUUID();
    localStorage.setItem(visitorKey, id);
    return { id, returning: false };
  } catch { return null; }
}

/** Lượt vào website: mỗi phiên ghi một lần, kèm nguồn, thiết bị và trang vào đầu tiên. Không tính trang Admin. */
export function trackSiteVisit(route) {
  const landing = trafficLanding(route);
  const agent = globalThis.navigator?.userAgent ?? '';
  if (!landing || isBotAgent(agent)) return;
  const person = visitor();
  if (!person) return;
  const { source, detail } = trafficSource({ referrer: globalThis.document?.referrer ?? '', href: globalThis.location?.href ?? '',
    userAgent: agent, ownHost: globalThis.location?.hostname ?? '' });
  postOnce('/designs/journey', { type: 'site_visit', visitor: person.id, source, detail,
    device: trafficDevice({ userAgent: agent, maxTouchPoints: globalThis.navigator?.maxTouchPoints ?? 0 }),
    landing, returning: person.returning }, 'site_visit');
}
export const trackCardStart = (id, card) => {
  if (uuid(id) && id[14] === '4' && ['greeting', 'invitation'].includes(card)) sender('card_started', id, { card });
};
export const trackDraftEdit = id => { if (uuid(id)) sender('edit_started', id); };
export const trackTrialEdit = (id, card) => { if (uuid(id)) sender('trial_edited', id, { card }); };
export const trackGiftAction = (type, id) => {
  if (uuid(id) && ['link_copied','share_opened','share_completed','image_downloaded'].includes(type)) sender(type, id);
};
export function trackRecipientOpen(event, endpoint, query = '') {
  if (!event?.isTrusted || !['click','pointerup','keydown'].includes(event.type)) return;
  if (event.type === 'keydown' && !['Enter',' '].includes(event.key)) return;
  if (!/^\/gifts\/gifts\/[\w-]+$/.test(endpoint) || (query && !query.startsWith('?'))) return;
  postOnce(endpoint + '/interactive-open' + query, {}, 'open:' + endpoint);
}
