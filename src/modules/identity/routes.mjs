import { parseJson, sendJson, requireInternal, localizedError } from '../../shared/http.mjs';
import { sessionToken, parseCookies, cookie, randomId, sanitizeText } from '../../shared/security.mjs';
import { createHash } from 'node:crypto';
import { publicUser } from './credentials.service.mjs';
import { requestLocale } from '../../shared/locale.mjs';
import { registerSessionInventoryRoute, registerSessionRevocationRoute } from './sessions/session-inventory.mjs';
import { registrationEvidence } from './accounts/consent.mjs';
import { consentReceipt, policySnapshot } from './policy-archive.mjs';
import { consentHistory, confirmPolicy } from './accounts/consent-history.mjs';
import { clearPendingVerification, maskedEmail, needsEmailVerification, pendingVerification, readPendingVerification } from './sessions/pending-verification.mjs';
import { accountLocked } from './sessions/account-policy.mjs';
import { clearPendingOAuth, readPendingOAuth } from './sessions/oauth-pending.mjs';
import { registerAdminAccountRoutes } from './accounts/admin-accounts.mjs';

export function registerRoutes(router, { config, credentials, sessions, authLimits, roles, service, recovery }) {
  function verificationResult(user, context, challenge = recovery.state(user, 'verify')) {
    return { status: 'verification_required', context, emailHint: maskedEmail(user.email),
      canSend: Boolean(recovery.sendMail), ...challenge };
  }
  function sendPending(res, user, challenge) {
    const { header, context } = pendingVerification(config.jwtSecret, user);
    res.setHeader('set-cookie', [header, cookie('session', '', 0)]);
    return sendJson(res, 202, verificationResult(user, context, challenge));
  }
  async function pendingAccount(req, context) {
    const claims = readPendingVerification(config.jwtSecret, req);
    if (!claims || (context !== undefined && claims.context !== context) || await service.findCurrent(req)) return null;
    const user = await service.users.get(claims.sub);
    return !accountLocked(user) && needsEmailVerification(user) && (user.credentialVersion || 0) === claims.cv ? { user, claims } : null;
  }
  async function requirePending(req, context) {
    const pending = typeof context === 'string' && await pendingAccount(req, context);
    if (!pending) throw localizedError(403, 'errors.auth.verificationExpired');
    return pending.user;
  }

  router.on('GET', '/health', ({res}) => sendJson(res, 200, { name: 'identity', ok: true }));
  router.on('GET', '/providers', ({res}) => sendJson(res, 200, {
    demo: config.demoEnabled,
    google: Boolean(config.googleId && config.googleSecret),
    zalo: Boolean(config.zaloId && config.zaloSecret),
    recoveryEmail: Boolean(recovery?.sendMail),
  }));
  router.on('GET', '/me', async ({req, res}) => {
    const user = await service.findCurrent(req);
    return sendJson(res, 200, { user: publicUser(user) });
  });
  // Chỉ đọc bằng chứng của tài khoản trong session; không nhận userId từ client.
  router.on('GET', '/consent', async ({ req, res }) => {
    const user = await service.findCurrent(req);
    if (!user) throw localizedError(401, 'errors.unauthorized');
    sendJson(res, 200, consentReceipt(user));
  });
  router.on('GET', '/consent/history', async ({ req, res }) => {
    const user = await service.findCurrent(req);
    if (!user) throw localizedError(401, 'errors.unauthorized');
    sendJson(res, 200, consentHistory(user, requestLocale(req)));
  });
  router.on('POST', '/consent/confirm', async ({ req, res }) => {
    const user = await service.findCurrent(req);
    if (!user) throw localizedError(401, 'errors.unauthorized');
    await authLimits.consume('register', req, res);
    const body = await parseJson(req, 4096);
    sendJson(res, 200, await confirmPolicy(service.users, user.id, body));
  });
  // Nội dung chính sách công khai theo phiên bản, không chứa dữ liệu người dùng.
  router.on('GET', '/policies/:version', ({ res, params }) => {
    const snapshot = policySnapshot(params.version);
    if (!snapshot) throw localizedError(404, 'errors.notFound');
    sendJson(res, 200, snapshot);
  });
  registerSessionInventoryRoute(router, sessions);
  router.on('POST', '/sessions/renew', async ({ req, res }) => {
    await authLimits.consume('renew', req, res);
    const body = await parseJson(req, 512);
    if (typeof body?.expectedUserId !== 'string') throw localizedError(400, 'errors.validation');
    const token = parseCookies(req.headers.cookie || '').session;
    const renewal = await sessions.renew(token, body.expectedUserId);
    if (!renewal) throw localizedError(401, 'errors.unauthorized');
    if (renewal.token) {
      const remaining = renewal.exp - Math.floor(Date.now() / 1000);
      res.setHeader('set-cookie', cookie('session', renewal.token, remaining));
    }
    sendJson(res, 200, { renewAfterSeconds: renewal.renewAfterSeconds });
  });
  registerSessionRevocationRoute(router, sessions, authLimits);
  // Đăng ký/đăng nhập bằng email. Mật khẩu được băm với scrypt + salt riêng.
  router.on('POST', '/register', async ({req, res}) => {
    await authLimits.consume('register', req, res);
    const body = await parseJson(req, 16_384);
    if (body.confirmPassword !== body.password) throw localizedError(400, 'auth.password.mismatch');
    const requireEmailVerification = config.requireEmailVerification === true;
    if (requireEmailVerification) recovery.requireMail();
    const locale = requestLocale(req);
    const user = await credentials.registerPublic(body, locale, { requireEmailVerification });
    if (needsEmailVerification(user)) {
      const challenge = await recovery.start(user, 'verify', locale, { waitForRelay: true });
      return sendPending(res, user, challenge);
    }
    await service.issueSession(res, user);
    sendJson(res, 201, { user: publicUser(user) });
  });
  router.on('POST', '/login', async ({req, res}) => {
    const body = await parseJson(req, 16_384);
    await authLimits.consume('login', req, res, body.email);
    const user = await credentials.login(body);
    if (needsEmailVerification(user)) return sendPending(res, user);
    await service.issueSession(res, user);
    sendJson(res, 200, { user: publicUser(user) });
  });
  router.on('POST', '/password/change', async ({ req, res }) => {
    const token = sessionToken(req);
    await authLimits.consume('password', req, res);
    const session = await sessions.find(token);
    if (!session) throw localizedError(401, 'errors.unauthorized');
    const body = await parseJson(req, 4096);
    if (body.confirmLogout !== true) throw localizedError(400, 'passwordChange.confirmRequired');
    await credentials.changePassword(session, body, update => sessions.mutateAuthenticated(token, update));
    // Credential version mới vô hiệu hóa toàn bộ JWT cũ; xóa cookie hiện tại.
    res.setHeader('set-cookie', cookie('session', '', 0));
    sendJson(res, 200, { ok: true });
  });
  router.on('GET', '/verify-email/pending', async ({ req, res }) => {
    const pending = await pendingAccount(req);
    sendJson(res, 200, { pending: pending ? verificationResult(pending.user, pending.claims.context) : null });
  });
  router.on('POST', '/verify-email/pending/request', async ({ req, res }) => {
    const { context } = await parseJson(req, 4096);
    const user = await requirePending(req, context);
    await authLimits.consume('recovery', req, res, user.email);
    const challenge = await recovery.start(user, 'verify', requestLocale(req), { waitForRelay: true });
    sendJson(res, 202, verificationResult(user, context, challenge));
  });
  router.on('POST', '/verify-email/pending/confirm', async ({ req, res }) => {
    const { context, code } = await parseJson(req, 4096);
    const user = await requirePending(req, context);
    await authLimits.consume('recovery', req, res, user.email);
    const updated = await recovery.finish(user, 'verify', code);
    await service.issueSession(res, updated);
    sendJson(res, 200, { user: publicUser(updated) });
  });
  router.on('POST', '/verify-email/request', async ({ req, res }) => {
    const user = await service.findCurrent(req);
    if (user?.provider !== 'email') throw localizedError(403, 'errors.auth.verifySignIn');
    const body = req.headers['content-type'] ? await parseJson(req, 4096) : {};
    if (body.account !== undefined && body.account !== user.id) throw localizedError(403, 'errors.auth.verificationExpired');
    await authLimits.consume('recovery', req, res, user.email);
    const challenge = await recovery.start(user, 'verify', requestLocale(req), { waitForRelay: true });
    sendJson(res, 202, { ok: true, ...challenge });
  });
  router.on('POST', '/verify-email/confirm', async ({ req, res }) => {
    const user = await service.findCurrent(req);
    if (user?.provider !== 'email') throw localizedError(403, 'errors.auth.verifySignIn');
    await authLimits.consume('recovery', req, res, user.email);
    const { code, account } = await parseJson(req, 4096);
    if (account !== undefined && account !== user.id) throw localizedError(403, 'errors.auth.verificationExpired');
    const updated = await recovery.finish(user, 'verify', code);
    sendJson(res, 200, { user: publicUser(updated) });
  });
  router.on('POST', '/recover/request', async ({ req, res }) => {
    const { email } = await parseJson(req, 4096);
    await authLimits.consume('recovery', req, res, email);
    recovery.requireMail();
    await recovery.start(await recovery.byEmail(email), 'reset', requestLocale(req));
    sendJson(res, 202, { ok: true });
  });
  router.on('POST', '/recover/confirm', async ({ req, res }) => {
    const { email, code, password, confirmPassword } = await parseJson(req, 4096);
    await authLimits.consume('recovery', req, res, email);
    if (password !== confirmPassword) throw localizedError(400, 'auth.password.mismatch');
    const user = await recovery.finish(await recovery.byEmail(email), 'reset', code, password);
    await service.issueSession(res, user);
    sendJson(res, 200, { user: publicUser(user) });
  });

  router.on('POST', '/demo', async ({req, res}) => {
    if (!config.demoEnabled) throw localizedError(403, 'errors.auth.demoDisabled');
    await authLimits.consume('demo', req, res);
    const body = await parseJson(req, 16_384);
    const name = sanitizeText(body.name, 50);
    const providerId = sanitizeText(body.deviceId || randomId(12), 128);
    const user = await service.findOrCreate('demo', providerId, { name });
    await service.issueSession(res, user);
    sendJson(res, 200, { user: publicUser(user) });
  });
  router.on('POST', '/demo-admin', async ({req, res}) => {
    if (!config.demoEnabled || !config.adminCode) throw localizedError(403, 'errors.auth.demoAdminDenied');
    await authLimits.consume('admin', req, res);
    const body = await parseJson(req, 4096);
    if (body.code !== config.adminCode) throw localizedError(403, 'errors.auth.adminCode');
    const admin = await service.demoAdmin();
    await service.issueSession(res, admin);
    sendJson(res, 200, { user: publicUser(admin) });
  });
  router.on('GET', '/admin/role-history', async ({req, res}) => {
    const session = await sessions.find(sessionToken(req));
    if (!session) throw localizedError(401, 'errors.unauthorized');
    sendJson(res, 200, { changes: await roles.history(session.sub) });
  });
  router.on('GET', '/admin/users', async ({req, res}) => {
    const session = await sessions.find(sessionToken(req));
    if (!session) throw localizedError(401, 'errors.unauthorized');
    sendJson(res, 200, { users: (await roles.list(session.sub)).map(publicUser) });
  });

  router.on('POST', '/admin/users/:id/role', async ({req, res, params}) => {
    const session = await sessions.find(sessionToken(req));
    if (!session) throw localizedError(401, 'errors.unauthorized');
    await roles.requireAdmin(session.sub);
    const body = await parseJson(req, 4096);
    const updated = await roles.change(session.sub, params.id, body.role, { actor: session });
    sendJson(res, 200, { user: publicUser(updated) });
  });
  registerAdminAccountRoutes(router, { roles, sessions });
  router.on('POST', '/sessions/revoke-others', async ({ req, res }) => {
    await authLimits.consume('session', req, res);
    const body = await parseJson(req, 1024);
    if (body.confirm !== true) throw localizedError(400, 'errors.validation');
    if (!(await sessions.revokeOthers(sessionToken(req)))) throw localizedError(401, 'errors.unauthorized');
    sendJson(res, 200, { ok: true });
  });
  router.on('POST', '/logout', async ({req,res}) => {
    await sessions.revoke(sessionToken(req));
    res.setHeader('set-cookie', [cookie('session', '', 0), clearPendingVerification()]);
    sendJson(res, 200, { ok: true });
  });

  router.on('POST', '/internal/session', async ({req,res}) => {
    requireInternal(req, config.internalKey);
    const body = await parseJson(req, 8192);
    const user = await sessions.find(body.token);
    if (user && body.supportContact === true) {
      const account = await service.users.get(user.sub);
      return sendJson(res, 200, { user: { ...user, contactEmail: account?.email ?? null,
        ...(account?.emailVerifiedAt && { verifiedContact: account.email }) } });
    }
    sendJson(res, 200, { user });
  });

  // GET chỉ bắt đầu đăng nhập; đăng ký OAuth phải qua POST có consent hợp lệ.
  function beginOAuth(provider, res, { recovery = false, consent = null } = {}) {
    const google = provider === 'google';
    if (google ? !config.googleId || !config.googleSecret : !config.zaloId || !config.zaloSecret)
      throw localizedError(503, google ? 'errors.auth.googleDisabled' : 'errors.auth.zaloDisabled');
    const state = randomId(24);
    const verifier = randomId(40);
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const query = new URLSearchParams(google ? {
      client_id: config.googleId, redirect_uri: config.googleCallback, response_type: 'code',
      scope: 'openid email profile', state, prompt: 'select_account',
      code_challenge: challenge, code_challenge_method: 'S256',
    } : { app_id: config.zaloId, redirect_uri: config.zaloCallback, code_challenge: challenge, state });
    res.setHeader('set-cookie', service.oauthCookie(provider, state, verifier, { recovery, consent }));
    const endpoint = google ? 'https://accounts.google.com/o/oauth2/v2/auth' : 'https://oauth.zaloapp.com/v4/permission';
    return `${endpoint}?${query}`;
  }
  for (const provider of ['google', 'zalo']) {
    router.on('POST', `/${provider}/start`, async ({ req, res }) => {
      await authLimits.consume('register', req, res);
      const body = await parseJson(req, 4096);
      const consent = { ...registrationEvidence(body.consent, requestLocale(req)), source: `${provider}-registration` };
      sendJson(res, 200, { url: beginOAuth(provider, res, { consent }) });
    });
    router.on('GET', `/${provider}`, async ({ req, res, url }) => {
      const recovery = provider === 'google' && url.searchParams.get('recover') === '1';
      await authLimits.consume(recovery ? 'recovery' : 'login', req, res);
      res.writeHead(302, { location: beginOAuth(provider, res, { recovery }), 'cache-control': 'no-store' });
      res.end();
    });
  }
  // Người dùng mới đến từ Google/Zalo: trang Đăng ký chỉ hiện tên, email và hai ô đồng ý.
  router.on('GET', '/oauth/pending', ({ req, res }) => {
    const pending = readPendingOAuth(config.jwtSecret, req);
    sendJson(res, 200, { pending: pending && { provider: pending.provider, name: pending.name, email: pending.email, avatar: pending.avatar } });
  });
  router.on('POST', '/oauth/complete', async ({ req, res }) => {
    await authLimits.consume('register', req, res);
    const body = await parseJson(req, 4096);
    const pending = readPendingOAuth(config.jwtSecret, req);
    if (!pending) throw localizedError(403, 'errors.auth.oauthPendingExpired');
    const consent = { ...registrationEvidence(body.consent, requestLocale(req)), source: `${pending.provider}-registration` };
    const user = await service.completePendingOAuth(res, pending, consent);
    sendJson(res, 200, { user: publicUser(user) });
  });
  router.on('POST', '/oauth/pending/clear', ({ res }) => {
    res.setHeader('set-cookie', clearPendingOAuth());
    sendJson(res, 200, { ok: true });
  });
  // Callback là điều hướng cả trang: lỗi phải đưa người dùng về trang đăng nhập kèm lý do,
  // không được để trình duyệt hiện JSON thô. Lý do chỉ thuộc một tập cố định để không lộ chi tiết.
  function oauthFailure(error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || (error instanceof TypeError && /fetch/i.test(error.message))) return 'timeout';
    const key = String(error?.messageKey || '');
    if (key === 'errors.auth.oauthSession') return 'expired';
    if (key === 'errors.auth.accountLocked') return 'locked';
    if (key.endsWith('Cancelled')) return 'cancelled';
    if (key.startsWith('errors.auth.') || error instanceof SyntaxError) return 'failed';
    return 'server';
  }
  function oauthCallback(provider, handler) {
    return async context => {
      try {
        await handler(context);
      } catch (error) {
        const { res } = context;
        if (res.headersSent) return res.end();
        const reason = oauthFailure(error);
        if (reason === 'server' || reason === 'timeout') console.error(`Momevia OAuth ${provider} callback: ${reason}${reason === 'server' ? ` (${error?.name || 'Error'})` : ''}`);
        const query = new URLSearchParams({ oauth: reason, provider });
        res.writeHead(302, { location: `${config.baseUrl}/login?${query}`, 'cache-control': 'no-store' });
        res.end();
      }
    };
  }
  const providerTimeout = () => AbortSignal.timeout(12000);
  router.on('GET', '/google/callback', oauthCallback('google', async ({req, res, url}) => {
    if (url.searchParams.has('error')) throw localizedError(401, 'errors.auth.googleCancelled');
    const context = service.consumeState(req, 'google', url.searchParams.get('state'));
    const code = url.searchParams.get('code');
    if (!code) throw localizedError(400, 'errors.auth.googleCode');
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: config.googleId, client_secret: config.googleSecret, redirect_uri: config.googleCallback, grant_type: 'authorization_code', code_verifier: context.verifier }),
      signal: providerTimeout(),
    });
    const token = await response.json();
    if (!response.ok || !token.access_token) throw localizedError(401, 'errors.auth.googleFailed');
    const infoResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { authorization: `Bearer ${token.access_token}` },
      signal: providerTimeout(),
    });
    const info = await infoResponse.json();
    if (!infoResponse.ok || !info.sub) throw localizedError(401, 'errors.auth.googleProfile');
    await service.finishOAuth(res, 'google', { id: info.sub, name: info.name || info.email || 'Người dùng Google', email: info.email, emailVerified: info.email_verified === true, avatar: info.picture }, context);
  }));
  router.on('GET', '/zalo/callback', oauthCallback('zalo', async ({req, res, url}) => {
    if (url.searchParams.has('error')) throw localizedError(401, 'errors.auth.zaloCancelled');
    const context = service.consumeState(req, 'zalo', url.searchParams.get('state'));
    const code = url.searchParams.get('code');
    if (!code) throw localizedError(400, 'errors.auth.zaloCode');
    const response = await fetch('https://oauth.zaloapp.com/v4/access_token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', secret_key: config.zaloSecret },
      body: new URLSearchParams({ code, app_id: config.zaloId, grant_type: 'authorization_code', code_verifier: context.verifier }),
      signal: providerTimeout(),
    });
    const token = await response.json();
    if (!response.ok || !token.access_token) throw localizedError(401, 'errors.auth.zaloFailed');
    const infoResponse = await fetch('https://graph.zalo.me/v2.0/me?fields=id,name,picture', {
      headers: { access_token: token.access_token },
      signal: providerTimeout(),
    });
    const info = await infoResponse.json();
    if (!infoResponse.ok || !info.id || info.error) throw localizedError(401, 'errors.auth.zaloProfile');
    await service.finishOAuth(res, 'zalo', { id: info.id, name: info.name || 'Người dùng Zalo', avatar: info.picture?.data?.url }, context);
  }));

}
