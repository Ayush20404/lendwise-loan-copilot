"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"demo" | "oidc" | null>(null);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get("error") === "organization-sign-in-failed") setError("Organization sign-in failed or this account has no assigned application role. Please try again or contact your administrator.");
    else if (query.get("error") === "organization-sign-in-unavailable") setError("Organization sign-in is temporarily unavailable. Check the identity provider configuration.");
    fetch("/api/auth/config", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Sign-in configuration unavailable.");
        const payload = await response.json() as { authMode?: string };
        setMode(payload.authMode === "oidc" ? "oidc" : "demo");
      })
      .catch(() => setError("Sign-in configuration could not be loaded."));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Sign-in failed.");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("The sign-in service could not be reached.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-card">
        <div className="login-brand"><span className="brand-mark">L</span><strong>Lendwise</strong></div>
        <div className="eyebrow">{mode === "oidc" ? "ORGANIZATION SIGN-IN" : mode ? "SECURE LOCAL DEMO" : "LOAN OPERATIONS"}</div>
        <h1>Sign in to Loan Operations</h1>
        <p>{mode === "oidc" ? "Continue with your organization identity. Application roles are assigned by your administrator." : mode ? "Use the reviewer or auditor credentials configured in your local environment." : ""}</p>
        {mode === "oidc" ? (
          <div className="login-form">
            {error ? <p className="login-error" role="alert">{error}</p> : null}
            <a className="primary-button login-submit" href="/api/auth/oidc/start">Continue with organization sign-in</a>
          </div>
        ) : mode === "demo" ? <form onSubmit={submit} className="login-form">
          <label htmlFor="username">Username</label>
          <input id="username" name="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required />
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          {error ? <p className="login-error" role="alert">{error}</p> : null}
          <button className="primary-button login-submit" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form> : <p role="status">Loading sign-in options…</p>}
        <a className="replay-link" href="/demo">Explore the synthetic case demo →</a>
        <small>Anyone can view the demo. Workspace access requires an assigned role.</small>
      </section>
    </main>
  );
}
