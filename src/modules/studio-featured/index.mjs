import { randomUUID } from 'node:crypto';
import { JsonRepository } from '../../shared/storage.mjs';
import { dataPath } from '../../shared/paths.mjs';
import { localizedError, parseJson, sendJson } from '../../shared/http.mjs';
import { serverText } from '../../shared/locale.mjs';
import { pageStudioItems, sqlStudioPage, studioQuery } from '../../shared/studio-page.mjs';
import { mysqlDate, mysqlTimestampToIso } from '../../infrastructure/mysql/datetime.mjs';
import { createAdminAuditEvent, requireAdminAuditReason, requireAdminPermission } from '../admin-audit/index.mjs';

const migration = '030_studio_featured';
const locations = ['home', 'explore'];
const occasions = ['general', 'birthday', 'wedding', 'graduation', 'meetup', 'christmas'];
const timeZones = ['Asia/Ho_Chi_Minh', 'UTC'];
const idPattern = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const columns = `id,location,set_id AS setId,occasion_key AS occasion,position,
  starts_at AS startsAt,ends_at AS endsAt,time_zone AS timeZone,enabled,revision,updated_at AS updatedAt`;
const invalid = () => localizedError(422, 'errors.validation');
const conflict = () => localizedError(409, 'admin.featured.conflict');
const state = row => row ? { status: row.enabled ? 'active' : 'draft', revision: row.revision } : null;

function requiredLocation(value) {
  if (!locations.includes(value)) throw invalid();
  return value;
}

function instant(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)) throw invalid();
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value || value < '1000-01-01T00:00:00.000Z') throw invalid();
  return value;
}

function placement(body) {
  const { setId, occasion, position, timeZone, enabled, expectedRevision } = body;
  const location = requiredLocation(body.location);
  const startsAt = instant(body.startsAt);
  const endsAt = instant(body.endsAt);
  if (typeof setId !== 'string' || !idPattern.test(setId) || !occasions.includes(occasion) || !timeZones.includes(timeZone) ||
    typeof enabled !== 'boolean' || !Number.isInteger(position) || position < 1 || position > 100 ||
    !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= 2 ** 32 - 1 || startsAt >= endsAt) throw invalid();
  return { setId, occasion, position, timeZone, enabled, location, startsAt, endsAt };
}

function sqlView(row) {
  return row && { ...row, enabled: Boolean(row.enabled), startsAt: mysqlTimestampToIso(row.startsAt),
    endsAt: mysqlTimestampToIso(row.endsAt), updatedAt: mysqlTimestampToIso(row.updatedAt) };
}

const newest = (a, b) => b.startsAt.localeCompare(a.startsAt) || a.id.localeCompare(b.id);

export function selectFeatured(placements, sets, at) {
  const published = new Map(sets.map(set => [set.id, set]));
  const setIds = new Set();
  const selected = new Map();
  const active = placements.filter(row => row.enabled && row.startsAt <= at && at < row.endsAt && published.has(row.setId));
  for (const row of active.sort((a, b) => a.position - b.position || newest(a, b))) {
    if (selected.has(row.position) || setIds.has(row.setId)) continue;
    setIds.add(row.setId);
    selected.set(row.position, { setId: row.setId, occasion: row.occasion, position: row.position });
  }
  return [...selected.values()];
}

