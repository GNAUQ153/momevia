-- Báo cáo định kỳ gửi vào nhóm Telegram: mỗi kỳ (ngày/tuần) một dòng để không gửi trùng khi Backend khởi động lại
-- hoặc hai bản chạy song song lúc deploy. Chỉ lưu khóa kỳ và trạng thái; không lưu nội dung báo cáo hay token.
CREATE TABLE IF NOT EXISTS ops_report_deliveries (
  report_key VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  status ENUM('sending','sent') NOT NULL,
  claimed_at DATETIME(3) NOT NULL,
  sent_at DATETIME(3) NULL,
  KEY ops_report_deliveries_claimed (claimed_at)
) ENGINE=InnoDB;
INSERT IGNORE INTO schema_migrations(version) VALUES ('054_ops_report_deliveries');
