import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { PasswordScreening } from '../../../../src/modules/identity/password-screening.mjs';
import { CredentialsService } from '../../../../src/modules/identity/credentials.service.mjs';
import { RecoveryService } from '../../../../src/modules/identity/recovery.service.mjs';
import { registrationConsent } from '../../../../web/js/shared/registration-consent.js';

const blocked = { status: 400, messageKey: 'errors.auth.passwordBlocked' };
const candidate = 'Fixture River password Clouds 37';
const sha1 = value => createHash('sha1').update(value).digest('hex').toUpperCase();

test('local screening compares the whole normalized value; range sends only the padded prefix and ignores zero', async () => {
  const hash = sha1(candidate);
  let requests = 0;
  let count = 0;
  const screening = new PasswordScreening({ fetchRange: async (url, options) => {
    requests++;
    assert.equal(url, `https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`);
    assert.equal(options.headers['Add-Padding'], 'true');
    assert.equal(options.redirect, 'error');
    assert.equal(options.body, undefined);
    return new Response(`${hash.slice(5)}:${count}\r\n`);
  } });
  for (const value of ['Password123!', 'MẬTKHẨU123', 'VietNam@123'])
    await assert.rejects(screening.check(value), blocked);
  assert.equal(requests, 0);
  await screening.check(candidate);
  count = 31;
  await assert.rejects(screening.check(candidate), blocked);
  assert.equal(requests, 2);
});

test('HTTP errors, invalid range and timeout fall back to the local list and increment only a counter', async () => {
  const metrics = { passwordScreeningDegraded: 0 };
  const responses = [
    async () => new Response('', { status: 503 }),
    async () => new Response('<html>Unavailable</html>'),
    async () => new Response(`${sha1(candidate).slice(5)}:10\r\ninvalid line`),
    async (_url, { signal }) => new Promise((_, reject) => {
      const bound = setTimeout(() => reject(new Error('Timeout signal not propagated')), 200);
      signal.addEventListener('abort', () => {
        clearTimeout(bound);
        reject(signal.reason);
      }, { once: true });
    }),
  ];
  for (const fetchRange of responses) {
    const screening = new PasswordScreening({ fetchRange, metrics, timeoutMs: 10 });
    await screening.check(candidate);
    await assert.rejects(screening.check('Password123!'), blocked);
  }
  assert.equal(metrics.passwordScreeningDegraded, 4);
});

test('only new passwords are screened, after proof of current password or reset code', async () => {
  let stored;
  let code;
  let expensiveChecks = 0;
  let inMutation = false;
  const repository = {
    get: () => stored,
    findByEmail: email => stored?.email === email ? stored : null,
    insert: user => (stored = user),
    mutate: (id, update) => {
      assert.equal(id, stored.id);
      inMutation = true;
      try {
        const changes = update(stored);
        if (changes) stored = { ...stored, ...changes };
        return stored;
      } finally { inMutation = false; }
    },
  };
  const compromised = 'QA Compromised Fixture 736';
  const screening = new PasswordScreening({ fetchRange: async url => {
    assert.equal(inMutation, false);
    expensiveChecks++;
    const hash = sha1(compromised);
    const count = url.endsWith(hash.slice(0, 5)) ? 7 : 0;
    return new Response(`${hash.slice(5)}:${count}\r\n`);
  } });
  const credentials = new CredentialsService(repository, screening);
  const email = 'auth-qa@example.test';
  const account = { name: 'QA User', email, consent: registrationConsent(true, true) };
  await assert.rejects(credentials.registerPublic({ ...account, password: compromised }, 'en'), blocked);
  assert.equal(stored, undefined);
  // Internal provision models an existing account with a password the new rule rejects.
  const user = await credentials.register({ ...account, password: 'Password123!' });
  assert.equal((await credentials.login({ email, password: 'Password123!' })).id, user.id);
  const change = (currentPassword, password) => credentials.changePassword({ sub: user.id, cv: 0 },
    { currentPassword, password, confirmPassword: password }, fn => repository.mutate(user.id, fn));
  await assert.rejects(change('WrongFixture123', compromised), { messageKey: 'errors.auth.currentPassword' });
  assert.equal(expensiveChecks, 1);
  await assert.rejects(change('Password123!', compromised), blocked);
  assert.equal(expensiveChecks, 2);
  const recovery = new RecoveryService({ users: repository, credentials, secret: 'qa-recovery',
    sendMail: async mail => { code = /\b\d{8}\b/.exec(mail.text)[0]; } });
  await recovery.start(user, 'reset');
  const wrongCode = code === '00000000' ? '11111111' : '00000000';
  await assert.rejects(recovery.finish(user, 'reset', wrongCode, compromised), { status: 422 });
  assert.equal(expensiveChecks, 2);
  await assert.rejects(recovery.finish(user, 'reset', code, compromised), blocked);
  assert.equal(stored.recoveryChallenges.reset.attempts, 1);
  assert.equal(expensiveChecks, 3);
  await recovery.finish(user, 'reset', code, candidate);
  assert.equal(stored.credentialVersion, 1);
  assert.equal(stored.recoveryChallenges, null);
  assert.equal(expensiveChecks, 4);
});
