import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

// Kiểm tra đường dẫn sau khi bỏ prefix /api/<service>.
export function isInternalRoute(route) {
  return /^\/internal(?:\/|$)/i.test(decodeURIComponent(route));
}

export function upstreamHeaders(req, target) {
  const headers = {
    ...req.headers,
    host: `127.0.0.1:${target}`,
    // Gateway là biên tin cậy: không nối tiếp IP do client tự khai báo.
    'x-forwarded-for': req.socket.remoteAddress || 'unknown',
  };
  delete headers['x-service-key'];
  delete headers['x-real-ip'];
  delete headers['x-momevia-relay'];
  delete headers.forwarded;
  return headers;
}

const relayIp = Symbol('verified relay IP');

// Verify the original request target before the monolith strips a module prefix.
export function acceptRelayIp(req, key = process.env.MOMEVIA_RELAY_IP_KEY, now = Date.now()) {
  const header = req.headers['x-momevia-relay'];
  delete req.headers['x-momevia-relay'];
  if (typeof header !== 'string' || header.length > 150 || !/^[0-9a-f]{64}$/.test(key ?? '')) return;
  const fields = header.split(';');
  if (fields.length !== 4) return;
  const [version, timestamp, ip, mac] = fields;
  if (version !== 'v1' || !/^\d{10}$/.test(timestamp) || Math.abs(Math.floor(now / 1000) - Number(timestamp)) > 30 ||
      !isIP(ip) || ip.includes('%') || !/^[0-9a-f]{64}$/.test(mac)) return;
  const expected = createHmac('sha256', Buffer.from(key, 'hex'))
    .update([version, timestamp, req.method, req.url, ip].join('\n')).digest();
  if (timingSafeEqual(expected, Buffer.from(mac, 'hex'))) req[relayIp] = ip;
}

export function clientIp(req) {
  if (req[relayIp]) return req[relayIp];
  const peer = req.socket.remoteAddress || 'unknown';
  const fromGateway = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer);
  const forwarded = req.headers['x-forwarded-for'];
  // Chỉ nhận một địa chỉ hợp lệ từ Gateway cùng máy; không nhận chuỗi IP.
  return fromGateway && typeof forwarded === 'string' && isIP(forwarded) ? forwarded : peer;
}
