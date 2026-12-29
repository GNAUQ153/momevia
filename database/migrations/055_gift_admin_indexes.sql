-- Bảng Thiệp đã gửi ở trang quản trị (đợt 2): chỉ mục cho sắp xếp, đếm theo trạng thái và lọc người nhận.
-- Hai cột sinh VIRTUAL không chiếm chỗ trong bảng; giá trị chỉ được lưu trong chỉ mục, nên đếm theo trạng thái
-- và lọc người nhận đọc chỉ mục thay vì phân tích payload JSON (chứa cả tài liệu thiệp) của từng thiệp.
-- Biểu thức không thể lỗi với payload hợp lệ (đã có CHECK JSON_VALID); LEFT giới hạn độ dài và cột giữ bộ ký tự
-- utf8mb4 của bảng, nên lệnh gửi, sửa hay thu hồi thiệp không bao giờ bị chặn vì cột mới.
-- admin_revoked: 1 khi payload có revokedAt dạng chuỗi; khóa vắng mặt hoặc null là 0.
-- admin_recipient_mode: recipientMode, vắng mặt hoặc null thì là 'manual' (giống cách trang quản trị hiển thị).
ALTER TABLE gifts
  ADD COLUMN admin_revoked BOOLEAN GENERATED ALWAYS AS
    (COALESCE(JSON_TYPE(JSON_EXTRACT(payload, '$.revokedAt')), '') = 'STRING') VIRTUAL,
  ADD COLUMN admin_recipient_mode VARCHAR(16) GENERATED ALWAYS AS
    (LEFT(COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(payload, '$.recipientMode')), 'null'), 'manual'), 16)) VIRTUAL;

-- Khóa chính id nằm sẵn ở cuối mọi chỉ mục phụ của InnoDB, nên ORDER BY ... , g.id dùng được chỉ mục cả hai chiều.
ALTER TABLE gifts
  ADD KEY gifts_admin_created_idx (created_at),
  ADD KEY gifts_admin_replies_idx (reply_count, created_at),
  ADD KEY gifts_admin_status_idx (admin_revoked, expires_at),
  ADD KEY gifts_admin_mode_idx (admin_recipient_mode, created_at);

INSERT IGNORE INTO schema_migrations(version) VALUES ('055_gift_admin_indexes');
