import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookie, parseCookies } from '../../../shared/security.mjs';

// Hồ sơ Google/Zalo của người dùng mới, giữ tạm trong khi họ xác nhận chính sách đăng ký.
// Cookie HttpOnly có chữ ký và hạn dùng phía máy chủ; không chứa access token.
const name = 'oauth_pending';
const lifetime = 600;
const providers = new Set(['google', 'zalo']);
const signature = (secret, payload) => createHmac('sha256', secret)
  .update(`momevia:oauth-pending:v1:${payload}`).digest();
const field = (value, max) => typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null;

export function pendingOAuthCookie(secret, provider, profile) {
  const payload = Buffer.from(JSON.stringify({
    provider, id: String(profile.id), name: field(profile.name, 100), email: field(profile.email, 254),
    avatar: field(profile.avatar, 1024), expires: Math.floor(Date.now() / 1000) + lifetime,
  })).toString('base64url');
  return cookie(name, `${payload}.${signature(secret, payload).toString('base64url')}`, lifetime);
}

export const clearPendingOAuth = () => cookie(name, '', 0);

// Trả null khi thiếu, bị sửa hoặc hết hạn; người dùng chỉ cần bấm Google lại.
export function readPendingOAuth(secret, req) {
  const raw = parseCookies(req.headers.cookie || '')[name] || '';
  if (!raw || raw.length > 4096) return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [payload, mac] = parts;
  const expected = signature(secret, payload);
  const actual = Buffer.from(mac, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  let data;
  try { data = JSON.parse(Buffer.from(payload, 'base64url').toString()); }
  catch { return null; }
  if (!data || !providers.has(data.provider) || typeof data.id !== 'string' || !data.id ||
      !Number.isInteger(data.expires) || data.expires <= Math.floor(Date.now() / 1000)) return null;
  return data;
}