export function createStudioFeatured({ catalog, mode, mysqlClient, adminAudit, now = Date.now,
  filepath = dataPath('designs', 'studio-featured.json') }) {
  const mysql = mode === 'mysql';
  let storage;
  let available = !mysql;
  const json = () => storage ??= new JsonRepository(filepath);
  if (!mysql) adminAudit.addSource(() => json().all().flatMap(row => row.auditEvents));
  async function ready() {
    if (!available) {
      const [rows] = await mysqlClient.execute('SELECT version FROM schema_migrations WHERE version=?', [migration]);
      available = rows.length === 1;
    }
    return { available, migrationRequired: available ? null : migration };
  }

  async function active(location, at) {
    if (!(await ready()).available) return [];
    if (!mysql) return json().all().filter(row => row.location === location);
    const [rows] = await mysqlClient.execute(`SELECT ${columns} FROM studio_featured_placements
      WHERE location=? AND enabled=1 AND starts_at<=? AND ends_at>?`, [location, mysqlDate(at), mysqlDate(at)]);
    return rows.map(sqlView);
  }

  function write(current, id, body, next, actor) {
    if ((current?.revision ?? 0) !== body.expectedRevision) throw conflict();
    const row = { ...next, id, revision: body.expectedRevision + 1, updatedAt: new Date(now()).toISOString() };
    const event = { actor, action: current ? 'featured.updated' : 'featured.created', targetType: 'studio_featured',
      targetId: id, reason: requireAdminAuditReason(body.reason), before: state(current), after: state(row) };
    return { row, event };
  }

  return {
    async placements(location, at = new Date(now()).toISOString()) {
      location = requiredLocation(location);
      at = instant(at);
      const rows = await active(location, at);
      if (!rows.length) return [];
      const { sets } = await catalog.publicList({ kind: 'set' });
      return selectFeatured(rows, sets, at);
    },
    async list(actor, query) {
      requireAdminPermission(actor, 'content');
      const storageState = await ready();
      let result;
      if (!storageState.available || !mysql) {
        const rows = storageState.available ? json().all().sort(newest) : [];
        result = pageStudioItems(rows, query, row => `${row.location} ${row.setId} ${row.occasion}`);
      } else {
        const scope = 'FROM studio_featured_placements' + (query.terms.length ? ' WHERE ' + query.terms.map(() =>
          "CONCAT_WS(' ', location, set_id, occasion_key) LIKE ? ESCAPE '!' ").join(' AND ') : '');
        const values = query.terms.map(term => '%' + term.replace(/[!%_]/g, '!$&') + '%');
        result = await sqlStudioPage(mysqlClient, { page: query.page, select: columns, scope, values, order: 'starts_at DESC,id' });
      }
      return { items: result.items.map(mysql ? sqlView : ({ auditEvents: _audit, ...row }) => row), pagination: result.pagination, storage: storageState };
    },
    async save(actor, id, body) {
      requireAdminPermission(actor, 'content');
      const next = placement(body);
      if (next.enabled) {
        requireAdminPermission(actor, 'publish');
        if (!await catalog.getPublished('set', next.setId)) throw localizedError(422, 'admin.featured.setUnavailable');
      }
      if (!(await ready()).available) throw localizedError(503, 'admin.featured.storage');
      const key = id ?? randomUUID();
      if (!mysql) {
        const current = json().get(key);
        if (id && !current) throw localizedError(404, 'errors.notFound');
        const { row, event } = write(current, key, body, next, actor);
        const patch = { ...row, auditEvents: [...(current?.auditEvents ?? []), createAdminAuditEvent(event, { now })] };
        if (current) json().update(key, patch);
        else json().insert(patch);
        return row;
      }
      return mysqlClient.withTransaction(async tx => {
        const [[saved]] = id ? await tx.execute(`SELECT ${columns} FROM studio_featured_placements WHERE id=? FOR UPDATE`, [id]) : [[]];
        if (id && !saved) throw localizedError(404, 'errors.notFound');
        const { row, event } = write(sqlView(saved), key, body, next, actor);
        await tx.execute(`INSERT INTO studio_featured_placements
          (id,location,set_id,occasion_key,position,starts_at,ends_at,time_zone,enabled,revision,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?) AS incoming
          ON DUPLICATE KEY UPDATE location=incoming.location,set_id=incoming.set_id,occasion_key=incoming.occasion_key,
          position=incoming.position,starts_at=incoming.starts_at,ends_at=incoming.ends_at,time_zone=incoming.time_zone,
          enabled=incoming.enabled,revision=incoming.revision,updated_at=incoming.updated_at`,
        [key, row.location, row.setId, row.occasion, row.position, mysqlDate(row.startsAt), mysqlDate(row.endsAt),
          row.timeZone, Number(row.enabled), row.revision, mysqlDate(row.updatedAt)]);
        await adminAudit.record(event, { connection: tx });
        return row;
      });
    },
  };
}

export function registerStudioFeaturedRoutes(router, { featured, catalog, resolveUser }) {
  const admin = '/admin/studio-featured';
  router.on('GET', '/studio-featured', async ({ res, url }) => {
    const rows = await featured.placements(url.searchParams.get('location'));
    const placements = rows.map(row => ({ ...row, groupName: Object.fromEntries(['vi', 'en'].map(lang =>
      [lang, serverText(lang, 'admin.featured.occasion.' + row.occasion)])) }));
    sendJson(res, 200, { placements });
  });
  router.on('GET', admin, async ({ req, res, url }) => {
    sendJson(res, 200, await featured.list(await resolveUser(req), studioQuery(url)));
  });
  router.on('GET', `${admin}/preview`, async ({ req, res, url }) => {
    requireAdminPermission(await resolveUser(req), 'content');
    const placements = await featured.placements(url.searchParams.get('location'), instant(url.searchParams.get('at')));
    const { sets } = await catalog.publicList({ kind: 'set' });
    const names = new Map(sets.map(set => [set.id, set.name]));
    sendJson(res, 200, { placements: placements.map(row => ({ ...row, name: names.get(row.setId) })) });
  });
  for (const route of [admin, `${admin}/:id`]) {
    router.on('POST', route, async ({ req, res, params }) => {
      const actor = requireAdminPermission(await resolveUser(req), 'content');
      const id = params.id;
      if (id && !/^[a-f0-9-]{36}$/.test(id)) throw invalid();
      const body = await parseJson(req, 4096);
      sendJson(res, id ? 200 : 201, { placement: await featured.save(actor, id, body) });
    });
  }
}
