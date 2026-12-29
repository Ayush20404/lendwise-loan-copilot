import Link from "next/link";
import AuthControls from "./auth-controls";
import { serverSessionAuthorization } from "@/lib/session";

type LoanCaseStatus = "needs_review" | "documents_missing" | "in_progress";

interface LoanCase {
  id: string;
  businessName: string;
  requestedAmountInr: number;
  status: LoanCaseStatus;
  updatedAt: string;
}

interface LoanCaseListResponse {
  data: LoanCase[];
  meta: { total: number; generatedAt: string };
}

interface FollowUpTask {
  id: string;
  caseId: string;
  businessName: string;
  title: string;
  details: string;
  dueAt: string;
  status: "open";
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

async function getLoanCases(authorization?: string): Promise<{ cases: LoanCase[]; error: boolean }> {
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";

  try {
    const response = await fetch(`${apiBaseUrl}/api/v1/loan-cases`, {
      headers: authorization ? { Authorization: authorization } : {},
      cache: "no-store"
    });
    if (!response.ok) return { cases: [], error: true };

    const result = (await response.json()) as LoanCaseListResponse;
    return { cases: result.data, error: false };
  } catch {
    return { cases: [], error: true };
  }
}

async function getFollowUpTasks(authorization?: string): Promise<{ tasks: FollowUpTask[]; error: boolean }> {
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";
  try {
    const response = await fetch(`${apiBaseUrl}/api/v1/follow-up-tasks`, {
      headers: authorization ? { Authorization: authorization } : {},
      cache: "no-store"
    });
    if (!response.ok) return { tasks: [], error: true };
    const result = await response.json() as { data: FollowUpTask[] };
    return { tasks: result.data, error: false };
  } catch {
    return { tasks: [], error: true };
  }
}

export const dynamic = "force-dynamic";

export default async function Home() {
  const authorization = await serverSessionAuthorization();
  const api = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";
  const [{ cases, error }, { tasks, error: taskError }, canCreate] = await Promise.all([
    getLoanCases(authorization), getFollowUpTasks(authorization),
    authorization && fetch(api + "/api/v1/auth/session", {
      headers: { Authorization: authorization }, cache: "no-store"
    }).then(async response => response.ok && (await response.json()).data.user.role === "reviewer").catch(() => false)
  ]);
  const needsReview = cases.filter((item) => item.status === "needs_review").length;
  const missingDocuments = cases.filter((item) => item.status === "documents_missing").length;

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand-mark">L</div>
        <div className="brand-name">Lendwise<span>OPERATIONS</span></div>
        <nav aria-label="Main navigation">
          <a className="nav-link active" href="#cases">Loan cases</a>
          <a className="nav-link" href="#follow-ups">Follow-ups</a>
          <Link className="nav-link" href="/operations">API health</Link>
          <Link className="nav-link" href="/demo">Demo replay</Link>
        </nav>
        <div className="sidebar-footer"><span className="status-dot" /> Demo environment</div>
      </aside>
      <section className="workspace" id="cases">
        <header className="topbar"><span>Workspace / Loan operations</span><AuthControls /></header>
        <div className="content">
          <div className="eyebrow">CASE MANAGEMENT</div>
          <div className="heading-row"><div><h1>Loan applications</h1><p>Review application files and track what needs attention.</p></div>{canCreate && <Link className="primary-button new-case-link" href="/cases/new">＋ New application</Link>}</div>
          <div className="metrics">
            <article><span>Open cases</span><strong>{cases.length}</strong><small>Across all review stages</small></article>
            <article><span>Need your review</span><strong>{needsReview}</strong><small>Evidence is ready to inspect</small></article>
            <article><span>Missing information</span><strong>{missingDocuments}</strong><small>Waiting on application details</small></article>
          </div>
          <section id="follow-ups" className="follow-up-panel" aria-labelledby="follow-up-title">
            <div className="panel-heading"><div><h2 id="follow-up-title">Open follow-up queue</h2><p>Information requests and escalations across cases</p></div><span className="live-label"><span className="status-dot" /> {tasks.length} open task{tasks.length === 1 ? "" : "s"}</span></div>
            {taskError ? (
              <div className="empty-state error-state"><strong>Could not load follow-up tasks</strong><p>Refresh the dashboard after checking the API and database connection.</p></div>
            ) : tasks.length === 0 ? (
              <div className="empty-state"><strong>No open follow-ups</strong><p>Reviewer information requests and escalations will appear here.</p></div>
            ) : (
              <div className="follow-up-dashboard-list">{tasks.map((task) => {
                const overdue = new Date(task.dueAt).getTime() < Date.now();
                return <article className="follow-up-dashboard-item" key={task.id}>
                  <div className="follow-up-dashboard-main"><strong>{task.title}</strong><span>{task.businessName} · {task.caseId}</span><p>{task.details}</p></div>
                  <div className={`follow-up-dashboard-due${overdue ? " is-overdue" : ""}`}><span>{overdue ? "Overdue" : "Due"}</span><strong>{dateTime.format(new Date(task.dueAt))}</strong></div>
                  <Link className="follow-up-open-link" href={`/cases/${encodeURIComponent(task.caseId)}#activity`}>Open case</Link>
                </article>;
              })}</div>
            )}
          </section>
          <section className="case-panel"><div className="panel-heading"><div><h2>Recent applications</h2><p>Demo records only · no real customer data</p></div><span className="live-label"><span className="status-dot" /> Live API data</span></div>
            {error ? (
              <div className="empty-state error-state"><strong>Could not load loan cases</strong><p>Check that the API is running, then refresh this page.</p></div>
            ) : cases.length === 0 ? (
              <div className="empty-state"><strong>No loan cases yet</strong><p>New synthetic demo cases will appear here when available.</p></div>
            ) : (
              <div className="table-wrap"><table><thead><tr><th>CASE ID</th><th>BUSINESS</th><th>REQUESTED AMOUNT</th><th>STATUS</th><th>UPDATED</th><th /></tr></thead><tbody>{cases.map((item) => <tr key={item.id}><td className="case-id"><Link className="case-link" href={`/cases/${item.id}`}>{item.id}</Link></td><td className="business">{item.businessName}</td><td>{currency.format(item.requestedAmountInr)}</td><td><span className={`pill pill-${item.status}`}>{statusLabels[item.status]}</span></td><td>{dateTime.format(new Date(item.updatedAt))}</td><td className="arrow" aria-hidden="true">›</td></tr>)}</tbody></table></div>
            )}
          </section>
          <footer>Loan Copilot · Synthetic demo data · Human review required for all lending decisions</footer>
        </div>
      </section>
    </main>
  );
}
