-- Keep historical cancellations under review. Only a verified zero-paid link may close a reservation.
ALTER TABLE card_plan_orders DROP CHECK card_plan_orders_status_ck,
  ADD CONSTRAINT card_plan_orders_status_ck_v2 CHECK (status IN ('pending','paid','cancelled','review','closed_unpaid'));
ALTER TABLE card_plan_inquiries MODIFY outcome ENUM('started','paid','pending','review','cancelled','error','deferred','backoff','closed_unpaid') NOT NULL;
INSERT IGNORE INTO schema_migrations(version) VALUES ('038_card_plan_unpaid_closure');
