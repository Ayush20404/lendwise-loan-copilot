"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ProcessingStatus = "pending" | "text_extracted" | "ocr_extracted" | "no_text" | "failed" | "not_supported";

interface DocumentPage {
  pageNumber: number;
  text: string;
}

interface DocumentProcessorProps {
  caseId: string;
  documentId: string;
  contentType: string;
  processingStatus: ProcessingStatus;
  pageCount: number;
  canReview: boolean;
}

export default function DocumentProcessor({
  caseId,
  documentId,
  contentType,
  processingStatus,
  pageCount,
  canReview
}: DocumentProcessorProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pages, setPages] = useState<DocumentPage[]>([]);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  async function loadPages() {
    setBusy(true);
    setMessage("");
    setIsError(false);
    try {
      const response = await fetch(
        `/api/loan-cases/${encodeURIComponent(caseId)}/documents/${encodeURIComponent(documentId)}/pages`,
        { cache: "no-store" }
      );
      const result = (await response.json()) as { data?: DocumentPage[]; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not load extracted text.");
      setPages(result.data ?? []);
      setExpanded(true);
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Could not load extracted text.");
    } finally {
      setBusy(false);
    }
  }

  async function extractText() {
    setBusy(true);
    setMessage("");
    setIsError(false);
    try {
      const response = await fetch(
        `/api/loan-cases/${encodeURIComponent(caseId)}/documents/${encodeURIComponent(documentId)}/extract`,
        { method: "POST" }
      );
      const result = (await response.json()) as {
      data?: { processingStatus: ProcessingStatus; pageCount: number; pagesWithText: number; ocrPages: number };
        error?: string;
      };
      if (!response.ok) throw new Error(result.error ?? "Text extraction failed.");
      router.refresh();
      if (result.data?.processingStatus === "text_extracted" || result.data?.processingStatus === "ocr_extracted") {
        await loadPages();
        setMessage(result.data.ocrPages > 0
          ? `Read text from ${result.data.pagesWithText} of ${result.data.pageCount} pages, including OCR on ${result.data.ocrPages} page${result.data.ocrPages === 1 ? "" : "s"}. Verify the original pages because OCR can make mistakes.`
          : `Extracted selectable text from ${result.data.pagesWithText} of ${result.data.pageCount} pages.`);
      } else {
        setMessage("No selectable text was found. This file may be a scan; OCR support comes later.");
      }
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Text extraction failed.");
    } finally {
      setBusy(false);
    }
  }

  const statusText: Record<ProcessingStatus, string> = {
    pending: "Text not extracted yet",
    text_extracted: `Text extracted · ${pageCount} page${pageCount === 1 ? "" : "s"}`,
    ocr_extracted: `OCR text available · ${pageCount} page${pageCount === 1 ? "" : "s"} · verify against source`,
    no_text: "No text found · OCR did not recognize readable content",
    failed: "Extraction failed · you can retry",
    not_supported: "Text extraction is only enabled for PDFs"
  };

  return (
    <div className="document-processing">
      <div className="processing-status"><span className={`processing-dot processing-${processingStatus}`} />{statusText[processingStatus]}</div>
      <div className="processing-actions">
        {canReview && (contentType === "application/pdf" || contentType.startsWith("image/")) && processingStatus !== "text_extracted" && processingStatus !== "ocr_extracted" && (
          <button className="text-action" type="button" disabled={busy} onClick={extractText}>
            {busy ? "Reading document…" : processingStatus === "failed" ? "Retry text reading" : contentType === "application/pdf" ? "Extract text / OCR scans" : "Run OCR"}
          </button>
        )}
        {(processingStatus === "text_extracted" || processingStatus === "ocr_extracted") && (
          <button className="text-action" type="button" disabled={busy} onClick={expanded ? () => setExpanded(false) : loadPages}>
            {busy ? "Loading…" : expanded ? "Hide extracted text" : "View extracted text"}
          </button>
        )}
      </div>
      {message && <p className={`processing-message${isError ? " upload-error" : ""}`} aria-live="polite">{message}</p>}
      {expanded && pages.length > 0 && <div className="extracted-pages">{pages.map((page) => <section className="extracted-page" key={page.pageNumber}><strong>Source page {page.pageNumber}</strong><p>{page.text || "No selectable text on this page."}</p></section>)}</div>}
    </div>
  );
}
