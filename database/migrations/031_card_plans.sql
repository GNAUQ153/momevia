-- Gói thiệp trả phí theo từng bản thiết kế: cấu hình do Admin quản lý, sức chứa người nhận và đơn thanh toán payOS.
-- Không sửa dữ liệu thiệp cũ; thiệp đã gửi trước migration giữ nguyên giới hạn cũ.
CREATE TABLE IF NOT EXISTS card_plan_settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  payload JSON NOT NULL,
  revision INT UNSIGNED NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  updated_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  CONSTRAINT card_plan_settings_single_ck CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS card_plans (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  design_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  recipient_capacity INT UNSIGNED NOT NULL DEFAULT 0,
  recipients_used INT UNSIGNED NOT NULL DEFAULT 0,
  paid_vnd INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  UNIQUE KEY card_plans_design_uk (design_id),
  KEY card_plans_owner_idx (owner_id, updated_at),
  CONSTRAINT card_plans_usage_ck CHECK (recipients_used <= recipient_capacity),
  CONSTRAINT card_plans_design_fk FOREIGN KEY (design_id) REFERENCES designs(id),
  CONSTRAINT card_plans_owner_fk FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS card_plan_orders (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  code BIGINT UNSIGNED NOT NULL,
  plan_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  design_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  idempotency_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  base_included BOOLEAN NOT NULL,
  addon_blocks SMALLINT UNSIGNED NOT NULL,
  recipients_added INT UNSIGNED NOT NULL,
  amount_vnd INT UNSIGNED NOT NULL,
  provider VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  is_test BOOLEAN NOT NULL,
  status VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  checkout_url VARCHAR(512) NULL,
  provider_payment_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NULL,
  provider_reference VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NULL,
  granted_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  paid_at DATETIME(3) NULL,
  UNIQUE KEY card_plan_orders_code_uk (code),
  UNIQUE KEY card_plan_orders_request_uk (owner_id, idempotency_key),
  UNIQUE KEY card_plan_orders_reference_uk (provider, provider_reference),
  KEY card_plan_orders_status_idx (status, created_at),
  KEY card_plan_orders_paid_idx (paid_at),
  KEY card_plan_orders_design_idx (design_id, created_at),
  CONSTRAINT card_plan_orders_status_ck CHECK (status IN ('pending', 'paid', 'cancelled', 'review')),
  CONSTRAINT card_plan_orders_provider_ck CHECK (provider IN ('payos', 'demo', 'grant')),
  CONSTRAINT card_plan_orders_plan_fk FOREIGN KEY (plan_id) REFERENCES card_plans(id),
  CONSTRAINT card_plan_orders_owner_fk FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Admin chặn link trực tiếp từ màn Thiệp đã gửi, không cần hồ sơ báo cáo.
ALTER TABLE gift_moderation_events MODIFY ticket_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL;

INSERT IGNORE INTO schema_migrations(version) VALUES ('031_card_plans');
