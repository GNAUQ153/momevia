import test from 'node:test';
import assert from 'node:assert/strict';
import nodemailer from 'nodemailer';
import { gmailCredentials, gmailTransport } from '../../../../src/shared/mail/gmail-smtp.mjs';
import { supportMailer } from '../../../../src/shared/mail/mail-relay.mjs';
import { recoveryMailer } from '../../../../src/modules/identity/recovery.service.mjs';
import { authProductionIssues } from '../../../../src/shared/runtime/auth-production.mjs';
import { updateGmailSettings, verifyGmail } from '../../../../scripts/dev/gmail-setup.mjs';

const config = { gmailUser: 'SENDER@example.test', gmailAppPassword: 'abcd efgh ijkl mnop' };
const address = 'sender@example.test';
const message = { to: 'customer@example.test', subject: 'Xác nhận yêu cầu', text: 'Momevia đã tiếp nhận yêu cầu.' };

test('Gmail requires both settings, accepts grouped app passwords and never enables mail from Google login alone', () => {
  for (const value of [{}, { googleId: 'stub', googleSecret: 'stub' }, { gmailUser: address },
    { ...config, gmailAppPassword: 'short' }, { ...config, gmailUser: 'a@example.test,b@example.test' }]) {
    assert.equal(gmailCredentials(value), null);
    assert.equal(supportMailer(value), null);
    assert.equal(recoveryMailer(value), null);
  }
  assert.deepEqual(gmailCredentials(config), { user: address, pass: 'abcdefghijklmnop' });
});

test('Support and recovery send single-recipient plain text from the configured Gmail with TLS', async t => {
  const calls = [];
  t.mock.method(nodemailer, 'createTransport', options => ({
    async sendMail(mail) { calls.push({ options, mail }); return { accepted: [message.to], rejected: [] }; },
  }));
  for (const factory of [supportMailer, recoveryMailer]) {
    const send = factory(config);
    await send({ ...message, from: 'forged@example.test', cc: 'bad@example.test', html: '<b>unsafe</b>' });
    for (const to of ['user@example.test,other@example.test', 'a@example.test\r\nBcc: forged@example.test', null]) {
      await assert.rejects(send({ ...message, to }), /Invalid outgoing/);
    }
    await assert.rejects(send({ ...message, subject: 'Subject\r\nFrom: forged@example.test' }), /Invalid outgoing/);
  }
  assert.equal(calls.length, 2);
  for (const { options, mail } of calls) {
    assert.equal(options.host, 'smtp.gmail.com');
    assert.equal(options.port, 465);
    assert.equal(options.secure, true);
    assert.equal(options.tls.rejectUnauthorized, true);
    assert.equal(options.logger, false);
    assert.equal(options.debug, false);
    assert.equal(options.auth.pass, 'abcdefghijklmnop');
    assert.deepEqual(mail, { from: { name: 'Momevia', address }, to: { address: message.to },
      envelope: { from: address, to: [message.to] }, subject: message.subject, text: message.text });
  }
});

test('Existing relay settings take precedence per channel without automatically retrying via Gmail', async t => {
  const relay = t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  const smtp = t.mock.method(nodemailer, 'createTransport', () => { throw new Error('Unexpected Gmail connection'); });
  const url = 'https://example.test/relay';
  await assert.rejects(supportMailer({ ...config, supportMailUrl: url, supportMailToken: 'fake' })(message), /relay unavailable/);
  await assert.rejects(recoveryMailer({ ...config, recoveryMailUrl: url, recoveryMailToken: 'fake' })(message), /relay unavailable/);
  assert.equal(supportMailer({ ...config, supportMailUrl: url }), null);
  assert.equal(recoveryMailer({ ...config, recoveryMailToken: 'fake' }), null);
  assert.equal(relay.mock.callCount(), 2);
  assert.equal(smtp.mock.callCount(), 0);
});

test('SMTP errors and failed setup checks hide provider output; verify sends no email', async () => {
  const sensitive = 'unredacted provider diagnostic';
  for (const sendMail of [async () => { throw new Error(sensitive); }, async () => ({ accepted: [], rejected: ['bad'] })]) {
    const transport = gmailTransport(config, () => ({ sendMail }));
    await assert.rejects(transport.send(message), { message: 'Gmail did not confirm acceptance.' });
  }
  let count = 0;
  await verifyGmail(config, () => ({ verify: async () => { count++; } }));
  assert.equal(count, 1);
  const bad = async () => { throw Object.assign(new Error(sensitive), { code: 'EAUTH' }); };
  await assert.rejects(verifyGmail(config, () => ({ verify: bad })), error =>
    error.message.includes('Google') && !error.message.includes(sensitive));
  await assert.rejects(verifyGmail({}), /mail:setup/);
});

test('Local setup changes only the Gmail pair and preserves Windows line endings', () => {
  const original = '# existing\r\nGMAIL_SMTP_USER=old@example.test\r\nPORT=4100\r\nGMAIL_APP_PASSWORD=\r\n';
  const output = updateGmailSettings(original, config);
  assert.equal(output, '# existing\r\nGMAIL_SMTP_USER=sender@example.test\r\nPORT=4100\r\nGMAIL_APP_PASSWORD=abcdefghijklmnop\r\n');
  assert.equal(updateGmailSettings(output, config), output);
  assert.equal(updateGmailSettings('PORT=4100', config), 'PORT=4100\nGMAIL_SMTP_USER=sender@example.test\nGMAIL_APP_PASSWORD=abcdefghijklmnop\n');
  assert.throws(() => updateGmailSettings(original, { ...config, gmailUser: 'a@b.test\nPORT=9000' }));
});

test('Production verification accepts valid Gmail and still flags malformed or partial mail configuration', () => {
  const env = { PUBLIC_BASE_URL: 'https://example.test', AUTH_REQUIRE_EMAIL_VERIFICATION: 'true',
    GMAIL_SMTP_USER: address, GMAIL_APP_PASSWORD: config.gmailAppPassword };
  assert.deepEqual(authProductionIssues(env), []);
  const issues = authProductionIssues({ ...env, GMAIL_APP_PASSWORD: 'invalid-secret' }).join(' ');
  assert.match(issues, /GMAIL_APP_PASSWORD/);
  assert.doesNotMatch(issues, /invalid-secret|sender@example/);
  assert.ok(authProductionIssues({ ...env, RECOVERY_MAIL_URL: 'http://example.test' }).some(item => item.includes('RECOVERY_MAIL_URL')));
});
