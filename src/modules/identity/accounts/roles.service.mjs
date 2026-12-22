import { localizedError } from '../../../shared/http.mjs';
import { accountRoles, accountView, isActiveAdmin } from '../sessions/account-policy.mjs';
import { accountAuditPatch, accountMutation, queryJsonAccounts, requireAccount, requireIdentityAdmin } from './admin-accounts.mjs';

const retentionMs = 90 * 24 * 60 * 60 * 1000;

export function validateRoleChange(userId, role) {
  if (typeof userId !== 'string' || !userId || userId.length > 100 || !accountRoles.includes(role))
    throw localizedError(400, 'errors.auth.invalidRole');
}

export function requireRemainingAdmin(currentRole, nextRole, hasOtherAdmin) {
  if (currentRole === 'admin' && nextRole !== 'admin' && !hasOtherAdmin)
    throw localizedError(409, 'errors.auth.lastAdmin');
}

export class RoleService {
  constructor(repository, now = Date.now) { this.repository = repository; this.now = now; }

  requireAdmin(actorId, actor) {
    // Nguồn quyết định là role hiện tại, không phải role cũ trong JWT/body.
    requireIdentityAdmin(this.repository.get(actorId), actor);
  }

  list(actorId) {
    this.requireAdmin(actorId);
    return this.repository.all();
  }

  change(actorId, userId, role, options) {
    return this.mutateAccount(actorId, userId, 'role', role, options).user;
  }

  accounts(actorId, query) {
    this.requireAdmin(actorId);
    return queryJsonAccounts(this.repository.all(), query);
  }

  account(actorId, userId) {
    this.requireAdmin(actorId);
    const user = requireAccount(this.repository.get(userId));
    return { account: accountView(user), roleHistory: this.retained(user).sort((a, b) => b.at.localeCompare(a.at)) };
  }

  mutateAccount(actorId, userId, action, value, { actor, reason = null } = {}) {
    // Rà soát và ghi cùng lượt đồng bộ của tiến trình sở hữu tệp JSON.
    this.requireAdmin(actorId, actor);
    if (action === 'role') validateRoleChange(userId, value);
    const user = requireAccount(this.repository.get(userId));
    const mutation = accountMutation(user, action, value, this.now);
    if (!mutation) return { changed: false, user };
    const { patch, eventAction } = mutation;
    const updated = { ...user, ...patch };
    if (isActiveAdmin(user) && !isActiveAdmin(updated)) {
      requireRemainingAdmin('admin', 'sender', this.repository.all().some(other => other.id !== userId && isActiveAdmin(other)));
    }
    if (action === 'role') {
      const at = new Date(this.now()).toISOString();
      patch.roleHistory = [...this.retained(user), { actorId, userId, fromRole: user.role, toRole: value, at, ...(reason ? { reason } : {}) }];
    }
    if (reason) Object.assign(patch, accountAuditPatch(actorId, user, updated, eventAction, reason, this.now));
    return { changed: true, user: this.repository.update(userId, patch) };
  }

  auditEvents() {
    return this.repository.all().flatMap(user => user.adminAccountEvents || []);
  }

  retained(user) {
    const cutoff = this.now() - retentionMs;
    return (user.roleHistory || []).filter(entry => Date.parse(entry.at) > cutoff);
  }

  history(actorId) {
    this.requireAdmin(actorId);
    return this.repository.all().flatMap(user => this.retained(user))
      .map(({ actorId, userId, fromRole, toRole, at }) => ({ actorId, userId, fromRole, toRole, at }))
      .sort((a, b) => b.at.localeCompare(a.at));
  }

  pruneHistory() {
    const users = this.repository.all();
    let changed = false;
    for (const user of users) {
      if (!user.roleHistory?.length) continue;
      const kept = this.retained(user);
      if (kept.length === user.roleHistory.length) continue;
      user.roleHistory = kept;
      changed = true;
    }
    if (changed) this.repository.write(users);
  }
}
