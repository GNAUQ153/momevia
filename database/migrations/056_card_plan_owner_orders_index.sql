-- Đơn Gói thiệp ở Không gian của tôi: đọc đơn của một người theo thời gian tạo (mới nhất hoặc cũ nhất trước).
-- Trước đây truy vấn chỉ có chỉ mục (owner_id, idempotency_key) nên phải sắp xếp toàn bộ đơn của người đó.
-- Chỉ thêm chỉ mục, không đổi dữ liệu; mã mới vẫn chạy đúng khi migration chưa chạy, chỉ chậm hơn.
ALTER TABLE card_plan_orders
  ADD KEY card_plan_orders_owner_created_idx (owner_id, created_at, id);

INSERT IGNORE INTO schema_migrations(version) VALUES ('056_card_plan_owner_orders_index');
