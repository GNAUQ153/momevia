-- Hàng khóa chung cho cả hai đường đổi vai trò, không khóa danh sách tài khoản.
CREATE TABLE IF NOT EXISTS identity_role_guard (
    id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
    CONSTRAINT identity_role_guard_id CHECK (id = 1)
) ENGINE=InnoDB;
INSERT INTO identity_role_guard (id) VALUES (1);

CREATE TABLE IF NOT EXISTS identity_role_audit (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    actor_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    target_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    from_role VARCHAR(20) NOT NULL,
    to_role VARCHAR(20) NOT NULL,
    changed_at DATETIME(3) NOT NULL,
    KEY identity_role_audit_time (changed_at, id)
) ENGINE=InnoDB;
INSERT IGNORE INTO schema_migrations(version) VALUES ('021_identity_role_audit');
