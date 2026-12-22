import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Conversations } from '../../../src/modules/support/conversations.mjs';
import { SupportService } from '../../../src/modules/support/support.service.mjs';

const minute = 60_000;

// Phản hồi hẹn giờ: khách không thấy trước giờ gửi, đăng đúng một lần, sửa/huỷ/gửi lỗi đều có dấu vết.
export async function exerciseScheduledReplies(repository, adminAudit) {
  let now = Date.UTC(2026, 0, 1);
  const admin = { role: 'admin', sub: randomUUID() };
  const other = { role: 'admin', sub: randomUUID() };
  const user = { role: 'sender', sub: randomUUID() };
  const mail = [];
  const inactive = new Set();
  const account = { email: 'scheduled@example.test', emailVerifiedAt: new Date(now).toISOString() };
  const threads = new Conversations({ repository, adminAudit, baseUrl: 'https://support.example.test',
    getAccount: () => account, sendMail: async item => mail.push(item), now: () => now,
    validateAdmin: id => !inactive.has(id) });
  const service = new SupportService({ repository, adminAudit, conversations: threads, attempts: { consume: () => true },
    getAccount: () => account, baseUrl: 'https://support.example.test' });
  const ticket = { id: randomUUID(), code: 'HT-' + randomUUID().toUpperCase(), name: 'Scheduled', topic: 'Help',
    userId: user.sub, email: account.email, message: 'Need help later', status: 'new', createdAt: new Date(now).toISOString() };
  const guest = { ...ticket, id: randomUUID(), userId: null, code: 'HT-' + randomUUID().toUpperCase() };
  const id = ticket.id;
  const at = offset => new Date(now + offset).toISOString();
  const detail = async () => (await service.workItem(admin, id)).ticket;
  try {
    await repository.insert(ticket);
    await repository.insert(guest);
    await service.transitionWorkItem(admin, id, { action: 'claim', expectedRevision: 0 });
    const payload = { body: 'Scheduled public answer', mode: 'full', sendAt: at(60 * minute), expectedRevision: 1 };

    for (const sendAt of [at(-minute), at(30 * 1000), at(31 * 24 * 60 * minute), 'tomorrow', '2026-12-18T08:00'])
      await assert.rejects(threads.schedule(id, { ...payload, sendAt }, { admin }), { status: 422, messageKey: 'errors.support.scheduleTime' });
    await assert.rejects(threads.schedule(id, payload, { admin: user }), { status: 403 });
    await assert.rejects(threads.schedule(id, payload, { admin: other }), { status: 409 });
    await assert.rejects(threads.schedule(id, { ...payload, expectedRevision: 0 }, { admin }), { status: 409 });
    const { scheduled } = await threads.schedule(id, payload, { admin, locale: 'en' });
    assert.equal(scheduled.state, 'scheduled');
    assert.equal(scheduled.revision, 0);
    await assert.rejects(threads.schedule(id, { ...payload, sendAt: at(2 * 60 * minute) }, { admin }),
      { status: 409, messageKey: 'errors.support.scheduleExists' });

    // Khách chưa thấy gì, chưa có thư, revision của đơn không đổi.
    assert.equal(mail.length, 0);
    assert.equal((await threads.detail(id, user)).messages.length, 0);
    assert.ok(!JSON.stringify(await threads.detail(id, user)).includes(payload.body));
    let view = await detail();
    assert.equal(view.revision, 1);
    assert.equal(view.scheduled.length, 1);
    assert.equal(view.scheduled[0].body, payload.body);
    const queue = await threads.scheduledQueue(admin, 'support');
    assert.equal(queue.items.find(item => item.id === scheduled.id).code, ticket.code);
    assert.ok(!JSON.stringify(queue).includes(payload.body));
    assert.equal((await threads.scheduledQueue(admin, 'privacy')).items.some(item => item.id === scheduled.id), false);

    // Khách nhắn thêm trong lúc chờ: không bị coi là dữ liệu cũ vì phản hồi hẹn giờ không chiếm revision.
    await threads.reply(id, { body: 'Any update?', expectedRevision: 1 }, { user });

    const edit = { action: 'reschedule', body: 'Edited scheduled answer', mode: 'full', sendAt: at(90 * minute), revision: 0 };
    await assert.rejects(threads.changeScheduled(id, scheduled.id, edit, { admin: other }),
      { status: 403, messageKey: 'errors.support.scheduleOwner' });
    await assert.rejects(threads.changeScheduled(id, scheduled.id, { ...edit, revision: 5 }, { admin }),
      { status: 409, messageKey: 'errors.support.scheduleStale' });
    await assert.rejects(threads.changeScheduled(id, scheduled.id, { ...edit, action: 'publish' }, { admin }), { status: 400 });
    const edited = (await threads.changeScheduled(id, scheduled.id, edit, { admin, locale: 'vi' })).scheduled;
    assert.equal(edited.revision, 1);
    assert.equal(edited.body, edit.body);

    // Chưa tới giờ thì không đăng; tới giờ đăng đúng một lần kể cả khi tác vụ chạy lại.
    now += 89 * minute;
    assert.equal(await threads.publishDue(), 0);
    now += minute - 1;
    assert.equal(await threads.publishDue(), 0);
    now++;
    const results = await Promise.all([threads.publishDue(), threads.publishDue()]);
    assert.equal(results[0] + results[1], 1);
    now += minute;
    assert.equal(await threads.publishDue(), 0);
    assert.equal(mail.length, 1);
    assert.equal(mail[0].to, account.email);
    assert.ok(mail[0].text.includes(edit.body));
    assert.ok(!mail[0].text.includes(payload.body));
    const read = await threads.detail(id, user);
    assert.deepEqual(read.messages.map(item => item.author), ['customer', 'admin']);
    assert.equal(read.messages[1].body, edit.body);
    view = await detail();
    assert.equal(view.revision, 3);
    assert.equal(view.scheduled.length, 0);
    assert.equal(view.messages.at(-1).delivery, 'accepted');
    assert.equal(view.history[0].reason, 'scheduled');
    assert.equal(view.history[0].actorId, admin.sub);
    assert.ok(!JSON.stringify(await repository.auditEvents()).includes(edit.body));
    await assert.rejects(threads.changeScheduled(id, scheduled.id, { action: 'unschedule', revision: 2 }, { admin }), { status: 409 });

    // Huỷ: không bao giờ đăng.
    const cancelled = (await threads.schedule(id, { ...payload, sendAt: at(10 * minute), expectedRevision: 3 }, { admin })).scheduled;
    const removed = (await threads.changeScheduled(id, cancelled.id, { action: 'unschedule', revision: 0 }, { admin: other })).scheduled;
    assert.equal(removed.state, 'cancelled');
    now += 11 * minute;
    assert.equal(await threads.publishDue(), 0);
    assert.equal((await detail()).scheduled.length, 0);

    // Đơn đóng trước giờ gửi: đánh dấu không gửi được, admin ẩn được khỏi danh sách.
    const closing = (await threads.schedule(id, { ...payload, sendAt: at(5 * minute), expectedRevision: 3 }, { admin })).scheduled;
    await service.transitionWorkItem(admin, id, { action: 'resolve', expectedRevision: 3, resolution: 'Done' });
    now += 6 * minute;
    assert.equal(await threads.publishDue(), 0);
    view = await detail();
    assert.equal(view.scheduled[0].state, 'failed');
    assert.equal(view.scheduled[0].failure, 'ticket_changed');
    assert.equal(view.messages.length, 2);
    assert.equal(mail.length, 1);
    await threads.changeScheduled(id, closing.id, { action: 'unschedule', revision: 1 }, { admin });
    assert.equal((await detail()).scheduled.length, 0);

    // Quản trị viên hẹn gửi bị khoá: không gửi thay danh nghĩa người đó.
    await service.transitionWorkItem(admin, id, { action: 'reopen', expectedRevision: 4, reason: 'reopened' });
    await threads.schedule(id, { ...payload, mode: 'web', sendAt: at(5 * minute), expectedRevision: 5 }, { admin });
    inactive.add(admin.sub);
    now += 6 * minute;
    assert.equal(await threads.publishDue(), 0);
    assert.equal((await detail()).scheduled[0].failure, 'admin_inactive');

    // Đơn khách vãng lai: chỉ hẹn được kênh có email; gửi thông báo không kèm nội dung.
    await service.transitionWorkItem(admin, guest.id, { action: 'claim', expectedRevision: 0 });
    await assert.rejects(threads.schedule(guest.id, { ...payload, mode: 'web', expectedRevision: 1, sendAt: at(5 * minute) }, { admin }),
      { status: 422, messageKey: 'errors.support.noMail' });
    await assert.rejects(threads.schedule(guest.id, { ...payload, expectedRevision: 1, sendAt: at(5 * minute) }, { admin }),
      { status: 422, messageKey: 'errors.support.noMail' });
    inactive.delete(admin.sub);
    await threads.schedule(guest.id, { ...payload, mode: 'notice', expectedRevision: 1, sendAt: at(5 * minute) }, { admin });
    now += 6 * minute;
    assert.equal(await threads.publishDue(), 1);
    assert.equal(mail.at(-1).to, guest.email);
    assert.ok(!mail.at(-1).text.includes(payload.body));
    console.log('PASS', repository.constructor.name, 'scheduled replies hidden until due, edit, cancel, publish once and failures');
  } finally { threads.close(); }
}
