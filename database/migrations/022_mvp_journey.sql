CREATE TABLE IF NOT EXISTS mvp_journey_events (
  event_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  event_type VARCHAR(24) CHARACTER SET ascii NOT NULL,
  card_type VARCHAR(16) CHARACTER SET ascii NOT NULL,
  subject_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  related_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  session_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  occurred_at DATETIME(3) NOT NULL,
  KEY mvp_journey_time (occurred_at)
) ENGINE=InnoDB;
INSERT IGNORE INTO schema_migrations(version) VALUES ('022_mvp_journey');
