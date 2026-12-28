import { hasSameOrigin, sessionCookieName } from "@/lib/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (process.env.AUTH_MODE === "oidc") {
    return Response.json({ error: "Password sign-in is disabled. Use organization sign-in." }, { status: 404 });
  }
  if (!hasSameOrigin(request)) {
    return Response.json({ error: "Sign-in requests must come from this site." }, { status: 403 });
  }
  const apiBaseUrl = process.env.LOAN_API_BASE_URL ?? "http://127.0.0.1:4000";
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Enter a valid username and password." }, { status: 400 });
  }

  try {
    const upstream = await fetch(`${apiBaseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store"
    });
    const payload = await upstream.json();
    if (!upstream.ok) return Response.json(payload, { status: upstream.status });

    const secure = process.env.AUTH_COOKIE_SECURE === "true" ? "; Secure" : "";
    const response = Response.json({ data: { user: payload.data.user } });
    response.headers.append(
      "Set-Cookie",
      `${sessionCookieName}=${encodeURIComponent(payload.data.token)}; HttpOnly; Path=/; SameSite=Strict; Max-Age=3600${secure}`
    );
    return response;
  } catch {
    return Response.json({ error: "The sign-in service is unavailable." }, { status: 502 });
  }
}
