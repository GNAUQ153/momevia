import { JsonRepository } from '../../shared/storage.mjs';
import { pageStudioItems } from '../../shared/studio-page.mjs';
import { localizedError } from '../../shared/http.mjs';
import { workCategory } from './workflow.mjs';

export class JsonSupportRepository extends JsonRepository {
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
    visible.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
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
