import assert from 'node:assert/strict';
import test from 'node:test';
import { registerDesignRoutes, registerPublicationRoutes } from '../../../../src/modules/designs/routes.mjs';
import { AuthLimits } from '../../../../src/modules/identity/auth-limits.mjs';
import { Router } from '../../../../src/shared/http.mjs';
import { RateLimiter } from '../../../../src/shared/rate-limit.mjs';
import { api, ApiError, errorCopy } from '../../../../web/js/core/api.js';

test('Auth waits for the longest applicable quota without spending subsequent quotas on rejection', t => {
  const auth = new AuthLimits();
  t.after(() => auth.close());
  let now = 0;
  for (const limit of Object.values(auth.limits)) limit.now = () => now;
  const req = { socket: { remoteAddress: '192.0.2.1' }, headers: {} };
  const headers = new Headers();
  const attempt = (kind, email) => auth.consume(kind, req, { setHeader: headers.set.bind(headers) }, email);
  for (let i = 0; i < 10; i++) attempt('register');
  now = 51_001;
  assert.throws(() => attempt('register'), { status: 429 });
  assert.equal(headers.get('retry-after'), '549');
  for (let i = 0; i < 10; i++) attempt('login', 'guest@example.test');
  while (auth.limits.global.consume('all')) { /* quota shared across routes */ }
  now += 1_000;
  assert.throws(() => attempt('login', ' GUEST@example.test '), { status: 429 });
  assert.equal(headers.get('retry-after'), '899');
  assert.throws(() => attempt('session'), { status: 429 });
  assert.equal(headers.get('retry-after'), '8');
  assert.equal(auth.limits.session.buckets.size, 0);
});

test('Create, save, upload and publish return Retry-After with the existing 429 code', async t => {
  let now = 0;
  const writeLimit = new RateLimiter({ limit: 1, windowMs: 60_000, now: () => now });
  t.after(() => writeLimit.close());
  writeLimit.consume('owner');
  const router = new Router();
  const options = { config: {}, service: {}, resolveUser: async () => ({ sub: 'owner' }), writeLimit };
  registerDesignRoutes(router, options);
  registerPublicationRoutes(router, options);
  now = 20_543;
  for (const url of ['/designs', '/designs/test/save', '/designs/test/assets', '/gifts/from-design']) {
    const headers = new Headers();
    const res = {
      setHeader: headers.set.bind(headers),
      writeHead(status) { this.status = status; },
      end(payload) { this.body = JSON.parse(payload); },
    };
    await router.handle({ url, method: 'POST' }, res);
    assert.equal(res.status, 429);
    assert.equal(res.body.code, 'CANVAS_RATE_LIMIT');
    assert.equal(headers.get('retry-after'), '40');
  }
});

test('A 429 retains the wait time on ApiError, without repeating a POST', async t => {
  const now = Date.UTC(2026, 1, 1, 8);
  t.mock.method(Date, 'now', () => now);
  let retryAfter;
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ messageKey: 'errors.rateLimit' }, {
    status: 429, headers: retryAfter ? { 'retry-after': retryAfter } : {},
  }));
  for (const [header, seconds] of [
    ['8', 8], ['0', 0], [new Date(now + 17_000).toUTCString(), 17],
    ['1.5', undefined], ['invalid', undefined], [null, undefined],
  ]) {
    retryAfter = header;
    const before = fetch.mock.callCount();
    await assert.rejects(api.post('/auth/register', {}), error => {
      assert(error instanceof ApiError);
      assert.equal(error.status, 429);
      assert.equal(error.retryAfterSeconds, seconds);
      if (seconds) {
        assert.equal(errorCopy(error).key, 'errors.rateLimitWait');
        assert.equal(errorCopy(error).params.count, seconds);
      }
      return true;
    });
    assert.equal(fetch.mock.callCount(), before + 1);
  }
});
