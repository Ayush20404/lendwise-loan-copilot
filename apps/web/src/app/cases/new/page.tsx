import Link from "next/link";
import AuthControls from "../../auth-controls";
import NewCaseForm from "./new-case-form";

export default function NewCasePage() {
  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand-mark">L</div>
        <div className="brand-name">Lendwise<span>OPERATIONS</span></div>
        <nav aria-label="Main navigation">
          <Link className="nav-link active" href="/">Loan cases</Link>
          <a className="nav-link" href="/#policy">Policy library</a>
          <a className="nav-link" href="/#activity">Activity log</a>
        </nav>
        <div className="sidebar-footer"><span className="status-dot" /> Demo environment</div>
      </aside>
      <section className="workspace">
        <header className="topbar"><span>Workspace / Loan operations / New case</span><AuthControls /></header>
        <div className="content case-content">
          <Link className="back-link" href="/">← Back to loan applications</Link>
          <div className="eyebrow">CASE INTAKE</div>
          <h1>New loan application</h1>
          <p>Create a synthetic case record for reviewer workflow practice.</p>
          <NewCaseForm />
          <footer>Loan Copilot · Synthetic demo data · Human review required for all lending decisions</footer>
        </div>
      </section>
    </main>
  );
}
