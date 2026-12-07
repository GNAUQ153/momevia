import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MySqlPaymentRepository } from '../../src/modules/payments/mysql.repository.mjs';

const previousOrderId = '00000000-0000-4000-8000-000000000001';
const input = { userId: 'buyer', templateId: 'premium', title: 'QA', amount: 10000, provider: 'momo', isTest: true, previousOrderId };
const spent = { id: 'right', credit_id: 'right', gift_id: 'gift' };
const replay = { id: 'intent', order_id: 'new-order', order_user: 'buyer', order_template: 'premium', is_test: 1,
  provider: 'momo', amount_vnd: 10000, status: 'pending', provider_order_code: '123' };
const qa = { quotaEnabled: true, scopedCheckout: true };
function fixture({ migrated = true, owner = true, prior = true, existing, rights = [spent], pending = false, fail = false, options = qa } = {}) {
  const calls = []; let committed = false;
  const db = { async withTransaction(work) {
    const result = await work({ async execute(sql, params = []) {
      calls.push([sql, params]);
      if (sql.includes('FROM schema_migrations')) return [migrated ? [{ version: '019_publication_repurchases' }] : []];
      if (sql.includes('FROM users')) return [owner ? [{ id: 'buyer' }] : []];
      if (sql.includes('SELECT o.id FROM orders')) return [prior ? [{ id: previousOrderId }] : []];
      if (sql.includes('FROM publication_repurchases r JOIN')) return [existing ? [existing] : []];
      if (sql.includes('FROM template_entitlements e')) return [rights];
      if (sql.includes('SELECT p.id FROM payment_intents')) return [pending ? [{ id: 'pending' }] : []];
      if (fail && sql.includes('INSERT INTO publication_repurchases')) throw Error('key failure');
      return [{ affectedRows: 1 }];
    } });
    committed = true; return result;
  } };
  return { repo: new MySqlPaymentRepository(db, options), calls, committed: () => committed };
}
const inserts = f => f.calls.filter(([sql]) => sql.includes('INSERT INTO'));

test('Mua thêm chỉ dành cho sandbox có quota và khóa scope; schema hoặc chủ không hợp lệ bị chặn', async () => {
  for (const [options, status] of [[{ options: {} }, 503], [{ options: { quotaEnabled: true } }, 503], [{ migrated: false }, 503], [{ owner: false }, 403], [{ prior: false }, 409]]) {
    const f = fixture(options);
    await assert.rejects(f.repo.createPending(input), { status });
    assert.equal(inserts(f).length, 0); assert.equal(f.committed(), false);
  }
  const f = fixture();
  await assert.rejects(f.repo.createPending({ ...input, isTest: false }), { status: 503 });
  await assert.rejects(f.repo.createPending({ ...input, provider: 'payos' }), { status: 503 });
  assert.equal(f.calls.length, 0);
});

test('Đơn mua thêm độc lập, lưu liên kết với đơn đã dùng trong cùng transaction', async () => {
  const f = fixture(); const intent = await f.repo.createPending(input);
  assert.notEqual(intent.orderId, previousOrderId);
  assert.equal(intent.status, 'pending'); assert.equal(intent.isTest, true);
  assert.equal(inserts(f).length, 3);
  assert.deepEqual(inserts(f)[2][1], [previousOrderId, intent.id]);
  assert.match(f.calls.find(([sql]) => sql.includes('FROM users'))[0], /FOR UPDATE/);
  const prior = f.calls.find(([sql]) => sql.includes('SELECT o.id FROM orders'));
  assert.deepEqual(prior[1], [previousOrderId, 'buyer', 'premium']);
  assert.match(prior[0], /o\.is_test=1.*o\.status='paid'/s);
  assert.match(prior[0], /e\.revoked_at IS NULL/);
  assert.match(prior[0], /c\.gift_id IS NOT NULL/);
  assert(f.committed());
});

test('Còn lượt, có quyền lịch sử hoặc giao dịch pending khác thì không mua thêm', async () => {
  for (const [options, key] of [[{ rights: [{ ...spent, gift_id: null }] }, 'errors.payment.alreadyLicensed'],
    [{ rights: [{ ...spent, credit_id: null }] }, 'errors.payment.alreadyLicensed'], [{ pending: true }, 'errors.payment.previousClosed']]) {
    const f = fixture(options);
    await assert.rejects(f.repo.createPending(input), { status: 409, messageKey: key });
    assert.equal(inserts(f).length, 0);
  }
});

test('Retry cùng đơn gốc đọc lại intent kể cả sau khi đã thanh toán, không cấp đơn mới', async () => {
  for (const status of ['pending', 'paid', 'failed']) {
    const f = fixture({ existing: { ...replay, status }, rights: [{ ...spent, gift_id: null }] });
    assert.equal((await f.repo.createPending(input)).id, replay.id);
    assert.equal(inserts(f).length, 0);
  }
  for (const changes of [{ order_user: 'other' }, { order_template: 'other' }, { is_test: 0 }, { provider: 'payos' }]) {
    const f = fixture({ existing: { ...replay, ...changes } });
    await assert.rejects(f.repo.createPending(input), { status: 409 });
    assert.equal(inserts(f).length, 0);
  }
});

test('Lỗi ghi khóa mua thêm rollback đơn và intent', async () => {
  const f = fixture({ fail: true });
  await assert.rejects(f.repo.createPending(input), /key failure/);
  assert.equal(f.committed(), false);
});

test('Candidate chỉ đọc đúng chủ và mẫu, không đề xuất nếu còn quyền', async () => {
  const { repurchaseCandidate } = await import('../../src/modules/payments/publication-repurchase.mjs');
  for (const active of [false, true]) {
    const calls = [];
    const db = { async execute(sql, args) {
      calls.push([sql,args]);
      if (sql.includes('FROM schema_migrations')) return [[{ version: '019_publication_repurchases' }]];
      if (sql.includes('FROM template_entitlements e')) return [[active ? { ...spent, gift_id: null } : spent]];
      if (sql.includes('SELECT o.id FROM orders')) return [[{ id: previousOrderId }]];
      return [[]];
    } };
    assert.equal(await repurchaseCandidate(db, 'buyer', 'premium'), active ? null : previousOrderId);
    if (!active) assert.deepEqual(calls.at(-1)[1], ['buyer','premium']);
    else assert(!calls.some(([sql]) => sql.includes('SELECT o.id FROM orders')));
  }
});

test('Migration 019 chỉ thêm bảng với khóa duy nhất cho đơn trước và intent mới', () => {
  const sql = readFileSync(new URL('../../database/migrations/019_publication_repurchases.sql', import.meta.url), 'utf8');
  assert.match(sql, /previous_order_id .* PRIMARY KEY/);
  assert.match(sql, /UNIQUE KEY publication_repurchase_intent_uk \(intent_id\)/);
  assert.doesNotMatch(sql, /\b(?:ALTER|DROP|DELETE|UPDATE)\b/i);
});

