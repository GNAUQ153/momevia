import { randomUUID } from 'node:crypto';
import { localizedError } from '../../shared/http.mjs';
import { ADMIN_AUDIT_REASONS, requireAdminAuditReason, requireAdminPermission } from './policy.mjs';

const identifierPattern = /^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,99}$/;
const typePattern = /^[a-z][a-z0-9_]{0,39}$/;
const actionPattern = /^[a-z][a-z0-9_]{0,39}\.[a-z][a-z0-9_]{0,39}$/;
const timestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const statuses = new Set([
  'active', 'inactive', 'enabled', 'disabled', 'locked', 'unlocked', 'open', 'new', 'assigned',
  'pending', 'in_progress', 'reviewing', 'resolved', 'closed', 'reopened', 'completed',
  'rejected', 'cancelled', 'draft', 'published', 'hidden', 'retired', 'blocked', 'restored',
  'requested', 'approved', 'ready', 'archived', 'accepted', 'denied', 'awaiting_user',
]);
const enumeration = options => value => options.has(value);
const identifier = value => typeof value === 'string' && identifierPattern.test(value);
const counter = value => Number.isSafeInteger(value) && value >= 0;
const priceVnd = value => value === null || (counter(value) && value <= 999_999_999);
const nullableIdentifier = value => value === null || identifier(value);

const fields = {
  // Giữ 'creator' để đọc đúng nhật ký trước khi gỡ role Creator (migration 032).
  role: enumeration(new Set(['sender', 'creator', 'admin'])),
  status: enumeration(statuses),
  moderationStatus: enumeration(statuses),
  locked: value => typeof value === 'boolean',
  assigneeId: nullableIdentifier,
  revision: counter,
  publishedRevision: value => value === null || counter(value),
  priceVnd,
  publishedPriceVnd: priceVnd,
  revokedSessions: counter,
};

function projectState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return null;
  const pairs = Object.entries(fields).flatMap(([key, valid]) =>
    Object.hasOwn(state, key) && valid(state[key]) ? [[key, state[key]]] : []);
  return pairs.length ? Object.fromEntries(pairs) : null;
}

const invalidQuery = () => localizedError(400, 'errors.invalidText');

function checked(pattern, value, makeError = invalidQuery) {
  if (typeof value !== 'string' || !pattern.test(value)) throw makeError();
  return value;
}

function timestamp(input, daySuffix) {
  if (input === undefined || input === null || input === '') return undefined;
  const value = /^\d{4}-\d{2}-\d{2}$/.test(input) ? input + daySuffix : input;
  checked(timestampPattern, value);
  const instant = new Date(value);
  if (Number.isNaN(instant.valueOf()) || instant.toISOString().slice(0, 19) !== value.slice(0, 19))
    throw invalidQuery();
  return instant.toISOString();
}

export function auditQuery({ actorId, action, targetType, targetId, from, to, page = 1 } = {}) {
  if (!/^[1-9]\d*$/.test(page) || !Number.isSafeInteger(Number(page)))
    throw localizedError(400, 'errors.studio.invalidPage');
  const query = { page: Number(page), from: timestamp(from, 'T00:00:00.000Z'), to: timestamp(to, 'T23:59:59.999Z') };
  if (query.from && query.to && query.from > query.to) throw invalidQuery();
  for (const [key, value, pattern] of [
    ['actorId', actorId, identifierPattern], ['action', action, actionPattern],
    ['targetType', targetType, typePattern], ['targetId', targetId, identifierPattern],
  ]) {
    if (value !== undefined && value !== null && value !== '') query[key] = checked(pattern, value);
  }
  return query;
}

export function createAdminAuditEvent({ actor, action, targetType, targetId, reason, before, after }, { now = Date.now } = {}) {
  requireAdminPermission(actor, 'audit');
  const invalidEvent = () => localizedError(422, 'errors.invalidText');
  return {
    id: randomUUID(),
    actorId: checked(identifierPattern, actor.sub, invalidEvent),
    action: checked(actionPattern, action, invalidEvent),
    targetType: checked(typePattern, targetType, invalidEvent),
    targetId: checked(identifierPattern, targetId, invalidEvent),
    at: new Date(now()).toISOString(),
    reason: reason == null ? null : requireAdminAuditReason(reason),
    before: projectState(before),
    after: projectState(after),
  };
}

export function auditEventView({ id, actorId, action, targetType, targetId, at, reason, before, after }) {
  return { id, actorId, action, targetType, targetId, at,
    reason: ADMIN_AUDIT_REASONS.includes(reason) ? reason : null, before: projectState(before), after: projectState(after) };
}
