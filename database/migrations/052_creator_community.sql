-- Isolated pilot data. Serialize revisions across API processes without writing to users or designs.
CREATE TABLE IF NOT EXISTS creator_community_state (
    id TINYINT UNSIGNED PRIMARY KEY,
    payload JSON NOT NULL
) ENGINE=InnoDB;
INSERT IGNORE INTO creator_community_state (id, payload) VALUES (1, JSON_OBJECT());
INSERT IGNORE INTO schema_migrations(version) VALUES ('052_creator_community');
