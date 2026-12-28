CREATE TABLE agent_review_runs (
  id UUID PRIMARY KEY,
  loan_case_id TEXT NOT NULL REFERENCES loan_cases (id) ON DELETE CASCADE,
  model TEXT NOT NULL,
  question VARCHAR(1200) NOT NULL,
  answer TEXT NOT NULL,
  tool_calls JSONB NOT NULL CHECK (jsonb_typeof(tool_calls) = 'array'),
  sources JSONB NOT NULL CHECK (jsonb_typeof(sources) = 'array'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX agent_review_runs_case_created_idx
  ON agent_review_runs (loan_case_id, created_at DESC);
