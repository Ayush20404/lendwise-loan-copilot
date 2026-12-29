"use client";

import { useState, type FormEvent } from "react";
import { useEffect } from "react";

interface AgentSource {
  documentId: string;
  fileName: string;
  pageNumber: number;
}

interface AgentToolTrace {
  toolName: string;
  arguments: unknown;
  result: unknown;
}

interface AgentReviewResult {
  id: string;
  model: string;
  question: string;
  answer: string;
  toolCalls: AgentToolTrace[];
  sources: AgentSource[];
  createdAt: string;
}

const toolLabels: Record<string, string> = {
  get_case_summary: "Read case summary",
  search_case_evidence: "Search case evidence",
  get_case_document_page: "Read cited document page",
  get_latest_policy_check: "Read latest policy check"
};

export default function AgentReview({ caseId, canReview }: { caseId: string; canReview: boolean }) {
  const [question, setQuestion] = useState("");
  const [runs, setRuns] = useState<AgentReviewResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/loan-cases/${encodeURIComponent(caseId)}/agent/runs`, { cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json()) as { data?: AgentReviewResult[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "Recent agent runs could not be loaded.");
        if (active) setRuns(body.data ?? []);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Recent agent runs could not be loaded.");
      });
    return () => { active = false; };
  }, [caseId]);

  async function askAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/loan-cases/${encodeURIComponent(caseId)}/agent/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question.trim() })
      });
      const body = (await response.json()) as { data?: AgentReviewResult; error?: string };
      if (!response.ok || !body.data) throw new Error(body.error ?? "The case review assistant could not answer.");
      setRuns((previous) => [body.data!, ...previous.filter((run) => run.id !== body.data!.id)].slice(0, 5));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The case review assistant could not answer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="detail-card agent-card">
      <div className="detail-card-heading">
        <div><h2>Case review assistant</h2><p>Look up case details, saved policy checks or a statement balance.</p></div>
        <span className="detail-badge">Read-only tools</span>
      </div>
      <div className="agent-boundary"><strong>Reviewer support only</strong><span>Answers must point to case evidence. The assistant cannot approve or decline a loan.</span></div>
      {canReview ? <form className="agent-form" onSubmit={askAgent}>
        <label htmlFor="agent-question">Your question</label>
        <button className="sign-out-button" type="button" onClick={() => setQuestion("Draft a review memo")}>Use review memo prompt</button>
        <textarea id="agent-question" value={question} onChange={(event) => setQuestion(event.target.value)} minLength={2} maxLength={1200} required placeholder="For example: What does the bank statement say about the closing balance?" />
        <div className="agent-form-footer"><span>Use synthetic case data only</span><button className="primary-button agent-submit" disabled={busy}>{busy ? "Retrieving…" : "Ask assistant"}</button></div>
      </form> : <div className="activity-boundary"><strong>Read-only access</strong><span>Auditors can inspect prior assistant traces. Starting a new assistant run is a reviewer action.</span></div>}
      {error && <p className="agent-error" role="alert">{error}</p>}
      {runs.map((run) => <article className="agent-answer" key={run.id}>
        <div className="agent-answer-meta"><strong>{run === runs[0] ? "Latest assistant response" : "Previous response"}</strong><span>{run.model} · {new Date(run.createdAt).toLocaleString("en-IN")}</span></div>
        <p className="agent-question"><strong>Question:</strong> {run.question}</p>
        <p className="agent-answer-text">{run.answer}</p>
        {run.sources.length > 0 && <div className="agent-sources"><strong>Source pages</strong>{run.sources.map((source) => <a key={`${source.documentId}-${source.pageNumber}`} href={`#document-${encodeURIComponent(source.documentId)}`}>{source.fileName} · page {source.pageNumber}</a>)}</div>}
        <div className="agent-tools-used"><strong>Tools called</strong><ul>{run.toolCalls.map((tool, index) => <li key={`${tool.toolName}-${index}`}>{toolLabels[tool.toolName] ?? tool.toolName}</li>)}</ul></div>
      </article>)}
    </section>
  );
}
