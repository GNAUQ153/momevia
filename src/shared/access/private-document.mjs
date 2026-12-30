import { sendJson } from '../http.mjs';
import { requireRequestOrigin } from './request-origin.mjs';

export const marketingApi = '/api/auth/admin/marketing';
export const marketingPage = '/admin/marketing';

export function privatePath(url) {
  const path = decodeURIComponent(url.pathname).replaceAll('\\', '/');
  return /^\/+(?:api\/+auth\/+)?admin\/+marketing(?:[/.;]|$)/i.test(path);
}

export function denyDocument(res) {
  res.writeHead(404, {
    'cache-control': 'private, no-store', 'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
    'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
  });
  res.end();
}

// The site owns the session. Only a server-derived account and an opaque reference reach the bot.
export async function privateDocument(req, res, config, adapter, identity, isAdmin, parseCookies) {
  try {
    const page = req.url === marketingPage && req.method === 'GET';
    const status = req.url === marketingApi + '/status' && req.method === 'GET';
    const action = req.url === marketingApi + '/action' && req.method === 'POST';
    const asset = req.method === 'GET' && req.url.startsWith(marketingApi + '/');
    if (req.headers.authorization || !(page || action || asset)) return denyDocument(res);
    if (!adapter && !status) return denyDocument(res);
    if (req.headers['sec-fetch-site'] === 'cross-site') return denyDocument(res);
    if (action) {
      if (!req.headers.origin || req.headers['content-encoding']) return denyDocument(res);
      requireRequestOrigin(req, { baseUrl: config.baseUrl });
    }
    const token = parseCookies(req.headers.cookie || '').session;
    const recheck = async () => {
      const claims = await identity.sessions.find(token);
      if (!claims) return null;
      const user = await identity.service.users.get(claims.sub);
      if (!isAdmin(user) || claims.role !== 'admin' || user.testAccount || !user.email || !user.emailVerifiedAt ||
          !['email', 'google', 'zalo'].includes(user.provider)) return false;
      return {
        actor: user.id, binding: claims.jti, email: user.email,
        version: JSON.stringify([user.provider, user.credentialVersion, user.roleHistory?.length, user.roleHistory?.at(-1)?.at]),
      };
    };
    const current = await recheck();
    if (status) {
      const enabled = Boolean(current && adapter && await adapter.availableFor(current));
      // Lấy mã của chính Admin để đối chiếu trước liên kết. Không trả nhóm, grant hay lý do từ chối.
      const latest = current && await recheck();
      const same = latest && latest.actor === current.actor && latest.binding === current.binding &&
        latest.version === current.version && latest.email === current.email;
      return sendJson(res, 200, same ? { enabled, ownAccount: latest.actor } : { enabled: false },
        { 'cache-control': 'private, no-store' });
    }
    if (current === null && page) {
      res.writeHead(303, { location: '/login', 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' });
      return res.end();
    }
    if (!current || (page && !await adapter.availableFor(current))) return denyDocument(res);
    return await adapter.handle(req, res, current, recheck);
  } catch {
    if (!res.headersSent) return denyDocument(res);
    res.destroy();
  }
}
