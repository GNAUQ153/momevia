// Áp dụng cùng quy tắc cho các thay đổi đã stage và diff của PR.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Những phần được đưa lên production (Railway, Hostinger) hoặc đổi cơ sở dữ liệu.
const productPaths = [/^src\//, /^web\//, /^services\//, /^private-console\//, /^database\//, /^deploy\//, /^gateway\.mjs$/, /^railpack\.json$/];

export function isProductFile(file) {
  return productPaths.some(pattern => pattern.test(file));
}

// Dòng gạch đầu dòng mới thêm vào CHANGELOG (bỏ qua dòng chỉ đổi khoảng trắng hay tiêu đề).
export function addedEntries(diff) {
  return diff.split(/\r?\n/)
    .filter(line => line.startsWith('+') && !line.startsWith('+++'))
    .map(line => line.slice(1).trim())
    .filter(line => /^-\s+\S/.test(line));
}

export function changelogStatus(files, changelogDiff = '') {
  const product = files.filter(isProductFile);
  const entries = addedEntries(changelogDiff);
  return { product, entries, ok: product.length === 0 || entries.length > 0 };
}

function git(...args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
  });
}

export function readChangelogStatus(target, runGit = git) {
  const comparison = target === '--staged'
    ? '--cached'
    : `${runGit('rev-parse', '--verify', '--end-of-options', `${target}^{commit}`).trim()}...HEAD`;
  // Đọc cả đường dẫn cũ và mới khi đổi tên để phát hiện tệp được chuyển ra khỏi phạm vi production.
  const options = ['diff', '--no-renames', '--no-relative', comparison];
  const files = runGit(...options, '--name-only', '-z', '--').split('\0').filter(Boolean);
  const diff = runGit(...options, '--no-ext-diff', '--no-textconv', '--no-color', '--', ':(top,literal)CHANGELOG.md');
  return changelogStatus(files, diff);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = process.argv[2];
  if (!target || process.argv.length !== 3) {
    throw new Error('Cách dùng: node scripts/quality/changelog-check.mjs [--staged | <nhánh gốc, ví dụ origin/main>]');
  }
  const staged = target === '--staged';
  const status = readChangelogStatus(target);
  if (status.ok) {
    console.log(status.product.length
      ? `PASS CHANGELOG có ${status.entries.length} mục mới cho ${status.product.length} tệp sản phẩm đã sửa.`
      : `PASS ${staged ? 'Phần đã stage' : 'PR'} không sửa code sản phẩm, không cần ghi CHANGELOG.`);
  } else {
    const sample = status.product.slice(0, 8).map(file => `  - ${JSON.stringify(file)}`).join('\n');
    if (!staged) {
      console.log(`::error file=CHANGELOG.md::PR sửa ${status.product.length} tệp sản phẩm nhưng chưa thêm mục nào vào CHANGELOG.md.`);
    }
    console.log([
      `${staged ? 'Phần đã stage' : 'PR này'} sửa code chạy trên production nhưng CHANGELOG.md chưa có mục mới. Ví dụ tệp đã sửa:`,
      sample,
      '',
      `Thêm vào đầu CHANGELOG.md một mục như sau, sau đó ${staged ? 'stage CHANGELOG.md và kiểm tra lại' : 'push lại'}.`,
      '  ## Unreleased - <tên thay đổi> (YYYY-MM-DD)',
      '',
      '  - <Người dùng thấy gì khác, viết bằng tiếng Việt dễ hiểu>',
      '  - <Ghi chú triển khai nếu có: cần deploy Railway, cần chạy migration…>',
      ...(staged ? [] : ['', 'Nếu thay đổi thật sự không cần ghi (ví dụ chỉ đổi định dạng code), gắn nhãn "skip-changelog" cho PR.']),
    ].join('\n'));
    process.exitCode = 1;
  }
}
