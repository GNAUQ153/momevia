-- Khoá global tuần tự hoá các quyết định của mọi replica. Các khoá khác là HMAC.
CREATE TABLE IF NOT EXISTS auth_rate_limits (
    bucket CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    attempts JSON NOT NULL,
    expires_ms BIGINT UNSIGNED NOT NULL,
    KEY auth_rate_limits_expiry (expires_ms)
) ENGINE=InnoDB;

INSERT IGNORE INTO auth_rate_limits(bucket, attempts, expires_ms) VALUES ('global', JSON_ARRAY(), 0);
INSERT IGNORE INTO schema_migrations(version) VALUES ('050_auth_rate_limits');
