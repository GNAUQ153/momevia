CREATE TABLE IF NOT EXISTS gift_moderation (
    gift_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    status VARCHAR(12) NOT NULL,
    revision INT UNSIGNED NOT NULL,
    changed_at DATETIME(3) NOT NULL,
    CONSTRAINT gift_moderation_status_ck CHECK (status IN ('active', 'blocked')),
    CONSTRAINT gift_moderation_gift_fk FOREIGN KEY (gift_id) REFERENCES gifts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS gift_moderation_events (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    gift_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    ticket_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    revision INT UNSIGNED NOT NULL,
    event JSON NOT NULL,
    UNIQUE KEY gift_moderation_event_revision_uk (gift_id, revision),
    CONSTRAINT gift_moderation_event_fk FOREIGN KEY (gift_id) REFERENCES gift_moderation(gift_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO schema_migrations(version) VALUES ('028_gift_moderation');
