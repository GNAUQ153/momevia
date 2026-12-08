// Xoá hẳn thiệp đã gửi, bản nháp/thiệp đang làm và phản hồi của người nhận được TẠO trong một khoảng ngày (giờ Việt Nam).
//
//   node scripts/maintenance/purge-period.mjs --from 2026-11-01 --to 2026-12-05            # chạy thử
//   node scripts/maintenance/purge-period.mjs --from 2026-11-01 --to 2026-12-05 --confirm  # thực hiện
//
// --from / --to là ngày đầu và ngày cuối (tính cả hai ngày), theo giờ Việt Nam.
// Chạy thử thực hiện đúng mọi lệnh xoá trong một transaction rồi ROLLBACK: số liệu in ra là số thật sẽ xoá,
// và thứ tự khoá ngoại đã được kiểm chứng, nhưng dữ liệu không đổi và không tệp nào bị xoá.
//
// Được GIỮ LẠI (in ra số lượng):
// - Thiệp đã tiêu một lượt xuất bản trả phí (publication_credits): chứng từ thanh toán.
// - Bản nháp còn thiệp gửi NGOÀI khoảng ngày, có ngữ cảnh thanh toán mẫu (checkout_design_contexts)
//   hoặc có đơn gói thiệp thật (card_plan_orders.is_test = 0).
// - Bản nháp có ảnh/nhạc mà thiết kế hay thiệp khác còn dùng: chỉ xoá nội dung (giống "Xoá vĩnh viễn" trong
//   Thùng rác), giữ dòng định danh để ảnh dùng chung không vỡ.
// Gói thiệp và đơn thử (is_test = 1, demo, grant) của bản nháp bị xoá được xoá theo.
// Tệp ảnh/nhạc chỉ bị xoá khỏi thư mục media SAU KHI transaction đã commit, và chỉ khi không dòng nào còn trỏ tới.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';
import { dataPath } from '../../src/shared/paths.mjs';

const { values } = parseArgs({ options: {
  from: { type: 'string' },
  to: { type: 'string' },
  confirm: { type: 'boolean', default: false },
} });

// Đổi ngày giờ Việt Nam sang chuỗi DATETIME UTC của MySQL.
function vnDayStart(day, label) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) throw new Error(`Thiếu hoặc sai --${label} (dạng YYYY-MM-DD).`);
  const start = Date.parse(day + 'T00:00:00+07:00');
  if (!Number.isFinite(start) || new Date(start + 7 * 3600000).toISOString().slice(0, 10) !== day)
    throw new Error(`Ngày --${label} không hợp lệ.`);
  return start;
}
const sqlDate = ms => new Date(ms).toISOString().slice(0, 23).replace('T', ' ');

const from = vnDayStart(values.from, 'from');
const until = vnDayStart(values.to, 'to') + 86400000;
if (until <= from) throw new Error('--to phải từ --from trở đi.');
if (until > Date.now()) throw new Error('--to phải là ngày đã qua.');
const WINDOW = [sqlDate(from), sqlDate(until)];

const mediaRoot = dataPath('designs', 'assets');
const CHUNK = 500;

async function tableExists(tx, name) {
  const [[row]] = await tx.execute(
    'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?', [name]);
  return Number(row.n) > 0;
}
async function select(tx, sql, params = []) {
  const [rows] = await tx.execute(sql, params);
  return rows;
}
// Chạy câu lệnh có ":ids" theo từng lô id; trả về các dòng SELECT gộp lại hoặc tổng số dòng bị ảnh hưởng.
async function chunked(tx, sql, list, extra = []) {
  const rows = [];
  let affected = 0;
  for (let i = 0; i < list.length; i += CHUNK) {
    const part = list.slice(i, i + CHUNK);
    const [result] = await tx.execute(sql.replace(':ids', part.map(() => '?').join(',')), [...part, ...extra]);
    if (Array.isArray(result)) rows.push(...result);
    else affected += result.affectedRows;
  }
  return { rows, affected };
}
const sum = rows => rows.reduce((total, row) => total + Number(row.n), 0);

