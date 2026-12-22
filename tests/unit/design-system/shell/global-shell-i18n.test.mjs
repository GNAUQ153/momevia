import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkAppShellCopy } from '../../../../scripts/quality/check-ui-i18n.mjs';

const source = fs.readFileSync(new URL('../../../../web/js/app/main.js', import.meta.url), 'utf8');

test('App Shell không có chữ tiếng Việt viết cứng trong main.js', () => {
  assert.deepEqual(checkAppShellCopy(source), []);
});

test('App Shell audit rejects newly introduced hardcoded Vietnamese UI strings', () => {
  assert.deepEqual(checkAppShellCopy('const filter = "Lễ hội";'), []);
  assert.deepEqual(checkAppShellCopy('const button = "Hoàn tiền ngay";').map(item => item.value), ['Hoàn tiền ngay']);
});
