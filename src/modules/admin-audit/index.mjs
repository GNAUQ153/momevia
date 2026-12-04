import path from 'node:path';
import { JsonRepository } from '../../shared/storage.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { localizedError, sendJson } from '../../shared/http.mjs';
import { pageStudioItems, sqlStudioPage } from '../../shared/studio-page.mjs';
import { auditEventView, auditQuery, createAdminAuditEvent } from './event.mjs';
import { ADMIN_AUDIT_REASONS, ADMIN_PERMISSIONS, requireAdminPermission } from './policy.mjs';

export { createAdminAuditEvent } from './event.mjs';
export { ADMIN_AUDIT_REASONS, ADMIN_PERMISSIONS, requireAdminAuditReason, requireAdminPermission } from './policy.mjs';

const migration = '024_admin_audit';
const sqlFields = { actorId: 'actor_id', action: 'action', targetType: 'target_type', targetId: 'target_id' };
const sqlDate = iso => iso.slice(0, -1).replace('T', ' ');
const jsonValue = value => typeof value === 'string' ? JSON.parse(value) : value;
const migrationRequired = () => Object.assign(localizedError(503, 'errors.server'), { code: 'ADMIN_AUDIT_MIGRATION_REQUIRED' });

function mysqlPage(client, query, additional) {
  const where = ['1=1'];
  const values = [];
  const fields = 'id,actor_id,action,target_type,target_id,created_at,reason,before_state,after_state';
  const source = additional.length ? `(SELECT ${fields} FROM admin_audit_events
    UNION ALL SELECT ${fields} FROM JSON_TABLE(?, '$[*]' COLUMNS (
      id CHAR(36) PATH '$.id', actor_id VARCHAR(100) PATH '$.actorId', action VARCHAR(81) PATH '$.action',
      target_type VARCHAR(40) PATH '$.targetType', target_id VARCHAR(100) PATH '$.targetId',
      created_at DATETIME(3) PATH '$.at', reason VARCHAR(40) PATH '$.reason',
      before_state JSON PATH '$.before', after_state JSON PATH '$.after'
    )) AS extra) AS all_events` : 'admin_audit_events';
  if (additional.length) values.push(JSON.stringify(additional.map(row => ({ ...row, at: sqlDate(row.at) }))));
  for (const [key, column] of Object.entries(sqlFields)) {
    if (query[key]) {
      where.push(column + '=?');
      values.push(query[key]);
    }
  }
  for (const [key, comparison] of [['from', '>='], ['to', '<=']]) {
    if (query[key]) {
      where.push('created_at' + comparison + '?');
      values.push(sqlDate(query[key]));
    }
  }
  return sqlStudioPage(client, {
    page: query.page,
    select: 'id,actor_id AS actorId,action,target_type AS targetType,target_id AS targetId,created_at AS at,reason,before_state AS `before`,after_state AS `after`',
    scope: 'FROM ' + source + ' WHERE ' + where.join(' AND '),
    values, order: 'created_at DESC,id DESC',
  });
}

function mysqlView(row) {
  const at = row.at instanceof Date ? row.at : new Date(row.at.replace(' ', 'T') + 'Z');
  return auditEventView({ ...row, at: at.toISOString(), before: jsonValue(row.before), after: jsonValue(row.after) });
}

export function createAdminAudit({ mysqlClient, mode = 'json', filepath = dataPath('admin', 'audit.json'), now = Date.now } = {}) {
  if (!['json', 'mysql'].includes(mode) || (mode === 'mysql' && !mysqlClient))
    throw new TypeError('Invalid Admin audit storage');
  const sources = [];
  let repository;
  let available = mode === 'json';
  const json = () => repository ??= new JsonRepository(path.resolve(filepath));
  const storage = () => ({ mode, available, migrationRequired: available ? null : migration });

  return {
    storage,
    addSource(source) { sources.push(source); },
    async ready() {
      if (mode === 'mysql' && !available) {
        const [rows] = await mysqlClient.execute("SELECT version FROM schema_migrations WHERE version=?", [migration]);
        available = rows.length > 0;
      }
      return storage();
    },
    async record(input, { connection } = {}) {
      const event = createAdminAuditEvent(input, { now });
      if (mode === 'mysql') {
        if (connection && !available) {
          const [rows] = await connection.execute('SELECT version FROM schema_migrations WHERE version=?', [migration]);
          if (!rows.length) throw migrationRequired();
          available = true;
        } else if (!(await this.ready()).available) {
          throw migrationRequired();
        }
        await (connection ?? mysqlClient).execute(
          'INSERT INTO admin_audit_events(id,actor_id,action,target_type,target_id,created_at,reason,before_state,after_state) VALUES (?,?,?,?,?,?,?,?,?)',
          [event.id, event.actorId, event.action, event.targetType, event.targetId, sqlDate(event.at), event.reason,
            event.before === null ? null : JSON.stringify(event.before), event.after === null ? null : JSON.stringify(event.after)],
        );
      } else {
        json().insert(event);
      }
      return event;
    },
    async query(filters) {
      const query = auditQuery(filters);
      await this.ready();
      const sourceEvents = await Promise.all(sources.map(source => source()));
      const ownEvents = mode === 'json' ? json().all() : [];
      const known = new Map([...ownEvents, ...sourceEvents.flat()].map(row => [row.id, row]));
      const matches = [...known.values()].filter(row =>
        Object.keys(sqlFields).every(key => !query[key] || row[key] === query[key]) &&
        (!query.from || row.at >= query.from) && (!query.to || row.at <= query.to))
        .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
      if (mode === 'mysql' && available) {
        const { items, pagination } = await mysqlPage(mysqlClient, query, matches.map(auditEventView));
        return { items: items.map(mysqlView), pagination, storage: storage() };
      }
      const { items, pagination } = pageStudioItems(matches, { page: query.page, terms: [] });
      return { items: items.map(auditEventView), pagination, storage: storage() };
    },
  };
}

export function registerAdminAuditRoutes(router, { audit, resolveUser }) {
  router.on('GET', '/admin/audit', async ({ req, res, url }) => {
    requireAdminPermission(await resolveUser(req), 'audit');
    sendJson(res, 200, await audit.query(Object.fromEntries(url.searchParams)));
  });
  router.on('GET', '/admin/capabilities', async ({ req, res }) => {
    requireAdminPermission(await resolveUser(req), 'audit');
    sendJson(res, 200, { permissions: ADMIN_PERMISSIONS, audit: await audit.ready(), auditReasonCodes: ADMIN_AUDIT_REASONS });
  });
}
