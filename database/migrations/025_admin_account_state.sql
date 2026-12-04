-- Chỉ mục trạng thái đọc từ hồ sơ Identity hiện có, giữ nguyên dữ liệu và phiên cũ.
ALTER TABLE users
  ADD COLUMN admin_account_status VARCHAR(24) GENERATED ALWAYS AS (
    CASE
      WHEN JSON_TYPE(JSON_EXTRACT(legacy_payload, '$.accountLockedAt')) = 'STRING'
        AND JSON_UNQUOTE(JSON_EXTRACT(legacy_payload, '$.accountLockedAt')) <> '' THEN 'locked'
      WHEN provider = 'email'
        AND JSON_TYPE(JSON_EXTRACT(legacy_payload, '$.emailVerificationRequired')) = 'BOOLEAN'
        AND JSON_UNQUOTE(JSON_EXTRACT(legacy_payload, '$.emailVerificationRequired')) = 'true'
        AND COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(legacy_payload, '$.emailVerifiedAt')), 'null'), '') = ''
        THEN 'pending_verification'
      ELSE 'active'
    END
  ) VIRTUAL,
  ADD KEY users_admin_status_lookup (admin_account_status, role, created_at, id);

ALTER TABLE identity_role_audit
  ADD COLUMN reason_code VARCHAR(40),
  ADD KEY identity_role_audit_account_time (target_id, changed_at, id);

INSERT IGNORE INTO schema_migrations(version) VALUES ('025_admin_account_state');
