import test from 'node:test';
import assert from 'node:assert/strict';
import { MySqlSupportRepository } from '../../src/modules/support/mysql.repository.mjs';
import { SupportService } from '../../src/modules/support/support.service.mjs';
import { createAdminViews } from '../../web/js/pages/admin.js';

function supportFixture() {
  const rows = [
    { id: 'normal', topic: 'Hỗ trợ tài khoản', status: 'new', createdAt: '2026-11-18T10:00:00.000Z' },
    { id: 'report', topic: 'Báo cáo', reportKind: 'gift', status: 'new', createdAt: '2026-11-18T10:00:00.000Z' },
  ];
  const repository = {
    all: async () => rows.map(row => ({ ...row })),
    mutate: async (id, work) => {
      const row = rows.find(r => r.id === id);
      if (!row) return null;
      const patch = work(row);
      if (patch) Object.assign(row, patch);
      return { ...row };
    },
  };
  return { service: new SupportService({ repository, attempts: { consume: () => true } }), rows };
}

test('Admin can claim and resolve normal support tickets as well as abuse reports', async () => {
  const { service, rows } = supportFixture();
  const admin = { role: 'admin', sub: 'admin-1' };
  assert.deepEqual(await service.updateRequest(admin, 'normal', { action: 'claim' }), { status: 'in_progress' });
  assert.equal(rows[0].assignedTo, 'admin-1');
  await assert.rejects(service.updateRequest({ role: 'sender', sub: 'other' }, 'normal', { action: 'resolve', resolution: 'yes' }), { status: 403 });
  await assert.rejects(service.updateRequest({ role: 'admin', sub: 'admin-2' }, 'normal', { action: 'resolve', resolution: 'yes' }), { status: 409 });
  await assert.rejects(service.updateRequest(admin, 'normal', { action: 'resolve', resolution: '  ' }), { status: 400 });
  assert.equal((await service.updateRequest(admin, 'normal', { action: 'resolve', resolution: 'Đã hỗ trợ.' })).status, 'resolved');
  assert.equal((await service.updateReport(admin, 'report', { action: 'claim' })).status, 'in_progress');
});

test('Support MySQL update uses optimistic status/assignee check for all tickets', async () => {
  const queries = [];
  const repo = new MySqlSupportRepository({ execute: async (sql, params) => {
    queries.push([sql, params]); return [{ affectedRows: 1 }];
  } });
  const updated = await repo.updateRequest('normal', { status: 'in_progress', assignedTo: 'admin', resolution: null },
    { status: 'new', assignedTo: null });
  assert.equal(updated, true);
  assert.match(queries[0][0], /status=\? AND assigned_to <=> \?/);
  assert.doesNotMatch(queries[0][0], /report_kind IS NOT NULL/);
  assert.deepEqual(queries[0][1], ['in_progress', 'admin', null, 'normal', 'new', null]);
});

test('Admin UI includes claim and resolve actions for non-report support tickets', () => {
  const html = createAdminViews().adminPage([{ id: 'normal', topic: 'Tài khoản', status: 'new',
    code: 'HT-001', name: 'An', email: 'an@example.com', message: 'Không đăng nhập được',
    createdAt: '2026-11-18T10:00:00.000Z' }], { id: 'admin', name: 'Admin' });
  assert.match(html, /data-action="claim-report" data-id="normal"/);
  assert.match(html, /Trạng thái: Mới/);
});
