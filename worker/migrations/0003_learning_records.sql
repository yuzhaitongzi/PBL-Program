CREATE TABLE learning_record (
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('diagnostic', 'practice', 'submission')),
  record_key TEXT NOT NULL,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  PRIMARY KEY (user_id, kind, record_key)
) WITHOUT ROWID;

CREATE INDEX learning_record_kind_idx ON learning_record(kind);
