CREATE TABLE page_views (
  visitor_id TEXT NOT NULL REFERENCES browser_visitors(id) ON DELETE CASCADE,
  view_id TEXT NOT NULL,
  path TEXT NOT NULL,
  started TEXT NOT NULL,
  visible_ms INTEGER,
  PRIMARY KEY (visitor_id, view_id)
);
CREATE INDEX visitor_history ON page_views(visitor_id, started DESC, view_id DESC);
