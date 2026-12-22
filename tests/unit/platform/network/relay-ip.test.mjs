import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { acceptRelayIp, clientIp } from '../../../../src/shared/access/proxy.mjs';
import { AuthLimits } from '../../../../src/modules/identity/auth-limits.mjs';

const key = 'ab'.repeat(32), stamp = '1800000000', now = Number(stamp) * 1000;
const method = 'POST', url = '/api/auth/login';
function proof(ip) {
  const mac = createHmac('sha256', Buffer.from(key, 'hex')).update(['v1', stamp, method, url, ip].join('\n')).digest('hex');
  return ['v1', stamp, ip, mac].join(';');
}
function request(header, changes = {}, secret = key, clock = now) {
  const req = { method, url, socket: { remoteAddress: '192.0.2.254' },
    headers: { 'x-momevia-relay': header, 'x-real-ip': '192.0.2.99' }, ...changes };
  acceptRelayIp(req, secret, clock);
  assert.equal(req.headers['x-momevia-relay'], undefined);
  return req;
}
test('Only authentic current relay claims bound to the exact method and target affect clientIp', () => {
  const ip = '2001:db8::1', signed = proof(ip);
  assert.equal(clientIp(request(signed)), ip);
  for (const req of [request(undefined), request(signed, {}, ''), request(signed, {}, 'cd'.repeat(32)),
    request(signed, {}, key, now + 31_000), request(signed, {}, key, now - 31_000),
    request(signed, { method: 'GET' }), request(signed, { url: url + '?other=1' }),
    request(signed.replace(ip, '192.0.2.2')), request([signed,signed]), request(signed + ', ' + signed)]) {
    assert.equal(clientIp(req), '192.0.2.254');
  }
});

test('Same public IP shares login quota; signed IPs separate it while email and global quotas stay shared', () => {
  const limits = new AuthLimits(), res = { setHeader() {} };
  // Fixed hash seed keeps the IP bucket assertions deterministic.
  for (const limiter of Object.values(limits.limits)) limiter.seed = Buffer.alloc(32, 1);
  const take = (ip, email) => limits.consume('login', request(proof(ip)), res, email);
  try {
    for (let i=0; i<20; i++) take('192.0.2.10', 'qa'+i+'@example.test');
    assert.throws(() => take('192.0.2.10','same-wifi@example.test'), { status: 429 });
    for (let i=0; i<10; i++) take('192.0.2.11','shared@example.test');
    assert.throws(() => take('192.0.2.12','shared@example.test'), { status: 429 });
    while (limits.limits.global.consume('all')) { /* fill the remaining shared quota */ }
    assert.throws(() => take('192.0.2.13','another@example.test'), { status: 429 });
  } finally { limits.close(); }
});
