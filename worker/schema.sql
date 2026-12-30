CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  salt TEXT NOT NULL,
  verifier TEXT NOT NULL,
  updated INTEGER NOT NULL DEFAULT 0,
  data TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY,
  student TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_student ON sessions(student);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
