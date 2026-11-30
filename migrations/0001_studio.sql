CREATE TABLE users (
 id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('admin','member'))
);
CREATE UNIQUE INDEX single_admin ON users(role) WHERE role='admin';
CREATE TABLE sessions (
 token TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE presets (
 id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL,
 prompt TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('photo','video'))
);
CREATE INDEX user_presets ON presets(userId);
CREATE TABLE jobs (
 id TEXT PRIMARY KEY, userId TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL,
 kind TEXT NOT NULL, prompt TEXT NOT NULL, provider TEXT NOT NULL, externalId TEXT,
 status TEXT NOT NULL, error TEXT, createdAt TEXT NOT NULL, updated INTEGER NOT NULL,
 nextPoll INTEGER NOT NULL DEFAULT 0, inputType TEXT, resultType TEXT
);
CREATE INDEX user_history ON jobs(userId, createdAt DESC);
CREATE INDEX pending_jobs ON jobs(status,provider,nextPoll);
CREATE TABLE limits (key TEXT PRIMARY KEY, amount INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX limit_expiry ON limits(expires);
