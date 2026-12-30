-- Lượt đọc Google Trends tách biệt với lịch sử thay đổi ngưỡng rss_observations.
-- Không suy ngược mốc quét từ evidence, rss_buffer hay lịch đã có khi nâng cấp.
CREATE TABLE trend_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  g TEXT NOT NULL, source TEXT NOT NULL, scope TEXT NOT NULL,
  region TEXT NOT NULL, mode TEXT NOT NULL, job TEXT NOT NULL,
  slot INTEGER, collected INTEGER NOT NULL, state TEXT NOT NULL,
  received INTEGER, pending INTEGER NOT NULL DEFAULT 0, ticket TEXT,
  UNIQUE(g,source,scope,job)
);
-- statement-breakpoint
CREATE INDEX trend_runs_window ON trend_runs(g,source,scope,collected,id);
-- statement-breakpoint
CREATE UNIQUE INDEX trend_runs_slot ON trend_runs(g,source,scope,slot) WHERE slot IS NOT NULL;
-- statement-breakpoint
CREATE INDEX trend_runs_expiry ON trend_runs(g,collected);
-- statement-breakpoint
CREATE TABLE trend_samples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id INTEGER NOT NULL REFERENCES trend_runs(id) ON DELETE CASCADE,
  ref TEXT NOT NULL, topic TEXT NOT NULL, title TEXT NOT NULL,
  published INTEGER, metric TEXT, links TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(links)),
  UNIQUE(run_id,ref)
);
-- statement-breakpoint
-- Một số bản SQLite cục bộ tắt foreign_keys. Không để sót mẫu khi dọn lô.
CREATE TRIGGER trend_runs_deleted AFTER DELETE ON trend_runs BEGIN
  DELETE FROM trend_samples WHERE run_id=OLD.id;
END;
-- statement-breakpoint
-- Đoạn [starts, ends), bước tính bằng ms. first_slot NULL khi không quét.
CREATE TABLE trend_segments (
  id INTEGER PRIMARY KEY, g TEXT NOT NULL, source TEXT NOT NULL, scope TEXT NOT NULL,
  starts INTEGER NOT NULL, ends INTEGER CHECK(ends>=starts),
  first_slot INTEGER, step INTEGER NOT NULL, paused_until INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1
);
-- statement-breakpoint
CREATE UNIQUE INDEX trend_segments_open ON trend_segments(g,source) WHERE ends IS NULL;
-- statement-breakpoint
CREATE INDEX trend_segments_window ON trend_segments(g,source,scope,starts,ends);
-- statement-breakpoint
CREATE TRIGGER trend_segments_close BEFORE INSERT ON trend_segments
WHEN NEW.ends IS NULL BEGIN
  UPDATE trend_segments SET ends=max(starts,NEW.starts)
    WHERE g=NEW.g AND source=NEW.source AND ends IS NULL;
END;
-- statement-breakpoint
-- Khi đã có lịch trước migration hoặc vừa đổi chế độ, bắt đầu từ mốc quan sát được.
CREATE TRIGGER trend_runs_schedule AFTER INSERT ON trend_runs
WHEN NEW.source='rss' AND NEW.slot IS NOT NULL BEGIN
  INSERT INTO trend_segments(g,source,scope,starts,first_slot,step,paused_until)
  SELECT NEW.g,'rss',NEW.scope,NEW.slot,NEW.slot,s.scan_minutes*60000,0
  FROM schedules s WHERE s.g=NEW.g AND s.scan=1 AND s.next_scan=NEW.slot
    AND NOT EXISTS(SELECT 1 FROM trend_segments p
      WHERE p.g=NEW.g AND p.source='rss' AND p.ends IS NULL AND p.scope=NEW.scope);
