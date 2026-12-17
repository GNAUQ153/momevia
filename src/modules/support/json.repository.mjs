import { JsonRepository } from '../../shared/storage.mjs';
import { pageStudioItems } from '../../shared/studio-page.mjs';
import { localizedError } from '../../shared/http.mjs';
import { workCategory } from './workflow.mjs';

export class JsonSupportRepository extends JsonRepository {
  settingsStore() {
    this.settings ??= new JsonRepository(this.filepath + '.settings.json', { automaticReceipts: false, revision: 0 });
    return this.settings;
  }

  async receiptSettings() { return this.settingsStore().read(); }

  async saveReceiptSettings(automaticReceipts, expectedRevision, actorId) {
    const store = this.settingsStore();
    const current = store.read();
    if (current.revision !== expectedRevision) throw localizedError(409, 'errors.support.settingsStale');
    const next = { automaticReceipts, revision: expectedRevision + 1, updatedBy: actorId, updatedAt: new Date().toISOString() };
    store.write(next);
    return next;
  }

  async inbox(userId, page) {
    const rows = this.all().filter(row => row.userId === userId)
      .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt) || b.id.localeCompare(a.id));
    return rows.slice((page - 1) * 10, page * 10 + 1);
  }

  async guestTicket(code) {
    return this.all().find(row => !row.userId && row.code === code);
  }

  async messages(id, revision) {
    return (this.get(id)?.messages || []).filter(item => item.revision <= revision);
  }

  async appendMessage(id, build) {
    return this.mutate(id, ticket => {
      const { patch, message, historyEvent } = build(ticket);
      return { ...patch, messages: [...(ticket.messages || []), message],
        ...(historyEvent && { workHistory: [...(ticket.workHistory || []), historyEvent] }) };
    });
  }

  // Phản hồi hẹn giờ nằm ở tệp riêng để không lẫn vào dữ liệu đơn trả cho khách.
  scheduleStore() {
    this.schedules ??= new JsonRepository(this.filepath + '.scheduled.json', []);
    return this.schedules;
  }

  async scheduleAvailable() { return true; }

  async scheduledReplies(id) {
    return this.scheduleStore().all().filter(item => item.ticketId === id && ['scheduled', 'failed'].includes(item.state))
      .sort((a, b) => a.sendAt.localeCompare(b.sendAt) || a.id.localeCompare(b.id));
  }

  async scheduledQueue() {
    const rows = this.scheduleStore().all().filter(item => ['scheduled', 'failed'].includes(item.state))
      .sort((a, b) => a.sendAt.localeCompare(b.sendAt) || a.id.localeCompare(b.id)).slice(0, 200);
    return rows.map(({ body, ...item }) => {
      const ticket = this.get(item.ticketId);
      return { ...item, code: ticket?.code, topic: ticket?.topic, reportKind: ticket?.reportKind || null };
    });
  }

  async changeSchedule(id, scheduleId, build) {
    const ticket = this.get(id);
    if (!ticket) return null;
    const store = this.scheduleStore();
    const rows = store.all();
    const current = rows.find(item => item.ticketId === id && (scheduleId ? item.id === scheduleId : item.state === 'scheduled'));
    const { schedule, created } = build(ticket, current);
    if (schedule.state === 'scheduled' && rows.some(item => item.ticketId === id && item.state === 'scheduled' && item.id !== schedule.id))
      throw localizedError(409, 'errors.support.scheduleExists');
    store.write(created ? [...rows, schedule] : rows.map(item => item.id === schedule.id ? schedule : item));
    return schedule;
  }

  async dueSchedules(at, limit) {
    return this.scheduleStore().all().filter(item => item.state === 'scheduled' && item.sendAt <= at)
      .sort((a, b) => a.sendAt.localeCompare(b.sendAt)).slice(0, limit).map(item => item.id);
  }

  async publishSchedule(scheduleId, build) {
    const store = this.scheduleStore();
    const current = store.get(scheduleId);
    const ticket = current && this.get(current.ticketId);
    // JSON không có khoá dòng: chặn hai lượt đăng cùng lúc trong một tiến trình.
    this.publishing ??= new Set();
    if (!ticket || current.state !== 'scheduled' || this.publishing.has(scheduleId)) return null;
    this.publishing.add(scheduleId);
    try {
      const turn = await build(ticket, current);
      if (!turn) return null;
      await this.appendMessage(current.ticketId, () => turn);
      store.write(store.all().map(item => item.id === scheduleId
        ? { ...item, state: 'sent', messageId: turn.message.id, revision: item.revision + 1, updatedAt: turn.patch.updatedAt } : item));
      return { message: turn.message, schedule: current };
    } finally { this.publishing.delete(scheduleId); }
  }

  async failSchedule(scheduleId, failure, at) {
    const store = this.scheduleStore();
    store.write(store.all().map(item => item.id === scheduleId && item.state === 'scheduled'
      ? { ...item, state: 'failed', failure, revision: item.revision + 1, updatedAt: at } : item));
  }

  async setDelivery(id, messageId, delivery) {
    return this.mutate(id, ticket => ({
      messages: ticket.messages.map(item => item.id === messageId ? { ...item, delivery } : item),
    }));
  }

  overview() {
    const rows = this.all();
    const queues = { support: 0, privacy: 0, reports: 0 };
    for (const ticket of rows) if (ticket.status === 'new') queues[workCategory(ticket)]++;
    return { total: rows.length, queues };
  }

  async workItems(query) {
    const { category, status, assignment, assignedTo, from, to } = query;
    const fromTime = from ? Date.parse(from) : null;
    const toTime = to ? Date.parse(to) : null;
    const visible = this.all().filter(ticket => {
      if (workCategory(ticket) !== category || (status && ticket.status !== status)) return false;
      if (assignment === 'unassigned' && ticket.assignedTo) return false;
      if (assignment === 'me' && ticket.assignedTo !== assignedTo) return false;
      if (fromTime === null && toTime === null) return true;
      const created = Date.parse(ticket.createdAt);
      return Number.isFinite(created) && (fromTime === null || created >= fromTime) && (toTime === null || created <= toTime);
    });
    visible.sort((a, b) => (b.messages?.at(-1)?.createdAt || b.createdAt)
      .localeCompare(a.messages?.at(-1)?.createdAt || a.createdAt) || b.id.localeCompare(a.id));
    return pageStudioItems(visible, query, work => [work.code, work.name, work.email, work.topic].join(' '));
  }

  async workItem(id) { return this.get(id); }

  async workHistory(id, revision) {
    const history = this.get(id)?.workHistory || [];
    return history.filter(event => event.after.revision <= revision).slice(-100).reverse();
  }

  async transitionWorkflow(id, apply, { validateAssignee } = {}) {
    if (validateAssignee) {
      const valid = validateAssignee();
      if (!(valid instanceof Promise ? await valid : valid)) throw localizedError(422, 'errors.validation');
    }
    return this.mutate(id, ticket => {
      const { patch, historyEvent } = apply(ticket);
      return { ...patch, workHistory: [...(ticket.workHistory || []), historyEvent] };
    });
  }

  async auditEvents() { return this.all().flatMap(ticket => ticket.workHistory || []); }
}
