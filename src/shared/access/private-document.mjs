export function privatePath(url) {
  return /^\/+admin\/+marketing(?:[/.;]|$)/i.test(decodeURIComponent(url.pathname).replaceAll('\\', '/'));
}

export function denyDocument(res) {
  res.writeHead(404, {
    'cache-control': 'private, no-store', 'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
    'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
  });
  res.end();
}

// Only the web host can access Identity or the site cookie. No token leaves this closure.
export async function privateDocument(req, res, config, adapter, identity, isAdmin, parseCookies) {
  try {
    if (!adapter?.enabled() || !req.socket.encrypted ||
        req.socket.remoteAddress !== '127.0.0.1' || config.baseUrl !== 'https://' + req.headers.host ||
        req.url !== '/admin/marketing' || req.headers.authorization) return denyDocument(res);
    const token = parseCookies(req.headers.cookie || '').session;
    const recheck = async () => {
      const claims = await identity.sessions.find(token);
      if (!claims) return null;
      const user = await identity.service.users.get(claims.sub);
      if (!isAdmin(user) || claims.role !== 'admin' || !['email', 'google', 'zalo'].includes(user.provider)) return false;
      return { actor: user.id, binding: claims.jti,
        version: JSON.stringify([user.provider, user.credentialVersion, user.roleHistory?.length, user.roleHistory?.at(-1)?.at]) };
    };
    const current = await recheck();
    if (current === null && req.method === 'GET' && req.headers['sec-fetch-dest'] === 'document') {
      res.writeHead(303, { location: '/login', 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' });
      return res.end();
    }
    if (!current || !adapter.allowed(current.actor)) return denyDocument(res);
    return await adapter.handle(req, res, current, recheck);
  } catch {
    if (!res.headersSent) return denyDocument(res);
    res.destroy();
  }
}
