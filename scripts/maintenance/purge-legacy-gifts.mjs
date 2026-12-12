// Xoá quà cũ (tạo từ kho mẫu hoặc trình Canvas cũ) ở mọi trạng thái: đang hoạt động, đã thu hồi, hết hạn.
// Thiệp Card Studio được giữ nguyên.
//
//   node scripts/maintenance/purge-legacy-gifts.mjs            # chạy thử: chỉ đếm, không đổi dữ liệu
//   node scripts/maintenance/purge-legacy-gifts.mjs --confirm  # thực hiện trong một transaction
//
// Quà cũ = quà không có phiên bản thiết kế chứa `cardStudio` (gồm quà legacy, quà từ mẫu và quà Canvas trống).
// Xoá kèm hồi đáp, tham chiếu ảnh và yêu cầu xuất bản của quà đó.
// Tệp ảnh trong thư mục media không bị đụng tới.
import { parseArgs } from 'node:util';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';

const { values } = parseArgs({ options: { confirm: { type: 'boolean', default: false } } });

const LEGACY = `NOT EXISTS (SELECT 1 FROM design_versions v
  WHERE v.id=g.design_version_id AND JSON_CONTAINS_PATH(v.document,'one','$.cardStudio'))`;

const client = new MySqlClient();
try {
  const pool = await client.pool();
  const connection = await pool.getConnection();
  try {
    const [[removable]] = await connection.execute(`SELECT COUNT(*) AS n FROM gifts g WHERE ${LEGACY}`);
    const [[cards]] = await connection.execute(`SELECT COUNT(*) AS n FROM gifts g WHERE NOT (${LEGACY})`);
    console.log(`Quà cũ sẽ xoá hẳn: ${removable.n}; thiệp Card Studio giữ nguyên: ${cards.n}.`);
    if (!values.confirm) {
      console.log('Chạy thử: chưa thay đổi dữ liệu. Thêm --confirm để thực hiện.');
    } else {
      await connection.beginTransaction();
      try {
        await connection.execute(`CREATE TEMPORARY TABLE purge_gifts (id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY)
          SELECT g.id FROM gifts g WHERE ${LEGACY}`);
        // Thứ tự xoá theo khoá ngoại: hồi đáp → tham chiếu ảnh → yêu cầu xuất bản → quà.
        for (const table of ['gift_replies', 'gift_asset_refs', 'gift_publication_requests'])
          await connection.execute(`DELETE t FROM ${table} t JOIN purge_gifts p ON p.id=t.gift_id`);
        const [removed] = await connection.execute('DELETE g FROM gifts g JOIN purge_gifts p ON p.id=g.id');
        await connection.execute('DROP TEMPORARY TABLE purge_gifts');
        await connection.commit();
        console.log(`Đã xoá ${removed.affectedRows} quà cũ.`);
      } catch (error) {
        await connection.rollback();
        throw error;
      }
    }
  } finally {
    connection.release();
  }
} finally {
  await client.close?.();
}
