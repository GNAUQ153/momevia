import { loadEnvironment } from '../../src/shared/config.mjs';
import { MySqlClient } from '../../src/infrastructure/mysql/client.mjs';

// Bảng ứng dụng đang dùng. Bảng của chợ mẫu/thanh toán mẫu cũ không còn bắt buộc
// (dọn ở migration riêng sau khi sao lưu).
const requiredTables = [
  'users', 'sessions', 'support_requests', 'gifts', 'gift_replies', 'gift_publication_requests',
  'designs', 'design_versions', 'design_assets', 'design_asset_refs', 'gift_asset_refs',
  'card_plan_settings', 'card_plans', 'card_plan_orders', 'payos_merchant_budget',
];
const requiredMigrations = ['001_initial', '002_support_user_bridge', '003_identity_catalog', '031_card_plans', '037_payos_merchant_budget'];

loadEnvironment();
const client = new MySqlClient();
try {
  const [tables] = await client.execute(`
    SELECT table_name AS name, ENGINE AS engine
    FROM information_schema.TABLES
    WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
  `);
  const engines = new Map(tables.map(row => [row.name, row.engine]));
  for (const name of requiredTables) {
    if (!engines.has(name)) throw new Error(`Thiếu bảng: ${name}`);
    if (engines.get(name) !== 'InnoDB') throw new Error(`Bảng ${name} không dùng InnoDB`);
  }
  const [migrations] = await client.execute('SELECT version FROM schema_migrations ORDER BY version');
  const versions = migrations.map(row => row.version);
  const missing = requiredMigrations.filter(version => !versions.includes(version));
  if (missing.length) throw new Error(`Thiếu migration: ${missing.join(', ')}`);
  const [bridge] = await client.execute(`
    SELECT column_name AS name FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'support_requests' AND column_name = 'legacy_user_id'
  `);
  if (bridge.length !== 1) throw new Error('Thiếu cột bridge Support.');
  const [counts] = await client.execute(`
    SELECT (SELECT COUNT(*) FROM users) AS users_count,
           (SELECT COUNT(*) FROM support_requests) AS support_count,
           (SELECT COUNT(*) FROM designs) AS designs_count,
           (SELECT COUNT(*) FROM gifts) AS gifts_count,
           (SELECT COUNT(*) FROM gift_replies) AS replies_count,
           (SELECT COUNT(*) FROM card_plan_orders) AS card_plan_orders_count
  `);
  console.log('PASS - MySQL Schema', versions);
  console.log('Số bản ghi:', counts[0]);
} catch (error) {
  console.error('FAIL - MySQL:', error.message);
  process.exitCode = 1;
} finally {
  await client.close();
}
