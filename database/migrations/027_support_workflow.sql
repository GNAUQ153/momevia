ALTER TABLE support_requests
    ADD COLUMN workflow_version INT UNSIGNED NOT NULL DEFAULT 0,
    ADD COLUMN workflow_updated_at DATETIME(3) NULL,
    ADD KEY support_workflow_created_idx (created_at, id);

CREATE TABLE IF NOT EXISTS support_workflow_events (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    ticket_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    workflow_version INT UNSIGNED NOT NULL,
    created_at DATETIME(3) NOT NULL,
    event JSON NOT NULL,
    UNIQUE KEY support_history_ticket_uk (ticket_id, workflow_version),
    CONSTRAINT support_workflow_request_fk FOREIGN KEY (ticket_id) REFERENCES support_requests(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO schema_migrations(version) VALUES ('027_support_workflow');
