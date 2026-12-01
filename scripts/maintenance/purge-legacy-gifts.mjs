// Xoá quà cũ (tạo từ kho mẫu hoặc trình Canvas cũ) ở mọi trạng thái: đang hoạt động, đã thu hồi, hết hạn.
// Thiệp Card Studio được giữ nguyên.
//
//   node scripts/maintenance/purge-legacy-gifts.mjs            # chạy thử: chỉ đếm, không đổi dữ liệu
//   node scripts/maintenance/purge-legacy-gifts.mjs --confirm  # thực hiện trong một transaction
//
// Quà cũ = quà không có phiên bản thiết kế chứa `cardStudio` (gồm quà legacy, quà từ mẫu và quà Canvas trống).
// Xoá kèm hồi đáp, tham chiếu ảnh và yêu cầu xuất bản của quà đó.
// Quà đã tiêu một lượt xuất bản trả phí (publication_credits) được GIỮ LẠI làm chứng từ thanh toán:
// chúng không hiện trong Không gian của tôi và không mở được, nhưng đối soát vẫn khớp.
// Tệp ảnh trong thư mục media không bị đụng tới.
import { parseArgs } from 'node:util';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';

const { values } = parseArgs({ options: { confirm: { type: 'boolean', default: false } } });

const LEGACY = `NOT EXISTS (SELECT 1 FROM design_versions v
  WHERE v.id=g.design_version_id AND JSON_CONTAINS_PATH(v.document,'one','$.cardStudio'))`;

async function tableExists(connection, name) {
  const [[row]] = await connection.execute(
    'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?', [name]);
  return Number(row.n) > 0;
}

const client = new MySqlClient();
try {
  const pool = await client.pool();
  const connection = await pool.getConnection();
  try {
    const credits = await tableExists(connection, 'publication_credits');
    const PAID = credits ? 'EXISTS (SELECT 1 FROM publication_credits c WHERE c.gift_id=g.id)' : 'FALSE';
    const [[removable]] = await connection.execute(`SELECT COUNT(*) AS n FROM gifts g WHERE ${LEGACY} AND NOT (${PAID})`);
    const [[kept]] = await connection.execute(`SELECT COUNT(*) AS n FROM gifts g WHERE ${LEGACY} AND (${PAID})`);
    const [[cards]] = await connection.execute(`SELECT COUNT(*) AS n FROM gifts g WHERE NOT (${LEGACY})`);
    console.log(`Quà cũ sẽ xoá hẳn: ${removable.n}; quà cũ giữ làm chứng từ (đã tiêu lượt xuất bản trả phí): ${kept.n}; thiệp Card Studio giữ nguyên: ${cards.n}.`);
    if (!values.confirm) {
      console.log('Chạy thử: chưa thay đổi dữ liệu. Thêm --confirm để thực hiện.');
    } else {
      await connection.beginTransaction();
      try {
        await connection.execute(`CREATE TEMPORARY TABLE purge_gifts (id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY)
          SELECT g.id FROM gifts g WHERE ${LEGACY} AND NOT (${PAID})`);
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
