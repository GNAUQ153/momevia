import { MySqlClient } from '../../../infrastructure/mysql/client.mjs';
import { localizedError } from '../../../shared/http.mjs';
import { validateRoleChange, requireRemainingAdmin } from './roles.service.mjs';
import { signSession, verifySession } from '../../../shared/security.mjs';
import { sessionRenewal } from '../sessions/sessions.service.mjs';
import { findRevocationTarget, inventoryResult, sessionInventoryLimit } from '../sessions/session-inventory.mjs';
import { accountView, assertSessionCandidate, isActiveAdmin, sessionMatchesUser } from '../sessions/account-policy.mjs';
import { accountAuditInput, accountMutation, requireAccount, requireIdentityAdmin } from './admin-accounts.mjs';
import { mysqlDate, mysqlTimestampToIso as fromMysqlDate } from '../../../infrastructure/mysql/datetime.mjs';

// Giữ đường dẫn import cũ cho các công cụ migration và consumer hiện có.
export { mysqlDate };
function payload(value) { return typeof value === 'string' ? JSON.parse(value) : (value || {}); }
function userFromRow(row) {
  if (!row) return null;
  return {
    ...payload(row.legacy_payload), id: row.id, provider: row.provider, providerId: row.provider_id,
    name: row.name, email: row.email, passwordHash: row.password_hash, avatar: row.avatar,
    role: row.role, createdAt: fromMysqlDate(row.created_at),
  };
}
function duplicated(error) {
  if (error?.code === 'ER_DUP_ENTRY') throw localizedError(409, 'errors.auth.duplicate');
  throw error;
}
export class MySqlUsersRepository {
  constructor(client = new MySqlClient()) { this.client = client; }
  async all() {
    const [rows] = await this.client.execute('SELECT * FROM users ORDER BY created_at, id');
    return rows.map(userFromRow);
  }
  async findByProvider(provider, providerId) {
    const [rows] = await this.client.execute('SELECT * FROM users WHERE provider=? AND provider_id=? LIMIT 1', [provider, String(providerId)]);
    return userFromRow(rows[0]);
  }
  async findAnyByEmail(email) {
    const [rows] = await this.client.execute('SELECT * FROM users WHERE LOWER(email)=? LIMIT 1', [email]);
    return userFromRow(rows[0]);
  }
  async findByEmail(email) {
    const [rows] = await this.client.execute(`SELECT * FROM users WHERE email_login=? AND provider='email' LIMIT 1`, [email]);
    return userFromRow(rows[0]);
  }
  async get(id) {
    const [rows] = await this.client.execute('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
    return userFromRow(rows[0]);
  }
  async insert(user) {
    try {
      await this.client.execute(`INSERT INTO users
        (id, provider, provider_id, name, email, password_hash, avatar, role, created_at, legacy_payload)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [user.id, user.provider, user.providerId, user.name, user.email || null,
        user.passwordHash || null, user.avatar || null, user.role, mysqlDate(user.createdAt), JSON.stringify(user)]);
      return user;
    } catch (error) { duplicated(error); }
  }
  async update(id, patch) {
    return this.mutate(id, () => patch);
  }
  async mutate(id, update, { session = null } = {}) {
    try {
      return await this.client.withTransaction(async tx => {
        const [rows] = await tx.execute('SELECT * FROM users WHERE id = ? FOR UPDATE', [id]);
        if (!rows.length) return null;
        const current = userFromRow(rows[0]);
        if (session) {
          if (session.sub !== id || !sessionMatchesUser(current, session))
            throw localizedError(401, 'errors.unauthorized');
          // Khóa theo cùng thứ tự với revokeOne/revokeOthers: user rồi session.
          const [active] = await tx.execute(`SELECT id FROM sessions
            WHERE id=? AND user_id=? AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE`, [session.jti, id]);
          if (!active.length || session.exp <= Date.now() / 1000)
            throw localizedError(401, 'errors.unauthorized');
        }
        const patch = update(current);
        if (!patch) return current;
        const user = { ...current, ...patch, id };
        await tx.execute(`UPDATE users SET provider=?, provider_id=?, name=?, email=?, password_hash=?, avatar=?,
          role=?, legacy_payload=? WHERE id=?`,
        [user.provider, user.providerId, user.name, user.email || null, user.passwordHash || null,
          user.avatar || null, user.role, JSON.stringify(user), id]);
        return user;
      });
    } catch (error) { duplicated(error); }
  }
}

// JWT signature is not sufficient: every request verifies jti against the database.
export class MySqlSessionStore {
  constructor(client, users, secret) { Object.assign(this, { client, users, secret }); }
  async create(user) {
    assertSessionCandidate(user, await this.users.get(user.id));
    const token = signSession(user, this.secret);
    const claims = verifySession(token, this.secret);
    await this.client.execute('DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP(3)');
    await this.client.execute('INSERT INTO sessions (id, user_id, expires_at, credential_version, issued_at) VALUES (?, ?, ?, ?, ?)',
      [claims.jti, user.id, mysqlDate(new Date(claims.exp * 1000).toISOString()), claims.cv, mysqlDate(new Date().toISOString())]);
    return token;
  }
  async find(token) {
    const claims = verifySession(token, this.secret);
    if (!claims) return null;
    const [rows] = await this.client.execute(`SELECT id FROM sessions
      WHERE id=? AND user_id=? AND expires_at > UTC_TIMESTAMP(3) LIMIT 1`, [claims.jti, claims.sub]);
    if (!rows.length) return null;
    const user = await this.users.get(claims.sub);
    return sessionMatchesUser(user, claims)
      ? { ...claims, role: user.role, name: user.name } : null;
  }
  // Recheck the same principal inside the caller's transaction without borrowing another connection.
  async accountInTransaction(token, tx) {
    const claims = verifySession(token, this.secret);
    if (!claims) return null;
    const [[row]] = await tx.execute('SELECT * FROM users WHERE id=? FOR SHARE', [claims.sub]);
    const user = userFromRow(row);
    if (!sessionMatchesUser(user, claims)) return null;
    const [sessions] = await tx.execute(`SELECT id FROM sessions WHERE id=? AND user_id=?
      AND expires_at > UTC_TIMESTAMP(3) FOR SHARE`, [claims.jti, claims.sub]);
    return sessions.length ? user : null;
  }
  async renew(token, expectedUserId) {
    const claims = verifySession(token, this.secret);
    if (!claims || claims.sub !== expectedUserId) return null;
    return this.client.withTransaction(async tx => {
      const [users] = await tx.execute('SELECT * FROM users WHERE id = ? FOR UPDATE', [claims.sub]);
      const [rows] = await tx.execute(`SELECT expires_at FROM sessions
        WHERE id=? AND user_id=? AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE`, [claims.jti, claims.sub]);
      if (!rows.length) return null;
      const storedExp = Math.floor(Date.parse(fromMysqlDate(rows[0].expires_at)) / 1000);
      const result = sessionRenewal(userFromRow(users[0]), claims, storedExp, this.secret);
      if (result && result.exp > storedExp) {
        const [update] = await tx.execute(`UPDATE sessions SET expires_at=?
          WHERE id=? AND user_id=? AND expires_at > UTC_TIMESTAMP(3)`,
        [mysqlDate(result.exp * 1000), claims.jti, claims.sub]);
        if (update.affectedRows !== 1) return null;
      }
      return result;
    });
  }
  async mutateAuthenticated(token, update) {
    const claims = verifySession(token, this.secret);
    if (!claims) throw localizedError(401, 'errors.unauthorized');
    const result = await this.users.mutate(claims.sub, update, { session: claims });
    if (!result) throw localizedError(401, 'errors.unauthorized');
    return result;
  }
  // Khóa hàng tài khoản để hai thao tác đồng thời không thu hồi chéo phiên đang dùng.
  async revokeOthers(token) {
    const claims = verifySession(token, this.secret);
    if (!claims) return false;
    return this.client.withTransaction(async tx => {
      const [users] = await tx.execute('SELECT * FROM users WHERE id = ? FOR UPDATE', [claims.sub]);
      const user = userFromRow(users[0]);
      if (!sessionMatchesUser(user, claims)) return false;
      const [rows] = await tx.execute(`SELECT id FROM sessions
        WHERE id=? AND user_id=? AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE`, [claims.jti, claims.sub]);
      if (!rows.length || claims.exp <= Date.now() / 1000) return false;
      await tx.execute('DELETE FROM sessions WHERE user_id=? AND id<>?', [claims.sub, claims.jti]);
      return true;
    });
  }
  async listActive(token) {
    const claims = await this.find(token);
    if (!claims) return null;
    const [rows] = await this.client.execute(`SELECT id, issued_at, expires_at FROM sessions
      WHERE user_id=? AND expires_at > UTC_TIMESTAMP(3) AND (id=? OR credential_version=?)
      ORDER BY (id=?) DESC, expires_at DESC, id LIMIT ?`,
    [claims.sub, claims.jti, claims.cv || 0, claims.jti, sessionInventoryLimit + 1]);
    const [counts] = await this.client.execute(`SELECT COUNT(*) AS total FROM sessions
      WHERE user_id=? AND expires_at > UTC_TIMESTAMP(3) AND credential_version IS NULL AND id<>?`, [claims.sub, claims.jti]);
    return inventoryResult(rows.map(row => ({ id: row.id, issuedAt: row.issued_at == null ? null : fromMysqlDate(row.issued_at),
      expiresAt: fromMysqlDate(row.expires_at) })), claims, Number(counts[0].total), this.secret);
  }
  async revokeOne(token, ref) {
    const claims = verifySession(token, this.secret);
    if (!claims) return null;
    return this.client.withTransaction(async tx => {
      const [users] = await tx.execute('SELECT * FROM users WHERE id = ? FOR UPDATE', [claims.sub]);
      const user = userFromRow(users[0]);
      if (!sessionMatchesUser(user, claims)) return null;
      const [current] = await tx.execute(`SELECT id FROM sessions
        WHERE id=? AND user_id=? AND expires_at > UTC_TIMESTAMP(3) FOR UPDATE`, [claims.jti, claims.sub]);
      if (!current.length || claims.exp <= Date.now() / 1000) return null;
      const [rows] = await tx.execute(`SELECT id FROM sessions
        WHERE user_id=? AND id<>? AND credential_version=? AND expires_at > UTC_TIMESTAMP(3)
        ORDER BY expires_at DESC, id LIMIT ? FOR UPDATE`, [claims.sub, claims.jti, claims.cv || 0, sessionInventoryLimit - 1]);
      const target = findRevocationTarget(rows, claims, ref, this.secret);
      if (!target) return false;
      if (claims.exp <= Date.now() / 1000) return null;
      const [result] = await tx.execute(`DELETE FROM sessions WHERE id=? AND user_id=? AND id<>?
        AND credential_version=? AND expires_at > UTC_TIMESTAMP(3)`, [target.id, claims.sub, claims.jti, claims.cv || 0]);
      return result.affectedRows === 1;
    });
  }
  async revoke(token) {
    const claims = verifySession(token, this.secret);
    if (claims) await this.client.execute('DELETE FROM sessions WHERE id=? AND user_id=?', [claims.jti, claims.sub]);
  }
}

export class MySqlRoleService {
  constructor(users, { audit } = {}) { Object.assign(this, { users, audit }); }
  async requireAdmin(actorId) {
    requireIdentityAdmin(await this.users.get(actorId));
  }
  async list(actorId) { await this.requireAdmin(actorId); return this.users.all(); }
  async change(actorId, userId, role, options) {
    return (await this.mutateAccount(actorId, userId, 'role', role, options)).user;
  }
  async assertAccountStorage() {
    if (this.accountsAvailable) return;
    const [rows] = await this.users.client.execute('SELECT version FROM schema_migrations WHERE version=?', ['026_admin_account_state']);
    if (!rows.length) throw localizedError(503, 'errors.auth.accountStorageUnavailable');
    this.accountsAvailable = true;
  }
  async accounts(actorId, { q, role, status, page, pageSize }) {
    await this.requireAdmin(actorId);
    await this.assertAccountStorage();
    const filters = [], params = [];
    if (q) {
      const needle = `%${q.replace(/[=%_]/g, '=$&')}%`;
      filters.push("(name LIKE ? ESCAPE '=' OR email LIKE ? ESCAPE '=')");
      params.push(needle, needle);
    }
    if (role) { filters.push('role=?'); params.push(role); }
    if (status) { filters.push('admin_account_status=?'); params.push(status); }
    const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    return this.users.client.withTransaction(async tx => {
      const [[{ total }]] = await tx.execute(`SELECT COUNT(*) AS total FROM users ${where}`, params);
      const [rows] = await tx.execute(`SELECT id,name,email,provider,role,created_at,admin_account_status,
        CASE WHEN admin_account_status='locked' THEN JSON_UNQUOTE(JSON_EXTRACT(legacy_payload,'$.accountLockedAt')) END AS locked_at
        FROM users ${where} ORDER BY created_at DESC,id LIMIT ? OFFSET ?`, [...params, pageSize, (page - 1) * pageSize]);
      return { accounts: rows.map(row => accountView({ ...row, createdAt: fromMysqlDate(row.created_at),
        adminAccountStatus: row.admin_account_status, accountLockedAt: row.locked_at })), page, pageSize, total: Number(total) };
    });
  }
  async account(actorId, userId) {
    await this.requireAdmin(actorId);
    await this.assertAccountStorage();
    const account = accountView(requireAccount(await this.users.get(userId)));
    const [rows] = await this.users.client.execute(`SELECT actor_id AS actorId,target_id AS userId,
      from_role AS fromRole,to_role AS toRole,changed_at AS at,reason_code AS reason FROM identity_role_audit
      WHERE target_id=? AND changed_at > UTC_TIMESTAMP(3) - INTERVAL 90 DAY ORDER BY changed_at DESC,id DESC`, [userId]);
    return { account, roleHistory: rows.map(row => ({ ...row, at: fromMysqlDate(row.at) })) };
  }
  async mutateAccount(actorId, userId, action, value, { actor, reason = null } = {}) {
    if (reason) await this.assertAccountStorage();
    return this.users.client.withTransaction(async tx => {
      const [guard] = await tx.execute('SELECT id FROM identity_role_guard WHERE id=1 FOR UPDATE');
      if (!guard.length) throw new Error('Missing identity role guard');
      const [actors] = await tx.execute('SELECT * FROM users WHERE id=? FOR UPDATE', [actorId]);
      const actingUser = userFromRow(actors[0]);
      requireIdentityAdmin(actingUser, actor);
      if (action === 'role') validateRoleChange(userId, value);
      const [targets] = actorId === userId ? [actors] : await tx.execute('SELECT * FROM users WHERE id=? FOR UPDATE', [userId]);
      const user = requireAccount(userFromRow(targets[0]));
      const mutation = accountMutation(user, action, value, Date.now);
      if (!mutation) return { changed: false, user };
      const { patch, eventAction } = mutation;
      const updated = { ...user, ...patch };
      if (isActiveAdmin(user) && !isActiveAdmin(updated)) {
        const [others] = await tx.execute("SELECT * FROM users WHERE role='admin' AND id<>? FOR UPDATE", [userId]);
        requireRemainingAdmin('admin', 'sender', others.some(row => isActiveAdmin(userFromRow(row))));
      }
      if (action === 'role') {
        await tx.execute("UPDATE users SET role=?, legacy_payload=JSON_SET(legacy_payload, '$.role', ?) WHERE id=?", [value, value, userId]);
        if (reason) {
          await tx.execute(`INSERT INTO identity_role_audit(actor_id,target_id,from_role,to_role,reason_code,changed_at)
            VALUES (?,?,?,?,?,UTC_TIMESTAMP(3))`, [actorId, userId, user.role, value, reason]);
        } else {
          await tx.execute(`INSERT INTO identity_role_audit(actor_id,target_id,from_role,to_role,changed_at)
            VALUES (?,?,?,?,UTC_TIMESTAMP(3))`, [actorId, userId, user.role, value]);
        }
      } else {
        await tx.execute('UPDATE users SET legacy_payload=? WHERE id=?', [JSON.stringify(updated), userId]);
      }
      if (reason) await this.audit.record(accountAuditInput(actorId, user, updated, eventAction, reason), { connection: tx });
      return { changed: true, user: updated };
    });
  }
  async history(actorId) {
    await this.requireAdmin(actorId);
    const [rows] = await this.users.client.execute(`SELECT actor_id AS actorId,target_id AS userId,
      from_role AS fromRole,to_role AS toRole,changed_at AS at FROM identity_role_audit
      WHERE changed_at > UTC_TIMESTAMP(3) - INTERVAL 90 DAY
      AND EXISTS (SELECT 1 FROM users WHERE id=? AND role='admin') ORDER BY changed_at DESC,id DESC`, [actorId]);
    return rows.map(row => ({ ...row, at: fromMysqlDate(row.at) }));
  }
  async pruneHistory() {
    await this.users.client.execute('DELETE FROM identity_role_audit WHERE changed_at <= UTC_TIMESTAMP(3) - INTERVAL 90 DAY');
  }
}
