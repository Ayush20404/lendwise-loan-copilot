ALTER TABLE case_documents
  ADD COLUMN processing_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (processing_status IN ('pending', 'text_extracted', 'no_text', 'failed', 'not_supported')),
  ADD COLUMN page_count INTEGER NOT NULL DEFAULT 0 CHECK (page_count >= 0),
  ADD COLUMN processing_error TEXT;

CREATE TABLE document_pages (
  document_id UUID NOT NULL REFERENCES case_documents (id) ON DELETE CASCADE,
  page_number INTEGER NOT NULL CHECK (page_number > 0),
  extracted_text TEXT NOT NULL,
  PRIMARY KEY (document_id, page_number)
);
