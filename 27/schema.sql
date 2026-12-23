-- Caram3l0 v1 (SQLite). Datas em UTC, formato 'YYYY-MM-DDTHH:MM:SSZ'.
-- foreign_keys e busy_timeout valem por conexão: ative em toda conexão da aplicação.
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE sources (
  id                 INTEGER PRIMARY KEY,
  name               TEXT NOT NULL UNIQUE,
  strategy           TEXT NOT NULL CHECK (strategy IN ('api','rss','html','browser')),
  base_url           TEXT NOT NULL,
  enabled            INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  expected_min_items INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE opportunities (
  id                    INTEGER PRIMARY KEY,
  canonical_key         TEXT UNIQUE,  -- orgao|numero|ano; NULL se faltar algum
  title                 TEXT NOT NULL,
  agency                TEXT,
  edital_number         TEXT,
  year                  INTEGER,
  review_status         TEXT NOT NULL DEFAULT 'revisar'
                        CHECK (review_status IN ('revisar','publicado','rejeitado')),
  lifecycle_status      TEXT NOT NULL DEFAULT 'aberto'
                        CHECK (lifecycle_status IN ('aberto','prorrogado','suspenso','cancelado','encerrado')),
  deadline_type         TEXT NOT NULL DEFAULT 'unknown'
                        CHECK (deadline_type IN ('fixed','rolling','unknown','multiphase')),
  deadline_at           TEXT,
  schedule_json         TEXT CHECK (schedule_json IS NULL OR json_valid(schedule_json)),
  profile               TEXT CHECK (profile IN ('PF','PJ','ambos')),
  budget_info           TEXT,
  review_flags          TEXT CHECK (review_flags IS NULL OR json_valid(review_flags)),
  rejection_reason      TEXT,
  possible_duplicate_of INTEGER REFERENCES opportunities(id),
  merged_into_id        INTEGER REFERENCES opportunities(id),
  pending_update_review INTEGER NOT NULL DEFAULT 0 CHECK (pending_update_review IN (0,1)),
  pending_changes       TEXT CHECK (pending_changes IS NULL OR json_valid(pending_changes)),
  pending_since         TEXT,
  created_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  CHECK (possible_duplicate_of <> id),
  CHECK (merged_into_id <> id),
  CHECK (deadline_type <> 'fixed' OR deadline_at IS NOT NULL)
);

CREATE TABLE opportunity_sources (
  id               INTEGER PRIMARY KEY,
  opportunity_id   INTEGER NOT NULL REFERENCES opportunities(id),
  source_id        INTEGER NOT NULL REFERENCES sources(id),
  source_url       TEXT NOT NULL,
  -- ID da API; senão link do documento; senão URL da página + '#' + slug
  source_item_key  TEXT NOT NULL,
  raw_payload_hash TEXT,
  first_seen_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  last_seen_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE (source_id, source_item_key)
);

CREATE TABLE opportunity_documents (
  id             INTEGER PRIMARY KEY,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id),
  doc_url        TEXT NOT NULL,
  doc_type       TEXT NOT NULL CHECK (doc_type IN ('edital','retificacao','anexo')),
  sha256         TEXT NOT NULL,
  extracted_text TEXT,
  text_hash      TEXT,  -- NULL se não houver texto (PDF escaneado)
  detected_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE (opportunity_id, doc_url, sha256)
);
CREATE INDEX idx_documents_edital_hash
  ON opportunity_documents(sha256) WHERE doc_type = 'edital';

CREATE TABLE opportunity_events (
  id             INTEGER PRIMARY KEY,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities(id),
  event_type     TEXT NOT NULL CHECK (event_type IN
                 ('novo','prorrogado','retificado','suspenso','cancelado','lembrete_7d','lembrete_1d')),
  dedup_key      TEXT NOT NULL UNIQUE,  -- ex.: opp:42:lembrete_7d:2027-01-30
  payload        TEXT CHECK (payload IS NULL OR json_valid(payload)),
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE notifications_log (
  id         INTEGER PRIMARY KEY,
  event_id   INTEGER NOT NULL REFERENCES opportunity_events(id),
  channel    TEXT NOT NULL CHECK (channel IN ('discord','whatsapp')),
  status     TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  attempts   INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  sent_at    TEXT,
  UNIQUE (event_id, channel)
);

CREATE TABLE scraper_runs (
  id            INTEGER PRIMARY KEY,
  source_id     INTEGER NOT NULL REFERENCES sources(id),
  started_at    TEXT NOT NULL,
  finished_at   TEXT,
  status        TEXT CHECK (status IN ('ok','partial','error')),
  items_found   INTEGER NOT NULL DEFAULT 0,
  items_new     INTEGER NOT NULL DEFAULT 0,
  error_summary TEXT
);

CREATE INDEX idx_opportunities_status
  ON opportunities(review_status, lifecycle_status, deadline_at);
CREATE INDEX idx_sources_opportunity ON opportunity_sources(opportunity_id);
CREATE INDEX idx_runs_source ON scraper_runs(source_id, started_at DESC);
CREATE INDEX idx_notifications_open
  ON notifications_log(status) WHERE status IN ('pending','failed');

CREATE TRIGGER trg_opportunities_updated
AFTER UPDATE ON opportunities
BEGIN
  UPDATE opportunities SET updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now')
  WHERE id = NEW.id;
END;

CREATE TRIGGER trg_opportunities_pending
AFTER UPDATE OF pending_update_review ON opportunities
WHEN NEW.pending_update_review <> OLD.pending_update_review
BEGIN
  UPDATE opportunities SET pending_since =
    CASE WHEN NEW.pending_update_review = 1
         THEN strftime('%Y-%m-%dT%H:%M:%SZ','now') END
  WHERE id = NEW.id;
END;

-- Lembretes devidos. Usa janelas, então uma execução perdida não perde o aviso.
-- Alteração pendente de revisão suspende o lembrete.
CREATE VIEW due_reminders AS
SELECT id AS opportunity_id,
       CASE WHEN julianday(deadline_at) - julianday('now') <= 1
            THEN 'lembrete_1d' ELSE 'lembrete_7d' END AS event_type,
       deadline_at
FROM opportunities
WHERE review_status = 'publicado'
  AND lifecycle_status IN ('aberto','prorrogado')
  AND deadline_type IN ('fixed','multiphase')
  AND pending_update_review = 0
  AND julianday(deadline_at) > julianday('now')
  AND julianday(deadline_at) - julianday('now') <= 7;
