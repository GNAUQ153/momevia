-- Hộp thư thiệp ẩn danh: người dùng đăng link hộp thư lên story, bạn bè đăng nhập để gửi thiệp vào.
-- Người nhận không thấy danh tính người gửi; Momevia vẫn giữ sender_id để chặn và xử lý báo cáo vi phạm.
CREATE TABLE IF NOT EXISTS card_inboxes (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  code VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  display_name VARCHAR(60) NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  UNIQUE KEY card_inboxes_owner (owner_id),
  UNIQUE KEY card_inboxes_code (code),
  CONSTRAINT card_inboxes_owner_fk FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Mỗi thiệp chỉ vào một hộp thư. sender_label là chữ ký hiển thị lúc gửi (bí danh khi ẩn danh).
CREATE TABLE IF NOT EXISTS card_inbox_items (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  inbox_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  gift_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  gift_slug VARCHAR(191) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sender_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sender_label VARCHAR(100) NOT NULL,
  anonymous TINYINT(1) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  read_at DATETIME(3) NULL,
  hidden_at DATETIME(3) NULL,
  UNIQUE KEY card_inbox_items_gift (gift_id),
  KEY card_inbox_items_inbox (inbox_id, created_at),
  KEY card_inbox_items_sender (sender_id, created_at),
  CONSTRAINT card_inbox_items_inbox_fk FOREIGN KEY (inbox_id) REFERENCES card_inboxes(id) ON DELETE CASCADE,
  CONSTRAINT card_inbox_items_gift_fk FOREIGN KEY (gift_id) REFERENCES gifts(id) ON DELETE CASCADE,
  CONSTRAINT card_inbox_items_sender_fk FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Chủ hộp thư chặn người gửi theo mã nội bộ, không lộ danh tính người gửi.
CREATE TABLE IF NOT EXISTS card_inbox_blocks (
  inbox_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sender_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (inbox_id, sender_id),
  CONSTRAINT card_inbox_blocks_inbox_fk FOREIGN KEY (inbox_id) REFERENCES card_inboxes(id) ON DELETE CASCADE,
  CONSTRAINT card_inbox_blocks_sender_fk FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT IGNORE INTO schema_migrations(version) VALUES ('043_card_inboxes');
