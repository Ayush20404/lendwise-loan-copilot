"use client";

import { useEffect, useState } from "react";

type FindingStatus = "pass" | "needs_information" | "review_required";

interface PolicyFinding {
  ruleId: string;
  title: string;
  status: FindingStatus;
  explanation: string;
  evidence: { kind: "case_field" | "document"; label: string; documentId?: string }[];
}

interface PolicyReviewRun {
  id: string;
  policyVersion: string;
  overallStatus: FindingStatus;
  evaluatedAt: string;
  findings: PolicyFinding[];
}

const statusLabels: Record<FindingStatus, string> = {
  pass: "Pass",
  needs_information: "Needs information",
  review_required: "Review required"
};

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default function PolicyReview({ caseId, canReview }: { caseId: string; canReview: boolean }) {
  const [run, setRun] = useState<PolicyReviewRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/loan-cases/${encodeURIComponent(caseId)}/policy-checks`, { cache: "no-store" })
      .then(async (response) => {
        const body = (await response.json()) as { data?: PolicyReviewRun | null; error?: string };
        if (!response.ok) throw new Error(body.error ?? "Could not load the previous run.");
        if (active) setRun(body.data ?? null);
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load the previous run.");
      });
    return () => { active = false; };
  }, [caseId]);

  async function runChecks() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/loan-cases/${encodeURIComponent(caseId)}/policy-checks`, { method: "POST" });
      const body = (await response.json()) as { data?: PolicyReviewRun; error?: string };
      if (!response.ok || !body.data) throw new Error(body.error ?? "Could not run policy checks.");
      setRun(body.data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not run policy checks.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="detail-card policy-card">
      <div className="detail-card-heading">
        <div><h2>Sample policy checks</h2><p>Review readiness checks with saved, versioned results</p></div>
        {canReview ? <button className="primary-button policy-run-button" type="button" disabled={busy} onClick={runChecks}>{busy ? "Running…" : run ? "Run again" : "Run checks"}</button> : <span className="detail-badge">Read-only</span>}
      </div>
      <div className="policy-boundary"><strong>Demo policy only</strong><span>These checks organize evidence for a human reviewer. They are not credit underwriting and do not approve or decline an application.</span></div>
      {message && <p className="policy-message" aria-live="polite">{message}</p>}
      {!run && !message && <p className="policy-empty">Run the checks to create a saved review snapshot for this case.</p>}
      {run && <>
        <div className="policy-run-summary"><span className={`policy-status policy-${run.overallStatus}`}>{statusLabels[run.overallStatus]}</span><span>Policy {run.policyVersion}</span><span>Run {dateTime.format(new Date(run.evaluatedAt))}</span></div>
        <div className="policy-findings">{run.findings.map((finding) => <article className="policy-finding" key={finding.ruleId}>
          <div className="policy-finding-heading"><div><strong>{finding.title}</strong><small>{finding.ruleId}</small></div><span className={`policy-status policy-${finding.status}`}>{statusLabels[finding.status]}</span></div>
          <p>{finding.explanation}</p>
          {finding.evidence.length > 0 && <ul>{finding.evidence.map((reference, index) => <li key={`${reference.documentId ?? reference.kind}-${index}`}>{reference.documentId ? <a href={`#document-${encodeURIComponent(reference.documentId)}`}>{reference.label}</a> : reference.label}</li>)}</ul>}
        </article>)}</div>
      </>}
    </section>
  );
}
