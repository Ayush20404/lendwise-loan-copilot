CREATE INDEX document_pages_search_idx
  ON document_pages USING GIN (to_tsvector('simple', extracted_text));
