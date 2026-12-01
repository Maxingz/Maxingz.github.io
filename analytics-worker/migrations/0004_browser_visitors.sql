-- Keep historical network statistics separate; do not infer people from IPs.
CREATE TABLE browser_visitors (
  id TEXT PRIMARY KEY,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  visit_count INTEGER NOT NULL DEFAULT 1,
  ip_address TEXT NOT NULL
);
CREATE TABLE daily_browser_visitors (
  day TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  PRIMARY KEY (day, visitor_id)
);
