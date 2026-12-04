import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createAdminAudit } from '../../../src/modules/admin-audit/index.mjs';
import { JsonSupportRepository } from '../../../src/modules/support/json.repository.mjs';
import { MySqlSupportRepository } from '../../../src/modules/support/mysql.repository.mjs';
import { SupportService } from '../../../src/modules/support/support.service.mjs';
import { MySqlClient } from '../../../src/infrastructure/mysql/client.mjs';
import { withdrawalTopic } from '../../../web/js/shared/privacy-requests.js';

const admin = { sub: randomUUID(), role: 'admin' };
const other = { sub: randomUUID(), role: 'admin' };
const sender = { sub: randomUUID(), role: 'sender' };
const sensitive = 'Nội dung chi tiết yêu cầu chỉ dành cho nhân viên xử lý.';
const request = (parameters = '') => new URL('http://qa.example.test/admin/work-items?' + parameters);
const fakeAssignees = async () => [{ id: admin.sub, name: 'QA A' }, { id: other.sub, name: 'QA B' }];

async function checkTriageFilters(repository, service) {
  for (const query of ['assignment=someone-else', 'from=2026-02-31', 'from=2026-12-02&to=2026-12-01']) {
    await assert.rejects(service.workItems(admin, request(query)), { status: 400 });
  }
  for (const category of ['support', 'privacy', 'reports']) {
    const batch = randomUUID().slice(0, 8);
    const insert = async createdAt => {
      const row = {
        id: randomUUID(), code: 'HT-2026-' + randomUUID().slice(0, 8).toUpperCase(), userId: null,
        name: 'QA Triage ' + batch, email: 'support-triage@example.test', message: sensitive,
        topic: category === 'privacy' ? withdrawalTopic : 'QA Triage',
        ...(category === 'reports' ? { reportKind: 'gift', reportTarget: randomUUID() } : {}),
        status: 'new', createdAt,
      };
      await repository.insert(row);
      return row;
    };
    const start = await insert('2026-12-01T00:00:00.000Z');
    const end = await insert('2026-12-01T23:59:59.999Z');
    await insert('2026-11-30T23:59:59.999Z');
    for (let index = 0; index < 11; index++) await insert('2026-12-02T00:00:00.000Z');
    await service.transitionWorkItem(admin, start.id, { action: 'claim', expectedRevision: 0 });

    const scope = `category=${category}&q=${batch}`;
    const day = scope + '&from=2026-12-01&to=2026-12-01';
    const unfiltered = await service.workItems(admin, request(scope));
    assert.equal(unfiltered.pagination.total, 14);
    assert.equal(unfiltered.pagination.totalPages, 2);
    assert(!unfiltered.items.some(ticket => ticket.id === start.id || ticket.id === end.id));
    const range = await service.workItems(admin, request(day));
    assert.equal(range.pagination.total, 2);
    assert.deepEqual(range.items.map(ticket => ticket.id), [end.id, start.id]);
    const mine = await service.workItems(admin, request(day + '&assignment=me'));
    assert.deepEqual(mine.items.map(ticket => ticket.id), [start.id]);
    assert.equal((await service.workItems(other, request(day + '&assignment=me&assignedTo=' + admin.sub))).pagination.total, 0);
    const unassigned = await service.workItems(admin, request(day + '&assignment=unassigned&status=new'));
    assert.deepEqual(unassigned.items.map(ticket => ticket.id), [end.id]);
  }
}

