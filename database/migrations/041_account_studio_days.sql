-- Người làm thiệp mỗi ngày cho trang Tổng quan của Admin: tài khoản đã tạo, nhân bản hoặc lưu thiệp trong Studio.
-- Mỗi tài khoản một dòng mỗi ngày (giờ Việt Nam), không tính Admin; không lưu nội dung thiệp, IP hay thiết bị. Chỉ giữ 90 ngày.
CREATE TABLE IF NOT EXISTS account_studio_days (
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  activity_day DATE NOT NULL,
  PRIMARY KEY (user_id, activity_day),
  KEY account_studio_days_day (activity_day),
  CONSTRAINT account_studio_days_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
INSERT IGNORE INTO schema_migrations(version) VALUES ('041_account_studio_days');
