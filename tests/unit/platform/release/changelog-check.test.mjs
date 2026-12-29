import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addedEntries, changelogStatus, isProductFile, readChangelogStatus } from '../../../../scripts/quality/changelog-check.mjs';

const diff = lines => ['diff --git a/CHANGELOG.md b/CHANGELOG.md', '+++ b/CHANGELOG.md', '@@ -1,1 +1,4 @@', ...lines].join('\n');

test('Chỉ code đưa lên production mới bắt buộc ghi CHANGELOG', () => {
  for (const file of ['src/modules/gifts/photo.mjs', 'web/css/card-studio.css', 'database/migrations/043_card_inboxes.sql', 'deploy/hostinger/api-relay.php', 'services/x.mjs', 'private-console/http.mjs', 'gateway.mjs'])
    assert.equal(isProductFile(file), true, file);
  for (const file of ['tests/unit/a.test.mjs', 'docs/OPERATIONS.md', 'scripts/build/hostinger.mjs', '.github/workflows/ci.yml', 'README.md', 'CHANGELOG.md', 'package.json'])
    assert.equal(isProductFile(file), false, file);
});

test('PR sửa code sản phẩm phải thêm ít nhất một gạch đầu dòng vào CHANGELOG', () => {
  const files = ['web/js/pages/home.js', 'CHANGELOG.md'];
  assert.equal(changelogStatus(['web/js/pages/home.js']).ok, false);
  // Chỉ thêm tiêu đề hoặc dòng trống thì chưa đủ.
  assert.equal(changelogStatus(files, diff(['+## Unreleased - Trang chủ (2026-12-15)', '+'])).ok, false);
  const status = changelogStatus(files, diff(['+## Unreleased - Trang chủ (2026-12-15)', '+', '+- Trang chủ có nút mới.', ' - Mục cũ giữ nguyên.', '-- Mục bị xoá.']));
  assert.equal(status.ok, true);
  assert.deepEqual(status.entries, ['- Trang chủ có nút mới.']);
  // PR chỉ sửa test/tài liệu thì không cần CHANGELOG.
  assert.equal(changelogStatus(['tests/unit/a.test.mjs', 'docs/ARCHITECTURE.md']).ok, true);
});

test('Đọc được diff CRLF', () => {
  assert.deepEqual(addedEntries('+++ b/CHANGELOG.md\r\n+- Mục mới\r\n+  - Mục con\r\n'), ['- Mục mới', '- Mục con']);
});

test('Staged và PR dùng cùng quy tắc cho tệp bị xóa hoặc chuyển ra khỏi production', () => {
  const base = '0123456789abcdef0123456789abcdef01234567';
  for (const target of ['--staged', 'origin/main']) {
    const comparison = target === '--staged' ? '--cached' : `${base}...HEAD`;
    function fixture(paths, patch) {
      return readChangelogStatus(target, (...args) => {
        if (args[0] === 'rev-parse') {
          assert.equal(target, 'origin/main');
          assert.deepEqual(args, ['rev-parse', '--verify', '--end-of-options', 'origin/main^{commit}']);
          return `${base}\n`;
        }
        assert.deepEqual(args.slice(0, 4), ['diff', '--no-renames', '--no-relative', comparison]);
        if (args.includes('--name-only')) {
          assert.ok(args.includes('-z'));
          return `${paths.join('\0')}\0`;
        }
        assert.equal(args.at(-1), ':(top,literal)CHANGELOG.md');
        return patch;
      });
    }

    const docs = ['docs/tệp có khoảng trắng.md', 'docs/tệp\nsrc/không-phải-tệp-sản-phẩm.mjs', 'tests/unit/example.test.mjs'];
    assert.equal(fixture(docs, '').ok, true);

    const removed = ['deploy/hostinger/old.php', 'src/previous.mjs'];
    const paths = [...docs, ...removed];
    assert.deepEqual(fixture(paths, diff(['+## Unreleased'])), { product: removed, entries: [], ok: false });
    assert.deepEqual(fixture(paths, diff(['+- Cập nhật triển khai.'])), {
      product: removed, entries: ['- Cập nhật triển khai.'], ok: true,
    });
  }
});
