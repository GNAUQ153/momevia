import { canonicalText } from './locale.js';

export const supportPhotoLimit = 2 * 1024 * 1024;
export function contextField(topic) {
  const matches = id => topic === id || topic === canonicalText('support.topic.' + id);
  if (matches('payment')) return 'orderCode';
  if (['gifts', 'bug', 'copyright'].some(matches)) return 'giftPath';
  return null;
}

export function publicGiftPath(value, baseUrl) {
  try {
    const url = new URL(value.trim(), baseUrl);
    if (url.origin === new URL(baseUrl).origin && !url.username && !url.password &&
        /^\/g\/[a-z0-9_-]{1,128}\/?$/i.test(url.pathname)) return url.pathname.replace(/\/$/, '');
  } catch { /* An invalid URL has no public gift path. */ }
  return null;
}
