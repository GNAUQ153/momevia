-- Mã giảm giá Gói thiệp: Admin tạo mã theo phần trăm, mỗi mã có số lượt; mỗi tài khoản dùng một mã tối đa một lần.
-- Số lượt đã dùng đếm từ đơn (mọi đơn trừ closed_unpaid), nên đơn đóng vì chưa thanh toán tự trả lượt.
CREATE TABLE IF NOT EXISTS card_plan_vouchers (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  code VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  percent TINYINT UNSIGNED NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  with_sale BOOLEAN NOT NULL DEFAULT FALSE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  starts_at DATETIME(3) NULL,
  ends_at DATETIME(3) NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  created_by CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  UNIQUE KEY card_plan_vouchers_code_uk (code),
  KEY card_plan_vouchers_created_idx (created_at),
  CONSTRAINT card_plan_vouchers_percent_ck CHECK (percent BETWEEN 1 AND 100),
  CONSTRAINT card_plan_vouchers_quantity_ck CHECK (quantity >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- amount_vnd vẫn là số tiền phải trả; discount_vnd là phần mã đã giảm. Đơn giảm hết tiền dùng provider 'voucher'.
ALTER TABLE card_plan_orders
  ADD COLUMN voucher_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  ADD COLUMN voucher_code VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NULL,
  ADD COLUMN discount_vnd INT UNSIGNED NOT NULL DEFAULT 0,
  ADD KEY card_plan_orders_voucher_idx (voucher_id, owner_id),
  ADD CONSTRAINT card_plan_orders_voucher_fk FOREIGN KEY (voucher_id) REFERENCES card_plan_vouchers(id),
  DROP CHECK card_plan_orders_provider_ck,
  ADD CONSTRAINT card_plan_orders_provider_ck_v2 CHECK (provider IN ('payos', 'demo', 'grant', 'voucher'));

INSERT IGNORE INTO schema_migrations(version) VALUES ('051_card_plan_vouchers');
