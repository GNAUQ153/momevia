import { randomBytes, randomInt, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { serverText } from '../../shared/locale.mjs';
import { RateLimiter } from '../../shared/rate-limit.mjs';
import { sanitizeText } from '../../shared/security.mjs';
import { createAdminAuditEvent } from '../admin-audit/index.mjs';
import { requireWorkAccess, workCategory } from './workflow.mjs';
import { contextView } from './context.mjs';
import { withdrawalTopic } from '../../../web/js/shared/privacy-requests.js';

const missing = () => localizedError(404, 'errors.support.notFound');
const stale = () => localizedError(409, 'errors.support.stale');
const invalid = () => localizedError(422, 'errors.support.access');
const limited = () => localizedError(429, 'errors.support.rateLimit');
const opaque = () => randomBytes(32).toString('base64url');
const digest = value => createHash('sha256').update(value).digest();
const minute = 60_000;
const safeAddress = value => typeof value === 'string' && value.length <= 254 &&
  /^[a-z0-9_+%.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value) && !/[\r\n]/.test(value);
const summary = ({ id, code, topic, status, createdAt, updatedAt }) =>
  ({ id, code, topic, status, createdAt, updatedAt: updatedAt || createdAt });
const day = 24 * 60 * minute;
const replyModes = ['web', 'notice', 'full'];
const scheduleStale = () => localizedError(409, 'errors.support.scheduleStale');
// Mã lỗi lưu vào phản hồi hẹn giờ không gửi được; giao diện dịch theo support.schedule.failure.*.
const scheduleFailures = {
  'errors.support.inProgress': 'ticket_changed',
  'errors.support.notFound': 'ticket_changed',
  'errors.support.noMail': 'no_mail',
  'errors.forbidden': 'admin_inactive',
  'errors.unauthorized': 'admin_inactive',
};
const scheduleView = ({ id, ticketId, adminId, body, mode, sendAt, state, revision, failure, createdAt, updatedAt,
  code, topic }) => ({ id, ticketId, adminId, ...(body !== undefined && { body }), mode, sendAt, state, revision,
  failure: failure || null, createdAt, updatedAt, ...(code !== undefined && { code, topic }) });

export class Conversations {
  constructor({ repository, adminAudit, sendMail, getAccount, validateAdmin, baseUrl, now = Date.now }) {
    Object.assign(this, { repo: repository, adminAudit, sendMail, getAccount, validateAdmin, now });
    if (sendMail) {
      const url = new URL(baseUrl);
      if (url.username || url.password || (url.protocol !== 'https:' &&
          !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))))
        throw new Error('Support email requires an HTTPS PUBLIC_BASE_URL.');
      this.link = new URL('/support', url).href;
    }
    this.access = new Map();
    this.ip = new RateLimiter({ limit: 10, windowMs: 10 * minute, now });
    this.mailbox = new RateLimiter({ limit: 3, windowMs: 15 * minute, now });
    this.receipts = new RateLimiter({ limit: 3, windowMs: 15 * minute, now });
    this.global = new RateLimiter({ limit: 60, windowMs: minute, maxKeys: 1, now });
    this.posts = new RateLimiter({ limit: 20, windowMs: 10 * minute, now });
    this.cleanup = setInterval(() => {
      for (const [key, grant] of this.access) if (grant.until <= now()) this.access.delete(key);
    }, minute);
    this.cleanup.unref();
  }

  close() {
    clearInterval(this.cleanup);
    clearInterval(this.scheduleTimer);
    this.access.clear();
    for (const limiter of [this.ip, this.mailbox, this.receipts, this.global, this.posts]) limiter.close();
  }

  async available() {
    return !this.repo.messagesAvailable || this.repo.messagesAvailable();
  }

  async ready() {
    if (!await this.available()) throw localizedError(503, 'errors.unavailable');
  }

  async inbox(user, page) {
    if (!user?.sub) throw localizedError(401, 'errors.unauthorized');
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw localizedError(400, 'errors.validation');
    await this.ready();
    const rows = await this.repo.inbox(user.sub, page);
    return { items: rows.slice(0, 10).map(summary), more: rows.length > 10 };
  }

  // Do not disclose whether a guest code exists or belongs to an account.
  async challenge({ code, email }, ip, locale) {
    await this.ready();
    if (!this.sendMail) throw localizedError(503, 'errors.support.noMail');
    if (!this.ip.consume(ip) || !this.global.consume('otp')) throw limited();
    const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const reference = sanitizeText(code, 80).toUpperCase();
    const ticket = await this.repo.guestTicket(reference);
    const challenge = opaque();
    if (ticket && !ticket.userId && ticket.topic !== withdrawalTopic && safeAddress(address)
      && ticket.email.toLowerCase() === address && this.mailbox.consume(address)) {
      const pin = String(randomInt(100_000_000)).padStart(8, '0');
      const salt = opaque();
      this.access.set(challenge, { id: ticket.id, salt, hash: digest(salt + pin), attempts: 0, until: this.now() + 10 * minute });
      void this.deliver({ to: address, subject: serverText(locale, 'mail.support.verify'),
        text: serverText(locale, 'mail.support.pin', { pin }) });
    }
    return { challenge };
  }

  verify({ challenge, pin }, ip) {
    if (!this.ip.consume('verify:' + ip)) throw limited();
    const entry = this.access.get(challenge);
    if (!entry?.hash || entry.until <= this.now()) throw invalid();
    if (++entry.attempts >= 5) this.access.delete(challenge);
    if (typeof pin !== 'string' || !timingSafeEqual(entry.hash, digest(entry.salt + pin))) throw invalid();
    this.access.delete(challenge);
    const token = opaque();
    this.access.set(token, { id: entry.id, until: this.now() + 15 * minute });
    return { token, id: entry.id };
  }

  authorize(ticket, user, token) {
    if (!ticket) throw missing();
    if (ticket.userId) {
      if (user?.sub === ticket.userId) return;
      throw missing();
    }
    const grant = this.access.get(token);
    if (!grant || grant.hash || grant.id !== ticket.id || grant.until <= this.now() || ticket.topic === withdrawalTopic)
      throw missing();
  }

  async detail(id, user, token) {
    await this.ready();
    const ticket = await this.repo.workItem(id);
    this.authorize(ticket, user, token);
    const revision = ticket.workflowRevision || 0;
    const messages = await this.repo.messages(id, revision);
    const context = ticket.context || await this.repo.context?.(id);
    return { ...summary(ticket), message: ticket.message, revision, ...contextView(context),
      messages: messages.map(({ author, body, createdAt }) => ({ author, body, createdAt })) };
  }

  async mailMode(ticket, account) {
    if (!this.sendMail || !safeAddress(ticket.email)) return 'off';
    if (!ticket.userId) return ticket.topic === withdrawalTopic ? 'off' : 'notice';
    account ??= await this.getAccount?.(ticket.userId);
    if (!account || account.accountLockedAt) return 'off';
    if (account.email?.trim().toLowerCase() !== ticket.email.toLowerCase())
      return ticket.contactConfirmed ? 'notice' : 'off';
    return account.emailVerifiedAt && workCategory(ticket) === 'support' ? 'full' : 'notice';
  }

  async sendReceipt(ticket, locale, account) {
    if (await this.mailMode(ticket, account) === 'off') return 'off';
    if (!this.receipts.consume(ticket.email)) return 'limited';
    const received = { format: 'date', value: ticket.createdAt,
      options: { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' } };
    // Guest submissions can contain arbitrary text. Only include server-generated values.
    const text = serverText(locale, 'mail.support.receipt', {
      code: ticket.code, received, link: this.link,
      instructions: serverText(locale, ticket.userId ? 'mail.support.accountLookup' : 'mail.support.guestLookup'),
    });
    const delivery = await this.deliver({ to: ticket.email, subject: serverText(locale, 'mail.support.receiptSubject'), text });
    if (delivery !== 'accepted') console.warn('Support receipt delivery unconfirmed.');
    return delivery;
  }

  async adminDetail(ticket) {
    if (!await this.available()) return {};
    const scheduled = await this.scheduling() ? (await this.repo.scheduledReplies(ticket.id)).map(scheduleView) : null;
    return { messages: await this.repo.messages(ticket.id, ticket.workflowRevision || 0),
      mailMode: await this.mailMode(ticket), scheduled };
  }

  async deliver(mail) {
    try { await this.sendMail(mail); return 'accepted'; }
    catch { return 'unknown'; }
  }

  async reply(id, data, { user, admin, locale }) {
    if (admin) requireWorkAccess(admin, 'support');
    await this.ready();
    const body = sanitizeText(data.body, 2000);
    const mode = admin ? data.mode : 'web';
    if (!['web', 'notice', 'full'].includes(mode)) throw localizedError(400, 'errors.validation');
    let recipient;
    if (admin && mode !== 'web') {
      const ticket = await this.repo.workItem(id);
      if (!ticket) throw missing();
      requireWorkAccess(admin, workCategory(ticket));
      const allowed = await this.mailMode(ticket);
      if (allowed === 'off' || (mode === 'full' && allowed !== 'full')) throw localizedError(422, 'errors.support.noMail');
      recipient = ticket.email;
    }
    const message = { id: randomUUID(), body, author: admin ? 'admin' : 'customer',
      delivery: recipient ? 'pending' : 'web' };
    const record = this.adminAudit?.storage().mode === 'mysql'
      ? (event, connection) => this.adminAudit.record(event, { connection }) : undefined;
    const saved = await this.repo.appendMessage(id, ticket => {
      if (admin) {
        requireWorkAccess(admin, workCategory(ticket));
        if (ticket.status !== 'in_progress' || ticket.assignedTo !== admin.sub || (recipient && recipient !== ticket.email))
          throw localizedError(409, 'errors.support.inProgress');
        if (!ticket.userId && !recipient) throw localizedError(422, 'errors.support.noMail');
      } else {
        this.authorize(ticket, user, data.token);
        if (ticket.status === 'resolved') throw localizedError(409, 'errors.support.inProgress');
      }
      const revision = ticket.workflowRevision || 0;
      if (revision !== data.expectedRevision || revision >= 4_294_967_295) throw stale();
      if (!this.posts.consume((admin ? 'admin:' + admin.sub : 'customer:' + (ticket.userId || id)))) throw limited();
      message.revision = revision + 1;
      message.createdAt = new Date(this.now()).toISOString();
      const patch = { workflowRevision: message.revision, updatedAt: message.createdAt };
      if (!admin) return { message, patch };
      const privacy = workCategory(ticket) === 'privacy';
      const event = { actor: admin, action: privacy ? 'privacy.replied' : 'support.replied',
        targetType: privacy ? 'privacy_request' : 'support_ticket', targetId: id,
        before: { revision }, after: { revision: message.revision } };
      return { patch, message, event, historyEvent: createAdminAuditEvent(event) };
    }, record);
    if (!saved) throw missing();
    return { delivery: await this.notify(id, message, { recipient, mode, body, locale }) };
  }

  // Send only after commit. A timeout is ambiguous, so never replay the message automatically.
  async notify(id, message, { recipient, mode, body, locale }) {
    if (!recipient) return message.delivery;
    const notice = serverText(locale, 'mail.support.notice', { link: this.link });
    message.delivery = await this.deliver({ to: recipient, subject: serverText(locale, 'mail.support.subject'),
      text: mode === 'full' ? body + '\n\n' + notice : notice });
    try { await this.repo.setDelivery(id, message.id, message.delivery); }
    catch { return 'unknown'; }
    return message.delivery;
  }

  // ---- Phản hồi hẹn giờ ------------------------------------------------------
  // Phản hồi hẹn giờ nằm ngoài support_messages nên khách không thấy cho tới giờ gửi.

  async scheduling() {
    return Boolean(this.repo.scheduleAvailable) && await this.available() && await this.repo.scheduleAvailable();
  }

  async schedulingReady() {
    await this.ready();
    if (!await this.scheduling()) throw localizedError(503, 'errors.support.scheduleMigration');
  }

  auditRecorder() {
    return this.adminAudit?.storage().mode === 'mysql'
      ? (event, connection) => this.adminAudit.record(event, { connection }) : undefined;
  }

  // Ghi nhật ký quản trị cho thao tác hẹn giờ; ở chế độ JSON ghi sau khi lưu.
  async auditJson(event) {
    if (event && this.adminAudit && this.adminAudit.storage().mode !== 'mysql') await this.adminAudit.record(event);
  }

  checkedSchedule(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw localizedError(400, 'errors.validation');
    const body = sanitizeText(data.body, 2000);
    if (!replyModes.includes(data.mode)) throw localizedError(400, 'errors.validation');
    const at = typeof data.sendAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?Z$/.test(data.sendAt)
      ? Date.parse(data.sendAt) : NaN;
    if (!Number.isFinite(at) || at < this.now() + minute || at > this.now() + 30 * day)
      throw localizedError(422, 'errors.support.scheduleTime');
    return { body, mode: data.mode, sendAt: new Date(at).toISOString() };
  }

  // Cùng quy tắc kênh gửi với trả lời ngay; trả về email người nhận hoặc undefined.
  async scheduleRecipient(ticket, mode) {
    if (!ticket.userId && mode === 'web') throw localizedError(422, 'errors.support.noMail');
    if (mode === 'web') return undefined;
    const allowed = await this.mailMode(ticket);
    if (allowed === 'off' || (mode === 'full' && allowed !== 'full')) throw localizedError(422, 'errors.support.noMail');
    return ticket.email;
  }

  scheduleEvent(admin, ticket, action, schedule, before) {
    const privacy = workCategory(ticket) === 'privacy';
    return { actor: admin, action: (privacy ? 'privacy.' : 'support.') + action,
      targetType: privacy ? 'privacy_request' : 'support_ticket', targetId: ticket.id,
      before: before ? { status: before.state === 'scheduled' ? 'pending' : before.state, revision: before.revision } : undefined,
      after: { status: schedule.state === 'scheduled' ? 'pending' : schedule.state, revision: schedule.revision } };
  }

  ownedTicket(ticket, admin, recipient) {
    requireWorkAccess(admin, workCategory(ticket));
    if (ticket.status !== 'in_progress' || ticket.assignedTo !== admin.sub || (recipient && recipient !== ticket.email))
      throw localizedError(409, 'errors.support.inProgress');
  }

  async schedule(id, data, { admin, locale = 'vi' }) {
    requireWorkAccess(admin, 'support');
    await this.schedulingReady();
    const input = this.checkedSchedule(data);
    const ticket = await this.repo.workItem(id);
    if (!ticket) throw missing();
    requireWorkAccess(admin, workCategory(ticket));
    const recipient = await this.scheduleRecipient(ticket, input.mode);
    if (!this.posts.consume('admin:' + admin.sub)) throw limited();
    let event;
    const saved = await this.repo.changeSchedule(id, null, (current, active) => {
      this.ownedTicket(current, admin, recipient);
      if ((current.workflowRevision || 0) !== data.expectedRevision) throw stale();
      if (active) throw localizedError(409, 'errors.support.scheduleExists');
      const at = new Date(this.now()).toISOString();
      const schedule = { id: randomUUID(), ticketId: id, adminId: admin.sub, ...input, locale: locale === 'en' ? 'en' : 'vi',
        state: 'scheduled', revision: 0, failure: null, messageId: null, createdAt: at, updatedAt: at };
      event = this.scheduleEvent(admin, current, 'reply_scheduled', schedule);
      return { schedule, created: true, event };
    }, this.auditRecorder());
    if (!saved) throw missing();
    await this.auditJson(event);
    return { scheduled: scheduleView(saved) };
  }

  // action 'reschedule' sửa nội dung/giờ/kênh (chỉ người hẹn); 'unschedule' huỷ hoặc ẩn bản gửi lỗi.
  async changeScheduled(id, scheduleId, data, { admin, locale = 'vi' }) {
    requireWorkAccess(admin, 'support');
    await this.schedulingReady();
    if (!data || !['reschedule', 'unschedule'].includes(data.action) || !Number.isSafeInteger(data.revision))
      throw localizedError(400, 'errors.validation');
    const editing = data.action === 'reschedule';
    const input = editing ? this.checkedSchedule(data) : null;
    const ticket = await this.repo.workItem(id);
    if (!ticket) throw missing();
    requireWorkAccess(admin, workCategory(ticket));
    const recipient = editing ? await this.scheduleRecipient(ticket, input.mode) : undefined;
    let event;
    const saved = await this.repo.changeSchedule(id, scheduleId, (current, schedule) => {
      requireWorkAccess(admin, workCategory(current));
      if (!schedule || schedule.revision !== data.revision) throw scheduleStale();
      if (editing) {
        if (schedule.state !== 'scheduled') throw scheduleStale();
        if (schedule.adminId !== admin.sub) throw localizedError(403, 'errors.support.scheduleOwner');
        this.ownedTicket(current, admin, recipient);
      } else if (!['scheduled', 'failed'].includes(schedule.state)) throw scheduleStale();
      const next = { ...schedule, ...(input || {}), ...(editing && { locale: locale === 'en' ? 'en' : 'vi' }),
        state: editing ? 'scheduled' : 'cancelled', revision: schedule.revision + 1,
        updatedAt: new Date(this.now()).toISOString() };
      event = this.scheduleEvent(admin, current, editing ? 'reply_rescheduled' : 'reply_unscheduled', next, schedule);
      return { schedule: next, created: false, event };
    }, this.auditRecorder());
    if (!saved) throw missing();
    await this.auditJson(event);
    return { scheduled: scheduleView(saved) };
  }

  async scheduledQueue(admin, category = 'support') {
    requireWorkAccess(admin, category === 'privacy' ? 'privacy' : 'support');
    if (!['support', 'privacy', 'reports'].includes(category)) throw localizedError(400, 'errors.validation');
    if (!await this.scheduling()) return { available: false, items: [] };
    const rows = await this.repo.scheduledQueue();
    return { available: true, items: rows.filter(row => workCategory(row) === category).map(scheduleView) };
  }

  // Đăng một phản hồi đến giờ. Trả về true khi đã đăng; lỗi nghiệp vụ được ném ra để đánh dấu 'failed'.
  async publishScheduled(scheduleId) {
    let recipient, schedule, mode;
    const pending = await this.repo.publishSchedule(scheduleId, async (ticket, row, connection) => {
      if (Date.parse(row.sendAt) > this.now()) return null;
      schedule = row;
      mode = row.mode;
      const admin = { sub: row.adminId, role: 'admin' };
      if (this.validateAdmin) {
        const active = this.validateAdmin(row.adminId, connection);
        if (!(active instanceof Promise ? await active : active)) throw localizedError(403, 'errors.forbidden');
      }
      if (mode !== 'web') {
        // Kiểm tra kênh email trên bản đọc đầy đủ (gồm xác nhận liên hệ), như khi trả lời ngay.
        const full = await this.repo.workItem(ticket.id);
        recipient = await this.scheduleRecipient(full, mode);
      } else if (!ticket.userId) throw localizedError(422, 'errors.support.noMail');
      this.ownedTicket(ticket, admin, recipient);
      const revision = ticket.workflowRevision || 0;
      if (revision >= 4_294_967_295) throw stale();
      const createdAt = new Date(this.now()).toISOString();
      const message = { id: randomUUID(), body: row.body, author: 'admin', delivery: recipient ? 'pending' : 'web',
        revision: revision + 1, createdAt };
      const privacy = workCategory(ticket) === 'privacy';
      const event = { actor: admin, action: privacy ? 'privacy.replied' : 'support.replied',
        targetType: privacy ? 'privacy_request' : 'support_ticket', targetId: ticket.id, reason: 'scheduled',
        before: { revision }, after: { revision: message.revision } };
      return { patch: { workflowRevision: message.revision, updatedAt: createdAt }, message, event,
        historyEvent: createAdminAuditEvent(event) };
    }, this.auditRecorder());
    if (!pending) return false;
    await this.notify(schedule.ticketId, pending.message, { recipient, mode, body: schedule.body, locale: schedule.locale });
    return true;
  }

  async publishDue(limit = 20) {
    if (!await this.scheduling()) return 0;
    const due = await this.repo.dueSchedules(new Date(this.now()).toISOString(), limit);
    let sent = 0;
    for (const id of due) {
      try {
        if (await this.publishScheduled(id)) sent++;
      } catch (error) {
        // Lỗi nghiệp vụ (đơn đã đóng, mất kênh email...) không tự khỏi: đánh dấu để admin xử lý.
        // Lỗi máy chủ/cơ sở dữ liệu giữ nguyên 'scheduled' để lượt sau thử lại.
        if (error.status >= 400 && error.status < 500) {
          await this.repo.failSchedule(id, scheduleFailures[error.messageKey] || 'invalid', new Date(this.now()).toISOString());
        } else console.warn('Support scheduled reply deferred.');
      }
    }
    return sent;
  }

  startScheduleSweep(intervalMs = 30_000) {
    if (this.scheduleTimer) return;
    let running = false;
    this.scheduleTimer = setInterval(async () => {
      if (running) return;
      running = true;
      try { await this.publishDue(); }
      catch { /* Lỗi cơ sở dữ liệu nhất thời: lượt sau chạy lại */ }
      finally { running = false; }
    }, intervalMs);
    this.scheduleTimer.unref?.();
  }
}
