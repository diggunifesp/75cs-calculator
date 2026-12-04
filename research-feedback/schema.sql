CREATE TABLE IF NOT EXISTS research_feedback (
  id TEXT PRIMARY KEY,
  submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  calculator TEXT NOT NULL CHECK(calculator IN ('75CS','75LungCS')),
  language TEXT NOT NULL CHECK(language IN ('pt','en')),
  profession TEXT NOT NULL CHECK(profession IN ('geriatrician','other')),
  usefulness INTEGER NOT NULL CHECK(usefulness BETWEEN 1 AND 5),
  perceived_time INTEGER NOT NULL CHECK(perceived_time BETWEEN 1 AND 5),
  comments TEXT NOT NULL CHECK(length(comments)<=2000),
  elapsed_seconds INTEGER NOT NULL CHECK(elapsed_seconds>=0),
  version TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_calculator_date ON research_feedback(calculator,submitted_at);
