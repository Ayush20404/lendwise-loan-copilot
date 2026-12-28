CREATE TABLE case_documents (
  id UUID PRIMARY KEY,
  loan_case_id TEXT NOT NULL REFERENCES loan_cases (id) ON DELETE CASCADE,
  original_name VARCHAR(255) NOT NULL,
  storage_name VARCHAR(80) NOT NULL UNIQUE,
  content_type TEXT NOT NULL CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX case_documents_loan_case_uploaded_at_idx
  ON case_documents (loan_case_id, uploaded_at DESC);
