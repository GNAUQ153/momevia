const key = 'momevia:auth-return';
const idPattern = /^[a-z0-9_-]{1,128}$/i;
let memory;

export function authDestination(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || /^\/[/\\]/.test(path) || /[\\\u0000-\u0020]/.test(path)) return null;
  const url = new URL(path, location.origin);
  if (url.origin !== location.origin || url.pathname !== path.split(/[?#]/, 1)[0]) return null;
  if (/^\/to\/[a-z0-9]{8,16}$/.test(path)) return path;
  if (/^\/(?:community(?:\/works\/[a-f0-9-]{36})?|authors\/[a-z0-9-]{3,30})$/.test(url.pathname)) {
    const filters = { q: /^[^\u0000-\u001f]{0,120}$/u, mode: /^(greeting|invitation)$/, price: /^(free|paid)$/,
      following: /^1$/, saved: /^1$/, offset: /^\d{1,6}$/, from: /^explore$/ };
    for (const [name, value] of url.searchParams) {
      if (!Object.hasOwn(filters, name) || !filters[name].test(value) || url.searchParams.getAll(name).length !== 1) return null;
    }
    return url.hash ? null : path;
  }
  if ((url.pathname === '/studio/creator' || url.pathname === '/studio/creator/statement') && !url.hash) {
    // The redirect only identifies a candidate. The server checks ownership and the payOS response.
    const ids = url.searchParams.getAll('payment');
    if (ids.length === 1 && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(ids[0]))
      return url.pathname + '?payment=' + ids[0];
  }
  if (path === '/studio/creator' || path === '/studio/creator/works' || path === '/studio/creator/statement') return path;
  if (url.pathname === '/account-sessions' || /^\/studio\/card-plan\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(url.pathname))
    return url.search || url.hash ? null : path;
  const allowed = /^(?:\/|\/(?:explore|studio|privacy-center|support)|\/(?:design|success)\/[a-z0-9_-]{1,128})$/i;
  if (!allowed.test(url.pathname)) return null;

  // Giữ loại thiệp trống hoặc bộ người dùng chọn khi quay lại sau đăng nhập.
  const keys = url.pathname === '/explore' ? {
    source: /^(community|momevia)$/, q: /^[^\u0000-\u001f]{0,120}$/u, cardType: /^(greeting|invitation)$/,
    style: /^[a-z0-9_,-]{1,500}$/i, page: /^\d{1,6}$/, price: /^(free|paid)$/, kind: /^(template|bundle)$/, following: /^1$/, saved: /^1$/,
  } : url.pathname === '/design/new' ? { type: /^(greeting|invitation)$/, set: idPattern, selectedSet: idPattern } : {};
  for (const [name, value] of url.searchParams) {
    if (!Object.hasOwn(keys, name) || !keys[name].test(value) || url.searchParams.getAll(name).length !== 1) return null;
  }
  if (url.hash && (url.pathname !== '/' || !/^#[a-z][a-z0-9-]{0,59}$/i.test(url.hash))) return null;
  return path;
}

// Only an explicit guest action may attach a local draft. Never accept an ID from a URL.
function guestIntent(path, guest) {
  if (path?.split('?')[0] !== '/design/new' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(guest?.id)
    || !['save', 'publish', 'leave', 'community'].includes(guest.action)) return {};
  const intent = { id: guest.id, action: guest.action };
  if (guest.action === 'leave') intent.returnTo = ['/', '/explore', '/studio'].includes(guest.returnTo) ? guest.returnTo : '/explore';
  return { guest: intent };
}

export function rememberAuthReturn(path, guest) {
  memory = { path: authDestination(path) || '/studio' };
  Object.assign(memory, guestIntent(memory.path, guest));
  try { sessionStorage.setItem(key, JSON.stringify(memory)); } catch { /* In-memory fallback for the current page. */ }
}

export function clearAuthReturn() {
  memory = undefined;
  try { sessionStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
}

function readAuthReturn() {
  let saved = memory;
  if (!saved) {
    try { saved = JSON.parse(sessionStorage.getItem(key)); } catch { /* Optional storage. */ }
  }
  return saved;
}

// Back or Explore cancels a guest handoff. A later, unrelated sign-in must not upload it.
export function cancelGuestReturn() {
  const intent = readAuthReturn();
  if (intent?.guest || (typeof intent?.path === 'string' && intent.path.startsWith('/to/'))) clearAuthReturn();
}

export function takeAuthReturn() {
  const saved = readAuthReturn();
  clearAuthReturn();
  const path = authDestination(saved?.path);
  return path ? { path, ...guestIntent(path, saved?.guest) } : null;
}
