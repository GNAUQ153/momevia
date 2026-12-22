import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// `railway up` đọc .gitignore khi upload. File đã commit mà vẫn bị ignore sẽ có trên CI
// (lấy code bằng git) nhưng thiếu trên Railway, làm build production hỏng.
const root = fileURLToPath(new URL('../../../..', import.meta.url));
const git = args => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
const insideRepo = git(['rev-parse', '--is-inside-work-tree']).stdout.trim() === 'true';

test('Không có file đã commit nào bị .gitignore loại khỏi lần upload Railway', { skip: !insideRepo && 'Gói release không có thư mục .git' }, () => {
  const result = git(['ls-files', '-ci', '--exclude-standard']);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.split('\n').filter(Boolean), []);
});
