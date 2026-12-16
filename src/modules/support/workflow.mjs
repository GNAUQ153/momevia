import { localizedError } from '../../shared/http.mjs';
import { sanitizeText } from '../../shared/security.mjs';
import { studioQuery } from '../../shared/studio-page.mjs';
import { createAdminAuditEvent, requireAdminAuditReason, requireAdminPermission } from '../admin-audit/index.mjs';
import { privacyTopics } from '../../../web/js/shared/privacy-requests.js';

const categories = ['support', 'privacy', 'reports'];
const states = ['new', 'in_progress', 'resolved'];
const workflowActions = {
  claim: 'claimed',
  assign: 'assigned',
  record: 'result_recorded',
  resolve: 'resolved',
  reopen: 'reopened',
};
const requiredReasons = ['assign', 'reopen'];

export function workCategory(ticket) {
  if (privacyTopics.includes(ticket.topic)) return 'privacy';
  return ticket.reportKind ? 'reports' : 'support';
}

export function requireWorkAccess(actor, category) {
  return requireAdminPermission(actor, category === 'privacy' ? 'privacy' : 'support');
}

function createdBoundary(parameters, field, time) {
  const date = parameters.get(field) || '';
  if (!date) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.slice(0, 4) < '1000')
    throw localizedError(400, 'errors.validation');
  const instant = new Date(date + time);
  if (!Number.isFinite(instant.valueOf()) || instant.toISOString().slice(0, 10) !== date)
    throw localizedError(400, 'errors.validation');
  return instant.toISOString();
}

export function workQuery(url, actorId) {
  const category = url.searchParams.get('category') || 'support';
  const status = url.searchParams.get('status') || '';
  const assignment = url.searchParams.get('assignment') || '';
  if (!categories.includes(category) || (status && !states.includes(status))
    || (assignment && !['unassigned', 'me'].includes(assignment)))
    throw localizedError(400, 'errors.validation');
  const from = createdBoundary(url.searchParams, 'from', 'T00:00:00.000Z');
  const to = createdBoundary(url.searchParams, 'to', 'T23:59:59.999Z');
  if (from && to && from > to) throw localizedError(400, 'errors.validation');
  return { ...studioQuery(url), category, status, from, to, assignment,
    assignedTo: assignment === 'me' ? actorId : null };
}

export function workSummary(ticket) {
  const { id, code, topic, name, status, createdAt, reportKind } = ticket;
  return { id, code, topic, name, status, createdAt, reportKind: reportKind || null,
    lastAuthor: ticket.lastAuthor || ticket.messages?.at(-1)?.author || null,
    assignedTo: ticket.assignedTo || null, revision: ticket.workflowRevision || 0,
    updatedAt: ticket.updatedAt || createdAt };
}

export function workDetail(ticket, history) {
  const { userId, email, message, resolution, reportTarget } = ticket;
  return { ...workSummary(ticket), userId, email, message, resolution: resolution || null,
    reportTarget: reportTarget || null, category: workCategory(ticket), history };
}

export function checkedWorkflow(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.hasOwn(workflowActions, data.action))
    throw localizedError(400, 'errors.validation');
  const { action, expectedRevision, assigneeId } = data;
  if ((!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision > 4_294_967_295)
    || (action === 'assign' && (typeof assigneeId !== 'string' || assigneeId.length > 100)))
    throw localizedError(400, 'errors.validation');
  const reason = requiredReasons.includes(action) || data.reason ? requireAdminAuditReason(data.reason)
    : action === 'resolve' ? 'resolved' : null;
  const resolution = ['record', 'resolve'].includes(action) ? sanitizeText(data.resolution, 500) : null;
  if (['record', 'resolve'].includes(action) && !resolution)
    throw localizedError(422, 'errors.support.requireResolution');
  return { action, expectedRevision, assigneeId, reason, resolution };
}

export function legacyWorkInput(actor, ticket, data) {
  const claim = data?.action === 'claim' && ticket.status === 'new';
  const resolve = data?.action === 'resolve' && ticket.status === 'in_progress' && ticket.assignedTo === actor.sub;
  if (!claim && !resolve) throw localizedError(409, 'errors.support.inProgress');
  const resolution = claim ? null : sanitizeText(data.resolution, 500);
  if (resolve && !resolution) throw localizedError(422, 'errors.support.requireResolution');
  return { action: data.action, resolution, reason: resolve ? 'resolved' : null };
}

export function workUpdate(actor, ticket, input) {
  const { action, expectedRevision, assigneeId, resolution, reason } = input;
  const category = workCategory(ticket);
  requireWorkAccess(actor, category);
  const currentRevision = ticket.workflowRevision || 0;
  if (expectedRevision !== undefined && expectedRevision !== currentRevision)
    throw localizedError(409, 'errors.support.stale');
  switch (action) {
    case 'claim':
      if (ticket.status !== 'new') throw localizedError(409, 'errors.support.inProgress');
      break;
    case 'assign':
      if (ticket.status === 'resolved' || ticket.assignedTo === assigneeId)
        throw localizedError(409, 'errors.support.inProgress');
      break;
    case 'reopen':
      if (ticket.status !== 'resolved') throw localizedError(409, 'errors.support.inProgress');
      break;
    default:
      if (ticket.status !== 'in_progress' || actor.sub !== ticket.assignedTo)
        throw localizedError(409, 'errors.support.inProgress');
  }
  if (currentRevision === 4_294_967_295) throw localizedError(409, 'errors.support.stale');
  const patch = {
    assignedTo: action === 'assign' ? assigneeId : actor.sub,
    status: action === 'resolve' ? 'resolved' : 'in_progress',
    resolution: ['record', 'resolve'].includes(action) ? resolution : ticket.resolution || null,
    workflowRevision: currentRevision + 1,
  };
  const event = {
    actor, action: `${category === 'privacy' ? 'privacy' : 'support'}.${workflowActions[action]}`,
    targetType: category === 'privacy' ? 'privacy_request' : 'support_ticket',
    targetId: ticket.id, reason,
    before: { status: ticket.status, assigneeId: ticket.assignedTo || null, revision: currentRevision },
    after: { status: patch.status, assigneeId: patch.assignedTo, revision: patch.workflowRevision },
  };
  const historyEvent = createAdminAuditEvent(event);
  return { patch: { ...patch, updatedAt: historyEvent.at }, event, historyEvent };
}
