// Dọn bản nháp của trình Canvas và Envelope Studio cũ (Card Studio là trình thiết kế duy nhất).
//
//   node scripts/maintenance/purge-legacy-drafts.mjs            # chạy thử: chỉ đếm, không đổi dữ liệu
//   node scripts/maintenance/purge-legacy-drafts.mjs --confirm  # thực hiện trong một transaction
//
// Bản nháp cũ chưa từng xuất bản và không có thanh toán: XOÁ HẲN (kèm phiên bản, ảnh, lịch sử thao tác).
// Bản nháp cũ đã xuất bản hoặc có ngữ cảnh thanh toán: chỉ LƯU TRỮ (archived_at), vì quà đã gửi và chứng từ
// thanh toán là dữ liệu cần giữ. Bản nháp lưu trữ không hiện trong Studio và không mở được.
// Ảnh của bản nháp bị xoá chỉ bị gỡ khỏi cơ sở dữ liệu; tệp trong thư mục media không bị đụng tới.
import { parseArgs } from 'node:util';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';

const { values } = parseArgs({ options: { confirm: { type: 'boolean', default: false } } });

const LEGACY = "NOT JSON_CONTAINS_PATH(d.document,'one','$.cardStudio') AND NOT JSON_CONTAINS_PATH(d.provenance,'one','$.purged')";
const PUBLISHED = `EXISTS (SELECT 1 FROM design_versions v JOIN gifts g ON g.design_version_id=v.id WHERE v.design_id=d.id)
  OR EXISTS (SELECT 1 FROM gift_publication_requests p WHERE p.design_id=d.id)
  OR EXISTS (SELECT 1 FROM checkout_design_contexts c WHERE c.design_id=d.id)`;

async function plan(connection) {
  const [[removable]] = await connection.execute(`SELECT COUNT(*) AS n FROM designs d WHERE ${LEGACY} AND NOT (${PUBLISHED})`);
  const [[archivable]] = await connection.execute(`SELECT COUNT(*) AS n FROM designs d WHERE ${LEGACY} AND d.archived_at IS NULL AND (${PUBLISHED})`);
  return { remove: Number(removable.n), archive: Number(archivable.n) };
}

const client = new MySqlClient();
try {
  const pool = await client.pool();
  const connection = await pool.getConnection();
  try {
    const counts = await plan(connection);
    console.log(`Bản nháp cũ sẽ xoá hẳn: ${counts.remove}; sẽ lưu trữ (đã xuất bản/có thanh toán): ${counts.archive}.`);
    if (!values.confirm) {
      console.log('Chạy thử: chưa thay đổi dữ liệu. Thêm --confirm để thực hiện.');
    } else {
      await connection.beginTransaction();
      try {
        await connection.execute(`CREATE TEMPORARY TABLE purge_designs (id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY)
          SELECT d.id FROM designs d WHERE ${LEGACY} AND NOT (${PUBLISHED})`);
        // Thứ tự xoá theo khoá ngoại: tham chiếu ảnh → ảnh → phiên bản → lịch sử → bản nháp.
        for (const table of ['design_asset_refs', 'design_assets', 'design_versions', 'design_mutations', 'design_create_requests'])
          await connection.execute(`DELETE t FROM ${table} t JOIN purge_designs p ON p.id=t.design_id`);
        const [removed] = await connection.execute('DELETE d FROM designs d JOIN purge_designs p ON p.id=d.id');
        const [archived] = await connection.execute(`UPDATE designs d SET d.archived_at=UTC_TIMESTAMP(3) WHERE ${LEGACY} AND d.archived_at IS NULL AND (${PUBLISHED})`);
        await connection.execute('DROP TEMPORARY TABLE purge_designs');
        await connection.commit();
        console.log(`Đã xoá ${removed.affectedRows} bản nháp cũ và lưu trữ ${archived.affectedRows} bản nháp đã xuất bản/có thanh toán.`);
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
