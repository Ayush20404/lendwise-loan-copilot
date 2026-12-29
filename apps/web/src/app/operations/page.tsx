import { redirect } from "next/navigation";
import { serverSessionAuthorization } from "@/lib/session";
import AuthControls from "../auth-controls";

type Stats = {
  requests: number; failures: number; denied: number; throttled: number;
  errorPercent: number; p95Ms: number | null;
};
type Report = Stats & {
  startedAt: string; capacity: number; alerts: string[];
  groups: (Stats & { operation: string })[];
};
const latency = (ms: number | null) => ms === null ? "—" : ms.toLocaleString("en-IN") + " ms";

export default async function Operations() {
  const token = await serverSessionAuthorization();
  if (!token) redirect("/login");
  const api = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";
  const response = await fetch(api + "/api/v1/operations", {
    headers: { Authorization: token }, cache: "no-store", signal: AbortSignal.timeout(10000)
  }).catch(() => null);
  if (response?.status === 401 || response?.status === 403) redirect("/login");
  const data: Report | undefined = response?.ok ? (await response.json()).data : undefined;
  return <main className="workspace">
    <header className="topbar"><a href="/">← Loan cases</a><AuthControls /></header>
    <div className="content">
      <div className="eyebrow">OPERATIONS</div>
      <div className="heading-row"><div><h1>API health</h1><p>Most recent requests on this server. Metrics reset on restart.</p></div>
        <a href="/operations" className="primary-button new-case-link">Refresh</a></div>
      {!data ? <p role="alert">Metrics unavailable. Check the API connection and refresh.</p> : <>
        <div className="metrics">
          <article><span>Requests</span><strong>{data.requests}</strong><small>Rolling window of {data.capacity}</small></article>
          <article><span>95th percentile</span><strong>{latency(data.p95Ms)}</strong><small>API response time</small></article>
          <article><span>Server errors</span><strong>{data.errorPercent}%</strong><small>{data.failures} responses with a 5xx status</small></article>
        </div>
        <section className="follow-up-panel">
          <div className="panel-heading"><div><h2>Recent alerts</h2>
            <p>Last 20 requests · server errors, rate limits or p95 of at least 5 seconds</p></div></div>
          <div className="empty-state" role="status">{data.alerts.length ? data.alerts.map(a=><p key={a}>{a}</p>) :
            data.requests ? "No recent alerts" : "Waiting for requests"}</div>
        </section>
        <div style={{overflowX:"auto"}}><table aria-label="API metrics by operation">
          <thead><tr>{["Operation","Requests","p95","Denied","Rate limited","5xx"].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{data.groups.map(g=><tr key={g.operation}><td>{g.operation}</td><td>{g.requests}</td>
            <td>{latency(g.p95Ms)}</td><td>{g.denied}</td><td>{g.throttled}</td><td>{g.failures}</td></tr>)}</tbody>
        </table></div>
        <p>Server started {new Date(data.startedAt).toUTCString()}. Denied requests include 401 and 403 responses.</p>
      </>}
    </div>
  </main>;
}
