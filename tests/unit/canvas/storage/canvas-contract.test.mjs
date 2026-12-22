import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { canvasProfile } from '../../../../src/modules/designs/app.mjs';
import { JsonDesignRepository } from '../../../../src/modules/designs/json.repository.mjs';
import { revision } from '../../../../src/modules/designs/errors.mjs';

test('canvas profile rejects mixed publication stores', () => {
  assert.equal(canvasProfile({}).supported, true);
  assert.equal(canvasProfile({ GIFTS_STORAGE: 'mysql' }).supported, false);
  assert.equal(canvasProfile({ DESIGNS_STORAGE: 'mysql', IDENTITY_STORAGE: 'mysql', GIFTS_STORAGE: 'mysql' }).supported, true);
});
test('revision API range matches the MySQL unsigned INT column', () => {
  assert.equal(revision(0xFFFFFFFF), 0xFFFFFFFF);
  for (const value of [0, -1, 0x100000000, Infinity, NaN, 1.5]) assert.throws(() => revision(value), { status: 422, code: 'INVALID_REVISION' });
});
test('JSON process critical section serializes separate adapters sharing an aggregate', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'canvas-queue-'));
  try {
    const a = new JsonDesignRepository(path.join(root, 'canvas.json')), b = new JsonDesignRepository(path.join(root, '.', 'canvas.json'));
    const owner = randomUUID();
    const entered = Promise.withResolvers();
    const release = Promise.withResolvers();
    const first = a.change(async state => {
      entered.resolve();
      await release.promise;
      state.designs.a = { ownerId: owner };
      return true;
    });
    await Promise.race([entered.promise, first]);
    const second = b.change(state => {
      assert.deepEqual(state.designs.a, { ownerId: owner });
      state.designs.b = { ownerId: owner };
      return true;
    });
    release.resolve();
    await Promise.all([first, second]);
    assert.deepEqual(Object.keys(a.read().designs).sort(), ['a', 'b']);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
