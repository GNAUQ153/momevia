import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Router } from '../../../../src/shared/http.mjs';
import {
  ADMIN_PERMISSIONS, createAdminAudit, createAdminAuditEvent,
  registerAdminAuditRoutes, requireAdminPermission,
} from '../../../../src/modules/admin-audit/index.mjs';

const actor = { sub: 'actor-admin', role: 'admin', email: 'private@example.test', token: 'private-token' };
const event = (targetId = 'account-1') => ({
  actor, targetId, action: 'account.locked', targetType: 'account', reason: 'security_review',
  before: { status: 'active', locked: false, token: 'private-token' },
  after: { status: 'locked', locked: true, document: { message: 'private-message' }, paymentReference: 'private-payment' },
});
const instant = Date.parse('2026-12-04T02:01:00Z');

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'momevia-admin-audit-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filepath = path.join(dir, 'audit.json');
  return { audit: createAdminAudit({ filepath, now: () => instant }), filepath };
}

test('JSON Admin audit persists only projected fields and pages merged sources', async t => {
  const { audit, filepath } = await fixture(t);
  await Promise.all(Array.from({ length: 12 }, (_, i) => audit.record(event('account-' + i))));
  audit.addSource(() => [
    createAdminAuditEvent(event('account-extra'), { now: () => instant + 1000 }),
    createAdminAuditEvent(event('account-old'), { now: () => instant - 86_400_000 }),
  ]);
  const file = await readFile(filepath, 'utf8');
  assert(!file.includes('private'));
  const result = await audit.query({ targetType: 'account', actorId: actor.sub, from: '2026-12-04', to: '2026-12-04', page: 1 });
  assert.deepEqual(result.items[0].after, { locked: true, status: 'locked' });
  assert.deepEqual(result.items[0].before, { locked: false, status: 'active' });
  assert.equal(result.items[0].targetId, 'account-extra');
  assert.deepEqual(result.pagination, { page: 1, pageSize: 10, total: 13, totalPages: 2 });
  assert.equal((await audit.query({ targetId: 'account-old' })).items[0].at, '2026-12-03T02:01:00.000Z');
  assert.equal((await audit.query({ page: 99 })).pagination.page, 2);
  await assert.rejects(audit.query({ from: '2026-02-29' }), { status: 400 });
  await assert.rejects(audit.record({ ...event(), reason: 'private-token' }), { status: 422 });
  await assert.rejects(audit.record({ ...event(), actor: { ...actor, role: 'sender' } }), { status: 403 });
});

test('Audit and capability endpoints enforce role through the current session resolver', async t => {
  const { audit } = await fixture(t);
  const router = new Router();
  let currentActor = null;
  registerAdminAuditRoutes(router, { audit, resolveUser: () => currentActor });
  const server = router.listen(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(base + '/admin/audit')).status, 401);
  for (const role of ['sender', 'creator']) {
    currentActor = { sub: 'other-user', role };
    assert.equal((await fetch(base + '/admin/audit')).status, 403);
    assert.equal((await fetch(base + '/admin/capabilities')).status, 403);
  }
  currentActor = actor;
  const caps = await fetch(base + '/admin/capabilities');
  assert.equal(caps.status, 200);
  assert.deepEqual((await caps.json()).permissions, ADMIN_PERMISSIONS);
  assert.throws(() => requireAdminPermission(actor, 'typo'), { status: 403 });
  await audit.record(event());
  const log = await fetch(base + '/admin/audit?action=account.locked');
  assert.equal(log.status, 200);
  assert.equal(log.headers.get('cache-control'), 'no-store');
  assert.equal((await log.json()).items.length, 1);
});

test('MySQL audit reports missing schema and writes in the caller transaction', async () => {
  const written = [];
  const missing = createAdminAudit({ mysqlClient: { execute: async () => [[]] }, mode: 'mysql' });
  assert.deepEqual((await missing.query()).storage, { mode: 'mysql', available: false, migrationRequired: '025_admin_audit' });
  await assert.rejects(missing.record(event()), { status: 503, code: 'ADMIN_AUDIT_MIGRATION_REQUIRED' });
  const mysqlClient = {
    execute: async () => assert.fail('Use the transaction, including the readiness lookup'),
    async withTransaction(work) {
      return work({ async execute(sql, values) {
        assert(sql.includes('target_id=?'));
        assert.equal(values[0], 'account-1');
        if (sql.startsWith('SELECT COUNT')) return [[{ total: 1 }]];
        assert.deepEqual(values.slice(1), [10, 0]);
        return [[{ ...written[0], at: '2026-12-04 02:01:00.000' }]];
      } });
    },
  };
  const audit = createAdminAudit({ mysqlClient, mode: 'mysql', now: () => instant });
  await audit.record(event(), { connection: { async execute(sql, values) {
    if (sql.startsWith('SELECT version')) return [[{ version: values[0] }]];
    assert(sql.startsWith('INSERT INTO admin_audit_events'));
    const [id, actorId, action, targetType, targetId, at, reason, before, after] = values;
    assert(!values.join(',').includes('private'));
    written.push({ id, actorId, action, targetType, targetId, at, reason, before, after });
  } } });
  const result = await audit.query({ targetId: 'account-1' });
  assert.equal(result.items[0].at, '2026-12-04T02:01:00.000Z');
  assert.deepEqual(result.items[0].after, { locked: true, status: 'locked' });
});
