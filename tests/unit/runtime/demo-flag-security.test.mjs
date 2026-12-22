import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { environment } from '../../../src/shared/runtime/config.mjs';

test('Demo Auth mặc định phải tắt và tuyệt đối tắt trên production', () => {
  const original = Object.fromEntries(['JWT_SECRET', 'INTERNAL_SERVICE_KEY', 'DEMO_AUTH_ENABLED', 'TEST_ACCOUNT_ENABLED', 'NODE_ENV']
    .map(key => [key, process.env[key]]));
  const cwd = process.cwd();
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'momevia-demo-auth-'));
  try {
    process.chdir(fixture);
    process.env.JWT_SECRET = 'unit-test-jwt-secret-very-long-1234567890';
    process.env.INTERNAL_SERVICE_KEY = 'unit-test-internal-key-very-long-1234567890';
    process.env.TEST_ACCOUNT_ENABLED = 'false';
    delete process.env.DEMO_AUTH_ENABLED;
    process.env.NODE_ENV = 'development';
    assert.equal(environment().demoEnabled, false);
    process.env.DEMO_AUTH_ENABLED = 'false';
    assert.equal(environment().demoEnabled, false);
    process.env.DEMO_AUTH_ENABLED = 'true';
    assert.equal(environment().demoEnabled, true);
    process.env.NODE_ENV = 'production';
    assert.equal(environment().demoEnabled, false);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    process.chdir(cwd);
    fs.rmdirSync(fixture);
  }
});
