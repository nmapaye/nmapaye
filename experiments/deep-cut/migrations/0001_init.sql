-- Initial private review schema. Cloudflare D1 enforces foreign keys.
CREATE TABLE IF NOT EXISTS quizzes (
  id TEXT PRIMARY KEY CHECK(length(id) = 32),
  owner_hash TEXT NOT NULL CHECK(length(owner_hash) = 64),
  title TEXT NOT NULL,
  creator_name TEXT NOT NULL,
  seconds INTEGER NOT NULL CHECK(seconds IN (0,25)),
  questions_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  allow_ai_matching INTEGER NOT NULL DEFAULT 0 CHECK(allow_ai_matching IN (0,1)),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS quiz_expiry ON quizzes(expires_at);
CREATE TABLE IF NOT EXISTS plays (
  id TEXT PRIMARY KEY CHECK(length(id) = 32),
  quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL CHECK(length(token_hash) = 64),
  nickname TEXT NOT NULL,
  title TEXT NOT NULL,
  creator_name TEXT NOT NULL,
  seconds INTEGER NOT NULL CHECK(seconds IN (0,25)),
  questions_json TEXT NOT NULL, -- immutable snapshot for edit safety
  quiz_version INTEGER NOT NULL,
  allow_ai_matching INTEGER NOT NULL DEFAULT 0 CHECK(allow_ai_matching IN (0,1)),
  current_index INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0 CHECK(total BETWEEN 0 AND 700),
  deadline INTEGER,
  complete INTEGER NOT NULL DEFAULT 0 CHECK(complete IN (0,1)),
  created_at INTEGER NOT NULL,
  completed_at INTEGER,
  -- Short answer lease: a duplicate cannot overtake an in-flight answer or
  -- cause a second provider call. No raw player guesses retained.
  claim_id TEXT,
  claim_fingerprint TEXT,
  claim_received_at INTEGER,
  claim_expires_at INTEGER,
  claim_attempts INTEGER NOT NULL DEFAULT 0 CHECK(claim_attempts BETWEEN 0 AND 3),
  ai_attempt_index INTEGER NOT NULL DEFAULT -1,
  last_fingerprint TEXT,
  last_result_json TEXT
);
CREATE INDEX IF NOT EXISTS plays_board ON plays(quiz_id, quiz_version, complete, total DESC, completed_at);
CREATE INDEX IF NOT EXISTS plays_unfinished ON plays(complete, created_at);
CREATE TABLE IF NOT EXISTS daily_quota (
  day TEXT NOT NULL,
  scope TEXT NOT NULL,
  count INTEGER NOT NULL CHECK(count >= 0),
  PRIMARY KEY(day,scope)
);
