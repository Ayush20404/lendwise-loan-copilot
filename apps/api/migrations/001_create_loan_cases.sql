CREATE TABLE loan_cases (
  id TEXT PRIMARY KEY,
  business_name VARCHAR(200) NOT NULL,
  requested_amount_inr NUMERIC(15, 0) NOT NULL CHECK (requested_amount_inr >= 0),
  status TEXT NOT NULL CHECK (status IN ('needs_review', 'documents_missing', 'in_progress')),
  updated_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX loan_cases_status_updated_at_idx
  ON loan_cases (status, updated_at DESC);
