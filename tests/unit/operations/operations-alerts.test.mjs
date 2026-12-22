import test from 'node:test';
import assert from 'node:assert/strict';
import { createOperationsAlerts } from '../../../src/shared/operations-alerts.mjs';
import { performanceInterval } from '../../../src/shared/runtime/performance-monitor.mjs';

const sample = (http, db) => ({
  windowMs: 60000,
  http: { groups: { identity: { status: { '5xx': http }, url: 'private' } } },
  mysql: { operations: { query: { errors: db, sql: 'private' } } },
});
const env = { MOMEVIA_ALERT_WEBHOOK: 'https://example.invalid/private' };

test('Alert configuration checks HTTPS without exposing the address and enables sampling', () => {
  for (const url of ['http://example.invalid/private', 'https://private@example.invalid', 'private']) {
    assert.throws(
      () => createOperationsAlerts({ MOMEVIA_ALERT_WEBHOOK: url }),
      (error) => error.message.includes('HTTPS') && !error.message.includes('private'),
    );
  }
  assert.throws(() => createOperationsAlerts({ MOMEVIA_ALERT_THRESHOLD: '0' }));
  assert.equal(performanceInterval({ NODE_ENV: 'production' }), 60000);
  assert.equal(performanceInterval({ NODE_ENV: 'production', MOMEVIA_PERF_INTERVAL_MS: '0' }), 0);
  assert.equal(performanceInterval({ ...env, MOMEVIA_PERF_INTERVAL_MS: '0' }), 60000);
});

test('Alert thresholds, cooldown, redaction and retry after failed delivery', async () => {
  let clock = 0;
  const logs = [],
    sent = [];
  const notify = createOperationsAlerts(env, {
    now: () => clock,
    warn: (value) => logs.push(value),
    send: async (_, options) => {
      assert.equal(options.redirect, 'error');
      assert.ok(options.signal);
      sent.push(JSON.parse(options.body));
      if (sent.length === 1) throw new Error('private');
      return new Response(null, { status: 204 });
    },
  });
  await notify(sample(2, 2));
  assert.equal(sent.length, 0);
  await notify(sample(3, 0));
  await notify(sample(3, 0));
  await notify(sample(4, 0));
  assert.equal(sent.length, 2);
  clock = 300000;
  await notify(sample(0, 5));
  assert.equal(sent.length, 3);
  assert.deepEqual(sent[2], { event: 'momevia.alert', windowMs: 60000, http5xx: 0, mysqlErrors: 5 });
  assert.doesNotMatch(JSON.stringify({ logs, sent }), /private/);
});