async function runWorkflow(repository, audit, lookupRevisionZero = null) {
  const active = new Set([admin.sub, other.sub]);
  const service = new SupportService({ repository, adminAudit: audit, listAssignees: fakeAssignees,
    validateAssignee(id, connection) {
      assert.equal(typeof connection?.execute, audit.storage().mode === 'mysql' ? 'function' : 'undefined');
      return active.has(id);
    },
    attempts: { consume: () => true } });
  const runTag = randomUUID().slice(0, 8);
  const ticketInput = { name: 'Đào Mai ' + runTag, email: 'support-qa@example.test', message: sensitive };
  const legacyCreated = lookupRevisionZero || await service.create({ ...ticketInput, topic: 'QA Support' }, sender);
  for (let i = 0; i < 11; i++) await service.create({ ...ticketInput, topic: 'QA Support' }, sender);
  const privacyCreated = await service.create({ ...ticketInput, topic: withdrawalTopic }, sender);
  await assert.rejects(service.workItems(sender, request()), { status: 403 });
  await assert.rejects(service.transitionWorkItem(sender, 'test', { action: 'claim', expectedRevision: 0 }), { status: 403 });

  const support = await service.workItems(admin, request('q=dao+mai+' + runTag + '&page=2'));
  assert.equal(support.pagination.totalPages, 2);
  assert(support.items.length > 0);
  const lookup = await service.workItems(admin, request('q=' + legacyCreated.code));
  const { id } = lookup.items[0];
  assert.equal(lookup.items[0].revision, 0);
  assert(!Object.hasOwn(lookup.items[0], 'message'));
  assert(!Object.hasOwn(lookup.items[0], 'email'));
  let detail = (await service.workItem(admin, id)).ticket;
  assert.equal(detail.message, sensitive);
  assert.deepEqual(detail.history, []);

  const race = await Promise.allSettled([admin, other].map(actor =>
    service.transitionWorkItem(actor, id, { action: 'claim', expectedRevision: 0 })));
  assert.equal(race.filter(result => result.status === 'fulfilled').length, 1);
  const [loser] = race.filter(result => result.status === 'rejected');
  assert.equal(loser.reason.status, 409);
  const [owner, teammate] = race[0].status === 'fulfilled' ? [admin, other] : [other, admin];
  assert.equal((await service.workItem(admin, id)).ticket.assignedTo, owner.sub);
  await assert.rejects(service.transitionWorkItem(owner, id, { action: 'assign', expectedRevision: 1, assigneeId: 'unknown', reason: 'other' }), { status: 422 });
  await assert.rejects(service.transitionWorkItem(owner, id, { action: 'assign', expectedRevision: 1, assigneeId: teammate.sub }), { status: 422 });
  assert((await service.assignees(owner)).some(user => user.id === teammate.sub));
  active.delete(teammate.sub);
  await assert.rejects(service.transitionWorkItem(owner, id, { action: 'assign', expectedRevision: 1,
    assigneeId: teammate.sub, reason: 'operational_correction' }), { status: 422 });
  active.add(teammate.sub);
  await service.transitionWorkItem(owner, id, { action: 'assign', expectedRevision: 1,
    assigneeId: teammate.sub, reason: 'operational_correction' });
  await assert.rejects(service.transitionWorkItem(owner, id, { action: 'resolve', expectedRevision: 2, resolution: 'QA denied' }), { status: 409 });
  await service.transitionWorkItem(teammate, id, { action: 'record', expectedRevision: 2, resolution: sensitive });
  await service.transitionWorkItem(teammate, id, { action: 'resolve', expectedRevision: 3, resolution: sensitive });
  await service.transitionWorkItem(owner, id, { action: 'reopen', expectedRevision: 4, reason: 'reopened' });
  detail = (await service.workItem(admin, id)).ticket;
  assert.equal(detail.status, 'in_progress');
  assert.equal(detail.assignedTo, owner.sub);
  assert.deepEqual(detail.history.map(event => event.after.revision), [5, 4, 3, 2, 1]);
  assert(!JSON.stringify(detail.history).includes(sensitive));
  assert(!JSON.stringify(await audit.query({ targetId: id })).includes(sensitive));
  assert.equal((await audit.query({ targetId: id })).pagination.total, 5);
  const filtered = await service.workItems(admin, request('q=' + legacyCreated.code + '&status=new'));
  assert.deepEqual(filtered.items, []);

  const { items: privacy } = await service.workItems(admin, request('category=privacy&q=' + privacyCreated.code));
  const privacyId = privacy[0].id;
  assert.equal(privacy.length, 1);
  assert.deepEqual(await service.privacyRequests(other), []);
  for (const action of ['claim', 'resolve']) await service.updateRequest(admin, privacyId, { action, resolution: 'Đã phản hồi.' });
  assert.deepEqual((await service.privacyRequests(sender)).map(({ code, status }) => ({ code, status })), [
    { code: privacyCreated.code, status: 'resolved' },
  ]);
  assert.equal((await service.workItem(admin, privacyId)).ticket.history.length, 2);
  await checkTriageFilters(repository, service);
  return { id, privacyId };
}

const directory = await mkdtemp(path.join(os.tmpdir(), 'momevia-admin-support-'));
try {
  const repository = new JsonSupportRepository(path.join(directory, 'requests.json'));
  const audit = createAdminAudit({ filepath: path.join(directory, 'audit.json') });
  audit.addSource(() => repository.auditEvents());
  const { id } = await runWorkflow(repository, audit);
  const reloaded = new JsonSupportRepository(path.join(directory, 'requests.json'));
  assert.equal((await reloaded.workItem(id)).workflowRevision, 5);
  console.log('PASS JSON support search, UTC/assignment triage filters, concurrent claim, resolution, reopen, redacted audit and private request tracking');
} finally {
  await rm(directory, { recursive: true, force: true });
}

if (process.argv.includes('--mysql')) {
  const { MYSQL_HOST, MYSQL_PORT, MYSQL_DATABASE } = process.env;
  assert.equal(MYSQL_HOST, '127.0.0.1');
  assert.match(MYSQL_PORT, /^34[0-9]{3}$/);
  assert.match(MYSQL_DATABASE, /^momevia_admin_ops_qa(?:_[a-z0-9_]+)?$/);
  process.env.IDENTITY_STORAGE = 'json';
  const client = new MySqlClient();
  try {
    const repository = new MySqlSupportRepository(client);
    const audit = createAdminAudit({ mysqlClient: client, mode: 'mysql' });
    const [legacy] = await client.execute('SELECT code FROM support_requests WHERE workflow_version=0 AND topic=? LIMIT 1', ['Pre-workflow import QA']);
    const input = legacy[0] || null;
    const { id } = await runWorkflow(repository, audit, input);
    const failingAudit = { storage: () => ({ mode: 'mysql' }), record() { throw new Error('QA rollback'); } };
    const failureTest = new SupportService({ repository, adminAudit: failingAudit });
    const assignee = (await failureTest.workItem(admin, id)).ticket.assignedTo;
    await assert.rejects(failureTest.transitionWorkItem({ sub: assignee, role: 'admin' }, id,
      { action: 'resolve', expectedRevision: 5, resolution: 'Không được lưu QA' }), /QA rollback/);
    assert.equal((await failureTest.workItem(admin, id)).ticket.revision, 5);
    assert.equal((await audit.query({ targetId: id })).pagination.total, 5);
    console.log('PASS real MySQL support search, UTC/assignment triage filters, workflow concurrency, audit transaction and rollback');
  } finally { await client.close(); }
}
