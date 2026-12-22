import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { Router } from '../../../../src/shared/http.mjs';
import { IdentityService } from '../../../../src/modules/identity/identity.service.mjs';
import { registerRoutes } from '../../../../src/modules/identity/routes.mjs';
import { registrationConsent, registrationPolicyVersion } from '../../../../web/js/shared/registration-consent.js';

const config = { baseUrl: 'https://momevia.example', jwtSecret: 'fixture-only-oauth-secret-32-characters',
  googleId: 'google-fixture', googleSecret: 'google-fixture-secret', googleCallback: 'https://momevia.example/api/auth/google/callback',
  zaloId: 'zalo-fixture', zaloSecret: 'zalo-fixture-secret', zaloCallback: 'https://momevia.example/api/auth/zalo/callback' };
function fixture() {
  const rows = [], issued = [], exchanges = [], profiles = {};
  const users = { findByProvider: async (provider, id) => rows.find(row => row.provider === provider && row.providerId === id),
    findByEmail: async email => rows.find(row => row.provider === 'email' && row.email === email),
    insert: async user => { rows.push(user); return user; }, update: async (id, patch) => Object.assign(rows.find(row => row.id === id), patch) };
  const service = new IdentityService({ users, sessions: { create: async user => { issued.push(user.id); return 'fixture-session'; } }, config });
  const router = new Router();
  registerRoutes(router, { config, service, authLimits: { consume() {} }, credentials: {}, sessions: {}, roles: {}, recovery: {} });
  async function call(path, { body, cookie, locale = 'en' } = {}) {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    req.method = body ? 'POST' : 'GET'; req.url = path;
    req.headers = { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), 'x-momevia-locale': locale };
    const result = { headers: {} };
    const res = { setHeader(key, value) { result.headers[key] = value; }, writeHead(status, headers) { result.status = status; Object.assign(result.headers, headers); }, end(data) { result.data = data ? JSON.parse(data) : null; } };
    await router.handle(req, res);
    return result;
  }
  async function start(provider, body) {
    const result = await call(`/${provider}${body ? '/start' : ''}`, { body });
    const url = new URL(result.data?.url || result.headers.location);
    return { result, url, state: url.searchParams.get('state'), cookie: result.headers['set-cookie'].split(';')[0] };
  }
  const callback = (provider, flow, code = 'person-1') => call(`/${provider}/callback?state=${flow.state}&code=${code}`, { cookie: flow.cookie });
  const mockFetch = async (url, options) => {
    const host = new URL(url).hostname;
    if (host === 'oauth2.googleapis.com' || host === 'oauth.zaloapp.com') {
      exchanges.push({ host, verifier: options.body.get('code_verifier') });
      return Response.json({ access_token: options.body.get('code') });
    }
    if (host === 'openidconnect.googleapis.com') {
      const sub = options.headers.authorization.slice(7);
      return Response.json({ sub, name: 'Test Google', ...profiles[sub] });
    }
    if (host === 'graph.zalo.me') return Response.json({ id: options.headers.access_token, name: 'Test Zalo' });
    throw new Error('Unexpected fetch');
  };
  return { rows, issued, exchanges, profiles, service, call, start, callback, mockFetch };
}

