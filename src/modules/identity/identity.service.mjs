import { randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { sessionToken, sessionTtlSeconds, cookie } from '../../shared/security.mjs';
import { oauthStateCookie, readOAuthState } from './sessions/oauth-state.mjs';
import { clearPendingVerification } from './sessions/pending-verification.mjs';
import { clearPendingOAuth, pendingOAuthCookie } from './sessions/oauth-pending.mjs';
import { registrationPolicyVersion } from '../../../web/js/shared/registration-consent.js';
import { accountLocked } from './sessions/account-policy.mjs';

export class IdentityService {
  constructor({ users, sessions, config, logins = null }) { Object.assign(this, { users, sessions, config, logins }); }

  async findOrCreate(provider, providerId, profile, consent = null) {
    let user = this.users.findByProvider
      ? await this.users.findByProvider(provider, String(providerId))
      : this.users.all().find(item => item.provider === provider && item.providerId === String(providerId));
    if (user) return this.users.update(user.id, { name: profile.name || user.name, avatar: profile.avatar || user.avatar });
    if (['google', 'zalo'].includes(provider) && (consent?.version !== registrationPolicyVersion ||
      consent.terms !== true || consent.privacy !== true || consent.source !== `${provider}-registration`)) {
      throw localizedError(400, 'errors.auth.consentRequired');
    }
    user = {
      id: randomUUID(),
      provider,
      providerId: String(providerId),
      name: profile.name,
      email: profile.email || null,
      avatar: profile.avatar || null,
      role: 'sender',
      ...(consent ? { registrationConsent: consent } : {}),
      createdAt: new Date().toISOString(),
    };
    try { return await this.users.insert(user); }
    catch (error) {
      // Concurrent OAuth requests for the same provider ID may race to INSERT.
      if (error.status !== 409 || !this.users.findByProvider) throw error;
      const existing = await this.users.findByProvider(provider, String(providerId));
      if (!existing) throw error;
      return this.users.update(existing.id, { name: profile.name || existing.name, avatar: profile.avatar || existing.avatar });
    }
  }
  async demoAdmin() {
    const user = await this.findOrCreate('local-admin', 'local-admin', { name: 'Quản trị viên demo' });
    if (accountLocked(user)) throw localizedError(403, 'errors.auth.accountLocked');
    await this.users.update(user.id, { role: 'admin' });
    return this.users.get(user.id);
  }
  async issueSession(res, user, cookies = []) {
    res.setHeader('set-cookie', [cookie('session', await this.sessions.create(user), sessionTtlSeconds), ...cookies, clearPendingVerification()]);
    // Thống kê lượt đăng nhập theo ngày cho Admin; tự bỏ qua lỗi, không chặn đăng nhập.
    await this.logins?.record(user.id);
  }
  async findCurrent(req) {
    const session = await this.sessions.find(sessionToken(req));
    return session ? this.users.get(session.sub) : null;
  }
  oauthCookie(provider, state, verifier = '', context = {}) {
    return oauthStateCookie(this.config.jwtSecret, provider, state, verifier, context);
  }
  consumeState(req, provider, state) {
    return readOAuthState(this.config.jwtSecret, req, provider, state);
  }
  // Tài khoản email + mật khẩu có cùng email đã được Google xác minh (Zalo không trả email).
  async passwordAccountFor(profile) {
    if (profile.emailVerified !== true || typeof profile.email !== 'string') return null;
    const email = profile.email.trim().toLowerCase();
    if (!email) return null;
    if (this.users.findByEmail) return this.users.findByEmail(email);
    const all = await this.users.all?.() || [];
    return all.find(user => user.provider === 'email' && String(user.email || '').toLowerCase() === email) || null;
  }
  redirect(res, path, cookies) {
    res.setHeader('set-cookie', cookies);
    res.writeHead(302, { location: `${this.config.baseUrl}${path}`, 'cache-control': 'no-store' });
    res.end();
  }
  async finishOAuth(res, provider, profile, { recovery = false, consent = null } = {}) {
    const existing = this.users.findByProvider ? await this.users.findByProvider(provider, String(profile.id))
      : this.users.all().find(item => item.provider === provider && item.providerId === String(profile.id));
    const clearState = cookie(`oauth_${provider}`, '', 0);
    if (!existing && recovery) return this.redirect(res, '/recover?google=unlinked', [clearState]);
    if (!existing && await this.passwordAccountFor(profile)) {
      // Email này đã đăng ký bằng mật khẩu: hướng dẫn đăng nhập thay vì tạo tài khoản thứ hai.
      return this.redirect(res, `/login?${new URLSearchParams({ oauth: 'password', provider })}`, [clearState, clearPendingOAuth()]);
    }
    if (!existing && (!consent || consent.version !== registrationPolicyVersion)) {
      // Chưa tạo tài khoản hay cấp session; giữ hồ sơ tạm để trang Đăng ký chỉ còn bước xác nhận chính sách.
      return this.redirect(res, '/register?oauth=consent',
        [clearState, pendingOAuthCookie(this.config.jwtSecret, provider, profile)]);
    }
    const user = recovery ? existing : await this.findOrCreate(provider, profile.id, profile, consent);
    await this.issueSession(res, user, [clearState, clearPendingOAuth()]);
    res.writeHead(302, { location: `${this.config.baseUrl}/studio?login=success`, 'cache-control': 'no-store' });
    res.end();
  }
  // Hoàn tất đăng ký từ hồ sơ tạm sau khi người dùng xác nhận chính sách trên trang Đăng ký.
  async completePendingOAuth(res, pending, consent) {
    const label = pending.provider === 'zalo' ? 'Zalo' : 'Google';
    const user = await this.findOrCreate(pending.provider, pending.id,
      { name: pending.name || `Người dùng ${label}`, email: pending.email, avatar: pending.avatar }, consent);
    await this.issueSession(res, user, [clearPendingOAuth()]);
    return user;
  }
}
