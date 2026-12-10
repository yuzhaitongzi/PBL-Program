CREATE TABLE classroom_document (
  kind TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  payload TEXT NOT NULL CHECK (json_valid(payload)),
  PRIMARY KEY (kind, owner_id)
) WITHOUT ROWID;
