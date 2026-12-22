import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { canonicalText } from '../../../web/js/shared/locale.js';
import { MySqlClient } from '../../../src/infrastructure/mysql/client.mjs';
import { createAdminAudit } from '../../../src/modules/admin-audit/index.mjs';
import { Conversations } from '../../../src/modules/support/conversations.mjs';
import { JsonSupportRepository } from '../../../src/modules/support/json.repository.mjs';
import { MySqlSupportRepository } from '../../../src/modules/support/mysql.repository.mjs';
import { SupportService } from '../../../src/modules/support/support.service.mjs';
import { privacySupportTopic } from '../../../web/js/shared/privacy-requests.js';
import { mailRelay } from '../../../src/shared/mail/mail-relay.mjs';
import { exerciseScheduledReplies } from './support-scheduled.mjs';

async function verifyRelay() {
  assert.equal(mailRelay('', '', 'SUPPORT_MAIL_URL'), null);
  for (const url of ['http://example.test', 'https://name:key@example.test', 'https://example.test/#key'])
    assert.throws(() => mailRelay(url, 'secret', 'SUPPORT_MAIL_URL'), /HTTPS/);
  const send = mailRelay('https://example.test/mail', 'secret', 'SUPPORT_MAIL_URL');
  const mail = { to: 'person@example.test', subject: 'Title', text: 'Body' };
  const original = globalThis.fetch;
  try {
    let accepted = true;
    globalThis.fetch = async (url, options) => {
      assert.equal(url.href, 'https://example.test/mail');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.authorization, 'Bearer secret');
      assert.deepEqual(JSON.parse(options.body), mail);
      return { ok: accepted };
    };
    await send(mail);
    accepted = false;
    await assert.rejects(send(mail), /relay unavailable/);
  } finally { globalThis.fetch = original; }
}

await verifyRelay();

