CREATE TABLE IF NOT EXISTS card_plan_requests (
  owner_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  request_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  order_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (owner_id, request_key),
  FOREIGN KEY (order_id) REFERENCES card_plan_orders(id)
) ENGINE=InnoDB;
INSERT IGNORE INTO card_plan_requests(owner_id,request_key,order_id)
  SELECT owner_id,idempotency_key,id FROM card_plan_orders;

CREATE TABLE IF NOT EXISTS card_plan_refund_cases (
  order_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  reason VARCHAR(500) NOT NULL,
  requested_at DATETIME(3) NOT NULL,
  decision ENUM('requested','declined','refunded') NOT NULL DEFAULT 'requested',
  decision_note VARCHAR(500),
  actor_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin,
  decided_at DATETIME(3),
  refund_vnd INT UNSIGNED NOT NULL DEFAULT 0,
  revoked_seats INT UNSIGNED NOT NULL DEFAULT 0,
  refund_reference VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin UNIQUE,
  FOREIGN KEY (order_id) REFERENCES card_plan_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT IGNORE INTO schema_migrations(version) VALUES ('033_card_plan_requests');
