CREATE TABLE IF NOT EXISTS card_plan_inquiries (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  order_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  actor_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  source ENUM('buyer','admin') NOT NULL,
  outcome ENUM('started','paid','pending','review','cancelled','error') NOT NULL,
  started_at DATETIME(3) NOT NULL,
  finished_at DATETIME(3),
  KEY card_plan_inquiry_order_idx (order_id,id),
  FOREIGN KEY (order_id) REFERENCES card_plan_orders(id)
) ENGINE=InnoDB;
ALTER TABLE card_plan_orders ADD COLUMN grant_reason VARCHAR(40) NULL;
INSERT IGNORE INTO schema_migrations(version) VALUES ('034_card_plan_operations');
