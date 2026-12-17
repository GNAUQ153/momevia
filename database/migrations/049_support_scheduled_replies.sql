-- Phản hồi hỗ trợ hẹn giờ. Lưu riêng khỏi support_messages để khách không thấy
-- và không chiếm số revision của đơn; đến giờ máy chủ mới đăng thành tin nhắn thật.
-- active_ticket bảo đảm mỗi đơn chỉ có một phản hồi đang chờ gửi.
CREATE TABLE IF NOT EXISTS support_scheduled_replies (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
    ticket_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    admin_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    body TEXT NOT NULL,
    mode ENUM('web','notice','full') NOT NULL,
    locale VARCHAR(8) CHARACTER SET ascii NOT NULL,
    send_at DATETIME(3) NOT NULL,
    state ENUM('scheduled','sent','cancelled','failed') NOT NULL DEFAULT 'scheduled',
    revision INT UNSIGNED NOT NULL DEFAULT 0,
    failure VARCHAR(40) CHARACTER SET ascii NULL,
    message_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    active_ticket CHAR(36) CHARACTER SET ascii COLLATE ascii_bin
        AS (IF(state = 'scheduled', ticket_id, NULL)) STORED,
    UNIQUE KEY support_schedule_active_uk (active_ticket),
    KEY support_schedule_due_idx (state, send_at),
    KEY support_schedule_ticket_idx (ticket_id, created_at),
    CONSTRAINT support_schedule_request_fk FOREIGN KEY (ticket_id) REFERENCES support_requests(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO schema_migrations(version) VALUES ('049_support_scheduled_replies');
