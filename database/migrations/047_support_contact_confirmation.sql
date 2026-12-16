ALTER TABLE support_requests ADD COLUMN contact_confirmed BOOLEAN NOT NULL DEFAULT FALSE;

INSERT IGNORE INTO schema_migrations(version) VALUES ('047_support_contact_confirmation');
