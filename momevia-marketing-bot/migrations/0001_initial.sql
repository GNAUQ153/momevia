-- Lược đồ phiên bản 1 cho cơ sở dữ liệu bot mới.
-- Trình nạp giữ nguyên từng trigger trong một khối SQL.
CREATE TABLE groups (
  g TEXT PRIMARY KEY, bot TEXT NOT NULL, chat TEXT NOT NULL, topic INTEGER,
  connected_at INTEGER NOT NULL, target_version INTEGER NOT NULL DEFAULT 0,
  UNIQUE(bot,chat)
);
-- statement-breakpoint
CREATE TABLE members (
  g TEXT NOT NULL REFERENCES groups(g), user TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','editor','member')), PRIMARY KEY(g,user)
);
-- statement-breakpoint
CREATE TABLE updates (
  bot TEXT NOT NULL, id INTEGER NOT NULL, g TEXT NOT NULL, user TEXT NOT NULL,
  payload TEXT, created INTEGER NOT NULL, due INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,
  claim TEXT, reply TEXT, PRIMARY KEY(bot,id)
);
-- statement-breakpoint
CREATE TABLE operations (g TEXT NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(g,key));
-- statement-breakpoint
CREATE TABLE audit (g TEXT NOT NULL, at INTEGER NOT NULL, event TEXT NOT NULL);
-- statement-breakpoint
CREATE TABLE prompts (g TEXT NOT NULL,user TEXT NOT NULL, action TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(g,user));
-- statement-breakpoint
CREATE TABLE previews(g TEXT NOT NULL, key TEXT NOT NULL, at INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(g,key));
-- statement-breakpoint
CREATE TABLE settings_versions (
  g TEXT NOT NULL REFERENCES groups(g), field TEXT NOT NULL,
  rev INTEGER NOT NULL, value TEXT NOT NULL, user TEXT NOT NULL,
  at INTEGER NOT NULL, action TEXT NOT NULL,
  PRIMARY KEY (g,field,rev), UNIQUE (g,field,action)
);
-- statement-breakpoint
CREATE TABLE settings_drafts (
  g TEXT NOT NULL REFERENCES groups(g), user TEXT NOT NULL, field TEXT NOT NULL,
  base INTEGER NOT NULL, value TEXT NOT NULL, token TEXT NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (g,user,field)
);
-- statement-breakpoint
CREATE TABLE ideas(
  g TEXT NOT NULL, id TEXT NOT NULL, owner TEXT NOT NULL, action TEXT NOT NULL,
  created INTEGER NOT NULL, PRIMARY KEY(g,id), UNIQUE(g,action)
);
-- statement-breakpoint
CREATE TABLE revisions(
  g TEXT NOT NULL,id TEXT NOT NULL,rev INTEGER NOT NULL,user TEXT NOT NULL,
  at INTEGER NOT NULL,body TEXT NOT NULL,action TEXT NOT NULL,
  PRIMARY KEY(g,id,rev), UNIQUE(g,id,action), FOREIGN KEY(g,id) REFERENCES ideas(g,id)
);
-- statement-breakpoint
CREATE TABLE exposure(g TEXT NOT NULL, source_id TEXT NOT NULL, at INTEGER NOT NULL,period TEXT NOT NULL,
  PRIMARY KEY(g,source_id,period));
