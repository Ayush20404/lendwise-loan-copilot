"use client";

import { useEffect, useState } from "react";

interface SessionUser {
  displayName: string;
  role: "reviewer" | "auditor";
}

export default function AuthControls() {
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.replace("/login");
          return;
        }
        if (!response.ok) return;
        const payload = await response.json();
        setUser(payload.data?.user ?? null);
      })
      .catch(() => undefined);
  }, []);

  async function signOut() {
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const payload = await response.json() as { data?: { logoutUrl?: string } };
      if (response.ok && payload.data?.logoutUrl) {
        window.location.assign(payload.data.logoutUrl);
        return;
      }
    } catch {
      // The login page still clears an expired browser session on the next request.
    }
    window.location.assign("/login");
  }

  return (
    <div className="auth-controls">
      <div className="reviewer"><span className="avatar">{user?.role === "auditor" ? "AU" : "AR"}</span><span>{user?.displayName ?? "Signed-in reviewer"}<small>{user?.role === "auditor" ? "Read-only auditor" : "Credit operations"}</small></span></div>
      <button className="sign-out-button" type="button" onClick={signOut}>Sign out</button>
    </div>
  );
}
