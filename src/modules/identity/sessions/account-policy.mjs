import { localizedError } from '../../../shared/http.mjs';
import { needsEmailVerification } from './pending-verification.mjs';

// Role Creator đã gỡ (migration 032 chuyển tài khoản creator về sender).
export const accountRoles = Object.freeze(['sender', 'admin']);
export const accountStates = Object.freeze(['active', 'pending_verification', 'locked']);
export const accountLocked = user => Boolean(user?.accountLockedAt);
export const credentialVersion = user => user.credentialVersion || 0;

export function accountStatus(user) {
  if (accountLocked(user)) return 'locked';
  return needsEmailVerification(user) ? 'pending_verification' : 'active';
}

export const isActiveAdmin = user => user?.role === 'admin' && accountStatus(user) === 'active';

export function assertSessionCandidate(supplied, current) {
  if (accountLocked(current) || accountLocked(supplied)) throw localizedError(403, 'errors.auth.accountLocked');
  if (!current || credentialVersion(current) !== credentialVersion(supplied)) throw localizedError(401, 'errors.unauthorized');
  if (needsEmailVerification(current)) throw localizedError(403, 'errors.auth.verifySignIn');
}

export function sessionMatchesUser(user, claims) {
  return user && accountStatus(user) === 'active' && credentialVersion(user) === (claims.cv || 0);
}

export function accountView(user) {
  const { id, name, email, provider, role, createdAt } = user;
  return { id, name, email: email ?? null, provider, role, createdAt,
    status: user.adminAccountStatus ?? accountStatus(user), lockedAt: user.accountLockedAt ?? null };
}
