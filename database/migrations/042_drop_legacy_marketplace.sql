-- Đợt 2 dọn chợ mẫu cũ: xoá các bảng mà backend không còn đọc/ghi từ khi gỡ module checkout (đợt 1).
-- Gói thiệp (card_plan_*, payos_merchant_budget) không bị đụng tới.
-- Bảng còn dữ liệu nhưng đã ngừng dùng: templates (kho mẫu cũ, nguồn "template" trả 410), canvas_library_* (thay bằng
-- studio_catalog_*), json_storage_imports (nhật ký nhập JSON một lần). Phải sao lưu database trước khi chạy.
-- Cột template_id của designs/gifts được giữ làm dấu vết nguồn gốc; chỉ gỡ khoá ngoại trỏ vào templates.

-- Chặn trước khi đổi schema: bảng đơn hàng/thanh toán cũ phải rỗng và không bảng nào khác còn khoá ngoại trỏ vào
-- danh sách xoá. Vi phạm sẽ báo lỗi ràng buộc và chưa có bảng nào bị xoá.
CREATE TEMPORARY TABLE legacy_drop_guard (
  legacy_rows BIGINT NOT NULL,
  foreign_refs BIGINT NOT NULL,
  CONSTRAINT legacy_order_tables_must_be_empty CHECK (legacy_rows = 0),
  CONSTRAINT legacy_tables_must_be_unreferenced CHECK (foreign_refs = 0)
) ENGINE=InnoDB;

INSERT INTO legacy_drop_guard (legacy_rows, foreign_refs)
SELECT
  (SELECT COUNT(*) FROM orders) +
  (SELECT COUNT(*) FROM payment_transactions) +
  (SELECT COUNT(*) FROM payment_events) +
  (SELECT COUNT(*) FROM payment_intents) +
  (SELECT COUNT(*) FROM payment_checkout_keys) +
  (SELECT COUNT(*) FROM payment_checkout_scope_keys) +
  (SELECT COUNT(*) FROM payment_receipts) +
  (SELECT COUNT(*) FROM payment_reconciliation_attempts) +
  (SELECT COUNT(*) FROM refund_review_requests) +
  (SELECT COUNT(*) FROM refund_review_events) +
  (SELECT COUNT(*) FROM template_entitlements) +
  (SELECT COUNT(*) FROM creator_ledger) +
  (SELECT COUNT(*) FROM demo_purchases) +
  (SELECT COUNT(*) FROM publication_credits) +
  (SELECT COUNT(*) FROM publication_repurchases) +
  (SELECT COUNT(*) FROM checkout_design_contexts) +
  (SELECT COUNT(*) FROM favorites) +
  (SELECT COUNT(*) FROM outbox_events),
  (SELECT COUNT(*) FROM information_schema.REFERENTIAL_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND CONSTRAINT_NAME NOT IN ('designs_template_fk', 'gifts_template_fk')
      AND REFERENCED_TABLE_NAME IN ('publication_credits', 'publication_repurchases', 'refund_review_events', 'refund_review_requests',
        'payment_reconciliation_attempts', 'payment_checkout_scope_keys', 'payment_checkout_keys', 'payment_receipts',
        'payment_intents', 'payment_transactions', 'payment_events', 'checkout_design_contexts', 'demo_purchases',
        'template_entitlements', 'creator_ledger', 'orders', 'favorites', 'outbox_events', 'templates',
        'canvas_library_history', 'canvas_library_items', 'json_storage_imports')
      AND TABLE_NAME NOT IN ('publication_credits', 'publication_repurchases', 'refund_review_events', 'refund_review_requests',
        'payment_reconciliation_attempts', 'payment_checkout_scope_keys', 'payment_checkout_keys', 'payment_receipts',
        'payment_intents', 'payment_transactions', 'payment_events', 'checkout_design_contexts', 'demo_purchases',
        'template_entitlements', 'creator_ledger', 'orders', 'favorites', 'outbox_events', 'templates',
        'canvas_library_history', 'canvas_library_items', 'json_storage_imports'));

DROP TEMPORARY TABLE legacy_drop_guard;

ALTER TABLE designs DROP FOREIGN KEY designs_template_fk;
ALTER TABLE gifts DROP FOREIGN KEY gifts_template_fk;

-- Một câu lệnh, bảng con trước bảng cha; InnoDB xoá nguyên khối (atomic DDL).
DROP TABLE IF EXISTS
  publication_credits, publication_repurchases, refund_review_events, refund_review_requests,
  payment_reconciliation_attempts, payment_checkout_scope_keys, payment_checkout_keys, payment_receipts,
  payment_intents, payment_transactions, payment_events, checkout_design_contexts, demo_purchases,
  template_entitlements, creator_ledger, orders, favorites, outbox_events, templates,
  canvas_library_history, canvas_library_items, json_storage_imports;

INSERT IGNORE INTO schema_migrations(version) VALUES ('042_drop_legacy_marketplace');
