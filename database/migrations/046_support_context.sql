CREATE TABLE IF NOT EXISTS support_context (
    ticket_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    order_code VARCHAR(64) NULL,
    gift_path VARCHAR(160) NULL,
    photo_type ENUM('jpeg', 'png', 'webp') NULL,
    photo MEDIUMBLOB NULL,
    CONSTRAINT support_context_request_fk FOREIGN KEY (ticket_id) REFERENCES support_requests(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO schema_migrations(version) VALUES ('046_support_context');
