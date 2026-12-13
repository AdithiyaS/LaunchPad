-- What the pipeline found when it checked each gate's evidence. Manifests published before this
-- have no checks, so their gates show as unchecked until the next pipeline run.
ALTER TABLE applications ADD COLUMN checks_json TEXT NOT NULL DEFAULT '[]';
