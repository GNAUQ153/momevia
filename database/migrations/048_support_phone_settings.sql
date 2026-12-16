ALTER TABLE support_context ADD COLUMN phone VARCHAR(16) CHARACTER SET ascii NULL;

CREATE TABLE IF NOT EXISTS support_mail_settings (
    id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
    automatic_receipts BOOLEAN NOT NULL DEFAULT FALSE,
    revision INT UNSIGNED NOT NULL DEFAULT 0,
    updated_by VARCHAR(100) NULL,
    updated_at DATETIME(3) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO support_mail_settings (id) VALUES (1);
INSERT IGNORE INTO schema_migrations(version) VALUES ('048_support_phone_settings');
