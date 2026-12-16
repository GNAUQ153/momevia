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

export class Conversations {
  constructor({ repository, adminAudit, sendMail, getAccount, baseUrl, now = Date.now }) {
    Object.assign(this, { repo: repository, adminAudit, sendMail, getAccount, now });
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
    return { messages: await this.repo.messages(ticket.id, ticket.workflowRevision || 0),
      mailMode: await this.mailMode(ticket) };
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
    // Send only after commit. A timeout is ambiguous, so never replay the message automatically.
    if (recipient) {
      const notice = serverText(locale, 'mail.support.notice', { link: this.link });
      message.delivery = await this.deliver({ to: recipient, subject: serverText(locale, 'mail.support.subject'),
        text: mode === 'full' ? body + '\n\n' + notice : notice });
      try { await this.repo.setDelivery(id, message.id, message.delivery); }
      catch { return { delivery: 'unknown' }; }
    }
    return { delivery: message.delivery };
  }
}