END;
-- statement-breakpoint
-- Đổi vùng/nguồn không nhất thiết làm đổi giờ lịch. Ghi ngay trong giao dịch lưu hồ sơ.
CREATE TRIGGER trend_settings AFTER INSERT ON settings_versions
WHEN NEW.field IN ('region','sources') BEGIN
  INSERT INTO trend_segments(g,source,scope,starts,first_slot,step,paused_until,enabled)
  SELECT p.g,'rss',
    CASE WHEN NEW.field='region' THEN json_set(p.scope,'$[1]',json_extract(NEW.value,'$')) ELSE p.scope END,
    max(p.starts,NEW.at),
    CASE WHEN (NEW.field='region' AND p.enabled=1) OR
      (NEW.field='sources' AND EXISTS(SELECT 1 FROM json_each(NEW.value) WHERE value='rss'))
      THEN s.next_scan END,
    s.scan_minutes*60000,CASE WHEN s.stop_scan=1 THEN s.paused_until ELSE 0 END,
    CASE WHEN NEW.field='region' THEN p.enabled ELSE EXISTS(SELECT 1 FROM json_each(NEW.value) WHERE value='rss') END
  FROM trend_segments p JOIN schedules s ON s.g=p.g
  WHERE p.g=NEW.g AND p.source='rss' AND p.ends IS NULL AND (
    (NEW.field='region' AND json_extract(p.scope,'$[1]')<>json_extract(NEW.value,'$')) OR
    (NEW.field='sources' AND p.enabled<>EXISTS(SELECT 1 FROM json_each(NEW.value) WHERE value='rss')));
END;
-- statement-breakpoint
CREATE TRIGGER trend_owner_lost AFTER UPDATE OF scan ON schedules
WHEN OLD.scan=1 AND NEW.scan=0 AND NEW.issue='role' BEGIN
  UPDATE trend_segments SET ends=max(starts,NEW.changed) WHERE g=NEW.g AND source='rss' AND ends IS NULL;
END;
-- statement-breakpoint
-- Kho riêng cho hashtag từ một máy chủ. Không lưu URL bài, nội dung hay tài khoản.
CREATE TABLE mastodon_scans (
  g TEXT NOT NULL, scope TEXT NOT NULL, job TEXT NOT NULL, slot INTEGER NOT NULL,
  checked INTEGER NOT NULL, expires INTEGER NOT NULL, state TEXT NOT NULL,
  ticket TEXT NOT NULL, PRIMARY KEY(g,scope,job), UNIQUE(g,scope,slot)
);
-- statement-breakpoint
CREATE INDEX mastodon_scans_expiry ON mastodon_scans(g,expires);
-- statement-breakpoint
CREATE TABLE mastodon_days (
  g TEXT NOT NULL, scope TEXT NOT NULL, tag TEXT NOT NULL, day INTEGER NOT NULL,
  uses INTEGER, accounts INTEGER, slot INTEGER NOT NULL, checked INTEGER NOT NULL,
  expires INTEGER NOT NULL, PRIMARY KEY(g,scope,tag,day)
);
-- statement-breakpoint
CREATE INDEX mastodon_days_scan ON mastodon_days(g,scope,slot,day DESC,uses DESC,tag);
-- statement-breakpoint
CREATE INDEX mastodon_days_expiry ON mastodon_days(g,expires);
-- statement-breakpoint
-- Chỉ số kích thước trang đã lọc, không sao chép văn bản, mã tài khoản hay URL bài.
CREATE TABLE social_stats (
  g TEXT NOT NULL, source TEXT NOT NULL, scope TEXT NOT NULL, job TEXT NOT NULL,
  checked INTEGER NOT NULL, expires INTEGER NOT NULL, idx INTEGER NOT NULL,
  sample_size INTEGER NOT NULL CHECK(sample_size BETWEEN 0 AND 5),
  PRIMARY KEY(g,source,scope,job)
);
-- statement-breakpoint
CREATE INDEX social_stats_expiry ON social_stats(g,expires);
-- statement-breakpoint
CREATE INDEX social_stats_latest ON social_stats(g,source,idx,scope,checked DESC);
