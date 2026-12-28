CREATE TABLE policy_review_runs (
  id UUID PRIMARY KEY,
  loan_case_id TEXT NOT NULL REFERENCES loan_cases (id) ON DELETE CASCADE,
  policy_version TEXT NOT NULL,
  overall_status TEXT NOT NULL CHECK (overall_status IN ('pass', 'needs_information', 'review_required')),
  findings JSONB NOT NULL CHECK (jsonb_typeof(findings) = 'array'),
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX policy_review_runs_case_evaluated_idx
  ON policy_review_runs (loan_case_id, evaluated_at DESC);