for (const provider of ['google', 'zalo']) {
  test(`${provider}: thiếu consent hoặc phiên bản sai bị từ chối trước khi chuyển OAuth`, async () => {
    const f = fixture();
    for (const consent of [undefined, { terms: 'true', privacy: true, version: registrationPolicyVersion }, registrationConsent(true, false)]) {
      const result = await f.call(`/${provider}/start`, { body: { consent } });
      assert.equal(result.status, 400);
      assert.equal(result.headers['set-cookie'], undefined);
    }
    assert.equal((await f.call(`/${provider}/start`, { body: { consent: { ...registrationConsent(true, true), version: 'old' } } })).status, 409);
    assert.equal(f.rows.length, 0);
    assert.equal(f.issued.length, 0);
  });
  test(`${provider}: người dùng mới cần consent, lưu bằng chứng và giữ đăng nhập cũ`, async () => {
    const f = fixture(); const previous = globalThis.fetch; globalThis.fetch = f.mockFetch;
    try {
      const login = await f.start(provider);
      const denied = await f.callback(provider, login);
      assert.equal(denied.status, 302);
      assert.match(denied.headers.location, /\/register\?oauth=consent$/);
      assert.equal(f.rows.length, 0); assert.equal(f.issued.length, 0);
      assert.match(denied.headers['set-cookie'].join('\n'), new RegExp(`oauth_${provider}=; [^\\n]*Max-Age=0`));
      const register = await f.start(provider, { consent: { ...registrationConsent(true, true), acceptedAt: 'fake', source: 'fake' }, role: 'admin' });
      assert.equal(register.result.status, 200);
      const opened = await f.callback(provider, register);
      assert.equal(opened.status, 302); assert.match(opened.headers.location, /\/studio\?login=success$/);
      assert.equal(f.rows.length, 1); assert.equal(f.issued.length, 1);
      const row = f.rows[0]; assert.equal(row.role, 'sender');
      assert.equal(row.registrationConsent.source, `${provider}-registration`);
      assert.equal(row.registrationConsent.locale, 'en');
      assert.notEqual(row.registrationConsent.acceptedAt, 'fake');
      assert.equal(row.registrationConsent.version, registrationPolicyVersion);
      assert.match(row.registrationConsent.policyDigest, /^[a-f0-9]{64}$/);
      assert.equal(createHash('sha256').update(f.exchanges.at(-1).verifier).digest('base64url'), register.url.searchParams.get('code_challenge'));
      const saved = structuredClone(row.registrationConsent);
      await f.callback(provider, await f.start(provider));
      assert.equal(f.rows.length, 1); assert.equal(f.issued.length, 2);
      assert.deepEqual(row.registrationConsent, saved);
      await f.callback(provider, await f.start(provider, { consent: registrationConsent(true, true) }));
      assert.equal(f.rows.length, 1); assert.deepEqual(row.registrationConsent, saved);
    } finally { globalThis.fetch = previous; }
  });
}

test('State chống sửa nội dung, sai provider, sai state và hết hạn phía server', async () => {
  const f = fixture();
  const flow = await f.start('google', { consent: registrationConsent(true, true) });
  const raw = flow.cookie.slice('oauth_google='.length);
  const [payload, mac] = raw.split('.');
  const altered = JSON.parse(Buffer.from(payload, 'base64url').toString()); altered.consent.source = 'zalo-registration';
  const tampered = `oauth_google=${Buffer.from(JSON.stringify(altered)).toString('base64url')}.${mac}`;
  for (const [provider, cookie, state] of [['google', tampered, flow.state], ['zalo', `oauth_zalo=${raw}`, flow.state], ['google', flow.cookie, 'wrong'], ['google', `oauth_google=${payload}`, flow.state]]) {
    assert.throws(() => f.service.consumeState({ headers: { cookie } }, provider, state), { status: 403 });
  }
  const realNow = Date.now;
  try { Date.now = () => realNow() + 601_000;
    assert.throws(() => f.service.consumeState({ headers: { cookie: flow.cookie } }, 'google', flow.state), { status: 403 });
  } finally { Date.now = realNow; }
  assert.equal(f.issued.length, 0);
});

test('Google recovery không tự tạo tài khoản hoặc ghi consent giả cho tài khoản cũ', async () => {
  const f = fixture(); const previous = globalThis.fetch; globalThis.fetch = f.mockFetch;
  try {
    const start = await f.call('/google?recover=1');
    const flow = { state: new URL(start.headers.location).searchParams.get('state'), cookie: start.headers['set-cookie'].split(';')[0] };
    const denied = await f.callback('google', flow);
    assert.match(denied.headers.location, /\/recover\?google=unlinked$/);
    assert.equal(f.rows.length, 0); assert.equal(f.issued.length, 0);
    f.rows.push({ id: 'legacy', provider: 'google', providerId: 'person-1', name: 'Legacy', role: 'sender' });
    const next = await f.call('/google?recover=1');
    await f.callback('google', { state: new URL(next.headers.location).searchParams.get('state'), cookie: next.headers['set-cookie'].split(';')[0] });
    assert.deepEqual(f.issued, ['legacy']); assert.equal(f.rows[0].registrationConsent, undefined);
  } finally { globalThis.fetch = previous; }
});