-- statement-breakpoint
CREATE TABLE sources (
  g TEXT NOT NULL, source TEXT NOT NULL, state TEXT NOT NULL, detail TEXT NOT NULL,
  checked INTEGER NOT NULL, success INTEGER, retry INTEGER,
  PRIMARY KEY (g,source)
);
-- statement-breakpoint
CREATE TABLE evidence (
  id INTEGER PRIMARY KEY AUTOINCREMENT, g TEXT NOT NULL, source TEXT NOT NULL,
  ref TEXT NOT NULL, topic TEXT NOT NULL, detached INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL, search TEXT NOT NULL, url TEXT, kind TEXT NOT NULL, scope TEXT NOT NULL,
  published INTEGER, collected INTEGER NOT NULL, last_seen INTEGER NOT NULL,
  region TEXT, language TEXT, metric TEXT, unit TEXT, event_date TEXT, first_metric TEXT, first_unit TEXT, metric_at INTEGER,
  UNIQUE(g,source,ref)
);
-- statement-breakpoint
CREATE TABLE schedules (
  g TEXT PRIMARY KEY REFERENCES groups(g), bot TEXT NOT NULL, owner TEXT NOT NULL,
  rev INTEGER NOT NULL, target INTEGER NOT NULL, spec TEXT NOT NULL, timezone TEXT NOT NULL,
  scan_minutes INTEGER NOT NULL, policy TEXT NOT NULL, active INTEGER NOT NULL,
  scan INTEGER NOT NULL, paused_until INTEGER NOT NULL, stop_scan INTEGER NOT NULL,
  next_at INTEGER, next_scan INTEGER, due INTEGER, lease INTEGER NOT NULL DEFAULT 0,
  claim TEXT, issue TEXT, changed INTEGER NOT NULL, action TEXT NOT NULL
);
-- statement-breakpoint
CREATE TABLE schedule_drafts (
  g TEXT NOT NULL, user TEXT NOT NULL, spec TEXT NOT NULL, base TEXT NOT NULL,
  PRIMARY KEY(g,user)
);
-- statement-breakpoint
CREATE TABLE deliveries (
  id INTEGER PRIMARY KEY, bot TEXT NOT NULL, g TEXT NOT NULL REFERENCES groups(g),
  topic INTEGER NOT NULL, schedule TEXT NOT NULL, kind TEXT NOT NULL, period TEXT NOT NULL,
  part INTEGER NOT NULL, total INTEGER NOT NULL, owner TEXT NOT NULL, role TEXT NOT NULL,
  target INTEGER, rev INTEGER, mode TEXT NOT NULL, body TEXT NOT NULL, state TEXT NOT NULL,
  due INTEGER NOT NULL, lease INTEGER NOT NULL DEFAULT 0, claim TEXT, attempts INTEGER NOT NULL DEFAULT 0,
  message_id INTEGER, reason TEXT, updated INTEGER NOT NULL, approved_by TEXT, retried_by TEXT,
  UNIQUE(g,topic,schedule,kind,period,part)
);
-- statement-breakpoint
CREATE TABLE ai_usage (
  g TEXT NOT NULL, provider TEXT NOT NULL, action TEXT NOT NULL, model TEXT NOT NULL,
  period TEXT NOT NULL, created INTEGER NOT NULL, cache_key TEXT NOT NULL,
  reserve INTEGER NOT NULL CHECK (reserve >= 0),
  amount INTEGER NOT NULL CHECK (amount >= 0),
  input_tokens INTEGER, output_tokens INTEGER, state TEXT NOT NULL,
  choices TEXT, expires INTEGER NOT NULL, hits INTEGER NOT NULL DEFAULT 0,
  warned INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(g,provider,action)
);
-- statement-breakpoint
CREATE TABLE social_calls (
  id INTEGER PRIMARY KEY, g TEXT NOT NULL, source TEXT NOT NULL, account TEXT NOT NULL,
  at INTEGER NOT NULL, tag TEXT
);
-- statement-breakpoint
CREATE TABLE social_cooldowns (
  account TEXT PRIMARY KEY, retry INTEGER NOT NULL
);
-- statement-breakpoint
CREATE TABLE social_tags (
  account TEXT NOT NULL, tag TEXT NOT NULL, since INTEGER NOT NULL,
  PRIMARY KEY(account,tag)
);
-- statement-breakpoint
CREATE TABLE social_pages (
  g TEXT NOT NULL, source TEXT NOT NULL, scope TEXT NOT NULL, cursor TEXT,
  checked INTEGER NOT NULL, expires INTEGER NOT NULL, start INTEGER NOT NULL, summary TEXT,
  PRIMARY KEY(g,source,scope)
);
-- statement-breakpoint
CREATE TABLE campaigns(
  g TEXT NOT NULL, name TEXT NOT NULL, rev INTEGER NOT NULL, expires TEXT NOT NULL,
  body TEXT NOT NULL, at INTEGER NOT NULL, user TEXT NOT NULL, PRIMARY KEY(g,name,rev)
);
-- statement-breakpoint
CREATE TABLE feedback(
  g TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, user TEXT NOT NULL,
  vote INTEGER NOT NULL CHECK(vote IN (-1,0,1)), at INTEGER NOT NULL,
  PRIMARY KEY(g,id,rev,user), FOREIGN KEY(g,id,rev) REFERENCES revisions(g,id,rev)
);
-- statement-breakpoint
CREATE TABLE assignments(
  g TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, assignee TEXT NOT NULL,
  task TEXT NOT NULL, at INTEGER NOT NULL, result TEXT,
  PRIMARY KEY(g,id,rev), FOREIGN KEY(g,id,rev) REFERENCES revisions(g,id,rev)
);
-- statement-breakpoint
CREATE TABLE retention_checks(
  g TEXT NOT NULL, user TEXT NOT NULL, nonce TEXT NOT NULL, at INTEGER NOT NULL,
  rows_json TEXT NOT NULL, PRIMARY KEY(g,user), UNIQUE(g,nonce)
);
-- statement-breakpoint
CREATE TABLE exposure_parts (
  g TEXT NOT NULL, period TEXT NOT NULL, source_id TEXT NOT NULL,
  delivery_id INTEGER NOT NULL REFERENCES deliveries(id),
  PRIMARY KEY(g,period,source_id,delivery_id)
);
-- statement-breakpoint
CREATE TABLE schedule_events (
  g TEXT NOT NULL, rev INTEGER NOT NULL, slot INTEGER NOT NULL, kind TEXT NOT NULL,
  reason TEXT NOT NULL, checked INTEGER NOT NULL, until_at INTEGER,
  PRIMARY KEY(g,rev,slot,kind)
);
-- statement-breakpoint
CREATE TABLE database_identity (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  tag TEXT NOT NULL UNIQUE
);
-- statement-breakpoint
CREATE TABLE telegram_cooldowns (
  bot TEXT NOT NULL, g TEXT NOT NULL REFERENCES groups(g), mode TEXT NOT NULL,
  until_at INTEGER NOT NULL,
  PRIMARY KEY(bot,g,mode)
);
-- statement-breakpoint
CREATE TABLE delivery_turns (
  bot TEXT NOT NULL, mode TEXT NOT NULL, g TEXT NOT NULL, due INTEGER NOT NULL,
  PRIMARY KEY(bot,mode)
);
-- statement-breakpoint
CREATE TABLE rss_buffer (
  g TEXT NOT NULL,
  region TEXT NOT NULL,
  mode TEXT NOT NULL,
  version TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY(g,region,mode)
) WITHOUT ROWID;
-- statement-breakpoint
CREATE TABLE idea_reads (
  g TEXT NOT NULL, user TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL,
  is_read INTEGER NOT NULL CHECK(is_read IN (0,1)),
  opened INTEGER NOT NULL DEFAULT 0 CHECK(opened>=0),
  PRIMARY KEY(g,user,id,rev),
  FOREIGN KEY(g,id,rev) REFERENCES revisions(g,id,rev)
);
-- statement-breakpoint
CREATE TABLE idea_marks (
  g TEXT NOT NULL, user TEXT NOT NULL, id TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
  later INTEGER NOT NULL DEFAULT 0 CHECK(later IN (0,1)),
  PRIMARY KEY(g,user,id),
  FOREIGN KEY(g,id) REFERENCES ideas(g,id)
);
-- statement-breakpoint
CREATE TABLE idea_filters (
  g TEXT NOT NULL, user TEXT NOT NULL, token TEXT NOT NULL,
  term TEXT NOT NULL, expires INTEGER NOT NULL,
  PRIMARY KEY(g,user)
);
-- statement-breakpoint
CREATE TABLE idea_basis(
  g TEXT NOT NULL, token TEXT NOT NULL, source_id INTEGER NOT NULL,
  assessed INTEGER NOT NULL, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
  PRIMARY KEY(g,token)
) WITHOUT ROWID;
-- statement-breakpoint
CREATE TABLE rss_observations(
  seq INTEGER PRIMARY KEY AUTOINCREMENT, g TEXT NOT NULL, source_id INTEGER NOT NULL,
  simulated INTEGER NOT NULL, region TEXT, observed INTEGER, metric TEXT NOT NULL, unit TEXT
);
-- statement-breakpoint
CREATE TABLE idea_heads (
  g TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL,
  at INTEGER NOT NULL, position INTEGER NOT NULL,
  PRIMARY KEY(g,id),
  FOREIGN KEY(g,id,rev) REFERENCES revisions(g,id,rev)
) WITHOUT ROWID;
-- statement-breakpoint
CREATE TABLE topic_prompts (
  g TEXT NOT NULL, user TEXT NOT NULL, topic INTEGER NOT NULL CHECK(topic>0),
  action TEXT NOT NULL, expires INTEGER NOT NULL,
  PRIMARY KEY(g,user,topic)
);
-- statement-breakpoint
CREATE VIEW evidence_search_content AS
  SELECT id,search,substr(g,-3) AS group_tail FROM evidence;
