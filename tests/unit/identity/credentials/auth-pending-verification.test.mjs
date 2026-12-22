import test from 'node:test';
import assert from 'node:assert/strict';
import { pendingVerification, readPendingVerification } from '../../../../src/modules/identity/sessions/pending-verification.mjs';
import { verifySession } from '../../../../src/shared/security.mjs';

test('pending cookie is scoped, signed, credential-bound and rejected after 15 minutes', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 50_000 });
  const secret = 'pending-fixture-secret';
  const { header, context } = pendingVerification(secret, { id: 'pending-user', credentialVersion: 3 });
  const cookie = header.split(';')[0];
  const req = { headers: { cookie } };
  const claims = readPendingVerification(secret, req);
  assert.deepEqual(claims, { sub: 'pending-user', cv: 3, context, expires: 950 });
  assert.equal(verifySession(cookie.slice('email_verification='.length), secret), null);
  assert.equal(readPendingVerification('different-fixture-secret', req), null);
  t.mock.timers.tick(899_000);
  assert.ok(readPendingVerification(secret, req));
  t.mock.timers.tick(1000);
  assert.equal(readPendingVerification(secret, req), null);
});
