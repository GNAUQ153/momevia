import test from 'node:test';
import assert from 'node:assert/strict';
import { isModuleLoadError, reloadAfterModuleError } from '../../../web/js/core/module-load.js';

test('Nhận đúng lỗi tải chunk JS của Chrome, Safari, Firefox; bỏ qua lỗi khác', () => {
  for (const text of ['Failed to fetch dynamically imported module: https://momevia.io.vn/assets/app/chunks/admin-workspace-RP5VD66I.js',
    'Importing a module script failed.', 'error loading dynamically imported module: https://momevia.io.vn/x.js'])
    assert.equal(isModuleLoadError(new TypeError(text)), true, text);
  assert.equal(isModuleLoadError(new TypeError('Failed to fetch')), false);
  assert.equal(isModuleLoadError(new Error('Failed to fetch dynamically imported module: x')), false);
  assert.equal(isModuleLoadError(null), false);
});

test('Chỉ tự tải lại một lần mỗi phút, không lặp vô hạn; không có sessionStorage thì không tải lại', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  let reloads = 0;
  const reload = () => { reloads++; };
  assert.equal(reloadAfterModuleError({ storage, now: 1_000_000, reload }), true);
  assert.equal(reloadAfterModuleError({ storage, now: 1_030_000, reload }), false);
  assert.equal(reloads, 1);
  assert.equal(reloadAfterModuleError({ storage, now: 1_061_000, reload }), true);
  assert.equal(reloads, 2);
  const blocked = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); } };
  assert.equal(reloadAfterModuleError({ storage: blocked, now: 1, reload }), false);
  assert.equal(reloads, 2);
});
