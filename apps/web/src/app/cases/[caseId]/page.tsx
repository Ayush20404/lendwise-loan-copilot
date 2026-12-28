import Link from "next/link";
import { notFound } from "next/navigation";
import AuthControls from "../../auth-controls";
import { serverSessionAuthorization } from "@/lib/session";
import DocumentUploader from "./document-uploader";
import DocumentProcessor from "./document-processor";
import EvidenceSearch from "./evidence-search";
import PolicyReview from "./policy-review";
import AgentReview from "./agent-review";
import ReviewActivity from "./review-activity";

type LoanCaseStatus = "needs_review" | "documents_missing" | "in_progress";

interface CaseDocument {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  processingStatus: "pending" | "text_extracted" | "ocr_extracted" | "no_text" | "failed" | "not_supported";
  pageCount: number;
}

interface LoanCase {
  id: string;
  businessName: string;
  requestedAmountInr: number;
  status: LoanCaseStatus;
  updatedAt: string;
  documents: CaseDocument[];
}

const statusLabels: Record<LoanCaseStatus, string> = {
  needs_review: "Needs review",
  documents_missing: "Documents missing",
  in_progress: "In progress"
};

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

const dateTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short"
});

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function getLoanCase(caseId: string, authorization?: string): Promise<{ loanCase: LoanCase | null; error: boolean }> {
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";
  try {
    const response = await fetch(`${apiBaseUrl}/api/v1/loan-cases/${encodeURIComponent(caseId)}`, {
      headers: authorization ? { Authorization: authorization } : {},
      cache: "no-store"
    });
    if (response.status === 404) return { loanCase: null, error: false };
    if (!response.ok) return { loanCase: null, error: true };
    const result = (await response.json()) as { data: LoanCase };
    return { loanCase: result.data, error: false };
  } catch {
    return { loanCase: null, error: true };
  }
}

async function isReviewerSession(authorization?: string): Promise<boolean> {
  if (!authorization) return false;
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";
  try {
    const response = await fetch(`${apiBaseUrl}/api/v1/auth/session`, {
      headers: { Authorization: authorization },
      cache: "no-store"
    });
    if (!response.ok) return false;
    const result = await response.json() as { data?: { user?: { role?: string } } };
    return result.data?.user?.role === "reviewer";
  } catch {
    return false;
  }
}

export const dynamic = "force-dynamic";

export default async function CaseDetailPage({ params }: { params: Promise<{ caseId: string }> }) {
  const { caseId } = await params;
  const authorization = await serverSessionAuthorization();
  const [{ loanCase, error }, canReview] = await Promise.all([
    getLoanCase(caseId, authorization),
    isReviewerSession(authorization)
  ]);
  if (!loanCase && !error) notFound();

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand-mark">L</div>
        <div className="brand-name">Lendwise<span>OPERATIONS</span></div>
        <nav aria-label="Main navigation">
          <Link className="nav-link active" href="/">Loan cases</Link>
          <a className="nav-link" href="#policy">Policy library</a>
          <a className="nav-link" href="#activity">Activity log</a>
        </nav>
        <div className="sidebar-footer"><span className="status-dot" /> Demo environment</div>
      </aside>
      <section className="workspace">
        <header className="topbar"><span>Workspace / Loan operations / Case review</span><AuthControls /></header>
        <div className="content case-content">
          <Link className="back-link" href="/">← Back to loan applications</Link>
          {error || !loanCase ? (
            <section className="detail-error"><h1>Case details unavailable</h1><p>Check the API and database connection, then refresh this page.</p></section>
          ) : (
            <>
              <div className="case-title-row">
                <div><div className="eyebrow">LOAN CASE · {loanCase.id}</div><h1>{loanCase.businessName}</h1><p>Review the application details and supporting documents.</p></div>
                <span className={`pill pill-${loanCase.status}`}>{statusLabels[loanCase.status]}</span>
              </div>
              <section className="detail-card">
                <div className="detail-card-heading"><div><h2>Application overview</h2><p>Case information received so far</p></div><span className="detail-badge">Human review</span></div>
                <div className="detail-fields">
                  <div><span>Requested amount</span><strong>{currency.format(loanCase.requestedAmountInr)}</strong></div>
                  <div><span>Case status</span><strong>{statusLabels[loanCase.status]}</strong></div>
                  <div><span>Last updated</span><strong>{dateTime.format(new Date(loanCase.updatedAt))}</strong></div>
                  <div><span>Case reference</span><strong>{loanCase.id}</strong></div>
                </div>
                <div className="review-note"><strong>Decision boundary</strong><span>This workspace organizes evidence for a reviewer. It does not approve or decline lending applications.</span></div>
              </section>
              <PolicyReview caseId={loanCase.id} canReview={canReview} />
              <AgentReview caseId={loanCase.id} canReview={canReview} />
              <ReviewActivity caseId={loanCase.id} canReview={canReview} />
              <section className="detail-card documents-card">
                <div className="detail-card-heading"><div><h2>Supporting documents</h2><p>{loanCase.documents.length} file{loanCase.documents.length === 1 ? "" : "s"} attached · PDF, JPEG, or PNG · 10 MB maximum each</p></div><span className="document-count">{loanCase.documents.length}</span></div>
                <DocumentUploader caseId={loanCase.id} canReview={canReview} />
                {loanCase.documents.length === 0 ? (
                  <div className="document-empty"><strong>No documents uploaded</strong><span>Use synthetic files only. All authorized reviewers and auditors can see them.</span></div>
                ) : (
                  <div className="document-list">{loanCase.documents.map((document) => <article className="document-row" id={`document-${document.id}`} key={document.id}><div className="file-icon">{document.contentType === "application/pdf" ? "PDF" : "IMG"}</div><div className="document-info"><strong>{document.fileName}</strong><span>{formatFileSize(document.sizeBytes)} · Added {dateTime.format(new Date(document.uploadedAt))}</span><DocumentProcessor caseId={loanCase.id} documentId={document.id} contentType={document.contentType} processingStatus={document.processingStatus} pageCount={document.pageCount} canReview={canReview} /></div><a className="download-link" href={`/api/loan-cases/${encodeURIComponent(loanCase.id)}/documents/${encodeURIComponent(document.id)}`}>Download</a></article>)}</div>
                )}
              </section>
              <EvidenceSearch caseId={loanCase.id} />
            </>
          )}
          <footer>Loan Copilot · Synthetic demo data · Human review required for all lending decisions</footer>
        </div>
      </section>
    </main>
  );
}
