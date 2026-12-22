import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import { SupportService } from '../../../src/modules/support/support.service.mjs';
import { Conversations } from '../../../src/modules/support/conversations.mjs';
import { privacySupportTopic } from '../../../web/js/shared/privacy-requests.js';
import { supportMailer } from '../../../src/shared/mail/mail-relay.mjs';
import { contactPhone } from '../../../web/js/shared/support-context.js';

const input = { name: 'Untrusted name', email: 'Guest@example.test', topic: privacySupportTopic,
  message: 'Private request details', to: 'other@example.test' };
const baseUrl = 'https://support.example.test';

function fixture(t, options = {}) {
  const rows = [], mail = [];
  let now = Date.UTC(2026, 0, 1);
  t.mock.timers.enable({ apis: ['Date'], now });
  const repository = {
    async receiptSettings() { return { automaticReceipts: true }; },
    async insert(row) { rows.push(row); },
    async guestTicket(code) { return rows.find(item => item.code === code); },
  };
  const conversations = new Conversations({ repository, baseUrl, now: () => now,
    sendMail: async item => {
      assert.ok(rows.length, 'Mail must follow persistence');
      mail.push(item);
    }, ...options });
  t.after(() => conversations.close());
  const service = new SupportService({ repository, conversations, attempts: { consume: () => true }, getAccount: options.getAccount });
  return { service, conversations, mail, rows, repository, advance: ms => { now += ms; } };
}

test('Optional phone numbers preserve leading zeros and +, and reject malformed or oversized values', async t => {
  assert.equal(contactPhone(' 0901 234 567 '), '0901234567');
  assert.equal(contactPhone('+84 (901) 234-567'), '+84901234567');
  assert.equal(contactPhone(), '');
  const { service, rows, mail } = fixture(t);
  for (const phone of ['123', '12+345678', '0901abc2345', '0901234567\n', '1'.repeat(16), 901234567, ['0901234567']])
    await assert.rejects(service.create({ ...input, phone }, null, 'ip'), { status: 400, messageKey: 'errors.support.phone' });
  assert.equal(rows.length, 0);
  assert.equal(mail.length, 0);
});

test('Receipts fail closed without settings even if a client tries to opt in, guest OTP remains on demand', async t => {
  const { repository, service, conversations, rows, mail } = fixture(t);
  delete repository.receiptSettings;
  const data = { ...input, phone: '0901 234 567', confirmedEmail: input.email, automaticReceipts: true };
  const ticket = await service.create(data, null, 'ip');
  assert.equal(ticket.receipt, 'off');
  assert.equal(rows[0].context.phone, '0901234567');
  assert.equal(mail.length, 0);
  repository.receiptSettings = async () => { throw new Error('unavailable'); };
  await service.create(input, null, 'ip');
  await flush();
  assert.equal(rows.length, 2);
  assert.equal(mail.length, 0);
  await conversations.challenge({ email: input.email, code: ticket.code }, 'guest', 'vi');
  assert.equal(mail.length, 1);
  assert.doesNotMatch(mail[0].text, /0901234567/);
});

test('Guest receipt contains only a public tracking link and server-generated details', async t => {
  const { service, mail, rows } = fixture(t);
  const receipt = await service.create(input, null, 'ip');
  await flush();
  assert.deepEqual(receipt, { code: rows[0].code, status: 'new' });
  assert.equal(mail.length, 1);
  const [{ subject, text, to }] = mail;
  assert.equal(to, 'guest@example.test');
  assert.match(subject, /đã tiếp nhận/);
  assert.ok(text.includes(receipt.code));
  assert.match(text, /Chờ xử lý/);
  assert.match(text, /https:\/\/support\.example\.test\/support\n/);
  assert.ok(text.includes(new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short',
  }).format(new Date(rows[0].createdAt))));
  for (const secret of [input.name, input.message, input.topic, input.to, rows[0].id, to])
    assert.ok(!text.includes(secret));
});

