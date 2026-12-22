import { checkLoginQuota } from '../../../integration/auth/auth-quota-contract.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createAuthLimits } from '../../../../src/modules/identity/auth-limits.mjs';
import { decideQuota } from '../../../../src/modules/identity/mysql-auth-limits.mjs';

test('Shared auth quotas spend only the prefix before rejection and expire at the boundary', () => {
  const checks = [60000, 600000, 900000].map((windowMs) => ({ limit: 1, windowMs }));
  const result = decideQuota(checks, [[], [0], [0]], 51001);
  assert.equal(result.wait, 849);
  assert.deepEqual(result.updates, [{ index: 0, attempts: [51001], expires: 111001 }]);
  assert.equal(decideQuota(checks, [[0], [0], [0]], 900000).updates.length, 3);
  assert.deepEqual(decideQuota(checks, [[0], [], []], 1000).updates, []);
});

test('No fallback to independent counters when shared storage is unavailable', async (t) => {
  const env = { AUTH_RATE_LIMIT_STORE: 'mysql' };
  await assert.rejects(createAuthLimits(null, 'fixture', env), /IDENTITY_STORAGE/);
  await assert.rejects(createAuthLimits({ execute: async () => [[]] }, 'fixture', env), /050/);
  const guard = await createAuthLimits(
    {
      execute: async () => [[{}]],
      withTransaction: async () => {
        throw new Error('offline');
      },
    },
    'fixture',
    env,
  );
  t.after(() => guard.close());
  await assert.rejects(guard.consume('login', { headers: {}, socket: {} }, {}), /offline/);
});

test('Identity in memory implements the same login quota and response as MySQL', async (t) => {
  const guard = await createAuthLimits(null, 'fixture', { AUTH_RATE_LIMIT_STORE: 'memory' });
  t.after(() => guard.close());
  await checkLoginQuota(guard);
});
