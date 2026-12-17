import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { JsonSupportRepository } from '../../src/modules/support/json.repository.mjs';
import { MySqlSupportRepository } from '../../src/modules/support/mysql.repository.mjs';
import { exerciseScheduledReplies } from '../integration/admin-qa/support-scheduled.mjs';

test('Phản hồi hẹn giờ: ẩn với khách tới giờ gửi, sửa, huỷ, đăng một lần và ghi lỗi (JSON)', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'momevia-support-scheduled-'));
  try {
    await exerciseScheduledReplies(new JsonSupportRepository(path.join(directory, 'requests.json')));
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('Migration 049 chỉ cho một phản hồi đang chờ mỗi đơn và MySQL chỉ bật hẹn giờ khi đã chạy migration', async () => {
  const sql = readFileSync(new URL('../../database/migrations/049_support_scheduled_replies.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(sql, /\r/);
  assert.match(sql, /AS \(IF\(state = 'scheduled', ticket_id, NULL\)\) STORED/);
  assert.match(sql, /UNIQUE KEY support_schedule_active_uk \(active_ticket\)/);
  assert.match(sql, /VALUES \('049_support_scheduled_replies'\)/);
  const calls = [];
  const client = { async execute(query, params) { calls.push([query, params]); return [[]]; } };
  const repository = new MySqlSupportRepository(client);
  assert.equal(await repository.scheduleAvailable(), false);
  assert.deepEqual(calls[0][1], ['049_support_scheduled_replies']);
});
