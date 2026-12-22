import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addedEntries, changelogStatus, isProductFile } from '../../../../scripts/quality/changelog-check.mjs';

const diff = lines => ['diff --git a/CHANGELOG.md b/CHANGELOG.md', '+++ b/CHANGELOG.md', '@@ -1,1 +1,4 @@', ...lines].join('\n');

test('Chỉ code đưa lên production mới bắt buộc ghi CHANGELOG', () => {
  for (const file of ['src/modules/gifts/photo.mjs', 'web/css/card-studio.css', 'database/migrations/043_card_inboxes.sql', 'deploy/hostinger/api-relay.php', 'services/x.mjs', 'gateway.mjs'])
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
  assert.equal(changelogStatus(['tests/unit/a.test.mjs', 'docs/FRONTEND.md']).ok, true);
});

test('Đọc được diff CRLF', () => {
  assert.deepEqual(addedEntries('+++ b/CHANGELOG.md\r\n+- Mục mới\r\n+  - Mục con\r\n'), ['- Mục mới', '- Mục con']);
});
