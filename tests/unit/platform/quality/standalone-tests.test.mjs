import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { standaloneTests } from '../../../../scripts/quality/standalone-tests.mjs';

const root = new URL('../../../../', import.meta.url);
const ciFile = new URL('.github/workflows/ci.yml', root);

// Các test tự dựng fixture không nằm trong npm test; danh sách này là nơi duy nhất CI gọi tới chúng.
test('Danh sách test độc lập chỉ trỏ tới file đang có và không lặp', () => {
  assert(standaloneTests.length >= 10);
  const keys = standaloneTests.map(({ file, args = [] }) => [file, ...args].join(' '));
  assert.equal(new Set(keys).size, keys.length);
  for (const { file } of standaloneTests) {
    assert(fs.existsSync(new URL(file, root)), `Không thấy ${file}`);
    assert.doesNotMatch(file, /\.test\.mjs$/, `${file} đã chạy trong npm test`);
  }
});

test('CI chạy bộ test độc lập và job đóng gói chờ bộ này', { skip: !fs.existsSync(ciFile) && 'Gói release không có .github' }, () => {
  const ci = fs.readFileSync(ciFile, 'utf8');
  const scripts = JSON.parse(fs.readFileSync(new URL('package.json', root), 'utf8')).scripts;
  assert.equal(scripts['test:standalone'], 'node scripts/quality/run-standalone-tests.mjs');
  assert.match(ci, /\n {6}- run: npm run test:standalone\r?\n/);
  assert.match(ci, /needs: \[test, canvas-mysql, standalone\]/);
  // Hai unit test chỉ chạy được trên MySQL thật được bật trong job MySQL.
  assert.match(ci, /TEST_ADMIN_ACCOUNTS_MYSQL=1 node --test tests\/unit\/identity\/accounts\/admin-accounts\.test\.mjs/);
  assert.match(ci, /TEST_ADMIN_RESOURCES_MYSQL=1 node --test tests\/unit\/studio\/catalog\/admin-studio-resources\.test\.mjs/);
});
