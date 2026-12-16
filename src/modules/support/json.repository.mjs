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
