ALTER TABLE card_plan_settings ADD COLUMN payos_pause_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL;
INSERT IGNORE INTO schema_migrations(version) VALUES ('036_card_plan_purchase_pause');
