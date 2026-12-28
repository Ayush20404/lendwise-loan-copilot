"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function DocumentUploader({ caseId, canReview }: { caseId: string; canReview: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setIsError(false);
    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const response = await fetch(`/api/loan-cases/${encodeURIComponent(caseId)}/documents`, {
        method: "POST",
        body: formData
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        setIsError(true);
        setMessage(result.error ?? "The document could not be uploaded.");
        return;
      }

      form.reset();
      setMessage("Document uploaded and attached to this case.");
      router.refresh();
    } catch {
      setIsError(true);
      setMessage("Could not reach the upload service. Check that the API is running.");
    } finally {
      setBusy(false);
    }
  }

  return (
    canReview ? <form className="upload-form" onSubmit={uploadDocument}>
      <label className="file-picker">Choose a document<input name="document" type="file" accept="application/pdf,image/jpeg,image/png" required /></label>
      <button className="primary-button upload-button" type="submit" disabled={busy}>{busy ? "Uploading…" : "Upload document"}</button>
      <span className={`upload-message${isError ? " upload-error" : ""}`} aria-live="polite">{message}</span>
    </form> : <div className="activity-boundary"><strong>Read-only access</strong><span>Auditors can inspect and download evidence. Document uploads are restricted to reviewers.</span></div>
  );
}