-- statement-breakpoint
CREATE VIRTUAL TABLE evidence_substring USING fts5(
  search,group_tail,content='evidence_search_content',content_rowid='id',tokenize='trigram'
);
-- statement-breakpoint
CREATE INDEX updates_due ON updates(bot,state,due);
-- statement-breakpoint
CREATE INDEX updates_group ON updates(g,id,state);
-- statement-breakpoint
CREATE INDEX audit_scope ON audit(g,at);
-- statement-breakpoint
CREATE INDEX ideas_owner ON ideas(g,owner,created);
-- statement-breakpoint
CREATE INDEX revisions_recent ON revisions(g,at);
-- statement-breakpoint
CREATE INDEX exposure_recent ON exposure(g,source_id,at);
-- statement-breakpoint
CREATE INDEX evidence_recent ON evidence(g,source,collected DESC,id DESC);
-- statement-breakpoint
CREATE INDEX evidence_topic ON evidence(g,topic,detached);
-- statement-breakpoint
CREATE INDEX evidence_url ON evidence(g,source,url);
-- statement-breakpoint
CREATE INDEX evidence_group ON evidence(g,collected DESC,id DESC);
-- statement-breakpoint
CREATE INDEX schedules_due ON schedules(bot,due,lease);
-- statement-breakpoint
CREATE INDEX deliveries_due ON deliveries(bot,mode,state,due,id);
-- statement-breakpoint
CREATE INDEX deliveries_lease ON deliveries(bot,mode,state,lease);
-- statement-breakpoint
CREATE INDEX deliveries_group ON deliveries(g,state,id);
-- statement-breakpoint
CREATE INDEX deliveries_rate ON deliveries(g,updated);
-- statement-breakpoint
CREATE INDEX ai_account ON ai_usage(provider,period,amount);
-- statement-breakpoint
CREATE INDEX ai_group ON ai_usage(g,provider,period,amount);
-- statement-breakpoint
CREATE INDEX ai_recent ON ai_usage(provider,created);
-- statement-breakpoint
CREATE INDEX ai_cooldown ON ai_usage(provider,state,expires);
-- statement-breakpoint
CREATE INDEX ai_cache ON ai_usage(g,provider,cache_key,expires);
-- statement-breakpoint
CREATE INDEX ai_notices ON ai_usage(g,provider,warned,created);
-- statement-breakpoint
CREATE INDEX social_window ON social_calls(source,account,at);
-- statement-breakpoint
CREATE INDEX social_per_group ON social_calls(g,source,at);
-- statement-breakpoint
CREATE INDEX social_retention ON social_calls(at);
-- statement-breakpoint
CREATE INDEX social_tag_window ON social_tags(account,since);
-- statement-breakpoint
CREATE INDEX social_expiry ON social_pages(g,expires);
-- statement-breakpoint
CREATE INDEX feedback_group ON feedback(g,at);
-- statement-breakpoint
CREATE INDEX assignments_member ON assignments(g,assignee,at);
-- statement-breakpoint
CREATE INDEX retention_preview ON previews(g,at);
-- statement-breakpoint
CREATE INDEX retention_delivery ON deliveries(g,updated);
-- statement-breakpoint
CREATE INDEX retention_prompt ON prompts(g,expires);
-- statement-breakpoint
CREATE INDEX updates_active_group ON updates(g,state,id,created);
-- statement-breakpoint
CREATE INDEX deliveries_status ON deliveries(g,topic,state,due);
-- statement-breakpoint
CREATE INDEX deliveries_throttle ON deliveries(g,state,updated);
-- statement-breakpoint
CREATE INDEX schedule_events_recent ON schedule_events(g,checked DESC);
-- statement-breakpoint
CREATE INDEX exposure_window ON exposure(g,at,period,source_id);
-- statement-breakpoint
CREATE INDEX deliveries_calendar_tail
  ON deliveries(bot,mode,schedule,state,part)
  WHERE schedule='calendar' AND part>1 AND state IN ('pending','retry');