test('Callback lỗi chuyển về /login kèm lý do cố định, không trả JSON thô và không cấp cookie', async () => {
  const f = fixture(); const previous = globalThis.fetch; const log = console.error; const logged = [];
  console.error = line => logged.push(String(line));
  const timeout = () => { throw new DOMException('The operation was aborted due to timeout', 'TimeoutError'); };
  const offline = () => { throw new TypeError('fetch failed'); };
  const brokenJson = async () => new Response('<html>', { status: 200 });
  try {
    for (const provider of ['google', 'zalo']) {
      const expect = async (result, reason) => {
        assert.equal(result.status, 302);
        assert.equal(result.headers.location, `https://momevia.example/login?oauth=${reason}&provider=${provider}`);
        assert.equal(result.headers['cache-control'], 'no-store');
        assert.equal(result.headers['set-cookie'], undefined);
        assert.equal(result.data, null);
      };
      const flow = () => f.start(provider, { consent: registrationConsent(true, true) });
      await expect(await f.call(`/${provider}/callback?error=access_denied`), 'cancelled');
      await expect(await f.call(`/${provider}/callback?state=wrong&code=x`), 'expired');
      for (const [mock, reason] of [[timeout, 'timeout'], [offline, 'timeout'], [brokenJson, 'failed']]) {
        globalThis.fetch = mock;
        await expect(await f.callback(provider, await flow()), reason);
      }
      globalThis.fetch = f.mockFetch;
      for (const [failure, reason] of [[new Error('db down'), 'server'], [Object.assign(new Error('locked'), { status: 403, messageKey: 'errors.auth.accountLocked' }), 'locked']]) {
        const broken = fixture();
        broken.service.users.findByProvider = async () => { throw failure; };
        await expect(await broken.callback(provider, await broken.start(provider, { consent: registrationConsent(true, true) })), reason);
      }
    }
    assert.equal(f.issued.length, 0);
    assert.ok(logged.some(line => line === 'Momevia OAuth google callback: server (Error)'));
    assert.ok(logged.every(line => !line.includes('db down') && !line.includes('fixture')));
  } finally { globalThis.fetch = previous; console.error = log; }
});

const cookieNamed = (result, name) => [result.headers['set-cookie']].flat().find(value => value?.startsWith(`${name}=`));

for (const provider of ['google', 'zalo']) {
  test(`${provider}: đăng nhập tài khoản mới giữ hồ sơ tạm, chỉ cần xác nhận chính sách là tạo xong`, async () => {
    const f = fixture(); const previous = globalThis.fetch; globalThis.fetch = f.mockFetch;
    try {
      const denied = await f.callback(provider, await f.start(provider));
      assert.match(denied.headers.location, /\/register\?oauth=consent$/);
      const pendingCookie = cookieNamed(denied, 'oauth_pending');
      assert.match(pendingCookie, /HttpOnly; SameSite=Lax; Max-Age=600/);
      const cookie = pendingCookie.split(';')[0];
      const shown = await f.call('/oauth/pending', { cookie });
      assert.deepEqual(shown.data.pending, { provider, name: `Test ${provider === 'google' ? 'Google' : 'Zalo'}`, email: null, avatar: null });
      assert.equal(f.rows.length, 0); assert.equal(f.issued.length, 0);
      for (const consent of [undefined, registrationConsent(true, false)])
        assert.equal((await f.call('/oauth/complete', { body: { consent }, cookie })).status, 400);
      assert.equal((await f.call('/oauth/complete', { body: { consent: { ...registrationConsent(true, true), version: 'old' } }, cookie })).status, 409);
      assert.equal(f.rows.length, 0);
      const done = await f.call('/oauth/complete', { body: { consent: registrationConsent(true, true) }, cookie });
      assert.equal(done.status, 200); assert.equal(done.data.user.name, f.rows[0].name);
      assert.equal(f.rows.length, 1); assert.equal(f.issued.length, 1);
      assert.equal(f.rows[0].providerId, 'person-1'); assert.equal(f.rows[0].role, 'sender');
      assert.equal(f.rows[0].registrationConsent.source, `${provider}-registration`);
      assert.match(f.rows[0].registrationConsent.policyDigest, /^[a-f0-9]{64}$/);
      assert.match(cookieNamed(done, 'oauth_pending'), /Max-Age=0/);
      const saved = structuredClone(f.rows[0].registrationConsent);
      // Gửi lại cùng cookie (bấm hai lần) chỉ đăng nhập tài khoản vừa tạo, không tạo thêm hay ghi đè bằng chứng.
      assert.equal((await f.call('/oauth/complete', { body: { consent: registrationConsent(true, true) }, cookie })).status, 200);
      assert.equal(f.rows.length, 1); assert.deepEqual(f.rows[0].registrationConsent, saved);
      // Lần sau bấm "Đăng nhập bằng Google/Zalo" vào thẳng studio.
      const again = await f.callback(provider, await f.start(provider));
      assert.match(again.headers.location, /\/studio\?login=success$/);
      assert.equal(f.issued.length, 3);
    } finally { globalThis.fetch = previous; }
  });
}