async function purge(tx) {
  const has = {};
  for (const name of ['publication_credits', 'gift_publication_requests', 'gift_moderation', 'card_plans', 'card_plan_orders',
    'card_plan_requests', 'card_plan_refund_cases', 'card_plan_inquiries', 'checkout_design_contexts'])
    has[name] = await tableExists(tx, name);
  const report = {};

  // 1. Thiệp gửi trong khoảng ngày, trừ thiệp đã tiêu lượt xuất bản trả phí.
  const PAID_GIFT = has.publication_credits ? 'EXISTS (SELECT 1 FROM publication_credits c WHERE c.gift_id=g.id)' : 'FALSE';
  const gifts = (await select(tx, `SELECT g.id FROM gifts g WHERE g.created_at>=? AND g.created_at<? AND NOT (${PAID_GIFT}) FOR UPDATE`, WINDOW))
    .map(row => row.id);
  report.giftsKeptPaid = sum(await select(tx,
    `SELECT COUNT(*) AS n FROM gifts g WHERE g.created_at>=? AND g.created_at<? AND (${PAID_GIFT})`, WINDOW));
  report.repliesOutsideWindow = sum((await chunked(tx,
    'SELECT COUNT(*) AS n FROM gift_replies WHERE gift_id IN (:ids) AND created_at>=?', gifts, [WINDOW[1]])).rows);
  const giftChildren = ['gift_replies', 'gift_asset_refs'];
  if (has.gift_publication_requests) giftChildren.push('gift_publication_requests');
  if (has.gift_moderation) giftChildren.push('gift_moderation'); // gift_moderation_events tự xoá theo (CASCADE)
  for (const table of giftChildren)
    report[table] = (await chunked(tx, `DELETE FROM ${table} WHERE gift_id IN (:ids)`, gifts)).affected;
  report.gifts = (await chunked(tx, 'DELETE FROM gifts WHERE id IN (:ids)', gifts)).affected;

  // 2. Bản nháp tạo trong khoảng ngày (mẫu của kho Studio nằm ở bảng studio_catalog_*, không bị đụng tới).
  //    Thiệp trong khoảng ngày đã xoá ở bước 1, nên "còn thiệp" nghĩa là thiệp gửi ngoài khoảng ngày.
  const keep = ['EXISTS (SELECT 1 FROM design_versions v JOIN gifts g ON g.design_version_id=v.id WHERE v.design_id=d.id)'];
  if (has.gift_publication_requests) keep.push('EXISTS (SELECT 1 FROM gift_publication_requests q WHERE q.design_id=d.id)');
  if (has.checkout_design_contexts) keep.push('EXISTS (SELECT 1 FROM checkout_design_contexts c WHERE c.design_id=d.id)');
  if (has.card_plan_orders) keep.push('EXISTS (SELECT 1 FROM card_plan_orders o WHERE o.design_id=d.id AND o.is_test=0)');
  const KEEP = keep.join(' OR ');
  const candidates = (await select(tx,
    `SELECT d.id FROM designs d WHERE d.created_at>=? AND d.created_at<? AND NOT (${KEEP}) FOR UPDATE`, WINDOW)).map(row => row.id);
  report.designsKept = sum(await select(tx,
    `SELECT COUNT(*) AS n FROM designs d WHERE d.created_at>=? AND d.created_at<? AND (${KEEP})`, WINDOW));

  // Ảnh/nhạc của bản nháp mà bản nháp NGOÀI danh sách hoặc thiệp còn lại đang dùng → giữ dòng ảnh,
  // và bản nháp sở hữu ảnh đó chỉ bị xoá nội dung (khoá ngoại design_assets → designs).
  const inside = new Set(candidates);
  const assets = (await chunked(tx, 'SELECT id, design_id, storage_key FROM design_assets WHERE design_id IN (:ids)', candidates)).rows;
  const assetIds = assets.map(asset => asset.id);
  const used = new Set([
    ...(await chunked(tx, 'SELECT design_id, asset_id FROM design_asset_refs WHERE asset_id IN (:ids)', assetIds)).rows
      .filter(ref => !inside.has(ref.design_id)).map(ref => ref.asset_id),
    ...(await chunked(tx, 'SELECT asset_id FROM gift_asset_refs WHERE asset_id IN (:ids)', assetIds)).rows.map(ref => ref.asset_id),
  ]);
  const blank = [...new Set(assets.filter(asset => used.has(asset.id)).map(asset => asset.design_id))];
  const blanked = new Set(blank);
  const purged = candidates.filter(id => !blanked.has(id));
  const freed = assets.filter(asset => !used.has(asset.id));
  report.designsBlanked = blank.length;
  report.designsAdmin = sum((await chunked(tx,
    "SELECT COUNT(*) AS n FROM designs d JOIN users u ON u.id=d.owner_id WHERE d.id IN (:ids) AND u.role='admin'", purged)).rows);

  // 2a. Gói thiệp thử (chỉ còn đơn is_test=1/demo/grant): yêu cầu, hoàn tiền, tra cứu → đơn → gói.
  if (has.card_plans) {
    const orders = (await chunked(tx, `SELECT o.id, o.status FROM card_plan_orders o JOIN card_plans c ON c.id=o.plan_id
      WHERE c.design_id IN (:ids)`, candidates)).rows;
    const orderIds = orders.map(order => order.id);
    report.cardPlanOrders = orders.length;
    report.cardPlanOrdersPaidTest = orders.filter(order => order.status === 'paid').length;
    for (const table of ['card_plan_requests', 'card_plan_refund_cases', 'card_plan_inquiries'].filter(name => has[name]))
      await chunked(tx, `DELETE FROM ${table} WHERE order_id IN (:ids)`, orderIds);
    await chunked(tx, 'DELETE FROM card_plan_orders WHERE id IN (:ids)', orderIds);
    report.cardPlans = (await chunked(tx, 'DELETE FROM card_plans WHERE design_id IN (:ids)', candidates)).affected;
  }

  // 2b. Thứ tự khoá ngoại: tham chiếu ảnh → ảnh → phiên bản → lịch sử → bản nháp.
  report.design_asset_refs = (await chunked(tx, 'DELETE FROM design_asset_refs WHERE design_id IN (:ids)', candidates)).affected;
  report.design_assets = (await chunked(tx, 'DELETE FROM design_assets WHERE id IN (:ids)', freed.map(asset => asset.id))).affected;
  report.design_versions = (await chunked(tx, 'DELETE FROM design_versions WHERE design_id IN (:ids)', candidates)).affected;
  report.design_mutations = (await chunked(tx, 'DELETE FROM design_mutations WHERE design_id IN (:ids)', candidates)).affected;
  await chunked(tx, 'DELETE FROM design_create_requests WHERE design_id IN (:ids)', purged);
  report.designs = (await chunked(tx, 'DELETE FROM designs WHERE id IN (:ids)', purged)).affected;
  // Giống purge() của Thùng rác: giữ dòng định danh, bỏ toàn bộ nội dung, không còn hiện trong Studio.
  await chunked(tx, `UPDATE designs SET title='', document='{}', document_hash='', policy=JSON_OBJECT(),
    provenance=JSON_OBJECT('purged', TRUE), archived_at=COALESCE(archived_at, UTC_TIMESTAMP(3)) WHERE id IN (:ids)`, blank);

  // Tệp chỉ được xoá khi không dòng design_assets nào còn trỏ tới cùng storage_key.
  const keys = [...new Set(freed.map(asset => asset.storage_key))];
  const remaining = new Set((await chunked(tx, 'SELECT storage_key FROM design_assets WHERE storage_key IN (:ids)', keys)).rows
    .map(row => row.storage_key));
  const files = keys.filter(key => !remaining.has(key));
  report.files = files.length;
  report.replies = report.gift_replies;
  return { report, files };
}

