import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { createHash } from 'node:crypto';
import { registrationConsent } from '../../web/js/shared/registration-consent.js';
import { startSfxFixture } from './runtime/sfx-fixture.mjs';

const browserMode = process.argv.includes('--browser');
const sql = process.argv.includes('--mysql');
const oldPassword = 'Fixture Starting Password 293';
const changedPassword = 'Fixture Changed Password 853';
const resetPassword = 'Fixture Reset Password 724';
const emailOf = alias => `${alias}@example.test`;
const account = alias => ({ name: 'Auth Email QA', email: emailOf(alias), password: oldPassword,
  confirmPassword: oldPassword, consent: registrationConsent(true, true), emailVerificationRequired: false, role: 'admin' });
const inbox = [];
const inboxEvents = new EventEmitter();
let now = Date.UTC(2026, 0, 1);
let acceptMail;
const delivery = async mail => {
  assert.match(mail.to, /@example\.test$/);
  if (acceptMail) await acceptMail();
  inbox.push({ ...mail, code: /\b\d{8}\b/.exec(mail.text)[0] });
  inboxEvents.emit(mail.to);
};
const identityOptions = { recoveryNow: () => now, sendRecoveryMail: delivery, fetchPasswordRange: async () => {
  const padded = createHash('sha1').update(oldPassword).digest('hex').slice(5).toUpperCase();
  return new Response(`${padded}:0\r\n`);
} };
const fixture = await startSfxFixture({ sql, label: 'auth-email', identityConfig: { requireEmailVerification: true }, identityOptions });
const request = (route, options = {}) => fixture.request(route, {
  ...options, headers: { connection: 'close', ...options.headers },
});
const cookie = (response, name) => response.headers.getSetCookie().find(value => value.startsWith(`${name}=`))?.split(';')[0];
const post = (route, body, cookie, headers) => request(`/auth${route}`, { body, cookie, headers });
const login = (alias, password = oldPassword) => post('/login', { email: emailOf(alias), password });
const pendingPath = '/verify-email/pending';
const contextCookie = result => cookie(result, 'email_verification');
const accountMessages = alias => inbox.filter(mail => mail.to === emailOf(alias));

async function mailCode(alias, count = 1) {
  if (accountMessages(alias).length < count) {
    const signal = AbortSignal.timeout(2500);
    try {
      while (accountMessages(alias).length < count) await once(inboxEvents, emailOf(alias), { signal });
    } catch (error) {
      if (!signal.aborted || error.name !== 'AbortError') throw error;
    }
  }
  assert.equal(accountMessages(alias).length, count, 'Fixture inbox must contain the expected deliveries.');
  return accountMessages(alias).at(-1).code;
}

async function verify(result, code) {
  return post(`${pendingPath}/confirm`, { code, context: result.data.context }, contextCookie(result));
}

async function registerPending(alias) {
  const response = await post('/register', account(alias));
  assert.equal(response.status, 202);
  assert.equal(response.data.status, 'verification_required');
  assert.equal(response.data.user, undefined);
  assert.equal(response.data.emailHint, `${alias[0]}•••@example.test`);
  assert.equal(cookie(response, 'session'), 'session=');
  assert.match(response.headers.getSetCookie().find(value => value.startsWith('email_verification=')), /HttpOnly; SameSite=Lax/);
  return response;
}

