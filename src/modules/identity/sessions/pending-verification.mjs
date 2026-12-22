import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookie, parseCookies, randomId } from '../../../shared/security.mjs';

const name = 'email_verification';
const lifetime = 15 * 60;
const signature = (secret, payload) => createHmac('sha256', secret)
  .update(`momevia:pending-email-verification:v1:${payload}`).digest();

export const needsEmailVerification = user =>
  user?.provider === 'email' && user.emailVerificationRequired === true && !user.emailVerifiedAt;

export const clearPendingVerification = () => cookie(name, '', 0);

export function pendingVerification(secret, user) {
  const context = randomId();
  const payload = Buffer.from(JSON.stringify({
    sub: user.id, cv: user.credentialVersion || 0, context, expires: Math.floor(Date.now() / 1000) + lifetime,
  })).toString('base64url');
  return { context, header: cookie(name, `${payload}.${signature(secret, payload).toString('base64url')}`, lifetime) };
}

export function readPendingVerification(secret, req) {
  const raw = parseCookies(req.headers.cookie || '')[name] || '';
  if (raw.length > 1024) return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [payload, mac] = parts;
  const expected = signature(secret, payload);
  const actual = Buffer.from(mac, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return claims.expires > Math.floor(Date.now() / 1000) ? claims : null;
  } catch { return null; }
}

export function maskedEmail(email) {
  const [local, domain] = email.split('@');
  return `${Array.from(local)[0]}•••@${domain}`;
}
