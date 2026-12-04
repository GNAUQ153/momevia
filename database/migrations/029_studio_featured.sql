CREATE TABLE IF NOT EXISTS studio_featured_placements (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  location VARCHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  set_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  occasion_key VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  position SMALLINT UNSIGNED NOT NULL,
  starts_at DATETIME(3) NOT NULL,
  ends_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  time_zone VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  enabled BOOLEAN NOT NULL,
  revision INT UNSIGNED NOT NULL,
  KEY studio_featured_schedule (location, enabled, starts_at, ends_at),
  CONSTRAINT studio_featured_location_ck CHECK (location IN ('home', 'explore')),
  CONSTRAINT studio_featured_period_ck CHECK (starts_at < ends_at),
  CONSTRAINT studio_featured_position_ck CHECK (position BETWEEN 1 AND 100),
  CONSTRAINT studio_featured_enabled_ck CHECK (enabled IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO schema_migrations(version) VALUES ('029_studio_featured');
