import { localizedError } from '../../shared/http.mjs';

export const ADMIN_PERMISSIONS = Object.freeze([
  'accounts', 'roles', 'content', 'publish', 'moderation', 'support', 'privacy', 'finance', 'audit', 'operations',
]);

export const ADMIN_AUDIT_REASONS = Object.freeze([
  'requested_by_user', 'policy_violation', 'security_review', 'operational_correction',
  'resolved', 'reopened', 'scheduled', 'other',
]);

export function requireAdminPermission(actor, permission) {
  if (!actor?.sub) throw localizedError(401, 'errors.unauthorized');
  if (actor.role !== 'admin' || !ADMIN_PERMISSIONS.includes(permission))
    throw localizedError(403, 'errors.forbidden');
  return actor;
}

export function requireAdminAuditReason(reason) {
  if (!ADMIN_AUDIT_REASONS.includes(reason)) throw localizedError(422, 'errors.invalidText');
  return reason;
}
