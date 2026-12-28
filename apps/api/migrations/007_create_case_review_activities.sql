CREATE TABLE case_review_activities (
  id UUID PRIMARY KEY,
  loan_case_id TEXT NOT NULL REFERENCES loan_cases (id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL,
  actor_name VARCHAR(120) NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('note_added', 'information_requested', 'escalated')),
  note VARCHAR(2000) NOT NULL CHECK (length(trim(note)) BETWEEN 2 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX case_review_activities_case_created_idx
  ON case_review_activities (loan_case_id, created_at DESC, id DESC);
