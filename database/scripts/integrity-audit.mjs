// Các invariant liên bảng mà FK không bảo đảm; bảng chợ mẫu/thanh toán mẫu cũ không còn được kiểm.
// Mỗi kiểm tra chỉ trả số lượng, không trả ID, email hoặc dữ liệu thiệp.
const checks = [
  ['design_asset_owner', `FROM design_asset_refs r LEFT JOIN designs d ON d.id=r.design_id
    LEFT JOIN design_assets a ON a.id=r.asset_id
    WHERE d.id IS NULL OR a.id IS NULL OR d.owner_id<>a.owner_id`],
  ['gift_asset_owner', `FROM gift_asset_refs r LEFT JOIN gifts g ON g.id=r.gift_id
    LEFT JOIN design_assets a ON a.id=r.asset_id
    WHERE g.id IS NULL OR a.id IS NULL OR g.user_id<>a.owner_id`],
  ['publication_owner', `FROM gift_publication_requests r LEFT JOIN gifts g ON g.id=r.gift_id
    LEFT JOIN designs d ON d.id=r.design_id LEFT JOIN design_versions original ON original.design_id=d.id AND original.revision=r.design_revision
    LEFT JOIN design_versions v ON v.id=g.design_version_id LEFT JOIN designs current_design ON current_design.id=v.design_id
    WHERE g.id IS NULL OR d.id IS NULL OR original.id IS NULL OR v.id IS NULL OR r.owner_id<>g.user_id
    OR r.owner_id<>d.owner_id OR r.owner_id<>current_design.owner_id OR (v.id<>original.id AND (
      NOT (JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.contentEdits[last].designId')) <=> v.design_id) OR
      NOT (JSON_UNQUOTE(JSON_EXTRACT(g.payload,'$.contentEdits[last].revision')) <=> CAST(v.revision AS CHAR))))`],
];

export const integrityCheckIds = Object.freeze(checks.map(([id]) => id));

export async function readIntegrityCounts(client) {
  // Một SELECT trên InnoDB để các phép đếm dùng cùng snapshot đọc của statement.
  // CAST giữ chính xác COUNT BIGINT, kể cả khi vượt Number.MAX_SAFE_INTEGER.
  const sql = checks.map(([id, body]) => `SELECT '${id}' AS checkId, CAST(COUNT(*) AS CHAR) AS violations ${body}`).join('\nUNION ALL\n');
  const [rows] = await client.execute(sql);
  const byId = new Map();
  for (const row of rows) {
    if (!integrityCheckIds.includes(row.checkId) || byId.has(row.checkId) ||
        typeof row.violations !== 'string' || !/^(0|[1-9]\d*)$/.test(row.violations)) {
      throw new Error('Kết quả integrity audit không hợp lệ.');
    }
    byId.set(row.checkId, row.violations);
  }
  if (byId.size !== checks.length) throw new Error('Thiếu kết quả integrity audit.');
  const results = integrityCheckIds.map(id => ({ id, violations: byId.get(id) }));
  const failedChecks = results.filter(row => row.violations !== '0').map(row => row.id);
  return { status: failedChecks.length ? 'review_required' : 'ok', checks: results, failedChecks };
}

export async function auditIntegrity(client, schema) {
  // Không đọc bảng nghiệp vụ nếu schema chưa được xác minh ở phiên bản mới nhất.
  if (schema?.status !== 'latest' || schema.issues?.length || schema.remaining?.length) {
    return { status: 'skipped_schema', checks: [], failedChecks: [] };
  }
  return readIntegrityCounts(client);
}
