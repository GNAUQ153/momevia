import { randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { sanitizeText } from '../../shared/security.mjs';
import { contextView, supportContext } from './context.mjs';
import { contactPhone } from '../../../web/js/shared/support-context.js';
import { privacyTopics, withdrawalTopic, withdrawalHistoryLimit } from '../../../web/js/shared/privacy-requests.js';
import { checkedWorkflow, legacyWorkInput, requireWorkAccess, workCategory, workDetail, workQuery, workSummary, workUpdate } from './workflow.mjs';

export class SupportService {
  constructor({ repository, attempts, resolveReport, adminAudit, listAssignees, validateAssignee, conversations, getAccount, baseUrl, mailProvider }) {
    this.mailProvider = mailProvider;
    this.getAccount = getAccount;
    this.baseUrl = baseUrl;
    this.conversations = conversations;
    this.repo = repository;
    Object.assign(this, { attempts, resolveReport, adminAudit, listAssignees, validateAssignee });
  }

  async contactOptions() {
    const emailEnabled = Boolean(this.conversations?.sendMail);
    // Public intake must still work when settings cannot be loaded. Never opt in by default.
    let automaticReceipts = false;
    if (emailEnabled) {
      try { automaticReceipts = (await this.repo.receiptSettings?.())?.automaticReceipts === true; }
      catch { console.warn('Support receipts paused: settings unavailable.'); }
    }
    return { emailEnabled, automaticReceipts };
  }

  async mailSettings(actor, change) {
    requireWorkAccess(actor, 'support');
    const emailEnabled = Boolean(this.conversations?.sendMail);
    let settings;
    if (change !== undefined) {
      const { automaticReceipts, revision } = change;
      if (typeof automaticReceipts !== 'boolean' || !Number.isSafeInteger(revision) || revision < 0)
        throw localizedError(400, 'errors.validation');
      if (automaticReceipts && !emailEnabled) throw localizedError(422, 'errors.support.setupRequired');
      settings = await this.repo.saveReceiptSettings(automaticReceipts, revision, actor.sub);
    } else settings = await this.repo.receiptSettings();
    return { emailEnabled, provider: this.mailProvider || 'none', available: Boolean(settings),
      automaticReceipts: settings?.automaticReceipts === true, revision: settings?.revision ?? 0 };
  }

  async requests(user) {
    if (user.role !== 'admin') throw localizedError(403, 'errors.support.viewDenied');
    return (await this.repo.all()).map(ticket => {
      const row = { ...ticket };
      delete row.context;
      delete row.messages;
      return row;
    }).sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  }

  async privacyRequests(user) {
    if (typeof user?.sub !== 'string' || !user.sub) throw localizedError(401, 'errors.unauthorized');
    const rows = this.repo.findPrivacyRequests
      ? await this.repo.findPrivacyRequests(user.sub, withdrawalTopic, withdrawalHistoryLimit)
      : (await this.repo.all()).filter(item => item.userId === user.sub && item.topic === withdrawalTopic);
    return rows.filter(item => item.userId === user.sub && item.topic === withdrawalTopic)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.code.localeCompare(a.code))
      .slice(0, withdrawalHistoryLimit)
      .map(({ code, status, createdAt }) => ({ code, status, createdAt }));
  }

  async requireWorkflow() {
    if (this.repo.workflowAvailable && !await this.repo.workflowAvailable())
      throw Object.assign(localizedError(503, 'errors.unavailable'), { code: 'SUPPORT_WORKFLOW_MIGRATION_REQUIRED' });
  }

  async workItems(actor, url) {
    requireWorkAccess(actor, 'support');
    const query = workQuery(url, actor.sub);
    requireWorkAccess(actor, query.category);
    await this.requireWorkflow();
    const { items, pagination } = await this.repo.workItems(query);
    return { items: items.map(workSummary), pagination };
  }

  async workItem(actor, id) {
    requireWorkAccess(actor, 'support');
    await this.requireWorkflow();
    const ticket = await this.repo.workItem(id);
    if (!ticket) throw localizedError(404, 'errors.support.notFound');
    requireWorkAccess(actor, workCategory(ticket));
    const history = await this.repo.workHistory(id, ticket.workflowRevision || 0);
    const context = ticket.context || await this.repo.context?.(id, { includePhone: true });
    return { ticket: { ...workDetail(ticket, history), ...contextView(context),
      ...(context?.phone && { phone: context.phone }), ...await this.conversations?.adminDetail(ticket) } };
  }

  async assignees(actor) {
    requireWorkAccess(actor, 'support');
    const candidates = this.listAssignees ? await this.listAssignees() : [{ id: actor.sub, name: actor.name ?? actor.sub }];
    return candidates.map(({ id, name }) => ({ id, name }));
  }

  async transitionWorkItem(actor, id, data, { legacy = false } = {}) {
    requireWorkAccess(actor, 'support');
    await this.requireWorkflow();
    const input = legacy ? null : checkedWorkflow(data);
    const validateAssignee = input?.action === 'assign'
      ? connection => this.validateAssignee
        ? this.validateAssignee(input.assigneeId, connection)
        : this.assignees(actor).then(users => users.some(user => user.id === input.assigneeId))
      : undefined;
    const record = this.adminAudit?.storage().mode === 'mysql'
      ? (event, connection) => this.adminAudit.record(event, { connection })
      : undefined;
    const saved = await this.repo.transitionWorkflow(id, ticket =>
      workUpdate(actor, ticket, input || legacyWorkInput(actor, ticket, data)), { record, validateAssignee });
    if (!saved) throw localizedError(404, 'errors.support.notFound');
    return { ticket: workSummary(saved) };
  }

  async auditEvents() { return this.repo.auditEvents?.() ?? []; }

  async create(data, user, ip, locale = 'vi') {
    const name = sanitizeText(data.name, 60);
    if (Object.hasOwn(data, 'accountId') && data.accountId !== (user?.sub || null))
      throw localizedError(409, 'errors.support.accountChanged');
    const account = user?.sub ? await this.getAccount?.(user.sub) ??
      (Object.hasOwn(user, 'contactEmail') ? { email: user.contactEmail } : null) : null;
    const verified = account?.emailVerifiedAt ? account.email : user?.verifiedContact;
    const email = sanitizeText(verified || data.email, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw localizedError(400, 'errors.auth.invalidEmail');
    const alternate = Boolean(user?.sub && !verified && account &&
      account.email?.trim().toLowerCase() !== email);
    const confirmed = typeof data.confirmedEmail === 'string' && data.confirmedEmail.trim().toLowerCase() === email;
    if ((alternate || Object.hasOwn(data, 'accountId') || Object.hasOwn(data, 'confirmedEmail')) && !confirmed)
      throw localizedError(409, 'errors.support.confirmEmail');
    if (confirmed && !this.conversations?.sendMail && data.allowWithoutMail !== true)
      throw localizedError(409, 'errors.support.mailChanged');
    const topic = sanitizeText(data.topic, 80);
    if (topic === withdrawalTopic && (typeof user?.sub !== 'string' || !user.sub)) throw localizedError(401, 'errors.unauthorized');
    if (privacyTopics.includes(topic) && (data.reportKind || data.reportId)) throw localizedError(400, 'errors.validation');
    const message = sanitizeText(data.message, 2000);
    if (message.length < 15) throw localizedError(400, 'errors.support.shortMessage');
    const phone = contactPhone(data.phone);
    if (phone === null) throw localizedError(400, 'errors.support.phone');
    const ticket = {
      id: randomUUID(),
      code: `HT-${new Date().getFullYear()}-${randomUUID().slice(0,8).toUpperCase()}`,
      userId: user?.sub || null,
      ...(alternate && confirmed && { contactConfirmed: true }),
      name,
      email,
      topic,
      message,
      status: 'new',
      createdAt: new Date().toISOString(),
    };
    if (!this.attempts.consume(ip)) throw localizedError(429, 'errors.support.rateLimit');
    if (data.reportKind || data.reportId) {
      if (!this.resolveReport || !['gift', 'template'].includes(data.reportKind) || typeof data.reportId !== 'string')
        throw localizedError(400, 'errors.support.report');
      ticket.reportKind = data.reportKind;
      ticket.reportTarget = await this.resolveReport(data.reportKind, data.reportId, data.invite);
    }
    const context = await supportContext(data, ticket, this.baseUrl);
    if (context || phone) ticket.context = { ...context, ...(phone && { phone }) };
    await this.repo.insert(ticket);
    // A client must never be able to enable mail. Settings failures leave the saved ticket in manual mode.
    if ((confirmed && data.allowWithoutMail === true) || !(await this.contactOptions()).automaticReceipts)
      return { code: ticket.code, status: ticket.status, ...(confirmed && { receipt: 'off' }) };
    // Keep the original response for older clients. The confirmation dialog also shows delivery status.
    const contact = account ?? (user?.verifiedContact ? { email: user.verifiedContact } : null);
    const delivery = this.conversations?.sendReceipt(ticket, locale, contact).catch(() => {
      console.warn('Support receipt unavailable.');
      return 'unknown';
    });
    return { code: ticket.code, status: ticket.status, ...(confirmed && { receipt: await delivery || 'off' }) };
  }
  async updateRequest(user, id, data) {
    if (user.role !== 'admin') throw localizedError(403, 'errors.support.handleDenied');
    if (this.repo.transitionWorkflow && (!this.repo.workflowAvailable || await this.repo.workflowAvailable())) {
      const { ticket } = await this.transitionWorkItem(user, id, data, { legacy: true });
      return { status: ticket.status };
    }
    const ticket = (await this.repo.all()).find(item => item.id === id);
    if (!ticket) throw localizedError(404, 'errors.support.notFound');
    const { action, resolution } = legacyWorkInput(user, ticket, data);
    const patch = { assignedTo: user.sub, status: action === 'claim' ? 'in_progress' : 'resolved', resolution };
    if (this.repo.updateRequest || this.repo.updateReport) {
      const update = this.repo.updateRequest || this.repo.updateReport;
      if (!await update.call(this.repo, id, patch, ticket)) throw localizedError(409, 'errors.support.stale');
    } else if (this.repo.mutate) {
      let applied = false;
      const updated = await this.repo.mutate(id, current => {
        if (current.status !== ticket.status || (current.assignedTo || null) !== (ticket.assignedTo || null)) return null;
        applied = true;
        return patch;
      });
      if (!updated || !applied) throw localizedError(409, 'errors.support.stale');
    } else throw new Error('Support repository thiếu cập nhật có kiểm soát trạng thái.');
    return { status: patch.status };
  }
  // Backward-compatible name for existing report routes and tests.
  async updateReport(user, id, data) { return this.updateRequest(user, id, data); }
}
