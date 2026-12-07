-- Lượt truy cập website: mỗi phiên một dòng, khách nhận diện bằng mã ngẫu nhiên đã băm (không lưu IP, tên, email).
-- Chỉ giữ 30 ngày, dọn cùng nhịp với mvp_journey_events.
CREATE TABLE IF NOT EXISTS mvp_site_visits (
  visit_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  visitor_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  source VARCHAR(16) CHARACTER SET ascii NOT NULL,
  source_detail VARCHAR(100) CHARACTER SET ascii NULL,
  device VARCHAR(8) CHARACTER SET ascii NOT NULL,
  landing VARCHAR(12) CHARACTER SET ascii NOT NULL,
  is_returning TINYINT(1) NOT NULL,
  occurred_at DATETIME(3) NOT NULL,
  KEY mvp_site_visits_time (occurred_at)
) ENGINE=InnoDB;
INSERT IGNORE INTO schema_migrations(version) VALUES ('039_site_visits');
