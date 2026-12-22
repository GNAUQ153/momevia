import { localizedError, parseJson, sendJson } from '../../../shared/http.mjs';
import { sessionToken } from '../../../shared/security.mjs';
import { ADMIN_AUDIT_REASONS, createAdminAuditEvent, requireAdminAuditReason, requireAdminPermission } from '../../admin-audit/index.mjs';
import { accountLocked, accountRoles, accountStates, accountStatus, accountView, credentialVersion, isActiveAdmin } from '../sessions/account-policy.mjs';
import { clearRecoveryChallenges } from '../recovery.service.mjs';

const invalid = () => localizedError(400, 'errors.validation');
const missing = () => localizedError(404, 'errors.auth.noAccount');

export function requireIdentityAdmin(user, actor) {
  if (!isActiveAdmin(user)) throw localizedError(403, 'errors.auth.adminRole');
  if (actor && (actor.sub !== user.id || (actor.cv || 0) !== credentialVersion(user))) {
    throw localizedError(401, 'errors.unauthorized');
  }
}

export function accountMutation(user, action, value, now) {
  if (action === 'role') {
    if (!accountRoles.includes(value)) throw localizedError(400, 'errors.auth.invalidRole');
    return user.role === value ? null : { patch: { role: value }, eventAction: 'account.role_changed' };
  }
  if (action === 'status') {
    if (typeof value !== 'boolean') throw invalid();
    if (value === accountLocked(user)) return null;
    return {
      patch: value ? { accountLockedAt: new Date(now()).toISOString(),
        credentialVersion: credentialVersion(user) + 1, ...clearRecoveryChallenges } : { accountLockedAt: null },
      eventAction: value ? 'account.locked' : 'account.unlocked',
    };
  }
  if (action === 'revoke-sessions') {
    return { patch: { credentialVersion: credentialVersion(user) + 1, ...clearRecoveryChallenges },
      eventAction: 'account.sessions_revoked' };
  }
  throw invalid();
}

export function accountAuditInput(actorId, before, after, eventAction, reason) {
  const auditState = user => ({ role: user.role, locked: accountLocked(user),
    status: accountStatus(user) === 'pending_verification' ? 'pending' : accountStatus(user) });
  return { actor: { sub: actorId, role: 'admin' }, action: eventAction, targetType: 'account', targetId: before.id, reason,
    before: auditState(before), after: auditState(after) };
}

export function accountAuditPatch(actorId, before, after, eventAction, reason, now) {
  const event = createAdminAuditEvent(accountAuditInput(actorId, before, after, eventAction, reason), { now });
  return { adminAccountEvents: [...(before.adminAccountEvents || []), event] };
}

function pageNumber(value, fallback, max) {
  if (value === null) return fallback;
  if (!/^\d{1,7}$/.test(value) || Number(value) < 1 || Number(value) > max) throw invalid();
  return Number(value);
}

function accountQuery(parameters) {
  const q = (parameters.get('q') || '').trim();
  const role = parameters.get('role') || '';
  const status = parameters.get('status') || '';
  if (q.length > 120 || (role && !accountRoles.includes(role)) || (status && !accountStates.includes(status))) throw invalid();
  return { q, role, status, page: pageNumber(parameters.get('page'), 1, 1_000_000),
    pageSize: pageNumber(parameters.get('pageSize'), 25, 100) };
}

const searchKey = value => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replaceAll('đ', 'd');

export function queryJsonAccounts(users, { q, role, status, page, pageSize }) {
  const needle = searchKey(q);
  const rows = users.filter(user => (!role || user.role === role) && (!status || accountStatus(user) === status) &&
    (!needle || searchKey(user.name).includes(needle) || searchKey(user.email).includes(needle)));
  rows.sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')) || a.id.localeCompare(b.id));
  return { accounts: rows.slice((page - 1) * pageSize, page * pageSize).map(accountView), page, pageSize, total: rows.length };
}

export function requireAccount(user) {
  if (!user) throw missing();
  return user;
}

export function registerAdminAccountRoutes(router, { roles, sessions }) {
  async function admin(req, permission) {
    const actor = await sessions.find(sessionToken(req));
    if (!actor) throw localizedError(401, 'errors.unauthorized');
    requireAdminPermission(actor, permission);
    return actor;
  }
  router.on('GET', '/admin/accounts', async ({ req, res, url }) => {
    const actor = await admin(req, 'accounts');
    sendJson(res, 200, await roles.accounts(actor.sub, accountQuery(url.searchParams)));
  });
  router.on('GET', '/admin/accounts/:id', async ({ req, res, params }) => {
    const actor = await admin(req, 'accounts');
    sendJson(res, 200, { ...await roles.account(actor.sub, params.id), reasons: ADMIN_AUDIT_REASONS });
  });
  for (const action of ['role', 'status', 'revoke-sessions']) {
    router.on('POST', `/admin/accounts/:id/${action}`, async ({ req, res, params }) => {
      const actor = await admin(req, action === 'role' ? 'roles' : 'accounts');
      const body = await parseJson(req, 4096);
      const reason = requireAdminAuditReason(body.reason);
      const value = action === 'role' ? body.role : body.locked;
      const { changed, user } = await roles.mutateAccount(actor.sub, params.id, action, value, { actor, reason });
      sendJson(res, 200, { changed, account: accountView(user) });
    });
  }
}
