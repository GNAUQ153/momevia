CREATE TABLE IF NOT EXISTS support_messages (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    ticket_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    revision INT UNSIGNED NOT NULL,
    author ENUM('admin','customer') NOT NULL,
    body TEXT NOT NULL,
    created_at DATETIME(3) NOT NULL,
    delivery ENUM('web','pending','accepted','unknown') NOT NULL DEFAULT 'web',
    UNIQUE KEY support_message_turn (ticket_id, revision),
    CONSTRAINT support_message_request_fk FOREIGN KEY (ticket_id) REFERENCES support_requests(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO schema_migrations(version) VALUES ('045_support_messages');
