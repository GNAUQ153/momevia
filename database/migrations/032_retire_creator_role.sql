-- Gỡ role Creator: nhóm không còn dùng. Tài khoản creator chuyển về sender (giữ nguyên thiệp, đơn và sổ doanh thu cũ),
-- rồi siết ràng buộc để chỉ còn sender và admin. Phiên cũ mang role creator tự theo role mới vì quyền luôn đọc lại từ bảng users.
UPDATE users SET role = 'sender' WHERE role = 'creator';
ALTER TABLE users DROP CHECK users_role_ck;
ALTER TABLE users ADD CONSTRAINT users_role_ck CHECK (role IN ('sender', 'admin'));

INSERT IGNORE INTO schema_migrations(version) VALUES ('032_retire_creator_role');
