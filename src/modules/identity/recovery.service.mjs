import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { serverText } from '../../shared/locale.mjs';
import { accountLocked } from './account-policy.mjs';

const codeInvalid = () => localizedError(422, 'errors.invalidRecoveryCode');
export const recoveryTtlMs = 15 * 60_000;
export const recoveryCooldownMs = 60_000;
export const clearRecoveryChallenges = { recoveryChallenge: null, recoveryChallenges: null };
const credentialVersion = user => user.credentialVersion || 0;

function challengeFor(user, purpose) {
  return user.recoveryChallenges?.[purpose] ??
    (user.recoveryChallenge?.purpose === purpose ? user.recoveryChallenge : null);
}

function challengePatch(user, purpose, challenge) {
  const recoveryChallenges = { ...user.recoveryChallenges };
  if (challenge) recoveryChallenges[purpose] = challenge;
  else delete recoveryChallenges[purpose];
  return { recoveryChallenges, ...(user.recoveryChallenge?.purpose === purpose ? { recoveryChallenge: null } : {}) };
}

export function recoveryMailer(config) {
  if (!config.recoveryMailUrl || !config.recoveryMailToken) return null;
  const url = new URL(config.recoveryMailUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash)
    throw new Error('RECOVERY_MAIL_URL needs an HTTPS mail relay endpoint.');
  return async message => {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.recoveryMailToken}` },
      body: JSON.stringify(message),
    });
    if (!response.ok) throw new Error('Recovery mail relay unavailable.');
  };
}

export class RecoveryService {
  constructor({ users, credentials, secret, sendMail, now = Date.now, metrics }) {
    Object.assign(this, { users, credentials, secret, sendMail, now, metrics });
  }
  requireMail() {
    if (!this.sendMail) throw localizedError(503, 'errors.recoveryDisabled');
  }
  async byEmail(email) {
    const address = this.credentials.normalizeEmail(email);
    return this.users.findByEmail ? this.users.findByEmail(address)
      : this.users.all().find(user => user.provider === 'email' && user.email === address);
  }
  digest(user, purpose, code) {
    return createHmac('sha256', this.secret).update(JSON.stringify([user.id, user.email, purpose, code])).digest('hex');
  }
  state(user, purpose) {
    const now = this.now();
    const challenge = challengeFor(user, purpose);
    const issuedAt = challenge?.issuedAt;
    return {
      codeActive: Boolean(this.validChallenge(user, user, purpose, now)),
      retryAfter: Number.isFinite(issuedAt) && issuedAt <= now
        ? Math.max(0, Math.ceil((issuedAt + recoveryCooldownMs - now) / 1000)) : 0,
      deliveryFailed: challenge?.deliveryFailed === true,
    };
  }
  async start(user, purpose, locale = 'vi', { waitForRelay = false } = {}) {
    this.requireMail();
    if (user?.provider !== 'email' || !user.email) return;
    const code = String(randomInt(0, 100_000_000)).padStart(8, '0');
    const now = this.now();
    let challenge;
    const current = await this.users.mutate(user.id, current => {
      if (!this.sameCredential(current, user, purpose)) return null;
      if (challengeFor(current, purpose)?.issuedAt + recoveryCooldownMs > now) return null;
      challenge = { purpose, digest: this.digest(current, purpose, code), issuedAt: now, expiresAt: now + recoveryTtlMs, attempts: 0 };
      return challengePatch(current, purpose, challenge);
    });
    if (!challenge) return current ? this.state(current, purpose) : undefined;
    // Keep relay latency out of the public request for both known and unknown accounts.
    const delivery = this.deliver(user, purpose, code, challenge, locale);
    if (waitForRelay && !(await delivery)) return { ...this.state(current, purpose), deliveryFailed: true };
    return this.state(current, purpose);
  }
  async deliver(user, purpose, code, challenge, locale) {
    try {
      await this.sendMail({
        to: user.email,
        subject: serverText(locale, purpose === 'reset' ? 'mail.recovery.resetSubject' : 'mail.recovery.verifySubject'),
        text: serverText(locale, 'mail.recovery.code', { code, minutes: recoveryTtlMs / 60_000 }),
      });
      return true;
    } catch {
      try {
        await this.users.mutate(user.id, current => {
          const active = challengeFor(current, purpose);
          if (active?.digest !== challenge.digest || active.issuedAt !== challenge.issuedAt) return null;
          // A timeout can arrive after the relay accepted the email. Keep the code usable.
          return challengePatch(current, purpose, { ...active, deliveryFailed: true });
        });
      } catch {
        console.error('Momevia recovery delivery state update failed.');
      }
      if (this.metrics) this.metrics.recoveryDeliveryFailed++;
      return false;
    }
  }
  sameCredential(current, user, purpose) {
    return !accountLocked(current) && current.email === user.email && current.provider === 'email' &&
      credentialVersion(current) === credentialVersion(user) && !(purpose === 'verify' && current.emailVerifiedAt);
  }
  // Kiểm tra challenge trong mutate đồng bộ (MySQL khóa hàng), kể cả lượt nhập sai.
  validChallenge(current, user, purpose, now) {
    const challenge = challengeFor(current, purpose);
    return this.sameCredential(current, user, purpose) && challenge && purpose === challenge.purpose &&
      Number.isFinite(challenge.issuedAt) && Number.isFinite(challenge.expiresAt) &&
      challenge.issuedAt <= now && now < challenge.expiresAt &&
      Number.isInteger(challenge.attempts) && challenge.attempts >= 0 && challenge.attempts < 5 &&
      typeof challenge.digest === 'string' && challenge.digest.length === 64 && /^[a-f0-9]{64}$/.test(challenge.digest);
  }
  async finish(user, purpose, code, password) {
    if (!user || !['reset', 'verify'].includes(purpose) || typeof code !== 'string' || !/^\d{8}$/.test(code)) throw codeInvalid();
    if (purpose === 'reset') this.credentials.validatePassword(password);
    let approved;
    let verified = false;
    const inspected = await this.users.mutate(user.id, current => {
      const now = this.now();
      if (!this.validChallenge(current, user, purpose, now)) return null;
      const challenge = challengeFor(current, purpose);
      if (!timingSafeEqual(Buffer.from(challenge.digest, 'hex'), Buffer.from(this.digest(current, purpose, code), 'hex'))) {
        return challengePatch(current, purpose, { ...challenge, attempts: challenge.attempts + 1 });
      }
      if (purpose === 'verify') {
        verified = true;
        return { emailVerifiedAt: new Date(now).toISOString(), ...challengePatch(current, purpose, null) };
      }
      approved = { digest: challenge.digest, issuedAt: challenge.issuedAt, expiresAt: challenge.expiresAt,
        credentialVersion: current.credentialVersion || 0 };
      return null;
    });
    if (purpose === 'verify') {
      if (!verified || !inspected) throw codeInvalid();
      if (this.metrics) this.metrics.emailVerified++;
      return inspected;
    }
    if (!approved || !inspected) throw codeInvalid();
    await this.credentials.checkNewPassword(password);
    // Chỉ chạy scrypt khi OTP đúng; không giữ khóa MySQL trong lúc băm mật khẩu.
    const passwordHash = await this.credentials.hashPassword(password);
    let changed = false;
    let verifiedDuringReset = false;
    const updated = await this.users.mutate(user.id, current => {
      const now = this.now();
      const challenge = challengeFor(current, purpose);
      // OTP có thể đã hết hạn, bị thay thế, dùng hết lượt hoặc được yêu cầu khác sử dụng.
      if (!this.validChallenge(current, user, purpose, now) || challenge.digest !== approved.digest ||
        challenge.issuedAt !== approved.issuedAt || challenge.expiresAt !== approved.expiresAt ||
        (current.credentialVersion || 0) !== approved.credentialVersion) return null;
      changed = true;
      verifiedDuringReset = !current.emailVerifiedAt;
      return { passwordHash, credentialVersion: approved.credentialVersion + 1,
        emailVerifiedAt: current.emailVerifiedAt || new Date(now).toISOString(), ...clearRecoveryChallenges };
    });
    if (!changed || !updated) throw codeInvalid();
    if (verifiedDuringReset && this.metrics) this.metrics.emailVerified++;
    return updated;
  }
}
