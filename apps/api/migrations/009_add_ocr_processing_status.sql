ALTER TABLE case_documents
  DROP CONSTRAINT case_documents_processing_status_check;

ALTER TABLE case_documents
  ADD CONSTRAINT case_documents_processing_status_check
    CHECK (processing_status IN ('pending', 'text_extracted', 'ocr_extracted', 'no_text', 'failed', 'not_supported'));
