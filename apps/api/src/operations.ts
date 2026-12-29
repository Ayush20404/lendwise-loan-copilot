// Fixed-size, process-local telemetry. Never retain URLs, accounts or case content.
const capacity = 500;
type Sample = { ms: number; status: number; operation: string };
const samples: Sample[] = [];
const startedAt = new Date().toISOString();
export function observe(route: string, status: number, duration: number) {
  if (!route.startsWith("/api/v1/") || route === "/api/v1/operations") return;
  const operation = route.endsWith("/agent/review") ? "Assistant"
    : route.endsWith("/extract") ? "Extraction"
    : route.includes("/auth/") ? "Sign-in and sessions" : "Case operations";
  samples.push({ status, operation, ms: Math.max(0, Math.round(duration)) });
  if (samples.length > capacity) samples.shift();
}

function summarize(rows: Sample[]) {
  const durations = rows.map(r => r.ms).sort((a,b) => a-b);
  const failures = rows.filter(r => r.status >= 500).length;
  return {
    requests: rows.length, failures,
    errorPercent: rows.length ? Number((failures * 100 / rows.length).toFixed(1)) : 0,
    denied: rows.filter(r => r.status === 401 || r.status === 403).length,
    throttled: rows.filter(r => r.status === 429).length,
    p95Ms: durations[Math.ceil(rows.length * 0.95)-1] ?? null
  };
}

export function snapshot() {
  const recent = summarize(samples.slice(-20));
  const alerts = [];
  if (recent.failures) alerts.push("Server errors in the last 20 requests. Check the API logs and database connection.");
  if (recent.throttled) alerts.push("Rate limit reached. Pause before retrying.");
  if (recent.p95Ms !== null && recent.p95Ms >= 5000) alerts.push("Slow responses. Compare extraction and assistant timings below.");
  return {
    startedAt, capacity, alerts, ...summarize(samples),
    groups: [...new Set(samples.map(r => r.operation))].map(operation =>
      ({ operation, ...summarize(samples.filter(r => r.operation === operation)) }))
  };
}