try {
  const first = await registerPending('resume-first');
  const firstCookie = contextCookie(first);
  const originalCode = await mailCode('resume-first');
  assert.equal((await request('/auth/me', { cookie: firstCookie })).data.user, null);
  for (const route of ['/auth/consent', '/auth/sessions', '/studio/drafts', '/designs/designs'])
    assert.equal((await request(route, { cookie: firstCookie })).status, 401, route);
  assert.equal((await post('/verify-email/confirm', { code: originalCode }, firstCookie)).status, 403);
  assert.equal((await request('/auth' + pendingPath, { cookie: firstCookie + 'x' })).data.pending, null);
  const users = fixture.app.modules.identity.service.users;
  const stored = (await users.all()).find(user => user.email === emailOf('resume-first'));
  assert.equal(stored.emailVerificationRequired, true);
  assert.equal(stored.emailVerifiedAt, undefined);
  assert.ok(stored.registrationConsent && stored.recoveryChallenges.verify);
  assert.equal((await post('/register', { ...account('resume-first'), password: changedPassword, confirmPassword: changedPassword })).status, 409);
  assert.equal((await login('resume-first', changedPassword)).status, 401);
  assert.deepEqual((await login('unknown-fixture')).data, (await login('resume-first', 'Wrong Fixture 771')).data);
  const resumed = await login('resume-first');
  assert.equal(resumed.status, 202);
  assert.equal(await mailCode('resume-first'), originalCode);
  assert.equal((await post(`${pendingPath}/confirm`, { code: originalCode, context: first.data.context }, contextCookie(resumed))).status, 403);

  // Disabling admissions and the mail relay preserves pending state across a process restart.
  identityOptions.sendRecoveryMail = null;
  await fixture.restart({ requireEmailVerification: false });
  assert.equal((await request('/auth' + pendingPath, { cookie: contextCookie(resumed) })).data.pending.canSend, false);
  assert.equal((await post(`${pendingPath}/request`, { context: resumed.data.context }, contextCookie(resumed))).status, 503);
  const race = await Promise.all([verify(resumed, originalCode), verify(resumed, originalCode)]);
  assert.equal(race.filter(result => result.status === 200).length, 1);
  assert.ok(race.some(result => [403, 422].includes(result.status)));
  const winner = race.find(result => result.status === 200);
  assert.equal(winner.data.user.emailVerified, true);
  assert.equal(winner.data.user.role, 'sender');
  assert.equal((await request('/auth/me', { cookie: cookie(winner, 'session') })).data.user.id, stored.id);
  assert.equal((await request('/auth' + pendingPath, { cookie: contextCookie(resumed) })).data.pending, null);
  const legacy = await post('/register', account('legacy-before-policy'));
  assert.equal(legacy.status, 201);
  assert.equal(legacy.data.user.emailVerified, false);

  identityOptions.sendRecoveryMail = delivery;
  await fixture.restart({ requireEmailVerification: true });
  assert.equal((await login('legacy-before-policy')).status, 200);
  assert.equal((await request('/auth/me', { cookie: cookie(legacy, 'session') })).data.user.id, legacy.data.user.id);
  const switched = await registerPending('switch-to-reset');
  await mailCode('switch-to-reset');
  let release;
  acceptMail = () => new Promise(resolve => { release = resolve; });
  const known = await post('/recover/request', { email: emailOf('switch-to-reset') });
  const unknown = await post('/recover/request', { email: emailOf('unknown-reset') });
  assert.equal(known.status, 202);
  assert.equal(unknown.status, 202);
  assert.deepEqual(known.data, unknown.data);
  assert.equal(accountMessages('switch-to-reset').length, 1);
  release();
  acceptMail = null;
  const resetCode = await mailCode('switch-to-reset', 2);
  const resetData = { email: emailOf('switch-to-reset'), code: resetCode };
  const wrongCode = resetCode === '00000000' ? '11111111' : '00000000';
  const crossPurpose = resetCode === accountMessages('switch-to-reset')[0].code ? wrongCode : resetCode;
  assert.equal((await verify(switched, crossPurpose)).status, 422);
  const blocked = await post('/recover/confirm', { ...resetData, password: 'Password123!', confirmPassword: 'Password123!' });
  assert.equal(blocked.data.messageKey, 'errors.auth.passwordBlocked');
  const recovered = await post('/recover/confirm', { ...resetData, password: resetPassword, confirmPassword: resetPassword });
  assert.equal(recovered.status, 200);
  assert.equal(recovered.data.user.emailVerified, true);
  assert.equal((await request('/auth' + pendingPath, { cookie: contextCookie(switched) })).data.pending, null);
  assert.equal((await post('/recover/confirm', { ...resetData, password: resetPassword, confirmPassword: resetPassword })).status, 422);
  assert.equal((await login('switch-to-reset', resetPassword)).status, 200);

  const resent = await registerPending('atomic-resend');
  await mailCode('atomic-resend');
  now += 61_000;
  const resend = () => post(`${pendingPath}/request`, { context: resent.data.context }, contextCookie(resent));
  assert.deepEqual((await Promise.all([resend(), resend()])).map(response => response.status), [202, 202]);
  const resentCode = await mailCode('atomic-resend', 2);
  assert.equal((await login('atomic-resend')).status, 202);
  assert.equal(await mailCode('atomic-resend', 2), resentCode);
  now += 15 * 60_000;
  assert.equal((await verify(resent, resentCode)).status, 422);
  assert.equal((await resend()).status, 202);
  const freshCode = await mailCode('atomic-resend', 3);
  const sessions = fixture.app.modules.identity.sessions;
  const normalCreate = sessions.create;
  sessions.create = () => { throw new Error('Fixture session write failure'); };
  try { assert.equal((await verify(resent, freshCode)).status, 500); }
  finally { sessions.create = normalCreate; }
  assert.equal((await login('atomic-resend')).data.user.emailVerified, true);

  // A pending tab bound to A cannot send or confirm against the cookie for B.
  const other = await registerPending('other-tab');
  assert.equal((await post(`${pendingPath}/request`, { context: resent.data.context }, contextCookie(other))).status, 403);
  const loggedOut = await post('/logout', {}, contextCookie(other));
  assert.equal(contextCookie(loggedOut), 'email_verification=');

  acceptMail = async () => { throw new Error('Fixture relay temporarily unavailable'); };
  const deliveryIssue = await registerPending('first-send-fails');
  assert.equal(deliveryIssue.data.deliveryFailed, true);
  assert.equal(accountMessages('first-send-fails').length, 0);
  assert.equal((await login('first-send-fails')).data.deliveryFailed, true);
  acceptMail = null;
  now += 61_000;
  const retry = await post(`${pendingPath}/request`, { context: deliveryIssue.data.context }, contextCookie(deliveryIssue));
  assert.equal(retry.data.deliveryFailed, false);
  assert.equal((await verify(deliveryIssue, await mailCode('first-send-fails'))).status, 200);

  console.log(`PASS ${sql ? 'MySQL 8.4' : 'JSON'}: pending, two tabs, restart, mail disabled, scope, cooldown, delayed reset, expiry and session failure.`);
  if (browserMode) {
    // The HTTP contract cases share one loopback IP; give the browser fixture fresh rate buckets.
    await fixture.restart();
    const { runAuthEmailBrowser } = await import('../browser/auth/auth-email-verification.mjs');
    await runAuthEmailBrowser({ base: fixture.base, mailCode, emailOf, oldPassword, changedPassword, resetPassword });
  }
} finally {
  await fixture.close();
}