-- statement-breakpoint
CREATE INDEX deliveries_turn
  ON deliveries(bot,mode,state,due,g,id)
  WHERE state IN ('pending','retry');
-- statement-breakpoint
CREATE INDEX deliveries_group_work ON deliveries(bot,mode,g,state,due,id)
  WHERE state IN ('pending','retry','leased');
-- statement-breakpoint
CREATE INDEX idea_reads_recent ON idea_reads(g,user,opened DESC);
-- statement-breakpoint
CREATE INDEX rss_observations_source ON rss_observations(g,source_id,simulated,seq DESC);
-- statement-breakpoint
CREATE INDEX idea_heads_recent ON idea_heads(g,at DESC,position DESC);
-- statement-breakpoint
CREATE INDEX updates_pending_head ON updates(bot,g,state,id,due) WHERE state IN ('working','pending');
-- statement-breakpoint
CREATE INDEX topic_prompts_expiry ON topic_prompts(g,expires);
-- statement-breakpoint
CREATE TRIGGER rss_previous_metric AFTER UPDATE OF metric,unit ON evidence
WHEN OLD.source='rss' AND NEW.source='rss' AND OLD.g=NEW.g AND OLD.id=NEW.id
  AND OLD.metric IS NOT NULL AND (NEW.metric IS NOT OLD.metric OR NEW.unit IS NOT OLD.unit)
