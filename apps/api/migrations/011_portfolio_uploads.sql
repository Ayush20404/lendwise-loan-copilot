-- Keep small synthetic uploads and their metadata in the same transaction.
ALTER TABLE case_documents ADD COLUMN file_bytes BYTEA,
  ADD CONSTRAINT case_documents_file_length
  CHECK (file_bytes IS NULL OR octet_length(file_bytes) = size_bytes);
