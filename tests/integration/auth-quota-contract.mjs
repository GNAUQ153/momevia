import assert from 'node:assert/strict';

export async function attemptLogin(guard, email) {
  const req = { socket: { remoteAddress: '192.0.2.8' }, headers: {} };
  const headers = new Headers();
  try {
    await guard.consume('login', req, { setHeader: headers.set.bind(headers) }, email);
    assert.equal(headers.has('retry-after'), false);
    return true;
  } catch (error) {
    assert.equal(error.status, 429);
    assert.equal(error.messageKey, 'errors.auth.attempts');
    const retry = Number(headers.get('retry-after'));
    assert.ok(Number.isInteger(retry) && retry > 0 && retry <= 900);
    return false;
  }
}

// Một tiến trình bộ nhớ hoặc hai pool SQL phải có cùng hành vi nhìn từ route.
export async function checkLoginQuota(a, b = a) {
  const results = await Promise.all(Array.from({ length: 22 }, (_, i) =>
    i % 2 ? attemptLogin(a, 'User@example.test') : attemptLogin(b, ' user@example.test ')));
  assert.equal(results.filter(Boolean).length, 10);
}
