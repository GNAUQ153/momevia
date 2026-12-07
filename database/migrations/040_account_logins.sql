-- Lượt đăng nhập cho trang Tổng quan của Admin (số người và số lượt đăng nhập theo ngày).
-- Mỗi lần cấp phiên đăng nhập một dòng: chỉ tài khoản và thời điểm, không lưu IP hay thiết bị. Chỉ giữ 90 ngày.
CREATE TABLE IF NOT EXISTS account_logins (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  occurred_at DATETIME(3) NOT NULL,
  KEY account_logins_time (occurred_at),
  KEY account_logins_user (user_id),
  CONSTRAINT account_logins_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
INSERT IGNORE INTO schema_migrations(version) VALUES ('040_account_logins');
