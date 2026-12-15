-- Máy chủ tự đối soát đơn payOS quá hạn thanh toán (5 phút): nhật ký ghi nguồn "system".
ALTER TABLE card_plan_inquiries MODIFY source ENUM('buyer','admin','system') NOT NULL;
INSERT IGNORE INTO schema_migrations(version) VALUES ('044_card_plan_system_inquiry');
