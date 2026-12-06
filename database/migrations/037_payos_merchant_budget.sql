CREATE TABLE IF NOT EXISTS payos_merchant_budget (
  merchant CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  slots JSON NOT NULL,
  blocked_until_ms BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB;
ALTER TABLE card_plan_inquiries MODIFY outcome ENUM('started','paid','pending','review','cancelled','error','deferred','backoff') NOT NULL;
INSERT IGNORE INTO schema_migrations(version) VALUES ('037_payos_merchant_budget');
