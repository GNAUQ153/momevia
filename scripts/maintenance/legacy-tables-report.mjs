// Báo cáo CHỈ ĐỌC trước khi chạy migration 042 (xoá bảng chợ mẫu cũ). Không ghi, không xoá gì.
//
//   node scripts/maintenance/legacy-tables-report.mjs
//
// Danh sách bảng đọc thẳng từ file migration nên luôn khớp với thứ sẽ bị xoá:
// - Số dòng của từng bảng sắp xoá; bảng đơn hàng/thanh toán cũ (được migration chặn) phải bằng 0.
// - Khoá ngoại từ bảng khác còn trỏ vào danh sách xoá (chỉ được phép designs_template_fk, gifts_template_fk).
// Kết luận "có thể chạy" thì thoát mã 0, ngược lại thoát mã 1.
import { readFile } from 'node:fs/promises';
import { loadEnvironment } from '../../src/shared/config.mjs';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';

const VERSION = '042_drop_legacy_marketplace';
const ALLOWED_REFS = new Set(['designs_template_fk', 'gifts_template_fk']);

const sql = (await readFile(new URL(`../../database/migrations/${VERSION}.sql`, import.meta.url), 'utf8'))
  .replace(/^\s*--[^\r\n]*/gm, '');
const dropped = sql.match(/^\s*DROP\s+TABLE\s+IF\s+EXISTS\s+([a-z0-9_,\s]+?)\s*;/im)[1].split(',').map(name => name.trim());
const guarded = new Set([...sql.matchAll(/\(SELECT COUNT\(\*\) FROM ([a-z0-9_]+)\)/g)].map(match => match[1]));
const isTable = name => /^[a-z0-9_]+$/.test(name);
if (!dropped.length || !dropped.every(isTable) || ![...guarded].every(name => dropped.includes(name)))
  throw new Error(`Không đọc được danh sách bảng trong ${VERSION}.sql.`);

async function report(client) {
  const [[{ db }]] = await client.execute('SELECT DATABASE() AS db');
  const [applied] = await client.execute('SELECT version FROM schema_migrations ORDER BY version');
  const versions = applied.map(row => row.version);
  console.log(`Database: ${db}; migration mới nhất đã chạy: ${versions.at(-1) ?? '(chưa có)'}`);
  if (versions.includes(VERSION)) return console.log(`${VERSION} đã được áp dụng; không còn gì để kiểm tra.`);

  const [existing] = await client.execute(`SELECT TABLE_NAME AS name FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`);
  const present = new Set(existing.map(row => row.name));
  const problems = [];
  const rows = [];
  for (const name of dropped) {
    // Tên bảng đã được kiểm tra bằng regex ở trên, nối vào SQL an toàn.
    const count = present.has(name) ? Number((await client.execute(`SELECT COUNT(*) AS n FROM \`${name}\``))[0][0].n) : null;
    rows.push({ table: name, rows: count ?? 'không có', mustBeEmpty: guarded.has(name) ? 'có' : '' });
    if (guarded.has(name) && count) problems.push(`${name} còn ${count} dòng (migration sẽ dừng).`);
  }
  console.table(rows);

  const [refs] = await client.execute(`SELECT CONSTRAINT_NAME AS name, TABLE_NAME AS fromTable, REFERENCED_TABLE_NAME AS toTable
    FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() ORDER BY TABLE_NAME, CONSTRAINT_NAME`);
  const outside = refs.filter(ref => dropped.includes(ref.toTable) && !dropped.includes(ref.fromTable));
  console.log('Khoá ngoại từ bảng còn giữ trỏ vào bảng sắp xoá:');
  console.table(outside.map(ref => ({ ...ref, action: ALLOWED_REFS.has(ref.name) ? 'migration gỡ' : 'CHẶN' })));
  for (const ref of outside) if (!ALLOWED_REFS.has(ref.name)) problems.push(`Khoá ngoại ${ref.name} (${ref.fromTable} → ${ref.toTable}) chưa được xử lý.`);
  for (const name of ALLOWED_REFS)
    if (!outside.some(ref => ref.name === name)) problems.push(`Không thấy khoá ngoại ${name}; ALTER ... DROP FOREIGN KEY sẽ lỗi.`);

  if (problems.length) {
    console.log(`\nCHƯA THỂ chạy ${VERSION}:\n- ${problems.join('\n- ')}`);
    process.exitCode = 1;
    return;
  }
  const withData = rows.filter(row => typeof row.rows === 'number' && row.rows > 0).map(row => `${row.table} (${row.rows})`);
  console.log(`\nCó thể chạy ${VERSION}. Bảng còn dữ liệu sẽ mất (cần bản sao lưu): ${withData.join(', ') || 'không có'}.`);
}

loadEnvironment();
const client = new MySqlClient();
try {
  await report(client);
} finally {
  await client.close();
}