async function unlinkFiles(keys) {
  let removed = 0;
  let missing = 0;
  for (const key of keys) {
    const file = path.resolve(mediaRoot, key);
    if (path.dirname(file) !== path.resolve(mediaRoot)) continue; // không bao giờ ra ngoài thư mục media
    try {
      await fs.unlink(file);
      removed += 1;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      missing += 1;
    }
  }
  return { removed, missing };
}

function print(report) {
  const lines = [
    `Khoảng ngày (giờ Việt Nam): ${values.from} → ${values.to}  (UTC ${WINDOW[0]} ≤ created_at < ${WINDOW[1]})`,
    '',
    `Thiệp đã gửi sẽ xoá:            ${report.gifts}`,
    `  phản hồi người nhận kèm theo: ${report.replies}  (trong đó ${report.repliesOutsideWindow} phản hồi gửi sau khoảng ngày)`,
    `  tham chiếu ảnh của thiệp:     ${report.gift_asset_refs}`,
    `  yêu cầu xuất bản:             ${report.gift_publication_requests ?? 0}`,
    `  hồ sơ kiểm duyệt:             ${report.gift_moderation ?? 0}`,
    `Thiệp GIỮ (đã tiêu lượt trả phí): ${report.giftsKeptPaid}`,
    '',
    `Bản nháp/thiệp đang làm sẽ xoá hẳn: ${report.designs}  (của tài khoản admin: ${report.designsAdmin})`,
    `  phiên bản: ${report.design_versions}, ảnh/nhạc: ${report.design_assets}, lịch sử thao tác: ${report.design_mutations}`,
    `  gói thiệp thử: ${report.cardPlans ?? 0}, đơn gói thử: ${report.cardPlanOrders ?? 0} (đã "paid" thử: ${report.cardPlanOrdersPaidTest ?? 0})`,
    `Bản nháp chỉ xoá nội dung (ảnh đang dùng chung): ${report.designsBlanked}`,
    `Bản nháp GIỮ (còn thiệp gửi sau khoảng ngày / có thanh toán thật): ${report.designsKept}`,
    '',
    `Tệp ảnh/nhạc sẽ xoá khỏi ${mediaRoot}: ${report.files}`,
  ];
  console.log(lines.join('\n'));
}

const client = new MySqlClient();
try {
  const pool = await client.pool();
  const tx = await pool.getConnection();
  try {
    await tx.beginTransaction();
    let result;
    try {
      result = await purge(tx);
      if (values.confirm) await tx.commit();
      else await tx.rollback();
    } catch (error) {
      await tx.rollback();
      throw error;
    }
    print(result.report);
    if (!values.confirm) {
      console.log('\nChạy thử: đã ROLLBACK, dữ liệu và tệp không đổi. Thêm --confirm để thực hiện.');
    } else {
      const files = await unlinkFiles(result.files);
      console.log(`\nĐã commit. Đã xoá ${files.removed} tệp media (${files.missing} tệp không còn trên đĩa).`);
    }
  } finally {
    tx.release();
  }
} finally {
  await client.close?.();
}
