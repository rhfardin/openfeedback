CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('Bug','Idea')),
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  image TEXT,
  created INTEGER NOT NULL,
  stage TEXT NOT NULL DEFAULT 'Private' CHECK(stage IN ('Private','Planned','Building','Shipped')),
  summary TEXT
);
CREATE INDEX reports_stage ON reports(stage,created);
CREATE TABLE votes (
  report TEXT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  voter TEXT NOT NULL,
  PRIMARY KEY(report,voter)
);
