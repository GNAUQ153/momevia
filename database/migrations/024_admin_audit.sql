CREATE TABLE IF NOT EXISTS admin_audit_events (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    actor_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    action VARCHAR(81) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    target_type VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    target_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    created_at DATETIME(3) NOT NULL,
    reason VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin,
    before_state JSON,
    after_state JSON,
    KEY admin_audit_time (created_at, id),
    KEY admin_audit_actor (actor_id, created_at, id),
    KEY admin_audit_action (action, created_at, id),
    KEY admin_audit_target (target_type, target_id, created_at, id)
) ENGINE=InnoDB;
INSERT IGNORE INTO schema_migrations(version) VALUES ('024_admin_audit');
