CREATE TABLE usage_events (day INTEGER NOT NULL, action TEXT NOT NULL, userId TEXT NOT NULL REFERENCES users(id));
CREATE INDEX daily_usage ON usage_events(day,action,userId);
