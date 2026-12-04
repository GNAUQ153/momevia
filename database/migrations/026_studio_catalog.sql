CREATE TABLE IF NOT EXISTS studio_catalog_items (
    kind VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    revision INT UNSIGNED NOT NULL,
    published_revision INT UNSIGNED,
    visible BOOLEAN NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    draft JSON NOT NULL,
    published JSON,
    PRIMARY KEY (kind,id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS studio_catalog_versions (
    kind VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    revision INT UNSIGNED NOT NULL,
    action VARCHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    actor_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin,
    created_at DATETIME(3) NOT NULL,
    content JSON NOT NULL,
    PRIMARY KEY (kind,id,revision),
    CONSTRAINT studio_catalog_versions_item FOREIGN KEY (kind,id) REFERENCES studio_catalog_items (kind,id)
) ENGINE=InnoDB;
INSERT IGNORE INTO schema_migrations(version) VALUES ('026_studio_catalog');
