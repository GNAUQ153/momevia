ALTER TABLE gift_replies
    ADD COLUMN edit_key_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    ADD COLUMN original_message_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    ADD COLUMN edit_revision INT UNSIGNED NOT NULL DEFAULT 0;

INSERT IGNORE INTO schema_migrations(version) VALUES ('023_reply_author_edits');
