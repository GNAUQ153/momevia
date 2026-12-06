CREATE TABLE IF NOT EXISTS gift_edit_settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  available_edit BIGINT UNSIGNED NOT NULL,
  revision BIGINT UNSIGNED NOT NULL,
  updated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  updated_at DATETIME(3) NULL,
  CONSTRAINT gift_edit_settings_single_ck CHECK (id = 1),
  CONSTRAINT gift_edit_settings_limit_ck CHECK (available_edit BETWEEN 1 AND 9007199254740991)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO gift_edit_settings (id, available_edit, revision) VALUES (1, 1, 0);
INSERT IGNORE INTO schema_migrations(version) VALUES ('035_gift_edit_settings');