test('Hồ sơ tạm: thiếu, bị sửa hoặc hết hạn thì không tạo tài khoản; huỷ sẽ xoá cookie', async () => {
  const f = fixture(); const previous = globalThis.fetch; globalThis.fetch = f.mockFetch;
  try {
    assert.equal((await f.call('/oauth/pending')).data.pending, null);
    const missing = await f.call('/oauth/complete', { body: { consent: registrationConsent(true, true) } });
    assert.equal(missing.status, 403);
    const cookie = cookieNamed(await f.callback('google', await f.start('google')), 'oauth_pending').split(';')[0];
    const [payload, mac] = cookie.slice('oauth_pending='.length).split('.');
    const altered = { ...JSON.parse(Buffer.from(payload, 'base64url').toString()), id: 'someone-else' };
    const tampered = `oauth_pending=${Buffer.from(JSON.stringify(altered)).toString('base64url')}.${mac}`;
    assert.equal((await f.call('/oauth/pending', { cookie: tampered })).data.pending, null);
    assert.equal((await f.call('/oauth/complete', { body: { consent: registrationConsent(true, true) }, cookie: tampered })).status, 403);
    const realNow = Date.now;
    try { Date.now = () => realNow() + 601_000;
      assert.equal((await f.call('/oauth/complete', { body: { consent: registrationConsent(true, true) }, cookie })).status, 403);
    } finally { Date.now = realNow; }
    const cleared = await f.call('/oauth/pending/clear', { body: {}, cookie });
    assert.equal(cleared.status, 200); assert.match(cleared.headers['set-cookie'], /^oauth_pending=; .*Max-Age=0/);
    assert.equal(f.rows.length, 0); assert.equal(f.issued.length, 0);
  } finally { globalThis.fetch = previous; }
});

test('Google: email đã xác minh trùng tài khoản mật khẩu được đưa về đăng nhập, không tạo tài khoản thứ hai', async () => {
  const f = fixture(); const previous = globalThis.fetch; globalThis.fetch = f.mockFetch;
  try {
    f.rows.push({ id: 'password-user', provider: 'email', providerId: 'an@example.com', email: 'an@example.com', role: 'sender' });
    f.profiles['person-1'] = { email: 'An@Example.com', email_verified: true };
    for (const flow of [await f.start('google'), await f.start('google', { consent: registrationConsent(true, true) })]) {
      const result = await f.callback('google', flow);
      assert.equal(result.headers.location, 'https://momevia.example/login?oauth=password&provider=google');
      assert.equal(cookieNamed(result, 'oauth_pending').includes('Max-Age=0'), true);
    }
    assert.equal(f.rows.length, 1); assert.equal(f.issued.length, 0);
    // Email chưa được Google xác minh thì không suy ra là cùng người: vẫn đi bước đăng ký bình thường.
    f.profiles['person-1'] = { email: 'an@example.com', email_verified: false };
    const unverified = await f.callback('google', await f.start('google'));
    assert.match(unverified.headers.location, /\/register\?oauth=consent$/);
    // Tài khoản Google đã liên kết từ trước vẫn đăng nhập bình thường dù trùng email.
    f.rows.push({ id: 'google-user', provider: 'google', providerId: 'person-1', name: 'Google', email: 'an@example.com', role: 'sender' });
    f.profiles['person-1'] = { email: 'an@example.com', email_verified: true };
    const linked = await f.callback('google', await f.start('google'));
    assert.match(linked.headers.location, /\/studio\?login=success$/);
    assert.deepEqual(f.issued, ['google-user']);
  } finally { globalThis.fetch = previous; }
});
