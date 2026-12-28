"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function NewCaseForm() {
  const router = useRouter();
  const [businessName, setBusinessName] = useState("");
  const [requestedAmount, setRequestedAmount] = useState("");
  const [canReview, setCanReview] = useState(false);
  const [roleLoaded, setRoleLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const payload = await response.json() as { data?: { user?: { role?: string } } };
        setCanReview(payload.data?.user?.role === "reviewer");
      })
      .catch(() => undefined)
      .finally(() => setRoleLoaded(true));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/loan-cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessName, requestedAmountInr: Number(requestedAmount) })
      });
      const result = await response.json() as { data?: { id: string }; error?: string };
      if (!response.ok || !result.data) throw new Error(result.error ?? "The case could not be created.");
      router.replace(`/cases/${encodeURIComponent(result.data.id)}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The case could not be created.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="detail-card new-case-card">
      {roleLoaded && canReview ? <form className="activity-form" onSubmit={submit}>
        <label htmlFor="business-name">Business name</label>
        <input id="business-name" value={businessName} onChange={(event) => setBusinessName(event.target.value)} minLength={2} maxLength={160} required />
        <label htmlFor="requested-amount">Requested amount (INR)</label>
        <input id="requested-amount" type="number" inputMode="numeric" min="1" max="2000000000" step="1" value={requestedAmount} onChange={(event) => setRequestedAmount(event.target.value)} required />
        <div className="review-note"><strong>Demo boundary</strong><span>This creates a synthetic case in “Needs review” and writes a case-created activity. It does not assess eligibility or make a lending decision.</span></div>
        {error && <p className="activity-error" role="alert">{error}</p>}
        <div className="activity-form-footer"><span>Only reviewers can create cases</span><button className="primary-button" type="submit" disabled={busy}>{busy ? "Creating…" : "Create case"}</button></div>
      </form> : roleLoaded ? <div className="activity-boundary"><strong>Read-only access</strong><span>Only a reviewer can create a loan case.</span></div> : <p className="activity-empty">Checking your role…</p>}
    </section>
  );
}