async function exercise(repository, adminAudit) {
  let now = Date.UTC(2026, 0, 1);
  const admin = { role: 'admin', sub: randomUUID() };
  const user = { role: 'sender', sub: randomUUID() };
  const mail = [];
  const account = { email: 'customer@example.test', emailVerifiedAt: new Date(now).toISOString() };
  const threads = new Conversations({ repository, adminAudit, baseUrl: 'https://support.example.test',
    getAccount: () => account, sendMail: async item => mail.push(item), now: () => now });
  const service = new SupportService({ repository, adminAudit, conversations: threads, attempts: { consume: () => true },
    getAccount: () => account, baseUrl: 'https://support.example.test' });
  const ticket = { id: randomUUID(), code: 'HT-' + randomUUID().toUpperCase(), name: 'Test',
    topic: 'Help', userId: user.sub, email: account.email, message: 'Original private question',
    status: 'new', createdAt: new Date(now).toISOString() };
  const id = ticket.id;
  const guest = { ...ticket, id: randomUUID(), userId: null, code: 'HT-' + randomUUID().toUpperCase() };
  const internal = 'Internal only';
  const payload = { body: 'Public answer', mode: 'full', expectedRevision: 2, email: 'other@example.test' };
  try {
    await repository.insert(ticket);
    await repository.insert(guest);
    await service.transitionWorkItem(admin, id, { action: 'claim', expectedRevision: 0 });
    await service.transitionWorkItem(admin, id, { action: 'record', expectedRevision: 1, resolution: internal });
    assert.equal(mail.length, 0);
    assert.deepEqual((await threads.inbox(user, 1)).items.map(row => row.id), [id]);
    assert.equal((await threads.inbox(admin, 1)).items.length, 0);
    await assert.rejects(threads.detail(id, admin), { status: 404 });
    await assert.rejects(threads.reply(id, payload, { user: admin }), { status: 404 });
    await assert.rejects(threads.reply(id, payload, { admin: user }), { status: 403 });
    await assert.rejects(threads.reply(id, payload, { admin: { ...admin, sub: randomUUID() } }), { status: 409 });
    account.email = 'other@example.test';
    await assert.rejects(threads.reply(id, payload, { admin }), { status: 422 });
    account.email = ticket.email;
    account.emailVerifiedAt = null;
    await assert.rejects(threads.reply(id, payload, { admin }), { status: 422 });
    account.emailVerifiedAt = ticket.createdAt;
    assert.equal(await threads.mailMode({ ...ticket, topic: privacySupportTopic }), 'notice');
    assert.equal(await threads.mailMode({ ...ticket, reportKind: 'gift' }), 'notice');
    const results = await Promise.allSettled([1, 2].map(() => threads.reply(id, payload, { admin, locale: 'vi' })));
    assert.equal(results.find(item => item.status === 'rejected').reason.status, 409);
    assert.equal(results.find(item => item.status === 'fulfilled').value.delivery, 'accepted');
    assert.equal(mail.length, 1);
    assert.equal(mail[0].to, ticket.email);
    assert.ok(mail[0].text.includes(payload.body));
    for (const secret of [internal, ticket.message, ticket.code]) assert.ok(!mail[0].text.includes(secret));
    const read = await threads.detail(id, user);
    assert.equal(read.messages.length, 1);
    assert.deepEqual(Object.keys(read.messages[0]).sort(), ['author', 'body', 'createdAt']);
    for (const secret of [internal, admin.sub, ticket.email, 'resolution', 'history']) assert.ok(!JSON.stringify(read).includes(secret));
    assert.equal((await service.workItem(admin, id)).ticket.resolution, internal);
    await threads.reply(id, { ...payload, expectedRevision: 3 }, { user });
    assert.equal(mail.length, 1);
    assert.equal((await service.workItem(admin, id)).ticket.messages[1].author, 'customer');
    const queue = await service.workItems(admin, new URL('https://example.test/?q=' + ticket.code));
    assert.equal(queue.items[0].lastAuthor, 'customer');
    await service.transitionWorkItem(admin, id, { action: 'resolve', expectedRevision: 4, resolution: internal });
    await assert.rejects(threads.reply(id, { ...payload, expectedRevision: 5 }, { user }), { status: 409 });
    assert.equal((await threads.detail(id, user)).status, 'resolved');
    await service.transitionWorkItem(admin, id, { action: 'reopen', expectedRevision: 5, reason: 'reopened' });
    assert.equal((await service.workItem(admin, id)).ticket.resolution, internal);
    assert.ok(!JSON.stringify(await threads.detail(id, user)).includes(internal));
    assert.ok(!JSON.stringify(await repository.auditEvents()).includes(payload.body));
    await threads.challenge(ticket, 'ip', 'en');
    await threads.challenge({ ...guest, email: 'unrelated@example.test' }, 'ip', 'en');
    assert.equal(mail.length, 1);
    await service.transitionWorkItem(admin, guest.id, { action: 'claim', expectedRevision: 0 });
    await assert.rejects(threads.reply(guest.id, { ...payload, expectedRevision: 1 }, { admin }), { status: 422 });
    await threads.reply(guest.id, { ...payload, mode: 'notice', expectedRevision: 1 }, { admin, locale: 'en' });
    assert.ok(!mail.at(-1).text.includes(payload.body));
    assert.ok(!mail.at(-1).text.includes(guest.code));
    await assert.rejects(threads.detail(guest.id, user), { status: 404 });
    const request = async () => {
      const { challenge } = await threads.challenge(guest, 'ip', 'vi');
      return { challenge, pin: mail.at(-1).text.match(/[0-9]{8}/)[0] };
    };
    const bad = await request();
    for (let i = 0; i < 5; i++) assert.throws(() => threads.verify({ ...bad, pin: 'wrong' }, 'ip'), { status: 422 });
    assert.throws(() => threads.verify(bad, 'ip'), { status: 422 });
    const timeout = await request();
    now += 600001;
    assert.throws(() => threads.verify(timeout, 'ip'), { status: 422 });
    const valid = await request();
    const { token } = threads.verify(valid, 'ip');
    assert.throws(() => threads.verify(valid, 'ip'), { status: 422 });
    await assert.rejects(threads.detail(id, null, token), { status: 404 });
    assert.equal((await threads.detail(guest.id, null, token)).messages[0].body, payload.body);
    await threads.reply(guest.id, { token, expectedRevision: 2, body: 'Thanks!' }, {});
    now += 900001;
    await assert.rejects(threads.detail(guest.id, null, token), { status: 404 });
    threads.sendMail = async () => { throw new Error('timeout'); };
    const result = await threads.reply(guest.id, { ...payload, mode: 'notice', expectedRevision: 3 }, { admin });
    assert.equal(result.delivery, 'unknown');
    assert.equal((await service.workItem(admin, guest.id)).ticket.messages.at(-1).delivery, 'unknown');
    threads.sendMail = null;
    const image = await sharp({ create: { width: 40, height: 20, channels: 3, background: 'purple' } })
      .withMetadata().png().toBuffer();
    const contact = { name: 'Guest', email: 'guest@example.test', phone: '0901 234 567', topic: canonicalText('support.topic.gifts'),
      message: 'Need help with this card', giftPath: 'https://support.example.test/g/abc123?invite=secret#private',
      photoDataUrl: 'data:image/png;base64,' + image.toString('base64') };
    const countBefore = mail.length;
    const receipt = await service.create(contact, null, 'ip');
    assert.equal(mail.length, countBefore);
    const row = await repository.guestTicket(receipt.code);
    const viewed = (await service.workItem(admin, row.id)).ticket;
    assert.equal(viewed.phone, '0901234567');
    assert.ok(!JSON.stringify(await service.requests(admin)).includes('0901234567'));
    assert.equal(viewed.giftPath, '/g/abc123');
    assert.equal(viewed.email, contact.email);
    assert.ok(!JSON.stringify(viewed).includes('invite='));
    const clean = await sharp(Buffer.from(viewed.photoDataUrl.split(',')[1], 'base64')).metadata();
    assert.equal(clean.width, 40);
    assert.equal(clean.exif, undefined);
    assert.ok(!JSON.stringify(await service.requests(admin)).includes('data:image/'));
    await assert.rejects(threads.detail(row.id, user), { status: 404 });
    await assert.rejects(service.create({ ...contact, giftPath: 'https://other.example/g/abc123' }, null, 'ip'), { status: 400 });
    await assert.rejects(service.create({ ...contact, photoDataUrl: 'data:image/png;base64,AAAA' }, null, 'ip'), { status: 400 });
    await assert.rejects(service.create({ ...contact, orderCode: '1234' }, null, 'ip'), { status: 400 });
    await assert.rejects(service.create({ ...contact, accountId: user.sub }, null, 'ip'), { status: 409 });
    const order = await service.create({ ...contact, giftPath: '', topic: canonicalText('support.topic.payment'),
      orderCode: '12345678901', accountId: user.sub, confirmedEmail: account.email, allowWithoutMail: true }, user, 'ip');
    const orderId = (await threads.inbox(user, 1)).items.find(item => item.code === order.code).id;
    assert.equal((await service.workItem(admin, orderId)).ticket.email, account.email);
    assert.equal((await threads.detail(orderId, user)).orderCode, '12345678901');
    assert.ok(!JSON.stringify(await threads.detail(orderId, user)).includes('0901234567'));
    assert.ok(!JSON.stringify(await service.workItems(admin, new URL('https://example.test/?q=' + order.code))).includes('0901234567'));
    assert.ok((await threads.detail(orderId, user)).photoDataUrl.startsWith('data:image/png;base64,'));
    const web = await threads.reply(id, { ...payload, mode: 'web', expectedRevision: 6 }, { admin });
    assert.equal(web.delivery, 'web');
    await assert.rejects(threads.challenge(guest, 'ip'), { status: 503 });
    await assert.rejects(threads.reply(guest.id, { ...payload, mode: 'web', expectedRevision: 4 }, { admin }), { status: 422 });
    await assert.rejects(service.mailSettings(user), { status: 403 });
    await assert.rejects(service.mailSettings(user, { revision: 0, automaticReceipts: true }), { status: 403 });
    const settings = await service.mailSettings(admin);
    assert.equal(settings.automaticReceipts, false);
    await assert.rejects(service.mailSettings(admin, { revision: settings.revision, automaticReceipts: true }), { status: 422 });
    threads.sendMail = async item => mail.push(item);
    const paused = await service.create({ ...contact, confirmedEmail: contact.email }, null, 'ip');
    assert.equal(paused.receipt, 'off');
    assert.equal(mail.length, countBefore);
    const enabled = await service.mailSettings(admin, { revision: settings.revision, automaticReceipts: true });
    await assert.rejects(service.mailSettings(admin, { revision: settings.revision, automaticReceipts: false }), { status: 409 });
    assert.equal((await service.contactOptions()).automaticReceipts, true);
    assert.equal(mail.length, countBefore);
    account.emailVerifiedAt = null;
    const alternate = { ...contact, accountId: user.sub, photoDataUrl: null, giftPath: '' };
    await assert.rejects(service.create(alternate, user, 'ip'), { status: 409 });
    const confirmed = await service.create({ ...alternate, confirmedEmail: contact.email }, user, 'ip');
    assert.equal(confirmed.receipt, 'accepted');
    assert.ok(!JSON.stringify(mail.at(-1)).includes('0901234567'));
    await service.mailSettings(admin, { revision: enabled.revision, automaticReceipts: false });
    assert.equal((await service.contactOptions()).automaticReceipts, false);
    const confirmedId = (await threads.inbox(user, 1)).items.find(item => item.code === confirmed.code).id;
    const detail = (await service.workItem(admin, confirmedId)).ticket;
    assert.equal(detail.mailMode, 'notice');
    assert.equal(detail.email, contact.email);
    assert.equal(detail.phone, '0901234567');
    await service.transitionWorkItem(admin, confirmedId, { action: 'claim', expectedRevision: 0 });
    await assert.rejects(threads.reply(confirmedId, { ...payload, expectedRevision: 1 }, { admin }), { status: 422 });
    await threads.reply(confirmedId, { ...payload, mode: 'notice', expectedRevision: 1 }, { admin });
    assert.equal(mail.at(-1).to, contact.email);
    assert.ok(!mail.at(-1).text.includes(payload.body));
    assert.ok(!JSON.stringify(await repository.auditEvents()).includes('0901234567'));
    console.log('PASS', repository.constructor.name, 'legacy ownership, private notes, concurrent reply, email modes, OTP, follow-up and timeout');
  } finally { threads.close(); }
}

const directory = await mkdtemp(path.join(tmpdir(), 'momevia-support-conversations-'));
try {
  await exercise(new JsonSupportRepository(path.join(directory, 'requests.json')));
  await exerciseScheduledReplies(new JsonSupportRepository(path.join(directory, 'scheduled.json')));
} finally { await rm(directory, { recursive: true, force: true }); }

if (process.argv.includes('--mysql')) {
  assert.equal(process.env.MYSQL_HOST, '127.0.0.1');
  assert.match(process.env.MYSQL_PORT, /^34[0-9]{3}$/);
  assert.match(process.env.MYSQL_DATABASE, /^momevia_admin_ops_qa_[a-z0-9_]+$/);
  process.env.IDENTITY_STORAGE = 'json';
  const client = new MySqlClient();
  try {
    await exercise(new MySqlSupportRepository(client), createAdminAudit({ mode: 'mysql', mysqlClient: client }));
    await exerciseScheduledReplies(new MySqlSupportRepository(client), createAdminAudit({ mode: 'mysql', mysqlClient: client }));
  } finally { await client.close(); }
}
