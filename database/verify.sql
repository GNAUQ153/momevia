-- Chạy trên mysql database đã chọn, không dùng tiền tố schema PostgreSQL.
SELECT 'users' AS collection, COUNT(*) AS total_rows FROM users
UNION ALL SELECT 'sessions', COUNT(*) FROM sessions
UNION ALL SELECT 'designs', COUNT(*) FROM designs
UNION ALL SELECT 'gifts', COUNT(*) FROM gifts
UNION ALL SELECT 'replies', COUNT(*) FROM gift_replies
UNION ALL SELECT 'card_plan_orders', COUNT(*) FROM card_plan_orders
UNION ALL SELECT 'requests', COUNT(*) FROM support_requests
ORDER BY collection;
SELECT COUNT(*) AS test_card_plan_orders FROM card_plan_orders WHERE is_test = 1;
SELECT version, applied_at FROM schema_migrations ORDER BY applied_at;