BEGIN
  INSERT INTO rss_observations(g,source_id,simulated,region,observed,metric,unit)
  VALUES(OLD.g,OLD.id,OLD.scope LIKE '%MÔ PHỎNG%',OLD.region,OLD.metric_at,OLD.metric,OLD.unit);
END;
-- statement-breakpoint
CREATE TRIGGER evidence_substring_insert AFTER INSERT ON evidence
BEGIN
  INSERT INTO evidence_substring(rowid,search,group_tail) VALUES(new.id,new.search,substr(new.g,-3));
END;
-- statement-breakpoint
CREATE TRIGGER evidence_substring_delete AFTER DELETE ON evidence
BEGIN
  INSERT INTO evidence_substring(evidence_substring,rowid,search,group_tail)
    VALUES('delete',old.id,old.search,substr(old.g,-3));
END;
-- statement-breakpoint
CREATE TRIGGER evidence_substring_update AFTER UPDATE OF id,search,g ON evidence
WHEN old.id IS NOT new.id OR old.search IS NOT new.search OR old.g IS NOT new.g
BEGIN
  INSERT INTO evidence_substring(evidence_substring,rowid,search,group_tail)
    VALUES('delete',old.id,old.search,substr(old.g,-3));
  INSERT INTO evidence_substring(rowid,search,group_tail) VALUES(new.id,new.search,substr(new.g,-3));
END;
-- statement-breakpoint
CREATE TRIGGER idea_heads_insert AFTER INSERT ON revisions
BEGIN
  INSERT INTO idea_heads(g,id,rev,at,position)
    SELECT new.g,new.id,new.rev,new.at,i.rowid FROM ideas i
    WHERE i.g=new.g AND i.id=new.id
    ON CONFLICT(g,id) DO UPDATE SET rev=excluded.rev,at=excluded.at,position=excluded.position
      WHERE excluded.rev>=idea_heads.rev;
END;
-- statement-breakpoint
CREATE TRIGGER idea_heads_delete AFTER DELETE ON revisions
BEGIN
  DELETE FROM idea_heads WHERE g=old.g AND id=old.id AND rev=old.rev;
  INSERT OR IGNORE INTO idea_heads(g,id,rev,at,position)
    SELECT r.g,r.id,r.rev,r.at,i.rowid FROM ideas i JOIN revisions r USING(g,id)
    WHERE i.g=old.g AND i.id=old.id ORDER BY r.rev DESC LIMIT 1;
END;
-- statement-breakpoint
CREATE TRIGGER idea_heads_update AFTER UPDATE OF g,id,rev,at ON revisions
WHEN old.g IS NOT new.g OR old.id IS NOT new.id OR old.rev IS NOT new.rev OR old.at IS NOT new.at
BEGIN
  DELETE FROM idea_heads WHERE (g=old.g AND id=old.id) OR (g=new.g AND id=new.id);
  INSERT INTO idea_heads(g,id,rev,at,position)
    SELECT i.g,i.id,r.rev,r.at,i.rowid FROM ideas i JOIN revisions r USING(g,id)
    WHERE ((i.g=old.g AND i.id=old.id) OR (i.g=new.g AND i.id=new.id))
      AND r.rev=(SELECT max(v.rev) FROM revisions v WHERE v.g=i.g AND v.id=i.id);
END;
-- statement-breakpoint
INSERT INTO database_identity(singleton,tag) VALUES(1,lower(hex(randomblob(16))));
