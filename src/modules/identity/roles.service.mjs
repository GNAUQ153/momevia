import { localizedError } from '../../shared/http.mjs';

const roles = new Set(['sender', 'creator', 'admin']);
const retentionMs = 90 * 24 * 60 * 60 * 1000;

export function validateRoleChange(userId, role) {
  if (typeof userId !== 'string' || !userId || userId.length > 100 || !roles.has(role))
    throw localizedError(400, 'errors.auth.invalidRole');
}

export function requireRemainingAdmin(currentRole, nextRole, hasOtherAdmin) {
  if (currentRole === 'admin' && nextRole !== 'admin' && !hasOtherAdmin)
    throw localizedError(409, 'errors.auth.lastAdmin');
}

export class RoleService {
  constructor(repository, now = Date.now) { this.repository = repository; this.now = now; }

  requireAdmin(actorId) {
    // Nguồn quyết định là role hiện tại, không phải role cũ trong JWT/body.
    if (this.repository.get(actorId)?.role !== 'admin') {
      throw localizedError(403, 'errors.auth.adminRole');
    }
  }

  list(actorId) {
    this.requireAdmin(actorId);
    return this.repository.all();
  }

  change(actorId, userId, role) {
    this.requireAdmin(actorId);
    validateRoleChange(userId, role);
    const user = this.repository.get(userId);
    if (!user) throw localizedError(404, 'errors.auth.noAccount');
    if (user.role === role) return user;
    requireRemainingAdmin(user.role, role, user.role !== 'admin' || this.repository.all().some(other => other.id !== userId && other.role === 'admin'));
    const at = new Date(this.now()).toISOString();
    const roleHistory = this.retained(user);
    roleHistory.push({ actorId, userId, fromRole: user.role, toRole: role, at });
    return this.repository.update(userId, { role, roleHistory });
  }

  retained(user) {
    const cutoff = this.now() - retentionMs;
    return (user.roleHistory || []).filter(entry => Date.parse(entry.at) > cutoff);
  }

  history(actorId) {
    this.requireAdmin(actorId);
    return this.repository.all().flatMap(user => this.retained(user)).sort((a, b) => b.at.localeCompare(a.at));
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
