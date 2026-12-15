// Kiểm tra PR: sửa code chạy trên production thì phải ghi thêm mục vào CHANGELOG.md.
// PR chỉ sửa test, tài liệu, script hoặc CI thì không cần. Muốn bỏ qua có chủ đích: gắn nhãn `skip-changelog` cho PR.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Những phần được đưa lên production (Railway, Hostinger) hoặc đổi cơ sở dữ liệu.
const productPaths = [/^src\//, /^web\//, /^services\//, /^database\//, /^deploy\//, /^gateway\.mjs$/, /^railpack\.json$/];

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
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2];
  if (!base) throw new Error('Cách dùng: node scripts/quality/changelog-check.mjs <nhánh gốc, ví dụ origin/main>');
  const range = `${base}...HEAD`;
  const files = git('diff', '--name-only', range).split(/\r?\n/).filter(Boolean);
  const status = changelogStatus(files, git('diff', range, '--', 'CHANGELOG.md'));
  if (status.ok) {
    console.log(status.product.length
      ? `PASS CHANGELOG có ${status.entries.length} mục mới cho ${status.product.length} tệp sản phẩm đã sửa.`
      : 'PASS PR không sửa code sản phẩm, không cần ghi CHANGELOG.');
  } else {
    const sample = status.product.slice(0, 8).map(file => `  - ${file}`).join('\n');
    console.log(`::error file=CHANGELOG.md::PR sửa ${status.product.length} tệp sản phẩm nhưng chưa thêm mục nào vào CHANGELOG.md.`);
    console.log([
      'PR này sửa code chạy trên production nhưng CHANGELOG.md chưa có mục mới. Ví dụ tệp đã sửa:',
      sample,
      '',
      'Cách sửa: thêm vào đầu CHANGELOG.md một mục như sau rồi push lại:',
      '  ## Unreleased - <tên thay đổi> (YYYY-MM-DD)',
      '',
      '  - <Người dùng thấy gì khác, viết bằng tiếng Việt dễ hiểu>',
      '  - <Ghi chú triển khai nếu có: cần deploy Railway, cần chạy migration…>',
      '',
      'Nếu thay đổi thật sự không cần ghi (ví dụ chỉ đổi định dạng code), gắn nhãn "skip-changelog" cho PR.',
    ].join('\n'));
    process.exitCode = 1;
  }
}
