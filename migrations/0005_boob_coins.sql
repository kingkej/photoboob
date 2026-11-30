ALTER TABLE users ADD COLUMN coinGrant INTEGER NOT NULL DEFAULT 0 CHECK (coinGrant >= 0);
ALTER TABLE jobs ADD COLUMN coinCharge INTEGER NOT NULL DEFAULT 0 CHECK (coinCharge IN (0, 1));
ALTER TABLE jobs ADD COLUMN requestKey TEXT;
CREATE INDEX charged_jobs_by_user ON jobs(userId) WHERE coinCharge = 1;
CREATE UNIQUE INDEX job_request_once ON jobs(userId, requestKey) WHERE requestKey IS NOT NULL;
UPDATE users SET coinGrant = 999 WHERE role = 'admin';
