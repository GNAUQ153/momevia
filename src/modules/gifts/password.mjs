import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { localizedError } from '../../shared/http.mjs';
import { parseCookies } from '../../shared/security.mjs';
import { validGiftPassword } from '../../../web/js/shared/gift-password.js';

const scrypt = promisify(scryptCallback);
let activeDerivations = 0;

async function derive(password, salt) {
  if (activeDerivations >= 4) throw localizedError(503, 'errors.unavailable');
  activeDerivations++;
  try { return await scrypt(password, salt, 32); }
  finally { activeDerivations--; }
}

// A publication retry must produce the same request fingerprint. The salt is
// unique to this sender and publication intent, including across identical gifts.
export async function hashGiftPassword(password, ownerId, intentId, secret) {
  if (!validGiftPassword(password)) throw localizedError(422, 'gift.password.length');
  const salt = createHmac('sha256', secret)
    .update(JSON.stringify(['gift-password-salt-v1', ownerId, intentId]))
    .digest().subarray(0, 16);
  const digest = await derive(password, salt);
  return `s1:${salt.toString('hex')}:${digest.toString('hex')}`;
}

export async function matchesGiftPassword(password, stored) {
  if (!validGiftPassword(password) || typeof stored !== 'string' || !/^s1:[a-f0-9]{32}:[a-f0-9]{64}$/.test(stored)) return false;
  const [, salt, digest] = stored.split(':');
  const actual = await derive(password, Buffer.from(salt, 'hex'));
  return timingSafeEqual(actual, Buffer.from(digest, 'hex'));
}

function signature(gift, grant, secret) {
  return createHmac('sha256', secret)
    .update(JSON.stringify(['gift-unlock-v1', gift.id, gift.passwordHash, grant])).digest();
}

export function issueGiftGrant(gift, secret) {
  const grant = `${Date.parse(gift.expiresAt)}.${randomBytes(16).toString('hex')}`;
  return `${grant}.${signature(gift, grant, secret).toString('hex')}`;
}

// Expiry, invitation and receipt checks still apply to each request.
export function requireGiftGrant(gift, token, secret) {
  if (!Object.hasOwn(gift, 'passwordHash')) return;
  if (typeof token === 'string' && /^\d{1,15}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token)) {
    const [expires, nonce, mac] = token.split('.');
    if (Number(expires) > Date.now()
      && timingSafeEqual(signature(gift, `${expires}.${nonce}`, secret), Buffer.from(mac, 'hex'))) return;
  }
  throw Object.assign(localizedError(403, 'gift.password.required'), { code: 'GIFT_PASSWORD_REQUIRED' });
}

const cookieName = 'momevia_gift_unlock';

export function readGiftGrant(req) {
  return parseCookies(req.headers.cookie || '')[cookieName];
}

export function giftSessionCookie(slug, req, baseUrl, grant) {
  const secure = req.socket?.encrypted || new URL(baseUrl).protocol === 'https:' || req.headers.origin?.startsWith('https://');
  const path = `/api/gifts/gifts/${encodeURIComponent(slug)}`;
  return `${cookieName}=${grant}; Path=${path}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}