test('Account receipts use the verified address and selected language, never a conflicting contact', async t => {
  const account = { email: 'owner@example.test', emailVerifiedAt: '2026-01-01' };
  const { service, mail, rows, conversations } = fixture(t, { getAccount: () => account });
  const user = { sub: 'owner' };
  const result = await service.create(input, user, 'ip', 'en');
  await flush();
  assert.equal(mail[0].to, account.email);
  assert.match(mail[0].subject, /has received/);
  assert.ok(mail[0].text.includes(result.code));
  assert.match(mail[0].text, /Sign in with the account/);
  account.emailVerifiedAt = null;
  await assert.rejects(service.create(input, user, 'ip', 'en'), { status: 409, messageKey: 'errors.support.confirmEmail' });
  await assert.rejects(service.create({ ...input, confirmedEmail: 'another@example.test' }, user, 'ip'), { status: 409 });
  await flush();
  assert.equal(mail.length, 1);
  assert.equal(rows.length, 1);
  const receipt = await service.create({ ...input, confirmedEmail: input.email }, user, 'ip', 'vi');
  assert.equal(receipt.receipt, 'accepted');
  assert.equal(mail[1].to, input.email.toLowerCase());
  assert.equal(await conversations.mailMode(rows[1]), 'notice');
  assert.equal(await conversations.mailMode({ ...rows[1], contactConfirmed: false }), 'off');
  assert.equal(account.email, 'owner@example.test');
  assert.equal(account.emailVerifiedAt, null);
});

test('Mail unavailable before confirmation requires explicit consent to save without email', async t => {
  const { service, rows, mail } = fixture(t, { sendMail: null });
  const confirmed = { ...input, accountId: null, confirmedEmail: input.email };
  await assert.rejects(service.create(confirmed, null, 'ip'), { status: 409, messageKey: 'errors.support.mailChanged' });
  assert.equal(rows.length, 0);
  const result = await service.create({ ...confirmed, allowWithoutMail: true }, null, 'ip');
  assert.equal(result.receipt, 'off');
  assert.equal(rows.length, 1);
  assert.equal(mail.length, 0);
});

test('Failed delivery after confirmation preserves the ticket and reports uncertainty', async t => {
  const { service, rows } = fixture(t, { sendMail: async () => { throw new Error('timeout'); } });
  const result = await service.create({ ...input, confirmedEmail: input.email }, null, 'ip');
  assert.equal(result.receipt, 'unknown');
  assert.equal(rows.length, 1);
  assert.equal(result.code, rows[0].code);
});

test('Resend uses the configured sender, preserves the generic relay contract and keeps tokens out of the payload', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url: url.href, headers: options.headers, body: JSON.parse(options.body) });
    return { ok: true };
  });
  const config = { supportMailUrl: 'https://api.resend.com/emails', supportMailToken: 'test-token' };
  assert.equal(supportMailer(config), null);
  config.supportMailFrom = 'support@example.test';
  const letter = { to: 'qa@example.test', subject: 'Hello', text: 'Test' };
  await supportMailer(config)({ ...letter, from: 'ignored@example.test' });
  assert.equal(requests[0].headers.authorization, 'Bearer test-token');
  assert.deepEqual(requests[0].body, { ...letter, to: [letter.to], from: 'Momevia <support@example.test>' });
  await supportMailer({ ...config, supportMailUrl: 'https://example.test/relay' })(letter);
  assert.deepEqual(requests[1].body, letter);
});

test('Receipt throttling does not block submission or guest lookup and expires independently', async t => {
  const { service, mail, rows, advance, conversations } = fixture(t);
  for (let i = 0; i < 4; i++) await service.create({ ...input, email: i % 2 ? input.email : input.email.toLowerCase() }, null, 'ip' + i);
  await flush();
  assert.equal(rows.length, 4);
  assert.equal(mail.length, 3);
  await conversations.challenge({ email: input.email, code: rows[3].code }, 'ip', 'vi');
  assert.equal(mail.length, 4);
  assert.match(mail[3].text, /\d{8}/);
  advance(15 * 60_000 + 1);
  await service.create(input, null, 'ip');
  await flush();
  assert.equal(mail.length, 5);
});

test('Validation and storage failures do not trigger receipts', async t => {
  const { service, mail, repository } = fixture(t);
  await assert.rejects(service.create({ ...input, message: 'abc' }, null, 'ip'), { status: 400 });
  repository.insert = async () => { throw new Error('not stored'); };
  await assert.rejects(service.create(input, null, 'ip'), /not stored/);
  await flush();
  assert.equal(mail.length, 0);
});

test('A slow or failed relay cannot delay or duplicate a saved ticket', { timeout: 3000 }, async t => {
  const pending = Promise.withResolvers();
  let calls = 0;
  const { service, rows } = fixture(t, { sendMail: () => { calls++; return pending.promise; } });
  const receipt = await service.create(input, null, 'ip');
  assert.equal(receipt.code, rows[0].code);
  pending.reject(new Error('timeout'));
  await flush();
  assert.equal(calls, 1);
  assert.equal(rows.length, 1);
});
