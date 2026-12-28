"use client";

import { useState, type FormEvent } from "react";

interface EvidenceMatch {
  documentId: string;
  fileName: string;
  pageNumber: number;
  excerpt: string;
}

function renderExcerpt(excerpt: string) {
  let marked = false;
  return excerpt.split(/(<mark>|<\/mark>)/g).map((part, index) => {
    if (part === "<mark>") { marked = true; return null; }
    if (part === "</mark>") { marked = false; return null; }
    return marked ? <mark key={index}>{part}</mark> : <span key={index}>{part}</span>;
  });
}

export default function EvidenceSearch({ caseId }: { caseId: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<EvidenceMatch[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/loan-cases/${encodeURIComponent(caseId)}/evidence?q=${encodeURIComponent(query)}`,
        { cache: "no-store" }
      );
      const body = (await response.json()) as { data?: EvidenceMatch[]; error?: string };
      if (!response.ok) throw new Error(body.error ?? "Evidence search failed.");
      setResults(body.data ?? []);
      setMessage(body.data?.length ? `${body.data.length} matching page${body.data.length === 1 ? "" : "s"}.` : "No matching extracted evidence. Extract PDF text first, or try different words.");
    } catch (error) {
      setResults([]);
      setMessage(error instanceof Error ? error.message : "Evidence search failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="detail-card evidence-card">
      <div className="detail-card-heading"><div><h2>Search case evidence</h2><p>Search extracted PDF text and open the source document row.</p></div><span className="detail-badge">Page cited</span></div>
      <form className="evidence-search-form" onSubmit={search}>
        <label htmlFor="evidence-query">Search terms</label>
        <div><input id="evidence-query" value={query} onChange={(event) => setQuery(event.target.value)} minLength={2} maxLength={200} required placeholder="Try revenue, account number, or date" /><button className="primary-button" disabled={busy}>{busy ? "Searching…" : "Search evidence"}</button></div>
      </form>
      {message && <p className="evidence-message" aria-live="polite">{message}</p>}
      {results.length > 0 && <div className="evidence-results">{results.map((result, index) => <article className="evidence-result" key={`${result.documentId}-${result.pageNumber}-${index}`}><div><strong>{result.fileName}</strong><span>Source page {result.pageNumber}</span><a href={`#document-${encodeURIComponent(result.documentId)}`}>Go to document</a></div><p>{renderExcerpt(result.excerpt)}</p></article>)}</div>}
    </section>
  );
}
